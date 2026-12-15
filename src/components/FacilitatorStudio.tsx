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
  ChevronUp,
  QrCode,
  UserCheck,
  Award,
  Flag,
  Maximize2,
  RotateCcw,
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
  StageCharacterTransform,
} from '../types/scenario';
import { getCharacterStageTransform } from '../types/scenario';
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
import { safeFetchJson } from '../utils/api';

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

function makeBeatId(): string {
  return `beat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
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
        backdropFit: 'cover',
        backdropScale: 100,
        backdropPosX: 50,
        backdropPosY: 50,
        stageNpcIds: [npcId],
        includePlayerOnStage: true,
        dialogue: [
          {
            id: makeBeatId(),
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
        backdropFit: 'cover',
        backdropScale: 100,
        backdropPosX: 50,
        backdropPosY: 50,
        stageNpcIds: [npcId],
        includePlayerOnStage: true,
        dialogue: [
          {
            id: makeBeatId(),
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

  // Drag & Drop ordering state for scenes
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [dragOverNodeId, setDragOverNodeId] = useState<string | null>(null);

  // Drag & Drop ordering state for conversation lines
  const [draggedBeat, setDraggedBeat] = useState<{ nodeId: string; index: number } | null>(null);
  const [dragOverBeat, setDragOverBeat] = useState<{ nodeId: string; index: number } | null>(null);

  // Selected character & live drag preview for scene stage positioning
  const [selectedStageCharByNode, setSelectedStageCharByNode] = useState<Record<string, string>>({});
  const [dragStageChar, setDragStageChar] = useState<{
    nodeId: string;
    charKey: string;
    x: number;
    y: number;
  } | null>(null);
  const stageDragRef = useRef<{
    nodeId: string;
    charKey: string;
    rectWidth: number;
    rectHeight: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    scale: number;
    currentX: number;
    currentY: number;
  } | null>(null);
  const stagePreviewRefs = useRef<Record<string, HTMLDivElement | null>>({});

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

  const commitStageCharRef = useRef<
    (nodeId: string, charKey: string, transform: StageCharacterTransform) => void
  >(() => {});

  commitStageCharRef.current = (
    nodeId: string,
    charKey: string,
    transform: StageCharacterTransform
  ) => {
    if (!scenario || !scenario.nodes[nodeId]) return;
    const node = scenario.nodes[nodeId];
    commitScenario({
      ...scenario,
      nodes: {
        ...scenario.nodes,
        [nodeId]: {
          ...node,
          characterTransforms: {
            ...(node.characterTransforms || {}),
            [charKey]: transform,
          },
        },
      },
    });
  };

  useEffect(() => {
    if (!dragStageChar) return;
    const handlePointerMove = (ev: PointerEvent) => {
      const drag = stageDragRef.current;
      if (!drag) return;
      const dxPct = ((ev.clientX - drag.startClientX) / Math.max(1, drag.rectWidth)) * 100;
      const dyPct = ((drag.startClientY - ev.clientY) / Math.max(1, drag.rectHeight)) * 100;
      const nextX = Math.max(5, Math.min(95, Math.round(drag.startX + dxPct)));
      const nextY = Math.max(-15, Math.min(75, Math.round(drag.startY + dyPct)));
      drag.currentX = nextX;
      drag.currentY = nextY;
      setDragStageChar({
        nodeId: drag.nodeId,
        charKey: drag.charKey,
        x: nextX,
        y: nextY,
      });
    };

    const handlePointerUp = () => {
      const drag = stageDragRef.current;
      if (drag) {
        commitStageCharRef.current(drag.nodeId, drag.charKey, {
          x: drag.currentX,
          y: drag.currentY,
          scale: drag.scale,
        });
      }
      stageDragRef.current = null;
      setDragStageChar(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [Boolean(dragStageChar)]);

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
      const result = await safeFetchJson<{ scenario: Scenario }>('/api/scenarios/generate', {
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
      if (!result.ok || !result.data?.scenario) {
        throw new Error(
          result.isHtmlFallback
            ? 'AI Draft requires the active app server (unavailable on static hosting).'
            : result.error || 'Failed to draft scenario with AI.'
        );
      }
      const drafted: Scenario = {
        ...result.data.scenario,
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
          backdropFit: 'cover',
          backdropScale: 100,
          backdropPosX: 50,
          backdropPosY: 50,
          stageNpcIds: scenario.npcs[0] ? [scenario.npcs[0].id] : [],
          includePlayerOnStage: true,
          dialogue: [{ id: makeBeatId(), speakerId: 'narrator', expression: 'neutral', text: '' }],
          isEnding: true,
          endingTitle: '',
          endingOutcomeType: 'mixed',
          endingSummary: '',
        }
      : {
          id: newId,
          chapterLabel: `Scene ${count}`,
          setting: 'open_office',
          backdropFit: 'cover',
          backdropScale: 100,
          backdropPosX: 50,
          backdropPosY: 50,
          stageNpcIds: scenario.npcs[0] ? [scenario.npcs[0].id] : [],
          includePlayerOnStage: true,
          dialogue: [
            {
              id: makeBeatId(),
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

  // Drag & Drop Reorder for Scenes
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

  // --- Conversation Lines (including Drag-and-Drop Reorder) ---
  const handleAddDialogueBeat = (nodeId: string) => {
    if (!scenario) return;
    const node = scenario.nodes[nodeId];
    if (!node) return;
    const defaultSpeaker = node.stageNpcIds[0] || scenario.npcs[0]?.id || 'narrator';
    updateNode(nodeId, {
      dialogue: [
        ...node.dialogue,
        { id: makeBeatId(), speakerId: defaultSpeaker, expression: 'neutral', text: '' },
      ],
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

  const handleReorderDialogueBeat = (nodeId: string, fromIdx: number, toIdx: number) => {
    if (!scenario || fromIdx === toIdx) return;
    const node = scenario.nodes[nodeId];
    if (!node || fromIdx < 0 || toIdx < 0 || fromIdx >= node.dialogue.length || toIdx >= node.dialogue.length) {
      return;
    }
    const nextDialogue = [...node.dialogue];
    const [moved] = nextDialogue.splice(fromIdx, 1);
    nextDialogue.splice(toIdx, 0, moved);
    updateNode(nodeId, { dialogue: nextDialogue });
  };

  const handleDropOnBeat = (nodeId: string, targetIdx: number) => {
    if (!draggedBeat || draggedBeat.nodeId !== nodeId || draggedBeat.index === targetIdx) {
      setDraggedBeat(null);
      setDragOverBeat(null);
      return;
    }
    handleReorderDialogueBeat(nodeId, draggedBeat.index, targetIdx);
    setDraggedBeat(null);
    setDragOverBeat(null);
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
      characterReactions: {},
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
          backdropFit: 'cover',
          backdropScale: 100,
          backdropPosX: 50,
          backdropPosY: 50,
          stageNpcIds: [...sourceNode.stageNpcIds],
          includePlayerOnStage: true,
          dialogue: [{ id: makeBeatId(), speakerId: 'narrator', expression: 'neutral', text: '' }],
          isEnding: true,
          endingTitle: '',
          endingOutcomeType: 'mixed',
          endingSummary: '',
        }
      : {
          id: newId,
          chapterLabel: `Scene ${count}`,
          setting: sourceNode.setting,
          backdropFit: sourceNode.backdropFit || 'cover',
          backdropScale: sourceNode.backdropScale ?? 100,
          backdropPosX: sourceNode.backdropPosX ?? 50,
          backdropPosY: sourceNode.backdropPosY ?? 50,
          stageNpcIds: [...sourceNode.stageNpcIds],
          includePlayerOnStage: true,
          dialogue: [
            {
              id: makeBeatId(),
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
        choices: node.choices?.map((c) => {
          if (!c.characterReactions) return c;
          const nextReactions = { ...c.characterReactions };
          delete nextReactions[npcId];
          return { ...c, characterReactions: nextReactions };
        }),
      };
    });
    commitScenario({ ...scenario, npcs: nextNpcs, nodes: nextNodes });
    if (selectedCastKey === npcId) {
      setSelectedCastKey('player');
    }
  };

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
        choices: node.choices?.map((c) => {
          if (!c.characterReactions) return c;
          const nextReactions: Record<string, Expression> = {};
          Object.entries(c.characterReactions).forEach(([cid, expr]) => {
            if (cid === npcId) nextReactions.player = expr;
            else if (cid === 'player') nextReactions[demotedNpcId] = expr;
            else nextReactions[cid] = expr;
          });
          return { ...c, characterReactions: nextReactions };
        }),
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
        <div className="mb-8 pb-5 border-b border-[#F2D5C7]">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 font-display">
            Create a Scenario
          </h1>
        </div>

        <form
          onSubmit={handleCreateStory}
          noValidate
          className="bg-white border-2 border-[#F2D5C7] rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm"
        >
          {/* Single Topic Input + User-Managed Saved Topics */}
          <div>
            <label
              htmlFor="pd-topic"
              className="block text-sm font-bold text-slate-900 mb-2"
            >
              Scenario Topic
            </label>
            <input
              id="pd-topic"
              type="text"
              dir="auto"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-4 py-3 text-sm font-semibold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-xl focus:outline-none focus:bg-white focus:border-[#E99F7F]"
            />

            {savedTopics.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <div className="text-xs font-bold text-slate-500">Previous Topics</div>
                <div className="flex flex-wrap gap-2">
                  {savedTopics.map((item) => {
                    const selected = topic === item;
                    return (
                      <div
                        key={item}
                        className={`inline-flex items-center rounded-xl border-2 text-xs font-bold transition-colors ${
                          selected
                            ? 'bg-[#FFF3ED] text-[#B8542C] border-[#E99F7F]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-[#FFF9F6]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setTopic(item)}
                          className="px-3 py-1.5 text-left"
                        >
                          {item}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTopic(item)}
                          aria-label={`Delete saved topic ${item}`}
                          className="pr-2.5 pl-1 py-1.5 text-slate-400 hover:text-rose-600 transition-colors"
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
          <div className="pt-4 border-t border-[#F2D5C7] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Decision Timing</span>
              <span className="text-xs font-bold text-[#B8542C]">
                {timed ? `${secondsPerDecision}s countdown` : 'Self-paced'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#FFF9F6] rounded-2xl border border-[#F2D5C7]">
              <button
                type="button"
                onClick={() => setTimed(false)}
                className={`py-2.5 px-3 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                  !timed
                    ? 'bg-[#E99F7F] text-[#23140E] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Untimed
              </button>
              <button
                type="button"
                onClick={() => setTimed(true)}
                className={`py-2.5 px-3 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                  timed
                    ? 'bg-[#E99F7F] text-[#23140E] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Timed Challenge
              </button>
            </div>

            {timed && (
              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                  <span className="font-semibold">Seconds per decision</span>
                  <span className="font-mono font-bold text-[#B8542C] tabular-nums">
                    {secondsPerDecision}s
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[15, 20, 25, 30, 45].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSecondsPerDecision(sec)}
                      className={`py-2 text-xs font-mono font-bold rounded-xl border-2 transition-colors ${
                        secondsPerDecision === sec
                          ? 'bg-[#E99F7F] text-[#23140E] border-[#C46F4D]'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-[#E99F7F]'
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
          <div className="pt-4 border-t border-[#F2D5C7] space-y-2">
            <label
              htmlFor="pd-points"
              className="block text-sm font-bold text-slate-900"
            >
              Points per Question
            </label>
            <input
              id="pd-points"
              type="text"
              inputMode="numeric"
              value={pointsInput}
              onChange={(e) => setPointsInput(e.target.value.replace(/[^0-9]/g, ''))}
              className="w-40 px-4 py-2.5 text-sm font-mono font-bold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-xl focus:outline-none focus:bg-white focus:border-[#E99F7F]"
            />
          </div>

          {setupError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{setupError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] border-b-4 border-[#C46F4D] rounded-2xl transition-all active:border-b-0 active:translate-y-0.5 shadow-sm"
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

      {/* Unified Scenario Settings Header */}
      <div className="bg-white border-2 border-[#F2D5C7] rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1">
            <label className="block text-xs font-extrabold uppercase tracking-wide text-[#B8542C] mb-1">
              Scenario Topic
            </label>
            <input
              type="text"
              dir="auto"
              value={scenario.topic}
              onChange={(e) => commitScenario({ ...scenario, topic: e.target.value })}
              className="w-full px-4 py-2.5 text-base font-bold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-xl focus:outline-none focus:bg-white focus:border-[#E99F7F]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onHostQrSession(scenario)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold text-[#B8542C] bg-[#FFF3ED] border-2 border-[#E99F7F]/60 rounded-xl hover:bg-[#FFE6D9] transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              Share Live QR
            </button>
            <button
              type="button"
              onClick={() => onPlayScenario(scenario)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] border-b-4 border-[#C46F4D] rounded-xl transition-all active:border-b-0 active:translate-y-0.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-[#23140E]" />
              Play Fullscreen
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#F2D5C7]">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#B8542C]" />
              <button
                type="button"
                onClick={() => commitScenario({ ...scenario, timed: !scenario.timed })}
                className="px-3 py-1.5 text-xs font-bold rounded-xl border-2 border-[#E99F7F]/60 bg-[#FFF3ED] hover:bg-[#FFE6D9] text-[#B8542C]"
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
                  className="px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 bg-white border-2 border-slate-200 rounded-xl"
                >
                  {[10, 15, 20, 25, 30, 45, 60].map((s) => (
                    <option key={s} value={s}>
                      {s}s
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="h-4 w-px bg-[#F2D5C7]" />

            <div className="flex items-center gap-2">
              <label
                htmlFor="edit-default-points"
                className="text-xs font-bold text-slate-700"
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
                className="w-24 px-3 py-1.5 text-xs font-mono font-bold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-xl focus:outline-none focus:border-[#E99F7F]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={aiContext}
              onChange={(e) => setAiContext(e.target.value)}
              aria-label="Context for AI draft"
              className="hidden sm:block w-48 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-xl focus:outline-none focus:bg-white focus:border-[#E99F7F]"
            />
            <button
              type="button"
              disabled={isDraftingAi}
              onClick={handleDraftWithAi}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#B8542C] bg-[#FFF3ED] hover:bg-[#FFE6D9] rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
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
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}
      </div>

      {/* Builder Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#FFF3ED] rounded-2xl w-fit border border-[#F2D5C7]">
        <button
          type="button"
          onClick={() => setEditorTab('scenes')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
            editorTab === 'scenes'
              ? 'bg-[#E99F7F] text-[#23140E] shadow-sm'
              : 'text-slate-700 hover:text-[#B8542C]'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          Story Scenes ({orderedNodeIds.length})
        </button>
        <button
          type="button"
          onClick={() => setEditorTab('characters')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
            editorTab === 'characters'
              ? 'bg-[#E99F7F] text-[#23140E] shadow-sm'
              : 'text-slate-700 hover:text-[#B8542C]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Characters ({1 + scenario.npcs.length})
        </button>
        <button
          type="button"
          onClick={() => setEditorTab('certificate')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
            editorTab === 'certificate'
              ? 'bg-[#E99F7F] text-[#23140E] shadow-sm'
              : 'text-slate-700 hover:text-[#B8542C]'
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
        <div className="bg-white border-2 border-[#F2D5C7] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F2D5C7]">
            <h2 className="text-lg font-bold text-slate-900 font-display">Story Scenes</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddScene(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] border-b-2 border-[#C46F4D] rounded-xl"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Scene
              </button>
              <button
                type="button"
                onClick={() => handleAddScene(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#B8542C] bg-[#FFF3ED] border border-[#E99F7F]/60 rounded-xl hover:bg-[#FFE6D9]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Ending
              </button>
            </div>
          </div>

          {/* Live Branching Overview Map */}
          <div className="p-4 rounded-2xl bg-[#FFF9F6] border border-[#F2D5C7] space-y-2">
            <div className="text-xs font-extrabold text-[#B8542C] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5" />
              Branching Flow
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
                    className="text-left px-3 py-1.5 rounded-xl bg-white border border-[#F2D5C7] hover:border-[#E99F7F] text-xs transition-colors shadow-xs"
                  >
                    <span className="font-bold text-slate-900">
                      {id === scenario.startNodeId ? 'Start: ' : ''}
                      {n.chapterLabel || 'Scene'}
                    </span>
                    {!n.isEnding && (
                      <span className="text-slate-500 ml-1.5">
                        →{' '}
                        {targets.length > 0
                          ? targets.join(' / ')
                          : 'Unlinked'}
                      </span>
                    )}
                    {n.isEnding && (
                      <span className="text-[#26890C] font-bold ml-1.5">· Ending</span>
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

              const nodeBackdrop = BACKDROPS[node.setting] || BACKDROPS.boardroom;
              const previewBgUrl = node.customBackdropUrl || nodeBackdrop.imageUrl;
              const bgFit = node.backdropFit === 'contain' ? 'contain' : 'cover';
              const bgScale = node.backdropScale ?? 100;
              const bgPosX = node.backdropPosX ?? 50;
              const bgPosY = node.backdropPosY ?? 50;

              return (
                <div
                  key={nodeId}
                  onDragOver={(e) => {
                    if (!draggedNodeId) return;
                    e.preventDefault();
                    if (draggedNodeId !== nodeId) {
                      setDragOverNodeId(nodeId);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverNodeId === nodeId) setDragOverNodeId(null);
                  }}
                  onDrop={(e) => {
                    if (!draggedNodeId) return;
                    e.preventDefault();
                    handleDropOnNode(nodeId);
                  }}
                  className={`rounded-2xl border-2 transition-colors ${
                    isDragTarget
                      ? 'border-[#E99F7F] ring-2 ring-[#E99F7F]/30 bg-[#FFF3ED]'
                      : 'border-[#F2D5C7] bg-[#FFF9F6]'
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
                        className="cursor-grab active:cursor-grabbing text-[#E99F7F] hover:text-[#B8542C] p-1 -ml-1 shrink-0"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>

                      <button
                        type="button"
                        onClick={() => toggleExpandNode(nodeId)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-[#B8542C] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <span className="font-mono text-xs font-bold text-[#B8542C] shrink-0">
                          {String(orderIdx + 1).padStart(2, '0')}.
                        </span>
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {node.chapterLabel || 'Untitled Scene'}
                        </span>
                        <span className="text-xs font-semibold text-slate-500 shrink-0">
                          · {isStart ? 'Opening Scene' : node.isEnding ? 'Ending' : 'Scene'}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-xs font-semibold text-slate-500">
                        {node.dialogue.length} line(s)
                        {!node.isEnding && ` · ${node.choices?.length || 0} decision(s)`}
                      </span>
                      {orderedNodeIds.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteNode(nodeId)}
                          aria-label={`Delete ${node.chapterLabel}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Scene Content */}
                  {isExpanded && (
                    <div className="px-5 pb-6 pt-4 bg-white border-t-2 border-[#F2D5C7] rounded-b-2xl space-y-6">
                      {/* Scene Title, Points & Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-xs font-bold text-slate-900 mb-1.5">
                            Scene Title
                          </label>
                          <input
                            type="text"
                            dir="auto"
                            value={node.chapterLabel}
                            onChange={(e) =>
                              updateNode(nodeId, { chapterLabel: e.target.value })
                            }
                            className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-xl focus:outline-none focus:bg-white focus:border-[#E99F7F]"
                          />
                        </div>

                        {!node.isEnding && (
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-bold text-slate-900 mb-1.5">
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
                              className="w-full px-3 py-2 text-sm font-mono font-bold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-xl focus:outline-none focus:bg-white focus:border-[#E99F7F]"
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
                              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-[#B8542C] bg-[#FFF3ED] hover:bg-[#FFE6D9] rounded-xl whitespace-nowrap"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              Set as Start Scene
                            </button>
                          )}
                          {!isStart && (
                            <button
                              type="button"
                              onClick={() => handleToggleNodeEnding(nodeId)}
                              className="px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
                            >
                              {node.isEnding ? 'Make Scene' : 'Make Ending'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Choose & Resize Background */}
                      <div className="pt-4 border-t border-[#F2D5C7] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <ImageIcon className="w-4 h-4 text-[#B8542C]" />
                            Background & Size
                          </h3>

                          <div className="flex items-center gap-2">
                            {node.customBackdropUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateNode(nodeId, { customBackdropUrl: undefined })
                                }
                                className="text-xs font-bold text-rose-600 hover:underline"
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border-2 border-slate-200 rounded-xl hover:bg-[#FFF3ED] hover:border-[#E99F7F]"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Upload Background
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {(Object.keys(BACKDROPS) as BackdropKey[]).map((key) => {
                            const bg = BACKDROPS[key];
                            const selected = !node.customBackdropUrl && node.setting === key;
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
                                className={`rounded-xl overflow-hidden border-2 text-left transition-all ${
                                  selected
                                    ? 'border-[#E99F7F] ring-2 ring-[#E99F7F]/30'
                                    : 'border-slate-200 hover:border-[#E99F7F]/60'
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
                                <div className="px-2 py-1 text-[11px] font-bold text-slate-700 truncate bg-white">
                                  {bg.label}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Background Resize / Fit Controls + Live Stage Preview */}
                        <div className="p-4 rounded-2xl bg-[#FFF9F6] border border-[#F2D5C7] grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                          <div className="md:col-span-5">
                            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border-2 border-[#F2D5C7]">
                              <img
                                src={previewBgUrl}
                                alt="Background size preview"
                                referrerPolicy="no-referrer"
                                style={{
                                  objectFit: bgFit,
                                  objectPosition: `${bgPosX}% ${bgPosY}%`,
                                  transform: `scale(${bgScale / 100})`,
                                  transformOrigin: `${bgPosX}% ${bgPosY}%`,
                                }}
                                className="w-full h-full transition-all"
                              />
                            </div>
                          </div>

                          <div className="md:col-span-7 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <Maximize2 className="w-3.5 h-3.5 text-[#B8542C]" />
                                Background Sizing & Position
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateNode(nodeId, {
                                    backdropFit: 'cover',
                                    backdropScale: 100,
                                    backdropPosX: 50,
                                    backdropPosY: 50,
                                  })
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B8542C] hover:underline"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Reset Size
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-xl border border-[#F2D5C7]">
                              <button
                                type="button"
                                onClick={() => updateNode(nodeId, { backdropFit: 'cover' })}
                                className={`py-1.5 text-xs font-bold rounded-lg transition-colors ${
                                  bgFit === 'cover'
                                    ? 'bg-[#E99F7F] text-[#23140E]'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Fill Screen (Cover)
                              </button>
                              <button
                                type="button"
                                onClick={() => updateNode(nodeId, { backdropFit: 'contain' })}
                                className={`py-1.5 text-xs font-bold rounded-lg transition-colors ${
                                  bgFit === 'contain'
                                    ? 'bg-[#E99F7F] text-[#23140E]'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Fit Whole (Contain)
                              </button>
                            </div>

                            <div>
                              <div className="flex justify-between text-[11px] font-bold text-slate-700 mb-1">
                                <span>Size / Zoom</span>
                                <span className="font-mono text-[#B8542C]">{bgScale}%</span>
                              </div>
                              <input
                                type="range"
                                min={50}
                                max={200}
                                step={5}
                                value={bgScale}
                                onChange={(e) =>
                                  updateNode(nodeId, { backdropScale: Number(e.target.value) })
                                }
                                className="w-full accent-[#B8542C]"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                                  <span>Horizontal</span>
                                  <span className="font-mono">{bgPosX}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={bgPosX}
                                  onChange={(e) =>
                                    updateNode(nodeId, { backdropPosX: Number(e.target.value) })
                                  }
                                  className="w-full accent-[#B8542C]"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                                  <span>Vertical</span>
                                  <span className="font-mono">{bgPosY}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={bgPosY}
                                  onChange={(e) =>
                                    updateNode(nodeId, { backdropPosY: Number(e.target.value) })
                                  }
                                  className="w-full accent-[#B8542C]"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Choose Characters on Stage */}
                      <div className="pt-4 border-t border-[#F2D5C7] space-y-3">
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#B8542C]" />
                          Characters on Stage
                        </h3>

                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(nodeId, {
                                includePlayerOnStage: node.includePlayerOnStage === false,
                              })
                            }
                            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border-2 text-xs transition-colors ${
                              node.includePlayerOnStage !== false
                                ? 'bg-[#E99F7F] border-[#C46F4D] text-[#23140E] font-bold'
                                : 'bg-white border-slate-200 text-slate-600 font-semibold'
                            }`}
                          >
                            <div className="w-6 h-7 rounded bg-white/30 overflow-hidden flex items-end justify-center shrink-0">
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
                                className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border-2 text-xs transition-colors ${
                                  checked
                                    ? 'bg-[#FFF3ED] border-[#E99F7F] text-[#B8542C] font-bold'
                                    : 'bg-white border-slate-200 text-slate-700 font-semibold hover:bg-[#FFF9F6]'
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

                        {/* Interactive Drag & Resize Stage Characters Preview */}
                        {(() => {
                          const stageItems: {
                            key: string;
                            label: string;
                            appearance: PlayerProfile | ScenarioNPC['avatar'];
                            flip: boolean;
                          }[] = [];

                          if (node.includePlayerOnStage !== false) {
                            stageItems.push({
                              key: 'player',
                              label: scenarioPlayer.name || 'Player',
                              appearance: scenarioPlayer,
                              flip: false,
                            });
                          }
                          node.stageNpcIds.forEach((npcId) => {
                            const npc = scenario.npcs.find((n) => n.id === npcId);
                            if (npc) {
                              stageItems.push({
                                key: npc.id,
                                label: npc.name,
                                appearance: npc.avatar,
                                flip:
                                  !npc.avatar.customImageUrl &&
                                  !npc.avatar.expressionImages?.neutral,
                              });
                            }
                          });

                          if (stageItems.length === 0) return null;

                          const activeCharKey =
                            selectedStageCharByNode[nodeId] &&
                            stageItems.some((c) => c.key === selectedStageCharByNode[nodeId])
                              ? selectedStageCharByNode[nodeId]
                              : stageItems[0].key;

                          const activeItem =
                            stageItems.find((c) => c.key === activeCharKey) || stageItems[0];

                          const getTransformFor = (charKey: string): StageCharacterTransform => {
                            const base = getCharacterStageTransform(node, charKey);
                            if (
                              dragStageChar &&
                              dragStageChar.nodeId === nodeId &&
                              dragStageChar.charKey === charKey
                            ) {
                              return { ...base, x: dragStageChar.x, y: dragStageChar.y };
                            }
                            return base;
                          };

                          const activeTransform = getTransformFor(activeItem.key);

                          const updateStageTransform = (
                            charKey: string,
                            patch: Partial<StageCharacterTransform>
                          ) => {
                            const base = getCharacterStageTransform(node, charKey);
                            updateNode(nodeId, {
                              characterTransforms: {
                                ...(node.characterTransforms || {}),
                                [charKey]: { ...base, ...patch },
                              },
                            });
                          };

                          const resetStageTransform = (charKey: string) => {
                            const nextTransforms = { ...(node.characterTransforms || {}) };
                            delete nextTransforms[charKey];
                            updateNode(nodeId, { characterTransforms: nextTransforms });
                          };

                          return (
                            <div className="p-4 rounded-2xl bg-[#FFF9F6] border border-[#F2D5C7] grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                              {/* Interactive Stage Canvas */}
                              <div className="md:col-span-6">
                                <div
                                  ref={(el) => {
                                    stagePreviewRefs.current[nodeId] = el;
                                  }}
                                  className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border-2 border-[#F2D5C7] select-none"
                                >
                                  <img
                                    src={previewBgUrl}
                                    alt="Scene stage preview"
                                    referrerPolicy="no-referrer"
                                    style={{
                                      objectFit: bgFit,
                                      objectPosition: `${bgPosX}% ${bgPosY}%`,
                                      transform: `scale(${bgScale / 100})`,
                                      transformOrigin: `${bgPosX}% ${bgPosY}%`,
                                    }}
                                    className="w-full h-full pointer-events-none"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent pointer-events-none" />

                                  {stageItems.map((item) => {
                                    const t = getTransformFor(item.key);
                                    const isSelected = item.key === activeItem.key;
                                    return (
                                      <div
                                        key={item.key}
                                        role="button"
                                        tabIndex={0}
                                        aria-label={`Move ${item.label}`}
                                        onPointerDown={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          const box = stagePreviewRefs.current[nodeId];
                                          if (!box) return;
                                          const rect = box.getBoundingClientRect();
                                          const currentT = getCharacterStageTransform(node, item.key);
                                          setSelectedStageCharByNode((prev) => ({
                                            ...prev,
                                            [nodeId]: item.key,
                                          }));
                                          stageDragRef.current = {
                                            nodeId,
                                            charKey: item.key,
                                            rectWidth: rect.width,
                                            rectHeight: rect.height,
                                            startClientX: e.clientX,
                                            startClientY: e.clientY,
                                            startX: currentT.x,
                                            startY: currentT.y,
                                            scale: currentT.scale,
                                            currentX: currentT.x,
                                            currentY: currentT.y,
                                          };
                                          setDragStageChar({
                                            nodeId,
                                            charKey: item.key,
                                            x: currentT.x,
                                            y: currentT.y,
                                          });
                                        }}
                                        style={{
                                          left: `${t.x}%`,
                                          bottom: `${t.y}%`,
                                          height: `${(42 * t.scale) / 100}%`,
                                          aspectRatio: '220 / 270',
                                          transform: 'translateX(-50%)',
                                          zIndex: isSelected ? 20 : 10,
                                        }}
                                        className={`absolute cursor-grab active:cursor-grabbing touch-none rounded-lg transition-shadow ${
                                          isSelected
                                            ? 'ring-2 ring-[#E99F7F] bg-[#E99F7F]/10'
                                            : 'hover:ring-2 hover:ring-white/60'
                                        }`}
                                      >
                                        <CharacterAvatar
                                          appearance={item.appearance}
                                          flipHorizontal={item.flip}
                                          className="w-full h-full pointer-events-none"
                                          alt={item.label}
                                        />
                                        <span
                                          className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded text-[9px] font-bold whitespace-nowrap pointer-events-none ${
                                            isSelected
                                              ? 'bg-[#E99F7F] text-[#23140E]'
                                              : 'bg-slate-950/75 text-white'
                                          }`}
                                        >
                                          {item.label}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Selected Character Size & Position Controls */}
                              <div className="md:col-span-6 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap gap-1.5">
                                    {stageItems.map((item) => (
                                      <button
                                        key={item.key}
                                        type="button"
                                        onClick={() =>
                                          setSelectedStageCharByNode((prev) => ({
                                            ...prev,
                                            [nodeId]: item.key,
                                          }))
                                        }
                                        className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors ${
                                          item.key === activeItem.key
                                            ? 'bg-[#E99F7F] text-[#23140E]'
                                            : 'bg-white text-slate-600 border border-[#F2D5C7] hover:text-[#B8542C]'
                                        }`}
                                      >
                                        {item.label}
                                      </button>
                                    ))}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => resetStageTransform(activeItem.key)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B8542C] hover:underline shrink-0"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Reset
                                  </button>
                                </div>

                                <div>
                                  <div className="flex justify-between text-[11px] font-bold text-slate-700 mb-1">
                                    <span>Size</span>
                                    <span className="font-mono text-[#B8542C]">
                                      {activeTransform.scale}%
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={40}
                                    max={200}
                                    step={5}
                                    value={activeTransform.scale}
                                    onChange={(e) =>
                                      updateStageTransform(activeItem.key, {
                                        scale: Number(e.target.value),
                                      })
                                    }
                                    className="w-full accent-[#B8542C]"
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                                      <span>Horizontal</span>
                                      <span className="font-mono">
                                        {Math.round(activeTransform.x)}%
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={5}
                                      max={95}
                                      value={activeTransform.x}
                                      onChange={(e) =>
                                        updateStageTransform(activeItem.key, {
                                          x: Number(e.target.value),
                                        })
                                      }
                                      className="w-full accent-[#B8542C]"
                                    />
                                  </div>
                                  <div>
                                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                                      <span>Vertical</span>
                                      <span className="font-mono">
                                        {Math.round(activeTransform.y)}%
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={-15}
                                      max={75}
                                      value={activeTransform.y}
                                      onChange={(e) =>
                                        updateStageTransform(activeItem.key, {
                                          y: Number(e.target.value),
                                        })
                                      }
                                      className="w-full accent-[#B8542C]"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Conversations (with Draggable Lines) */}
                      <div className="pt-4 border-t border-[#F2D5C7] space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <MessageSquare className="w-4 h-4 text-[#B8542C]" />
                            Conversations
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleAddDialogueBeat(nodeId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#B8542C] bg-[#FFF3ED] border-2 border-[#E99F7F]/60 rounded-xl hover:bg-[#FFE6D9]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Line
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {node.dialogue.map((beat, idx) => {
                            const isBeatDragTarget =
                              dragOverBeat?.nodeId === nodeId &&
                              dragOverBeat.index === idx &&
                              draggedBeat?.index !== idx;

                            return (
                              <div
                                key={beat.id || idx}
                                onDragOver={(e) => {
                                  if (!draggedBeat || draggedBeat.nodeId !== nodeId) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setDragOverBeat({ nodeId, index: idx });
                                }}
                                onDragLeave={() => {
                                  if (
                                    dragOverBeat?.nodeId === nodeId &&
                                    dragOverBeat.index === idx
                                  ) {
                                    setDragOverBeat(null);
                                  }
                                }}
                                onDrop={(e) => {
                                  if (!draggedBeat || draggedBeat.nodeId !== nodeId) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleDropOnBeat(nodeId, idx);
                                }}
                                className={`p-3 rounded-xl border-2 space-y-2 transition-colors ${
                                  isBeatDragTarget
                                    ? 'border-[#E99F7F] ring-2 ring-[#E99F7F]/30 bg-[#FFF3ED]'
                                    : 'border-[#F2D5C7] bg-[#FFF9F6]'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      draggable
                                      onDragStart={(e) => {
                                        e.stopPropagation();
                                        setDraggedBeat({ nodeId, index: idx });
                                        e.dataTransfer.effectAllowed = 'move';
                                      }}
                                      onDragEnd={() => {
                                        setDraggedBeat(null);
                                        setDragOverBeat(null);
                                      }}
                                      title="Drag line to reorder"
                                      className="cursor-grab active:cursor-grabbing text-[#E99F7F] hover:text-[#B8542C] p-1 -ml-1 shrink-0"
                                    >
                                      <GripVertical className="w-4 h-4" />
                                    </span>

                                    <span className="text-xs font-mono font-bold text-[#B8542C]">
                                      #{idx + 1}
                                    </span>
                                    <select
                                      value={beat.speakerId}
                                      onChange={(e) =>
                                        handleUpdateDialogueBeat(nodeId, idx, {
                                          speakerId: e.target.value,
                                        })
                                      }
                                      className="px-2.5 py-1.5 text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded-lg"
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
                                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg"
                                      >
                                        {EXPRESSION_UPLOAD_SLOTS.map((slot) => (
                                          <option key={slot.key} value={slot.key}>
                                            {slot.label}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1">
                                    {node.dialogue.length > 1 && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={idx === 0}
                                          onClick={() =>
                                            handleReorderDialogueBeat(nodeId, idx, idx - 1)
                                          }
                                          title="Move line up"
                                          className="p-1 text-slate-400 hover:text-[#B8542C] disabled:opacity-30"
                                        >
                                          <ChevronUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={idx === node.dialogue.length - 1}
                                          onClick={() =>
                                            handleReorderDialogueBeat(nodeId, idx, idx + 1)
                                          }
                                          title="Move line down"
                                          className="p-1 text-slate-400 hover:text-[#B8542C] disabled:opacity-30"
                                        >
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveDialogueBeat(nodeId, idx)}
                                          aria-label="Remove conversation line"
                                          className="p-1 text-slate-400 hover:text-rose-600"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <textarea
                                  rows={2}
                                  dir="auto"
                                  value={beat.text}
                                  onChange={(e) =>
                                    handleUpdateDialogueBeat(nodeId, idx, {
                                      text: e.target.value,
                                    })
                                  }
                                  aria-label={`Dialogue line ${idx + 1}`}
                                  className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#E99F7F]"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Decisions OR Ending Details */}
                      {!node.isEnding ? (
                        <div className="pt-4 border-t border-[#F2D5C7] space-y-3">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                              <GitBranch className="w-4 h-4 text-[#B8542C]" />
                              Decisions & Branching
                            </h3>
                            <button
                              type="button"
                              onClick={() => handleAddChoice(nodeId)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] rounded-xl"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add Decision
                            </button>
                          </div>

                          {!node.choices || node.choices.length === 0 ? (
                            <div className="p-5 rounded-xl border-2 border-dashed border-[#E99F7F]/60 bg-[#FFF9F6] text-center">
                              <button
                                type="button"
                                onClick={() => handleAddChoice(nodeId)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#B8542C] bg-white border border-[#F2D5C7] rounded-xl hover:bg-[#FFF3ED]"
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
                                    className="p-4 rounded-2xl border-2 border-[#F2D5C7] bg-[#FFF9F6] space-y-3"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs font-extrabold text-[#B8542C]">
                                        Decision {cIdx + 1}
                                      </span>
                                      <div className="flex items-center gap-3">
                                        <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={choice.isCorrect}
                                            onChange={(e) =>
                                              handleUpdateChoice(nodeId, choice.id, {
                                                isCorrect: e.target.checked,
                                              })
                                            }
                                            className="rounded border-slate-300 text-[#26890C] focus:ring-[#26890C]"
                                          />
                                          <span
                                            className={
                                              choice.isCorrect
                                                ? 'text-[#26890C] font-extrabold'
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
                                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                          Spoken Option
                                        </label>
                                        <input
                                          type="text"
                                          dir="auto"
                                          value={choice.label}
                                          onChange={(e) =>
                                            handleUpdateChoice(nodeId, choice.id, {
                                              label: e.target.value,
                                            })
                                          }
                                          className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#E99F7F]"
                                        />
                                      </div>
                                      <div className="sm:col-span-4">
                                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                          Response Style
                                        </label>
                                        <select
                                          value={choice.approachLabel}
                                          onChange={(e) =>
                                            handleUpdateChoice(nodeId, choice.id, {
                                              approachLabel: e.target.value,
                                            })
                                          }
                                          className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#E99F7F]"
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
                                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                        Feedback
                                      </label>
                                      <input
                                        type="text"
                                        dir="auto"
                                        value={choice.feedback}
                                        onChange={(e) =>
                                          handleUpdateChoice(nodeId, choice.id, {
                                            feedback: e.target.value,
                                          })
                                        }
                                        className="w-full px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#E99F7F]"
                                      />
                                    </div>

                                    {/* Branch Target Selector */}
                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                      <span className="text-xs font-bold text-slate-600 shrink-0">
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
                                        className="min-w-[180px] flex-1 px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg"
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
                                        className="px-2.5 py-1.5 text-xs font-bold text-[#B8542C] bg-[#FFF3ED] border border-[#E99F7F]/60 rounded-lg hover:bg-[#FFE6D9] whitespace-nowrap"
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
                                        className="px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                                      >
                                        + New Ending
                                      </button>
                                    </div>

                                    {/* Character Expression Reactions */}
                                    <div className="pt-2 border-t border-[#F2D5C7] space-y-2">
                                      <div className="text-[11px] font-bold text-slate-600">
                                        Character Reactions
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {[
                                          { id: 'player', name: `Player (${scenarioPlayer.name})` },
                                          ...scenario.npcs.map((n) => ({
                                            id: n.id,
                                            name: n.name,
                                          })),
                                        ].map((charItem) => {
                                          const currentReaction =
                                            choice.characterReactions?.[charItem.id] || '';
                                          return (
                                            <div
                                              key={charItem.id}
                                              className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200"
                                            >
                                              <span className="text-[11px] font-bold text-slate-700 truncate">
                                                {charItem.name}
                                              </span>
                                              <select
                                                value={currentReaction}
                                                onChange={(e) => {
                                                  const val = e.target.value as Expression | '';
                                                  const nextReactions = {
                                                    ...(choice.characterReactions || {}),
                                                  };
                                                  if (!val) {
                                                    delete nextReactions[charItem.id];
                                                  } else {
                                                    nextReactions[charItem.id] = val;
                                                  }
                                                  handleUpdateChoice(nodeId, choice.id, {
                                                    characterReactions: nextReactions,
                                                  });
                                                }}
                                                className="px-2 py-1 text-[11px] font-semibold bg-[#FFF9F6] border border-[#F2D5C7] rounded text-slate-800"
                                              >
                                                <option value="">Keep current</option>
                                                {EXPRESSION_UPLOAD_SLOTS.map((slot) => (
                                                  <option key={slot.key} value={slot.key}>
                                                    {slot.label}
                                                  </option>
                                                ))}
                                              </select>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="pt-4 border-t border-[#F2D5C7] space-y-4">
                          <h3 className="text-sm font-bold text-slate-900">Ending Details</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Ending Title
                              </label>
                              <input
                                type="text"
                                dir="auto"
                                value={node.endingTitle || ''}
                                onChange={(e) =>
                                  updateNode(nodeId, { endingTitle: e.target.value })
                                }
                                className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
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
                                className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl"
                              >
                                <option value="optimal">Optimal Resolution</option>
                                <option value="mixed">Mixed Resolution</option>
                                <option value="strained">Strained Outcome</option>
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Ending Summary
                            </label>
                            <textarea
                              rows={3}
                              dir="auto"
                              value={node.endingSummary || ''}
                              onChange={(e) =>
                                updateNode(nodeId, { endingSummary: e.target.value })
                              }
                              className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-xl"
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
          <aside className="lg:col-span-4 bg-white border-2 border-[#F2D5C7] rounded-3xl p-4 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 font-display">
                Cast ({1 + scenario.npcs.length})
              </h2>
              <button
                type="button"
                onClick={handleAddCharacter}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold text-[#23140E] bg-[#E99F7F] rounded-xl hover:bg-[#E08C69]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Character
              </button>
            </div>

            <div className="space-y-2">
              {/* Current Player Card */}
              <div
                onClick={() => setSelectedCastKey('player')}
                className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-2 cursor-pointer ${
                  isPlayerSelected
                    ? 'border-[#E99F7F] bg-[#FFF3ED]'
                    : 'border-slate-200 hover:bg-[#FFF9F6]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-10 rounded-lg bg-[#FFEFE7] overflow-hidden flex items-end justify-center shrink-0">
                    <CharacterAvatar appearance={scenarioPlayer} className="w-9 h-10" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {scenarioPlayer.name || 'Player'}
                    </div>
                    <div className="text-[11px] font-extrabold text-[#B8542C] flex items-center gap-1">
                      <UserCheck className="w-3 h-3" />
                      Active Player
                    </div>
                  </div>
                </div>
              </div>

              {/* Co-Characters */}
              {scenario.npcs.map((npc) => {
                const selected = !isPlayerSelected && selectedNpc?.id === npc.id;
                return (
                  <div
                    key={npc.id}
                    onClick={() => setSelectedCastKey(npc.id)}
                    className={`p-3 rounded-2xl border-2 space-y-2 cursor-pointer ${
                      selected
                        ? 'border-[#E99F7F] bg-[#FFF3ED]'
                        : 'border-slate-200 hover:bg-[#FFF9F6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-10 rounded-lg bg-[#FFEFE7] overflow-hidden flex items-end justify-center shrink-0">
                          <CharacterAvatar appearance={npc.avatar} className="w-9 h-10" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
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
                      className="w-full py-1.5 px-2 text-[11px] font-bold text-[#B8542C] bg-white border border-[#F2D5C7] rounded-xl hover:bg-[#FFF3ED] transition-colors"
                    >
                      Choose as Player
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right: Compact Passport View + Uploads + Customization */}
          <div className="lg:col-span-8 bg-white border-2 border-[#F2D5C7] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F2D5C7]">
              <h2 className="text-lg font-bold text-slate-900 font-display">
                {isPlayerSelected
                  ? `Player: ${scenarioPlayer.name}`
                  : selectedNpc?.name || 'Character'}
              </h2>
              {!isPlayerSelected && selectedNpc && (
                <button
                  type="button"
                  onClick={() => handleChooseNpcAsPlayer(selectedNpc.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#B8542C] bg-[#FFF3ED] border border-[#E99F7F]/60 rounded-xl hover:bg-[#FFE6D9]"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Set as Player
                </button>
              )}
            </div>

            {/* Compact Passport ID Card */}
            <div className="p-3.5 rounded-2xl bg-[#FFF9F6] border border-[#F2D5C7] space-y-3">
              <div className="flex flex-col sm:flex-row items-start gap-4">
                <div className="w-24 h-28 rounded-xl bg-[#FFEFE7] border-2 border-[#E99F7F]/60 overflow-hidden flex items-end justify-center shrink-0">
                  <CharacterAvatar
                    appearance={activeCastAvatar}
                    expression={previewExpression}
                    className="w-22 h-26"
                    alt={
                      isPlayerSelected
                        ? scenarioPlayer.name
                        : selectedNpc?.name || 'Character'
                    }
                  />
                </div>

                <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={isPlayerSelected ? scenarioPlayer.name : selectedNpc?.name || ''}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ name: e.target.value });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, { name: e.target.value });
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-sm font-bold text-slate-900 bg-white border border-[#F2D5C7] rounded-lg focus:outline-none focus:border-[#E99F7F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Role
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={isPlayerSelected ? scenarioPlayer.role : selectedNpc?.role || ''}
                      onChange={(e) => {
                        if (isPlayerSelected) {
                          updateScenarioPlayer({ role: e.target.value });
                        } else if (selectedNpc) {
                          handleUpdateNpc(selectedNpc.id, { role: e.target.value });
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-[#F2D5C7] rounded-lg focus:outline-none focus:border-[#E99F7F]"
                    />
                  </div>
                  {!isPlayerSelected && selectedNpc && (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Bio
                      </label>
                      <input
                        type="text"
                        dir="auto"
                        value={selectedNpc.bio}
                        onChange={(e) =>
                          handleUpdateNpc(selectedNpc.id, { bio: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-[#F2D5C7] rounded-lg focus:outline-none focus:border-[#E99F7F]"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1 pt-2 border-t border-[#F2D5C7]/70">
                {EXPRESSION_UPLOAD_SLOTS.map((slot) => (
                  <button
                    key={slot.key}
                    type="button"
                    onClick={() => setPreviewExpression(slot.key)}
                    className={`py-1 px-2.5 text-[11px] font-bold rounded-lg transition-colors ${
                      previewExpression === slot.key
                        ? 'bg-[#E99F7F] text-[#23140E]'
                        : 'bg-white text-slate-600 hover:text-[#B8542C] border border-[#F2D5C7]'
                    }`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Per-Expression Custom Image Uploads */}
            <div className="p-3.5 rounded-2xl bg-[#FFF9F6] border border-[#F2D5C7] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">Custom Images</span>
                {activeCastHasUpload && (
                  <button
                    type="button"
                    onClick={() =>
                      handleClearCastUploads(isPlayerSelected ? 'player' : selectedNpc!.id)
                    }
                    className="text-xs font-bold text-rose-600 hover:underline"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {EXPRESSION_UPLOAD_SLOTS.map((slot) => {
                  const img =
                    activeCastAvatar.expressionImages?.[slot.key] ||
                    (slot.key === 'neutral' ? activeCastAvatar.customImageUrl : undefined);
                  const targetId = isPlayerSelected ? 'player' : selectedNpc!.id;
                  return (
                    <div
                      key={slot.key}
                      className="p-2 rounded-xl bg-white border border-[#F2D5C7] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-8 rounded bg-[#FFF9F6] border border-[#F2D5C7] overflow-hidden flex items-center justify-center shrink-0">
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
                        <span className="text-[11px] font-bold text-slate-700 truncate">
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
                          className="p-1 text-slate-600 hover:text-[#B8542C] rounded hover:bg-[#FFF3ED]"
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

            {/* Built-in Avatar Controls */}
            {!activeCastHasUpload && (
              <div className="pt-4 border-t border-[#F2D5C7] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-bold text-slate-700 mb-2">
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
                            ? 'border-[#B8542C] scale-110'
                            : 'border-slate-200'
                        }`}
                        style={{ backgroundColor: t.value }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-700 mb-2">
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
                      className="flex-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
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
                      className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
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
                  <span className="block text-xs font-bold text-slate-700 mb-2">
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
                      className="flex-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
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
                      className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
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
                  <span className="block text-xs font-bold text-slate-700 mb-2">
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
                    className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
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
