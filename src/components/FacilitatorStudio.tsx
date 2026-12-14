import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Loader2,
  AlertTriangle,
  GitBranch,
  Clock,
  Plus,
  Trash2,
  Upload,
  Wand2,
  Users,
  MessageSquare,
  Image as ImageIcon,
  ArrowRight,
  X,
  GripVertical,
  ChevronDown,
  ChevronRight,
  QrCode,
  UserCheck,
  Award,
  Flag,
} from 'lucide-react';
import type {
  Scenario,
  StoryNode,
  StoryChoice,
  DialogueBeat,
  ScenarioNPC,
  BackdropKey,
  Expression,
  PlayerProfile,
} from '../types/scenario';
import { BACKDROPS } from '../data/backdrops';
import {
  DEFAULT_CERTIFICATE_CONFIG,
  DECISION_STYLE_OPTIONS,
  EXPRESSION_UPLOAD_SLOTS,
} from '../data/certificateDefaults';
import { CharacterAvatar } from './CharacterAvatar';
import { CertificateDesigner } from './CertificateDesigner';
import {
  DEFAULT_PLAYER_PROFILE,
  SKIN_TONES,
  HAIR_STYLES,
  HAIR_COLORS,
  OUTFIT_STYLES,
  OUTFIT_COLORS,
  EYEWEAR_STYLES,
} from './CharacterCustomizer';
import { resizeImageFileToDataUrl } from '../utils/imageUpload';

interface FacilitatorStudioProps {
  savedTopics: string[];
  onAddTopic: (topic: string) => void;
  onDeleteTopic: (topic: string) => void;
  initialScenario?: Scenario | null;
  playerProfile: PlayerProfile;
  onSaveScenario: (scenario: Scenario) => void;
  onPlayScenario: (scenario: Scenario) => void;
  onHostQrSession: (scenario: Scenario) => void;
  onEditorStateChange: (isEditing: boolean, currentScenario: Scenario | null) => void;
}

function createBlankScenario(params: {
  topic: string;
  timed: boolean;
  secondsPerDecision: number;
  pointsPerCorrect: number;
  playerProfile: PlayerProfile;
}): Scenario {
  const now = Date.now();
  const npcId = `char_${now}`;
  const startId = 'scene_1';
  const endId = 'ending_1';

  return {
    id: `scenario_${now}`,
    topic: params.topic.trim(),
    description: '',
    timed: params.timed,
    secondsPerDecision: params.secondsPerDecision,
    pointsPerCorrect: params.pointsPerCorrect,
    createdAt: new Date().toISOString(),
    playerCharacter: { ...params.playerProfile },
    npcs: [
      {
        id: npcId,
        name: 'Character 2',
        role: '',
        bio: '',
        initialTrust: 50,
        avatar: {
          skinTone: SKIN_TONES[1].value,
          hairStyle: 'bob_cut',
          hairColor: HAIR_COLORS[0].value,
          outfitStyle: 'blazer',
          outfitColor: OUTFIT_COLORS[1].value,
          eyewear: 'none',
        },
      },
    ],
    startNodeId: startId,
    nodeOrder: [startId, endId],
    nodes: {
      [startId]: {
        id: startId,
        chapterLabel: 'Scene 1',
        setting: 'boardroom',
        stageNpcIds: [npcId],
        includePlayerOnStage: true,
        dialogue: [
          {
            speakerId: npcId,
            expression: 'neutral',
            text: '',
          },
        ],
        isEnding: false,
        choices: [],
      },
      [endId]: {
        id: endId,
        chapterLabel: 'Ending 1',
        setting: 'coffee_lounge',
        stageNpcIds: [npcId],
        includePlayerOnStage: true,
        dialogue: [
          {
            speakerId: 'narrator',
            expression: 'neutral',
            text: '',
          },
        ],
        isEnding: true,
        endingTitle: '',
        endingOutcomeType: 'optimal',
        endingSummary: '',
      },
    },
    certificate: {
      ...DEFAULT_CERTIFICATE_CONFIG,
      fields: DEFAULT_CERTIFICATE_CONFIG.fields.map((f) => ({ ...f })),
    },
  };
}

export const FacilitatorStudio: React.FC<FacilitatorStudioProps> = ({
  savedTopics,
  onAddTopic,
  onDeleteTopic,
  initialScenario = null,
  playerProfile,
  onSaveScenario,
  onPlayScenario,
  onHostQrSession,
  onEditorStateChange,
}) => {
  // Phase 1: Setup state
  const [topic, setTopic] = useState<string>('');
  const [timed, setTimed] = useState<boolean>(true);
  const [secondsPerDecision, setSecondsPerDecision] = useState<number>(25);
  const [pointsInput, setPointsInput] = useState<string>('100');
  const [setupError, setSetupError] = useState<string | null>(null);

  // Phase 2: Active scenario in editor
  const [scenario, setScenario] = useState<Scenario | null>(initialScenario);
  const [editorTab, setEditorTab] = useState<'scenes' | 'characters' | 'certificate'>('scenes');
  const [expandedNodeIds, setExpandedNodeIds] = useState<Record<string, boolean>>(() =>
    initialScenario ? { [initialScenario.startNodeId]: true } : { scene_1: true }
  );

  // Cast selection: 'player' or npc.id
  const [selectedCastKey, setSelectedCastKey] = useState<string>('player');
  const [previewExpression, setPreviewExpression] = useState<Expression>('neutral');

  // Drag & Drop ordering state
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [dragOverNodeId, setDragOverNodeId] = useState<string | null>(null);

  // Optional AI Auto-Draft inside editor
  const [aiContext, setAiContext] = useState<string>('');
  const [isDraftingAi, setIsDraftingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const lastSyncedScenarioIdRef = useRef<string | null>(initialScenario?.id || null);
  const castExprUploadRef = useRef<{ target: 'player' | string; expr: Expression }>({
    target: 'player',
    expr: 'neutral',
  });
  const castImageInputRef = useRef<HTMLInputElement | null>(null);
  const backdropInputRef = useRef<HTMLInputElement | null>(null);
  const backdropTargetNodeRef = useRef<string | null>(null);

  // Only sync initialScenario when switching to a DIFFERENT scenario ID (never while typing!)
  useEffect(() => {
    const incomingId = initialScenario?.id || null;
    if (incomingId !== lastSyncedScenarioIdRef.current) {
      lastSyncedScenarioIdRef.current = incomingId;
      setScenario(initialScenario);
      if (initialScenario) {
        setExpandedNodeIds({ [initialScenario.startNodeId]: true });
        setSelectedCastKey('player');
      }
    }
  }, [initialScenario]);

  useEffect(() => {
    onEditorStateChange(Boolean(scenario), scenario);
  }, [scenario, onEditorStateChange]);

  const commitScenario = (updated: Scenario) => {
    lastSyncedScenarioIdRef.current = updated.id;
    setScenario(updated);
    onSaveScenario(updated);
  };

  const getOrderedNodeIds = (s: Scenario): string[] => {
    const base =
      s.nodeOrder && s.nodeOrder.length > 0
        ? s.nodeOrder.filter((id) => Boolean(s.nodes[id]))
        : Object.keys(s.nodes);
    const missing = Object.keys(s.nodes).filter((id) => !base.includes(id));
    return [...base, ...missing];
  };

  const parsePointsValue = (raw: string): number => {
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num);
  };

  const handleCreateStory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setSetupError('Please enter a scenario topic.');
      return;
    }
    const pts = parsePointsValue(pointsInput);
    setSetupError(null);
    onAddTopic(cleanTopic);

    const created = createBlankScenario({
      topic: cleanTopic,
      timed,
      secondsPerDecision,
      pointsPerCorrect: pts,
      playerProfile,
    });
    setExpandedNodeIds({ [created.startNodeId]: true });
    setSelectedCastKey('player');
    setEditorTab('scenes');
    commitScenario(created);
  };

  const handleDraftWithAi = async () => {
    if (!scenario) return;
    setAiError(null);
    setIsDraftingAi(true);
    try {
      const response = await fetch('/api/scenarios/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: scenario.topic,
          context: aiContext.trim(),
          timed: scenario.timed,
          secondsPerDecision: scenario.secondsPerDecision,
          pointsPerCorrect: scenario.pointsPerCorrect,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to draft scenario with AI.');
      }
      const drafted: Scenario = {
        ...data.scenario,
        id: scenario.id,
        topic: scenario.topic,
        timed: scenario.timed,
        secondsPerDecision: scenario.secondsPerDecision,
        pointsPerCorrect: scenario.pointsPerCorrect,
        playerCharacter: scenario.playerCharacter || { ...playerProfile },
        certificate: scenario.certificate || DEFAULT_CERTIFICATE_CONFIG,
      };
      setExpandedNodeIds({ [drafted.startNodeId]: true });
      setSelectedCastKey('player');
      commitScenario(drafted);
    } catch (err: any) {
      setAiError(err?.message || 'Unable to auto-draft scenes right now.');
    } finally {
      setIsDraftingAi(false);
    }
  };

  // --- Scene Helpers ---
  const toggleExpandNode = (nodeId: string) => {
    setExpandedNodeIds((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
  };

  const updateNode = (nodeId: string, patch: Partial<StoryNode>) => {
    if (!scenario || !scenario.nodes[nodeId]) return;
    commitScenario({
      ...scenario,
      nodes: {
        ...scenario.nodes,
        [nodeId]: { ...scenario.nodes[nodeId], ...patch },
      },
    });
  };

  const handleToggleNodeEnding = (nodeId: string) => {
    if (!scenario || !scenario.nodes[nodeId]) return;
    const node = scenario.nodes[nodeId];
    const nextIsEnding = !node.isEnding;
    updateNode(nodeId, {
      isEnding: nextIsEnding,
      choices: nextIsEnding ? undefined : node.choices || [],
      endingOutcomeType: nextIsEnding ? node.endingOutcomeType || 'mixed' : undefined,
    });
  };

  const handleAddScene = (asEnding = false): string | undefined => {
    if (!scenario) return undefined;
    const order = getOrderedNodeIds(scenario);
    const count = order.length + 1;
    const newId = `${asEnding ? 'ending' : 'scene'}_${Date.now()}`;
    const newNode: StoryNode = asEnding
      ? {
          id: newId,
          chapterLabel: `Ending ${count}`,
          setting: 'coffee_lounge',
          stageNpcIds: scenario.npcs[0] ? [scenario.npcs[0].id] : [],
          includePlayerOnStage: true,
          dialogue: [{ speakerId: 'narrator', expression: 'neutral', text: '' }],
          isEnding: true,
          endingTitle: '',
          endingOutcomeType: 'mixed',
          endingSummary: '',
        }
      : {
          id: newId,
          chapterLabel: `Scene ${count}`,
          setting: 'open_office',
          stageNpcIds: scenario.npcs[0] ? [scenario.npcs[0].id] : [],
          includePlayerOnStage: true,
          dialogue: [
            {
              speakerId: scenario.npcs[0]?.id || 'narrator',
              expression: 'neutral',
              text: '',
            },
          ],
          isEnding: false,
          choices: [],
        };

    commitScenario({
      ...scenario,
      nodeOrder: [...order, newId],
      nodes: { ...scenario.nodes, [newId]: newNode },
    });
    setExpandedNodeIds((prev) => ({ ...prev, [newId]: true }));
    return newId;
  };

  const handleDeleteNode = (nodeId: string) => {
    if (!scenario) return;
    const order = getOrderedNodeIds(scenario);
    if (order.length <= 1) return;

    const nextOrder = order.filter((id) => id !== nodeId);
    const remaining = { ...scenario.nodes };
    delete remaining[nodeId];
    const fallbackId = nextOrder.find((id) => id !== nodeId) || nextOrder[0];

    Object.values(remaining).forEach((n) => {
      if (n.choices) {
        n.choices = n.choices.map((c) =>
          c.nextNodeId === nodeId ? { ...c, nextNodeId: fallbackId } : c
        );
      }
    });

    const nextStart =
      scenario.startNodeId === nodeId
        ? nextOrder.find((id) => !remaining[id].isEnding) || nextOrder[0]
        : scenario.startNodeId;

    commitScenario({
      ...scenario,
      startNodeId: nextStart,
      nodeOrder: nextOrder,
      nodes: remaining,
    });
  };

  // Drag & Drop Reorder (preserves explicit startNodeId unless invalid)
  const handleDropOnNode = (targetId: string) => {
    if (!scenario || !draggedNodeId || draggedNodeId === targetId) {
      setDraggedNodeId(null);
      setDragOverNodeId(null);
      return;
    }

    const order = getOrderedNodeIds(scenario);
    const fromIdx = order.indexOf(draggedNodeId);
    const toIdx = order.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextOrder = [...order];
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);

    commitScenario({
      ...scenario,
      nodeOrder: nextOrder,
    });
    setDraggedNodeId(null);
    setDragOverNodeId(null);
  };

  const handleAddDialogueBeat = (nodeId: string) => {
    if (!scenario) return;
    const node = scenario.nodes[nodeId];
    if (!node) return;
    const defaultSpeaker = node.stageNpcIds[0] || scenario.npcs[0]?.id || 'narrator';
    updateNode(nodeId, {
      dialogue: [...node.dialogue, { speakerId: defaultSpeaker, expression: 'neutral', text: '' }],
    });
  };

  const handleUpdateDialogueBeat = (
    nodeId: string,
    idx: number,
    patch: Partial<DialogueBeat>
  ) => {
    if (!scenario) return;
    const node = scenario.nodes[nodeId];
    if (!node) return;
    updateNode(nodeId, {
      dialogue: node.dialogue.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    });
  };

  const handleRemoveDialogueBeat = (nodeId: string, idx: number) => {
    if (!scenario) return;
    const node = scenario.nodes[nodeId];
    if (!node || node.dialogue.length <= 1) return;
    updateNode(nodeId, {
      dialogue: node.dialogue.filter((_, i) => i !== idx),
    });
  };

  const handleAddChoice = (nodeId: string) => {
    if (!scenario) return;
    const node = scenario.nodes[nodeId];
    if (!node) return;
    const order = getOrderedNodeIds(scenario);
    const currentIdx = order.indexOf(nodeId);
    const nextSequential =
      currentIdx !== -1 && currentIdx + 1 < order.length ? order[currentIdx + 1] : undefined;
    const defaultTarget =
      nextSequential ||
      order.find((id) => id !== nodeId && scenario.nodes[id]?.isEnding) ||
      order.find((id) => id !== nodeId) ||
      nodeId;

    const existingChoices = node.choices || [];
    const newChoice: StoryChoice = {
      id: `choice_${Date.now()}_${existingChoices.length + 1}`,
      label: '',
      approachLabel: '',
      isCorrect: existingChoices.length === 0,
      feedback: '',
      relationshipImpacts: [],
      nextNodeId: defaultTarget,
    };
    updateNode(nodeId, { choices: [...existingChoices, newChoice] });
  };

  const handleUpdateChoice = (
    nodeId: string,
    choiceId: string,
    patch: Partial<StoryChoice>
  ) => {
    if (!scenario) return;
    const node = scenario.nodes[nodeId];
    if (!node?.choices) return;
    updateNode(nodeId, {
      choices: node.choices.map((c) => (c.id === choiceId ? { ...c, ...patch } : c)),
    });
  };

  const handleRemoveChoice = (nodeId: string, choiceId: string) => {
    if (!scenario) return;
    const node = scenario.nodes[nodeId];
    if (!node?.choices) return;
    updateNode(nodeId, {
      choices: node.choices.filter((c) => c.id !== choiceId),
    });
  };

  const handleCreateLinkedSceneForChoice = (
    sourceNodeId: string,
    choiceId: string,
    asEnding = false
  ) => {
    if (!scenario) return;
    const sourceNode = scenario.nodes[sourceNodeId];
    if (!sourceNode) return;
    const order = getOrderedNodeIds(scenario);
    const count = order.length + 1;
    const newId = `${asEnding ? 'ending' : 'scene'}_${Date.now()}`;
    const newNode: StoryNode = asEnding
      ? {
          id: newId,
          chapterLabel: `Ending ${count}`,
          setting: 'coffee_lounge',
          stageNpcIds: [...sourceNode.stageNpcIds],
          includePlayerOnStage: true,
          dialogue: [{ speakerId: 'narrator', expression: 'neutral', text: '' }],
          isEnding: true,
          endingTitle: '',
          endingOutcomeType: 'mixed',
          endingSummary: '',
        }
      : {
          id: newId,
          chapterLabel: `Scene ${count}`,
          setting: sourceNode.setting,
          stageNpcIds: [...sourceNode.stageNpcIds],
          includePlayerOnStage: true,
          dialogue: [
            {
              speakerId: sourceNode.stageNpcIds[0] || 'narrator',
              expression: 'neutral',
              text: '',
            },
          ],
          isEnding: false,
          choices: [],
        };

    const updatedChoices = (sourceNode.choices || []).map((c) =>
      c.id === choiceId ? { ...c, nextNodeId: newId } : c
    );
    commitScenario({
      ...scenario,
      nodeOrder: [...order, newId],
      nodes: {
        ...scenario.nodes,
        [sourceNodeId]: { ...sourceNode, choices: updatedChoices },
        [newId]: newNode,
      },
    });
    setExpandedNodeIds((prev) => ({ ...prev, [newId]: true }));
  };

  const handleUploadCustomBackdrop = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetNodeId = backdropTargetNodeRef.current;
    if (!file || !targetNodeId) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1280);
      updateNode(targetNodeId, { customBackdropUrl: dataUrl });
    } finally {
      e.target.value = '';
      backdropTargetNodeRef.current = null;
    }
  };

  // --- Unified Cast (Player + Co-Characters) Mutators ---
  const scenarioPlayer: PlayerProfile = scenario?.playerCharacter || {
    ...DEFAULT_PLAYER_PROFILE,
    ...playerProfile,
  };

  const updateScenarioPlayer = (patch: Partial<PlayerProfile>) => {
    if (!scenario) return;
    commitScenario({
      ...scenario,
      playerCharacter: { ...scenarioPlayer, ...patch },
    });
  };

  const handleAddCharacter = () => {
    if (!scenario) return;
    const idx = scenario.npcs.length + 1;
    const newId = `char_${Date.now()}`;
    const newNpc: ScenarioNPC = {
      id: newId,
      name: `Character ${idx + 1}`,
      role: '',
      bio: '',
      initialTrust: 50,
      avatar: {
        skinTone: SKIN_TONES[idx % SKIN_TONES.length].value,
        hairStyle: HAIR_STYLES[idx % HAIR_STYLES.length].value,
        hairColor: HAIR_COLORS[idx % HAIR_COLORS.length].value,
        outfitStyle: OUTFIT_STYLES[idx % OUTFIT_STYLES.length].value,
        outfitColor: OUTFIT_COLORS[idx % OUTFIT_COLORS.length].value,
        eyewear: 'none',
      },
    };
    commitScenario({
      ...scenario,
      npcs: [...scenario.npcs, newNpc],
    });
    setSelectedCastKey(newId);
  };

  const handleUpdateNpc = (npcId: string, patch: Partial<ScenarioNPC>) => {
    if (!scenario) return;
    commitScenario({
      ...scenario,
      npcs: scenario.npcs.map((n) => (n.id === npcId ? { ...n, ...patch } : n)),
    });
  };

  const handleDeleteNpc = (npcId: string) => {
    if (!scenario) return;
    const nextNpcs = scenario.npcs.filter((n) => n.id !== npcId);
    const nextNodes: Record<string, StoryNode> = {};
    Object.entries(scenario.nodes).forEach(([nid, node]) => {
      nextNodes[nid] = {
        ...node,
        stageNpcIds: node.stageNpcIds.filter((id) => id !== npcId),
        dialogue: node.dialogue.map((b) =>
          b.speakerId === npcId ? { ...b, speakerId: 'narrator' } : b
        ),
        choices: node.choices?.map((c) => ({
          ...c,
          relationshipImpacts: c.relationshipImpacts.filter((ri) => ri.npcId !== npcId),
        })),
      };
    });
    commitScenario({ ...scenario, npcs: nextNpcs, nodes: nextNodes });
    if (selectedCastKey === npcId) {
      setSelectedCastKey('player');
    }
  };

  // Swap any co-character into the Player role!
  const handleChooseNpcAsPlayer = (npcId: string) => {
    if (!scenario) return;
    const targetNpc = scenario.npcs.find((n) => n.id === npcId);
    if (!targetNpc) return;

    const oldPlayer = scenarioPlayer;
    const demotedNpcId = `char_${Date.now()}`;

    const demotedNpc: ScenarioNPC = {
      id: demotedNpcId,
      name: oldPlayer.name,
      role: oldPlayer.role,
      bio: '',
      initialTrust: 50,
      avatar: {
        skinTone: oldPlayer.skinTone,
        hairStyle: oldPlayer.hairStyle,
        hairColor: oldPlayer.hairColor,
        outfitStyle: oldPlayer.outfitStyle,
        outfitColor: oldPlayer.outfitColor,
        eyewear: oldPlayer.eyewear,
        customImageUrl: oldPlayer.customImageUrl,
        expressionImages: oldPlayer.expressionImages,
      },
    };

    const promotedPlayer: PlayerProfile = {
      name: targetNpc.name,
      role: targetNpc.role,
      ...targetNpc.avatar,
    };

    const nextNpcs = scenario.npcs.map((n) => (n.id === npcId ? demotedNpc : n));

    const nextNodes: Record<string, StoryNode> = {};
    Object.entries(scenario.nodes).forEach(([nid, node]) => {
      nextNodes[nid] = {
        ...node,
        stageNpcIds: node.stageNpcIds.map((id) => (id === npcId ? demotedNpcId : id)),
        dialogue: node.dialogue.map((b) => {
          if (b.speakerId === npcId) return { ...b, speakerId: 'player' };
          if (b.speakerId === 'player') return { ...b, speakerId: demotedNpcId };
          return b;
        }),
        choices: node.choices?.map((c) => ({
          ...c,
          relationshipImpacts: c.relationshipImpacts.map((ri) =>
            ri.npcId === npcId ? { ...ri, npcId: demotedNpcId } : ri
          ),
        })),
      };
    });

    commitScenario({
      ...scenario,
      playerCharacter: promotedPlayer,
      npcs: nextNpcs,
      nodes: nextNodes,
    });
    setSelectedCastKey('player');
  };

  const handleUploadCastExpressionImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !scenario) return;
    const { target, expr } = castExprUploadRef.current;

    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 560);
      if (target === 'player') {
        const nextImgs = { ...(scenarioPlayer.expressionImages || {}), [expr]: dataUrl };
        updateScenarioPlayer({
          expressionImages: nextImgs,
          customImageUrl:
            expr === 'neutral' || !scenarioPlayer.customImageUrl
              ? dataUrl
              : scenarioPlayer.customImageUrl,
        });
      } else {
        const npc = scenario.npcs.find((n) => n.id === target);
        if (npc) {
          const nextImgs = { ...(npc.avatar.expressionImages || {}), [expr]: dataUrl };
          handleUpdateNpc(npc.id, {
            avatar: {
              ...npc.avatar,
              expressionImages: nextImgs,
              customImageUrl:
                expr === 'neutral' || !npc.avatar.customImageUrl
                  ? dataUrl
                  : npc.avatar.customImageUrl,
            },
          });
        }
      }
      setPreviewExpression(expr);
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveCastExpressionImage = (target: 'player' | string, expr: Expression) => {
    if (!scenario) return;
    if (target === 'player') {
      const nextImgs = { ...(scenarioPlayer.expressionImages || {}) };
      delete nextImgs[expr];
      const remaining = Object.values(nextImgs).find(Boolean);
      updateScenarioPlayer({
        expressionImages: nextImgs,
        customImageUrl: nextImgs.neutral || remaining || undefined,
      });
    } else {
      const npc = scenario.npcs.find((n) => n.id === target);
      if (!npc) return;
      const nextImgs = { ...(npc.avatar.expressionImages || {}) };
      delete nextImgs[expr];
      const remaining = Object.values(nextImgs).find(Boolean);
      handleUpdateNpc(npc.id, {
        avatar: {
          ...npc.avatar,
          expressionImages: nextImgs,
          customImageUrl: nextImgs.neutral || remaining || undefined,
        },
      });
    }
  };

  const handleClearCastUploads = (target: 'player' | string) => {
    if (!scenario) return;
    if (target === 'player') {
      updateScenarioPlayer({ customImageUrl: undefined, expressionImages: undefined });
    } else {
      const npc = scenario.npcs.find((n) => n.id === target);
      if (!npc) return;
      handleUpdateNpc(npc.id, {
        avatar: { ...npc.avatar, customImageUrl: undefined, expressionImages: undefined },
      });
    }
  };

  // ============================================================================
  // PHASE 1: SETUP (TOPIC + TIMING + POINTS)
  // ============================================================================
  if (!scenario) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-10">
        <div className="mb-8 pb-6 border-b border-slate-200">
          <p className="text-xs font-medium text-blue-600 mb-1">Story Studio</p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            Create a Branching Scenario
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Enter your scenario topic, set timing and points per question, then generate the
            story workspace.
          </p>
        </div>

        <form
          onSubmit={handleCreateStory}
          noValidate
          className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
        >
          {/* Single Topic Input + User-Managed Saved Topics */}
          <div>
            <label
              htmlFor="pd-topic"
              className="block text-sm font-semibold text-slate-900 mb-2"
            >
              Scenario Topic
            </label>
            <input
              id="pd-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />

            {savedTopics.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Your Previous Topics
                </div>
                <div className="flex flex-wrap gap-2">
                  {savedTopics.map((item) => {
                    const selected = topic === item;
                    return (
                      <div
                        key={item}
                        className={`inline-flex items-center rounded-md border text-xs font-medium transition-colors ${
                          selected
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setTopic(item)}
                          className="px-2.5 py-1.5 text-left"
                        >
                          {item}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTopic(item)}
                          aria-label={`Delete saved topic ${item}`}
                          className="pr-2 pl-1 py-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Timing Mode */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">Decision Timing</span>
              <span className="text-xs text-slate-500">
                {timed ? `${secondsPerDecision}s countdown` : 'Self-paced'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTimed(false)}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  !timed
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Untimed
              </button>
              <button
                type="button"
                onClick={() => setTimed(true)}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  timed
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Timed Challenge
              </button>
            </div>

            {timed && (
              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                  <span>Seconds per decision</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {secondsPerDecision}s
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[15, 20, 25, 30, 45].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSecondsPerDecision(sec)}
                      className={`py-1.5 text-xs font-mono font-medium rounded-md border transition-colors ${
                        secondsPerDecision === sec
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Points per Question */}
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pd-points"
                className="text-sm font-semibold text-slate-900"
              >
                Points per Question
              </label>
              <span className="text-xs text-slate-500">Editable anytime</span>
            </div>
            <input
              id="pd-points"
              type="text"
              inputMode="numeric"
              value={pointsInput}
              onChange={(e) => setPointsInput(e.target.value.replace(/[^0-9]/g, ''))}
              className="w-40 px-3.5 py-2 text-sm font-mono font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {setupError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{setupError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Generate Story
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    );
  }

  // ============================================================================
  // PHASE 2: STORY STUDIO EDITOR (SCENES / CHARACTERS / CERTIFICATE)
  // ============================================================================
  const orderedNodeIds = getOrderedNodeIds(scenario);
  const sceneTargets = orderedNodeIds.filter((id) => !scenario.nodes[id]?.isEnding);
  const endingTargets = orderedNodeIds.filter((id) => scenario.nodes[id]?.isEnding);

  const selectedNpc =
    selectedCastKey !== 'player'
      ? scenario.npcs.find((n) => n.id === selectedCastKey)
      : undefined;

  const isPlayerSelected = selectedCastKey === 'player' || !selectedNpc;
  const activeCastAvatar = isPlayerSelected ? scenarioPlayer : selectedNpc.avatar;
  const activeCastHasUpload = Boolean(
    activeCastAvatar.customImageUrl ||
      (activeCastAvatar.expressionImages &&
        Object.values(activeCastAvatar.expressionImages).some(Boolean))
  );

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <input
        ref={backdropInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadCustomBackdrop}
        className="hidden"
      />
      <input
        ref={castImageInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadCastExpressionImage}
        className="hidden"
      />

      {/* Unified Scenario Settings Header (no duplicate Save button) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Scenario Topic
            </label>
            <input
              type="text"
              value={scenario.topic}
              onChange={(e) => commitScenario({ ...scenario, topic: e.target.value })}
              className="w-full px-3.5 py-2 text-base font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onHostQrSession(scenario)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" />
              Share QR / Host
            </button>
            <button
              type="button"
              onClick={() => onPlayScenario(scenario)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Play Fullscreen
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400" />
              <button
                type="button"
                onClick={() => commitScenario({ ...scenario, timed: !scenario.timed })}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
              >
                {scenario.timed ? 'Timed' : 'Untimed'}
              </button>
              {scenario.timed && (
                <select
                  value={scenario.secondsPerDecision}
                  onChange={(e) =>
                    commitScenario({
                      ...scenario,
                      secondsPerDecision: Number(e.target.value),
                    })
                  }
                  className="px-2 py-1 text-xs font-mono text-slate-900 bg-white border border-slate-200 rounded-md"
                >
                  {[10, 15, 20, 25, 30, 45, 60].map((s) => (
                    <option key={s} value={s}>
                      {s}s
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="h-4 w-px bg-slate-200" />

            <div className="flex items-center gap-2">
              <label
                htmlFor="edit-default-points"
                className="text-xs font-medium text-slate-600"
              >
                Points / Question:
              </label>
              <input
                id="edit-default-points"
                type="text"
                inputMode="numeric"
                value={String(scenario.pointsPerCorrect)}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                  commitScenario({
                    ...scenario,
                    pointsPerCorrect: cleaned === '' ? 0 : Number(cleaned),
                  });
                }}
                className="w-24 px-2.5 py-1 text-xs font-mono font-semibold text-slate-900 bg-white border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={aiContext}
              onChange={(e) => setAiContext(e.target.value)}
              aria-label="Context for AI draft"
              className="hidden sm:block w-48 px-2.5 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-600"
            />
            <button
              type="button"
              disabled={isDraftingAi}
              onClick={handleDraftWithAi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {isDraftingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              {isDraftingAi ? 'Drafting...' : 'AI Draft Scenes'}
            </button>
          </div>
        </div>

        {aiError && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}
      </div>

      {/* Builder Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setEditorTab('scenes')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            editorTab === 'scenes'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          Story Scenes ({orderedNodeIds.length})
        </button>
        <button
          type="button"
          onClick={() => setEditorTab('characters')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            editorTab === 'characters'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Characters ({1 + scenario.npcs.length})
        </button>
        <button
          type="button"
          onClick={() => setEditorTab('certificate')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            editorTab === 'certificate'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          Certificate
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: COLLAPSIBLE & DRAGGABLE STORY SCENES + BRANCHING MAP           */}
      {/* ===================================================================== */}
      {editorTab === 'scenes' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Story Scenes</h2>
              <p className="text-xs text-slate-500">
                Drag scenes by their handle to reorder. Expand any scene to set background,
                characters, dialogue, and branching decisions.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddScene(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Scene
              </button>
              <button
                type="button"
                onClick={() => handleAddScene(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Ending
              </button>
            </div>
          </div>

          {/* Live Branching Overview Map */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-blue-600" />
              Branching Flow Overview
            </div>
            <div className="flex flex-wrap gap-2">
              {orderedNodeIds.map((id) => {
                const n = scenario.nodes[id];
                if (!n) return null;
                const targets = (n.choices || [])
                  .map((c) => scenario.nodes[c.nextNodeId]?.chapterLabel)
                  .filter(Boolean);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      setExpandedNodeIds((prev) => ({ ...prev, [id]: true }))
                    }
                    className="text-left px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-xs transition-colors"
                  >
                    <span className="font-semibold text-slate-900">
                      {id === scenario.startNodeId ? 'Start: ' : ''}
                      {n.chapterLabel || 'Scene'}
                    </span>
                    {!n.isEnding && (
                      <span className="text-slate-500 ml-1.5">
                        →{' '}
                        {targets.length > 0
                          ? targets.join(' / ')
                          : 'No branches linked'}
                      </span>
                    )}
                    {n.isEnding && (
                      <span className="text-emerald-700 ml-1.5">· Ending</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            {orderedNodeIds.map((nodeId, orderIdx) => {
              const node = scenario.nodes[nodeId];
              if (!node) return null;
              const isExpanded = Boolean(expandedNodeIds[nodeId]);
              const isStart = nodeId === scenario.startNodeId;
              const isDragTarget = dragOverNodeId === nodeId && draggedNodeId !== nodeId;

              return (
                <div
                  key={nodeId}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggedNodeId && draggedNodeId !== nodeId) {
                      setDragOverNodeId(nodeId);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverNodeId === nodeId) setDragOverNodeId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOnNode(nodeId);
                  }}
                  className={`rounded-xl border transition-colors ${
                    isDragTarget
                      ? 'border-blue-600 ring-2 ring-blue-600/20 bg-blue-50/30'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  {/* Collapsible Scene Header + Drag Handle */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5 select-none">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        draggable
                        onDragStart={(e) => {
                          setDraggedNodeId(nodeId);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedNodeId(null);
                          setDragOverNodeId(null);
                        }}
                        title="Drag to reorder scene"
                        className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700 p-1 -ml-1 shrink-0"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>

                      <button
                        type="button"
                        onClick={() => toggleExpandNode(nodeId)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <span className="font-mono text-xs text-slate-400 shrink-0">
                          {String(orderIdx + 1).padStart(2, '0')}.
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {node.chapterLabel || 'Untitled Scene'}
                        </span>
                        <span className="text-xs text-slate-500 shrink-0">
                          · {isStart ? 'Opening Scene' : node.isEnding ? 'Ending' : 'Scene'}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-xs text-slate-500">
                        {node.dialogue.length} line(s)
                        {!node.isEnding && ` · ${node.choices?.length || 0} decision(s)`}
                      </span>
                      {orderedNodeIds.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteNode(nodeId)}
                          aria-label={`Delete ${node.chapterLabel}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Scene Content */}
                  {isExpanded && (
                    <div className="px-5 pb-6 pt-4 bg-white border-t border-slate-200 rounded-b-xl space-y-6">
                      {/* Scene Title, Points & Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-xs font-semibold text-slate-900 mb-1.5">
                            Scene Title
                          </label>
                          <input
                            type="text"
                            value={node.chapterLabel}
                            onChange={(e) =>
                              updateNode(nodeId, { chapterLabel: e.target.value })
                            }
                            className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                          />
                        </div>

                        {!node.isEnding && (
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-semibold text-slate-900 mb-1.5">
                              Points for Question
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={String(node.pointsOverride ?? scenario.pointsPerCorrect)}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                updateNode(nodeId, {
                                  pointsOverride: cleaned === '' ? 0 : Number(cleaned),
                                });
                              }}
                              className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                            />
                          </div>
                        )}

                        <div
                          className={`${
                            node.isEnding ? 'sm:col-span-7' : 'sm:col-span-4'
                          } flex flex-wrap justify-end gap-2`}
                        >
                          {!node.isEnding && !isStart && (
                            <button
                              type="button"
                              onClick={() =>
                                commitScenario({ ...scenario, startNodeId: nodeId })
                              }
                              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              Set as Start Scene
                            </button>
                          )}
                          {!isStart && (
                            <button
                              type="button"
                              onClick={() => handleToggleNodeEnding(nodeId)}
                              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                            >
                              {node.isEnding ? 'Make Scene' : 'Make Ending'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Choose Background */}
                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                              <ImageIcon className="w-4 h-4 text-slate-500" />
                              Background
                            </h3>
                          </div>

                          <div className="flex items-center gap-2">
                            {node.customBackdropUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateNode(nodeId, { customBackdropUrl: undefined })
                                }
                                className="text-xs text-rose-600 hover:underline"
                              >
                                Clear Upload
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                backdropTargetNodeRef.current = nodeId;
                                backdropInputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Upload Background
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {(Object.keys(BACKDROPS) as BackdropKey[]).map((key) => {
                            const bg = BACKDROPS[key];
                            const selected =
                              !node.customBackdropUrl && node.setting === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  updateNode(nodeId, {
                                    setting: key,
                                    customBackdropUrl: undefined,
                                  })
                                }
                                className={`rounded-lg overflow-hidden border text-left transition-all ${
                                  selected
                                    ? 'border-blue-600 ring-2 ring-blue-600/20'
                                    : 'border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="h-14 w-full bg-slate-900 overflow-hidden">
                                  <img
                                    src={bg.imageUrl}
                                    alt={bg.label}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="px-2 py-1 text-[11px] font-medium text-slate-700 truncate bg-white">
                                  {bg.label}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Choose Characters on Stage (No inline edit character links!) */}
                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                            <Users className="w-4 h-4 text-slate-500" />
                            Characters on Stage
                          </h3>
                          <p className="text-xs text-slate-500">
                            Toggle who appears in this scene.
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(nodeId, {
                                includePlayerOnStage: node.includePlayerOnStage === false,
                              })
                            }
                            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                              node.includePlayerOnStage !== false
                                ? 'bg-slate-900 border-slate-900 text-white font-semibold'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <div className="w-6 h-7 rounded bg-white/10 overflow-hidden flex items-end justify-center shrink-0">
                              <CharacterAvatar
                                appearance={scenarioPlayer}
                                className="w-6 h-7"
                              />
                            </div>
                            <span>Player: {scenarioPlayer.name}</span>
                          </button>

                          {scenario.npcs.map((npc) => {
                            const checked = node.stageNpcIds.includes(npc.id);
                            return (
                              <button
                                key={npc.id}
                                type="button"
                                onClick={() => {
                                  const next = checked
                                    ? node.stageNpcIds.filter((id) => id !== npc.id)
                                    : [...node.stageNpcIds, npc.id].slice(0, 2);
                                  updateNode(nodeId, { stageNpcIds: next });
                                }}
                                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                                  checked
                                    ? 'bg-blue-50 border-blue-600 text-blue-900 font-semibold'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <div className="w-6 h-7 rounded bg-slate-100 overflow-hidden flex items-end justify-center shrink-0">
                                  <CharacterAvatar
                                    appearance={npc.avatar}
                                    className="w-6 h-7"
                                  />
                                </div>
                                <span>{npc.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Conversations */}
                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                              <MessageSquare className="w-4 h-4 text-slate-500" />
                              Conversations
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddDialogueBeat(nodeId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Line
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {node.dialogue.map((beat, idx) => (
                            <div
                              key={idx}
                              className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-mono text-slate-400">
                                    #{idx + 1}
                                  </span>
                                  <select
                                    value={beat.speakerId}
                                    onChange={(e) =>
                                      handleUpdateDialogueBeat(nodeId, idx, {
                                        speakerId: e.target.value,
                                      })
                                    }
                                    className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-md"
                                  >
                                    <option value="narrator">Narrator</option>
                                    <option value="player">
                                      Player ({scenarioPlayer.name})
                                    </option>
                                    {scenario.npcs.map((npc) => (
                                      <option key={npc.id} value={npc.id}>
                                        {npc.name}
                                      </option>
                                    ))}
                                  </select>

                                  {beat.speakerId !== 'narrator' && (
                                    <select
                                      value={beat.expression}
                                      onChange={(e) =>
                                        handleUpdateDialogueBeat(nodeId, idx, {
                                          expression: e.target.value as Expression,
                                        })
                                      }
                                      className="px-2.5 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md"
                                    >
                                      {EXPRESSION_UPLOAD_SLOTS.map((slot) => (
                                        <option key={slot.key} value={slot.key}>
                                          {slot.label}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>

                                {node.dialogue.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDialogueBeat(nodeId, idx)}
                                    aria-label="Remove conversation line"
                                    className="p-1 text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              <textarea
                                rows={2}
                                value={beat.text}
                                onChange={(e) =>
                                  handleUpdateDialogueBeat(nodeId, idx, {
                                    text: e.target.value,
                                  })
                                }
                                aria-label={`Dialogue line ${idx + 1}`}
                                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Decisions OR Ending Details */}
                      {!node.isEnding ? (
                        <div className="pt-4 border-t border-slate-100 space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                                <GitBranch className="w-4 h-4 text-slate-500" />
                                Decisions & Branching
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddChoice(nodeId)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add Decision
                            </button>
                          </div>

                          {!node.choices || node.choices.length === 0 ? (
                            <div className="p-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-center space-y-2">
                              <p className="text-xs text-slate-600">No decisions added yet.</p>
                              <button
                                type="button"
                                onClick={() => handleAddChoice(nodeId)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add Decision
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {node.choices.map((choice, cIdx) => {
                                const styleOptions =
                                  choice.approachLabel &&
                                  !DECISION_STYLE_OPTIONS.includes(choice.approachLabel)
                                    ? [choice.approachLabel, ...DECISION_STYLE_OPTIONS]
                                    : DECISION_STYLE_OPTIONS;

                                return (
                                  <div
                                    key={choice.id}
                                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-slate-800">
                                        Decision {cIdx + 1}
                                      </span>
                                      <div className="flex items-center gap-3">
                                        <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={choice.isCorrect}
                                            onChange={(e) =>
                                              handleUpdateChoice(nodeId, choice.id, {
                                                isCorrect: e.target.checked,
                                              })
                                            }
                                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                                          />
                                          <span
                                            className={
                                              choice.isCorrect
                                                ? 'text-emerald-700 font-semibold'
                                                : 'text-slate-600'
                                            }
                                          >
                                            Correct Answer
                                          </span>
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveChoice(nodeId, choice.id)}
                                          aria-label="Delete decision"
                                          className="p-1 text-slate-400 hover:text-rose-600"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                      <div className="sm:col-span-8">
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                          Spoken Option (Player Speech Bubble)
                                        </label>
                                        <input
                                          type="text"
                                          value={choice.label}
                                          onChange={(e) =>
                                            handleUpdateChoice(nodeId, choice.id, {
                                              label: e.target.value,
                                            })
                                          }
                                          className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                                        />
                                      </div>
                                      <div className="sm:col-span-4">
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                          Response Style
                                        </label>
                                        <select
                                          value={choice.approachLabel}
                                          onChange={(e) =>
                                            handleUpdateChoice(nodeId, choice.id, {
                                              approachLabel: e.target.value,
                                            })
                                          }
                                          className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                                        >
                                          <option value="">Select style</option>
                                          {styleOptions.map((styleOpt) => (
                                            <option key={styleOpt} value={styleOpt}>
                                              {styleOpt}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                        Feedback After Selection
                                      </label>
                                      <input
                                        type="text"
                                        value={choice.feedback}
                                        onChange={(e) =>
                                          handleUpdateChoice(nodeId, choice.id, {
                                            feedback: e.target.value,
                                          })
                                        }
                                        className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                                      />
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                      <div className="flex flex-wrap items-center gap-2 flex-1">
                                        <span className="text-xs font-medium text-slate-600 shrink-0">
                                          Branches to:
                                        </span>
                                        <select
                                          value={
                                            scenario.nodes[choice.nextNodeId] &&
                                            choice.nextNodeId !== nodeId
                                              ? choice.nextNodeId
                                              : ''
                                          }
                                          onChange={(e) =>
                                            handleUpdateChoice(nodeId, choice.id, {
                                              nextNodeId: e.target.value,
                                            })
                                          }
                                          className="min-w-[180px] flex-1 px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-md"
                                        >
                                          <option value="" disabled>
                                            Select target scene
                                          </option>
                                          {sceneTargets.filter((id) => id !== nodeId).length > 0 && (
                                            <optgroup label="Scenes">
                                              {sceneTargets
                                                .filter((id) => id !== nodeId)
                                                .map((id) => (
                                                  <option key={id} value={id}>
                                                    {scenario.nodes[id].chapterLabel}
                                                  </option>
                                                ))}
                                            </optgroup>
                                          )}
                                          {endingTargets.filter((id) => id !== nodeId).length > 0 && (
                                            <optgroup label="Endings">
                                              {endingTargets
                                                .filter((id) => id !== nodeId)
                                                .map((id) => (
                                                  <option key={id} value={id}>
                                                    {scenario.nodes[id].chapterLabel} (Ending)
                                                  </option>
                                                ))}
                                            </optgroup>
                                          )}
                                        </select>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleCreateLinkedSceneForChoice(
                                              nodeId,
                                              choice.id,
                                              false
                                            )
                                          }
                                          className="px-2 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap"
                                        >
                                          + New Scene
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleCreateLinkedSceneForChoice(
                                              nodeId,
                                              choice.id,
                                              true
                                            )
                                          }
                                          className="px-2 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
                                        >
                                          + New Ending
                                        </button>
                                      </div>

                                      {scenario.npcs.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const firstNpc = scenario.npcs[0];
                                            handleUpdateChoice(nodeId, choice.id, {
                                              relationshipImpacts: [
                                                ...choice.relationshipImpacts,
                                                {
                                                  npcId: firstNpc.id,
                                                  delta: choice.isCorrect ? 10 : -10,
                                                  reason: '',
                                                },
                                              ],
                                            });
                                          }}
                                          className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                                        >
                                          + Relationship Impact
                                        </button>
                                      )}
                                    </div>

                                    {choice.relationshipImpacts.length > 0 && (
                                      <div className="space-y-1.5 pt-1">
                                        {choice.relationshipImpacts.map((imp, rIdx) => (
                                          <div
                                            key={rIdx}
                                            className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-md border border-slate-200"
                                          >
                                            <select
                                              value={imp.npcId}
                                              onChange={(e) => {
                                                const next = choice.relationshipImpacts.map(
                                                  (ri, i) =>
                                                    i === rIdx
                                                      ? { ...ri, npcId: e.target.value }
                                                      : ri
                                                );
                                                handleUpdateChoice(nodeId, choice.id, {
                                                  relationshipImpacts: next,
                                                });
                                              }}
                                              className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                                            >
                                              {scenario.npcs.map((n) => (
                                                <option key={n.id} value={n.id}>
                                                  {n.name}
                                                </option>
                                              ))}
                                            </select>

                                            <input
                                              type="number"
                                              value={imp.delta}
                                              onChange={(e) => {
                                                const next = choice.relationshipImpacts.map(
                                                  (ri, i) =>
                                                    i === rIdx
                                                      ? {
                                                          ...ri,
                                                          delta: Number(e.target.value) || 0,
                                                        }
                                                      : ri
                                                );
                                                handleUpdateChoice(nodeId, choice.id, {
                                                  relationshipImpacts: next,
                                                });
                                              }}
                                              className="w-16 px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                                            />

                                            <input
                                              type="text"
                                              value={imp.reason}
                                              onChange={(e) => {
                                                const next = choice.relationshipImpacts.map(
                                                  (ri, i) =>
                                                    i === rIdx
                                                      ? { ...ri, reason: e.target.value }
                                                      : ri
                                                );
                                                handleUpdateChoice(nodeId, choice.id, {
                                                  relationshipImpacts: next,
                                                });
                                              }}
                                              aria-label="Trust change reason"
                                              className="flex-1 min-w-[140px] px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                                            />

                                            <button
                                              type="button"
                                              onClick={() => {
                                                const next = choice.relationshipImpacts.filter(
                                                  (_, i) => i !== rIdx
                                                );
                                                handleUpdateChoice(nodeId, choice.id, {
                                                  relationshipImpacts: next,
                                                });
                                              }}
                                              className="p-1 text-slate-400 hover:text-rose-600"
                                            >
                                              <X className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="pt-4 border-t border-slate-100 space-y-4">
                          <h3 className="text-sm font-semibold text-slate-900">Ending Details</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Ending Title
                              </label>
                              <input
                                type="text"
                                value={node.endingTitle || ''}
                                onChange={(e) =>
                                  updateNode(nodeId, { endingTitle: e.target.value })
                                }
                                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Outcome Tone
                              </label>
                              <select
                                value={node.endingOutcomeType || 'mixed'}
                                onChange={(e) =>
                                  updateNode(nodeId, {
                                    endingOutcomeType: e.target.value as
                                      | 'optimal'
                                      | 'mixed'
                                      | 'strained',
                                  })
                                }
                                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                              >
                                <option value="optimal">Optimal Resolution</option>
                                <option value="mixed">Mixed Resolution</option>
                                <option value="strained">Strained Outcome</option>
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Ending Summary
                            </label>
                            <textarea
                              rows={3}
                              value={node.endingSummary || ''}
                              onChange={(e) =>
                                updateNode(nodeId, { endingSummary: e.target.value })
                              }
                              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: UNIFIED CAST & CHOOSE WHO IS THE PLAYER                        */}
      {/* ===================================================================== */}
      {editorTab === 'characters' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Cast Roster — choose which character is the Player */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Cast ({1 + scenario.npcs.length})
              </h2>
              <button
                type="button"
                onClick={handleAddCharacter}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Character
              </button>
            </div>

            <div className="space-y-2">
              {/* Current Player Card */}
              <div
                onClick={() => setSelectedCastKey('player')}
                className={`p-3 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                  isPlayerSelected
                    ? 'border-blue-600 bg-blue-50/60'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-10 rounded bg-slate-900 overflow-hidden flex items-end justify-center shrink-0">
                    <CharacterAvatar appearance={scenarioPlayer} className="w-9 h-10" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {scenarioPlayer.name || 'Player'}
                    </div>
                    <div className="text-[11px] font-medium text-blue-700 flex items-center gap-1">
                      <UserCheck className="w-3 h-3" />
                      Active Player
                    </div>
                  </div>
                </div>
              </div>

              {/* Co-Characters — click "Set as Player" to assign any character as the Player */}
              {scenario.npcs.map((npc) => {
                const selected = !isPlayerSelected && selectedNpc?.id === npc.id;
                return (
                  <div
                    key={npc.id}
                    onClick={() => setSelectedCastKey(npc.id)}
                    className={`p-3 rounded-lg border space-y-2 cursor-pointer ${
                      selected
                        ? 'border-blue-600 bg-blue-50/50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-10 rounded bg-slate-100 overflow-hidden flex items-end justify-center shrink-0">
                          <CharacterAvatar appearance={npc.avatar} className="w-9 h-10" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {npc.name || 'Character'}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {npc.role || 'Co-Character'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNpc(npc.id);
                        }}
                        aria-label={`Delete ${npc.name}`}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleChooseNpcAsPlayer(npc.id);
                      }}
                      className="w-full py-1 px-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:border-blue-600 hover:text-blue-700 transition-colors"
                    >
                      Choose as Player
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right: Selected Character Details + Per-Style Uploads */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isPlayerSelected
                    ? `Player: ${scenarioPlayer.name}`
                    : selectedNpc?.name || 'Character'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isPlayerSelected
                    ? 'This character is currently controlled by the player.'
                    : 'Co-character on stage. You can assign them as the Player on the left.'}
                </p>
              </div>
              {!isPlayerSelected && selectedNpc && (
                <button
                  type="button"
                  onClick={() => handleChooseNpcAsPlayer(selectedNpc.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Set as Player
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-6 items-start">
              {/* Stage Preview + Expression Toggle */}
              <div className="w-44 shrink-0 space-y-3">
                <div className="h-52 rounded-xl bg-slate-900 overflow-hidden flex items-end justify-center relative">
                  <img
                    src={BACKDROPS.boardroom.imageUrl}
                    alt="Character preview"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-70"
                  />
                  <CharacterAvatar
                    appearance={activeCastAvatar}
                    expression={previewExpression}
                    className="w-36 h-44 relative z-10"
                    alt={
                      isPlayerSelected
                        ? scenarioPlayer.name
                        : selectedNpc?.name || 'Character'
                    }
                  />
                </div>

                <div className="grid grid-cols-2 gap-1">
                  {EXPRESSION_UPLOAD_SLOTS.map((slot) => (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => setPreviewExpression(slot.key)}
                      className={`py-1 px-1.5 text-[11px] font-medium rounded border truncate ${
                        previewExpression === slot.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Name, Role & Info */}
              <div className="flex-1 space-y-4 w-full">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Character Name
                    </label>
                    <input
                      type="text"
                      value={isPlayerSelected ? scenarioPlayer.name : selectedNpc?.name || ''}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ name: e.target.value });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, { name: e.target.value });
                        }
                      }}
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Job Title / Role
                    </label>
                    <input
                      type="text"
                      value={isPlayerSelected ? scenarioPlayer.role : selectedNpc?.role || ''}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ role: e.target.value });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, { role: e.target.value });
                        }
                      }}
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                {!isPlayerSelected && selectedNpc && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Bio / Perspective
                      </label>
                      <input
                        type="text"
                        value={selectedNpc.bio}
                        onChange={(e) =>
                          handleUpdateNpc(selectedNpc.id, { bio: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">
                          Starting Trust Level
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {selectedNpc.initialTrust}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={90}
                        value={selectedNpc.initialTrust}
                        onChange={(e) =>
                          handleUpdateNpc(selectedNpc.id, {
                            initialTrust: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  </>
                )}

                {/* Per-Expression Custom Image Uploads */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      Upload Images by Expression Style
                    </span>
                    {activeCastHasUpload && (
                      <button
                        type="button"
                        onClick={() =>
                          handleClearCastUploads(
                            isPlayerSelected ? 'player' : selectedNpc!.id
                          )
                        }
                        className="text-xs font-medium text-rose-600 hover:underline"
                      >
                        Use Built-in Avatar
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {EXPRESSION_UPLOAD_SLOTS.map((slot) => {
                      const img =
                        activeCastAvatar.expressionImages?.[slot.key] ||
                        (slot.key === 'neutral'
                          ? activeCastAvatar.customImageUrl
                          : undefined);
                      const targetId = isPlayerSelected ? 'player' : selectedNpc!.id;
                      return (
                        <div
                          key={slot.key}
                          className="p-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-9 rounded bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                              {img ? (
                                <img
                                  src={img}
                                  alt={slot.label}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[10px] text-slate-400">—</span>
                              )}
                            </div>
                            <span className="text-xs font-medium text-slate-700 truncate">
                              {slot.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                castExprUploadRef.current = {
                                  target: targetId,
                                  expr: slot.key,
                                };
                                castImageInputRef.current?.click();
                              }}
                              title={`Upload ${slot.label} image`}
                              className="p-1.5 text-slate-600 hover:text-blue-600 rounded hover:bg-blue-50"
                            >
                              <Upload className="w-3.5 h-3.5" />
                            </button>
                            {img && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveCastExpressionImage(targetId, slot.key)
                                }
                                title={`Remove ${slot.label} image`}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Built-in Avatar Controls (when not using custom uploads) */}
            {!activeCastHasUpload && (
              <div className="pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    Skin Tone
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_TONES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => {
                          if (isPlayerSelected) {
                            updateScenarioPlayer({ skinTone: t.value });
                          } else if (selectedNpc) {
                            handleUpdateNpc(selectedNpc.id, {
                              avatar: { ...selectedNpc.avatar, skinTone: t.value },
                            });
                          }
                        }}
                        className={`w-7 h-7 rounded-full border-2 ${
                          activeCastAvatar.skinTone === t.value
                            ? 'border-blue-600 scale-110'
                            : 'border-slate-200'
                        }`}
                        style={{ backgroundColor: t.value }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    Hairstyle & Color
                  </span>
                  <div className="flex gap-2">
                    <select
                      value={activeCastAvatar.hairStyle}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ hairStyle: e.target.value as any });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, {
                            avatar: {
                              ...selectedNpc.avatar,
                              hairStyle: e.target.value as any,
                            },
                          });
                        }
                      }}
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      {HAIR_STYLES.map((h) => (
                        <option key={h.value} value={h.value}>
                          {h.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={activeCastAvatar.hairColor}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ hairColor: e.target.value });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, {
                            avatar: { ...selectedNpc.avatar, hairColor: e.target.value },
                          });
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      {HAIR_COLORS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    Outfit & Color
                  </span>
                  <div className="flex gap-2">
                    <select
                      value={activeCastAvatar.outfitStyle}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ outfitStyle: e.target.value as any });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, {
                            avatar: {
                              ...selectedNpc.avatar,
                              outfitStyle: e.target.value as any,
                            },
                          });
                        }
                      }}
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      {OUTFIT_STYLES.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={activeCastAvatar.outfitColor}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ outfitColor: e.target.value });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, {
                            avatar: { ...selectedNpc.avatar, outfitColor: e.target.value },
                          });
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      {OUTFIT_COLORS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    Eyewear
                  </span>
                  <select
                    value={activeCastAvatar.eyewear}
                    onChange={(e) => {
                      if (isPlayerSelected) {
                        updateScenarioPlayer({ eyewear: e.target.value as any });
                      } else if (selectedNpc) {
                        handleUpdateNpc(selectedNpc.id, {
                          avatar: { ...selectedNpc.avatar, eyewear: e.target.value as any },
                        });
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                  >
                    {EYEWEAR_STYLES.map((ew) => (
                      <option key={ew.value} value={ew.value}>
                        {ew.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: VISUAL CERTIFICATE DESIGNER                                    */}
      {/* ===================================================================== */}
      {editorTab === 'certificate' && (
        <CertificateDesigner
          config={scenario.certificate}
          topic={scenario.topic}
          onChange={(certificate) => commitScenario({ ...scenario, certificate })}
        />
      )}
    </div>
  );
};
