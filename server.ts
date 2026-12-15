import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  Scenario,
  StoryNode,
  BackdropKey,
  HairStyle,
  OutfitStyle,
  EyewearStyle,
  Expression,
  HostedSession,
  ParticipantResult,
  DecisionRecord,
} from './src/types/scenario.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

const VALID_BACKDROPS: BackdropKey[] = [
  'boardroom',
  'open_office',
  'coffee_lounge',
  'hospital',
  'auditorium',
];

const VALID_HAIR_STYLES: HairStyle[] = [
  'short_crop',
  'side_part',
  'curly_afro',
  'bob_cut',
  'long_wavy',
  'updo_bun',
  'textured_waves',
  'undercut',
];

const VALID_OUTFITS: OutfitStyle[] = [
  'blazer',
  'crewneck',
  'vest',
  'clinical_coat',
  'turtleneck',
];

const VALID_EYEWEAR: EyewearStyle[] = ['none', 'classic', 'round', 'rimless'];

const VALID_EXPRESSIONS: Expression[] = [
  'neutral',
  'happy',
  'concerned',
  'surprised',
  'determined',
  'frustrated',
];

const SKIN_TONES = ['#F5D0B5', '#E8B896', '#D2996C', '#AD734B', '#7D4E2D', '#52321E'];
const HAIR_COLORS = ['#1F1B18', '#4A3123', '#8B5A2B', '#C99A5B', '#7A2E22', '#64748B'];
const OUTFIT_COLORS = ['#1E293B', '#1D4ED8', '#0F766E', '#7C2D12', '#475569', '#312E81'];

// --- Persistent Hosted Game Sessions (Kahoot/Quizizz Live Sync) ---
const sessionsMap = new Map<string, HostedSession>();
const sessionSubscribers = new Map<string, Set<WebSocket>>();

function loadSessionsFromDisk() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
      const parsed: Record<string, HostedSession> = JSON.parse(raw);
      Object.entries(parsed).forEach(([code, session]) => {
        sessionsMap.set(code, session);
      });
    }
  } catch (err) {
    console.warn('Could not load saved sessions:', err);
  }
}

let persistQueue: Promise<void> = Promise.resolve();

function saveSessionsToDisk() {
  const now = Date.now();
  const cutoff = now - 24 * 60 * 60 * 1000;
  const obj: Record<string, HostedSession> = {};
  sessionsMap.forEach((val, key) => {
    const exp = val.expiresAt ? new Date(val.expiresAt).getTime() : now;
    if (exp < cutoff && val.isActive === false) {
      sessionsMap.delete(key);
      return;
    }
    obj[key] = val;
  });

  const serialized = JSON.stringify(obj);
  persistQueue = persistQueue
    .then(async () => {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      await fs.promises.writeFile(SESSIONS_FILE, serialized, 'utf-8');
    })
    .catch((err) => {
      console.warn('Could not persist sessions:', err);
    });
}

function generateSessionCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!sessionsMap.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

const isSessionExpired = (session: HostedSession): boolean => {
  if (session.isActive === false) return true;
  if (session.expiresAt && Date.now() > new Date(session.expiresAt).getTime()) return true;
  return false;
};

function broadcastSessionUpdate(code: string) {
  const session = sessionsMap.get(code);
  const subs = sessionSubscribers.get(code);
  if (!session || !subs || subs.size === 0) return;

  const payload = JSON.stringify({
    type: 'session:state',
    code,
    participants: session.participants,
    isActive: !isSessionExpired(session),
  });

  subs.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
}

function sanitizeDecisions(rawDecisions: unknown): DecisionRecord[] {
  if (!Array.isArray(rawDecisions)) return [];
  return rawDecisions.slice(0, 100).map((d: any) => ({
    nodeId: String(d?.nodeId || ''),
    chapterLabel: String(d?.chapterLabel || 'Scene'),
    choiceId: String(d?.choiceId || ''),
    choiceLabel: String(d?.choiceLabel || ''),
    approachLabel: String(d?.approachLabel || ''),
    isCorrect: Boolean(d?.isCorrect),
    timedOut: Boolean(d?.timedOut),
    pointsEarned: Number(d?.pointsEarned) || 0,
    feedback: String(d?.feedback || ''),
  }));
}

loadSessionsFromDisk();

// --- Gemini AI Setup ---
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const scenarioResponseSchema = {
  type: Type.OBJECT,
  properties: {
    topic: { type: Type.STRING, description: 'Scenario topic.' },
    description: {
      type: Type.STRING,
      description: 'Concise 2-sentence overview of the workplace dilemma and stakes.',
    },
    npcs: {
      type: Type.ARRAY,
      description: '2 or 3 distinct workplace colleagues involved in the scenario.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short lowercase identifier like maya or devon.' },
          name: { type: Type.STRING, description: 'Full name of the colleague.' },
          role: { type: Type.STRING, description: 'Job title of the colleague.' },
          bio: { type: Type.STRING, description: '1-sentence personality and stake in the dilemma.' },
          hairStyle: {
            type: Type.STRING,
            description:
              'One of: short_crop, side_part, curly_afro, bob_cut, long_wavy, updo_bun, textured_waves, undercut',
          },
          outfitStyle: {
            type: Type.STRING,
            description: 'One of: blazer, crewneck, vest, clinical_coat, turtleneck',
          },
          eyewear: { type: Type.STRING, description: 'One of: none, classic, round, rimless' },
        },
        required: ['id', 'name', 'role', 'bio', 'hairStyle', 'outfitStyle', 'eyewear'],
      },
    },
    startNodeId: { type: Type.STRING, description: 'ID of the opening scene node.' },
    nodes: {
      type: Type.ARRAY,
      description:
        'A branching graph of 6 to 8 story nodes: 1 opening node, 2-4 intermediate branching decision nodes across distinct paths, and 3 distinct ending nodes (optimal, mixed, strained).',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          chapterLabel: { type: Type.STRING, description: 'e.g. Scene 1: The Morning Sync' },
          setting: {
            type: Type.STRING,
            description: 'One of: boardroom, open_office, coffee_lounge, hospital, auditorium',
          },
          stageNpcIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '1 or 2 NPC IDs appearing in this scene.',
          },
          dialogue: {
            type: Type.ARRAY,
            description: '2 to 4 realistic dialogue beats setting up the tension.',
            items: {
              type: Type.OBJECT,
              properties: {
                speakerId: {
                  type: Type.STRING,
                  description: 'Must be "player", "narrator", or one of the NPC IDs.',
                },
                expression: {
                  type: Type.STRING,
                  description: 'One of: neutral, happy, concerned, surprised, determined, frustrated',
                },
                text: {
                  type: Type.STRING,
                  description: 'Dialogue line. May reference {playerName} or {playerRole} naturally.',
                },
              },
              required: ['speakerId', 'expression', 'text'],
            },
          },
          isEnding: { type: Type.BOOLEAN },
          endingTitle: { type: Type.STRING },
          endingOutcomeType: {
            type: Type.STRING,
            description: 'One of: optimal, mixed, strained (required when isEnding is true).',
          },
          endingSummary: { type: Type.STRING },
          choices: {
            type: Type.ARRAY,
            description:
              'Required when isEnding is false: 3 distinct spoken choices with exactly 1 optimal (isCorrect: true) choice.',
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                label: {
                  type: Type.STRING,
                  description: 'First-person response the player will say aloud in their speech bubble.',
                },
                approachLabel: {
                  type: Type.STRING,
                  description: '2-word style label (e.g. Empathetic Inquiry).',
                },
                isCorrect: {
                  type: Type.BOOLEAN,
                  description: 'True for the single best choice in this decision.',
                },
                feedback: {
                  type: Type.STRING,
                  description: '1-2 sentence coaching explanation.',
                },
                nextNodeId: { type: Type.STRING },
              },
              required: [
                'id',
                'label',
                'approachLabel',
                'isCorrect',
                'feedback',
                'nextNodeId',
              ],
            },
          },
        },
        required: ['id', 'chapterLabel', 'setting', 'stageNpcIds', 'dialogue', 'isEnding'],
      },
    },
  },
  required: ['topic', 'description', 'npcs', 'startNodeId', 'nodes'],
};

interface GenerateRequestBody {
  topic: string;
  context?: string;
  timed?: boolean;
  secondsPerDecision?: number;
  pointsPerCorrect?: number;
}

function normalizeScenario(raw: any, opts: GenerateRequestBody): Scenario {
  const npcs = (Array.isArray(raw.npcs) ? raw.npcs : []).slice(0, 3).map((npc: any, idx: number) => ({
    id: String(npc.id || `npc_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    name: String(npc.name || `Colleague ${idx + 1}`),
    role: String(npc.role || 'Team Lead'),
    bio: String(npc.bio || 'Key stakeholder in this scenario.'),
    avatar: {
      skinTone: SKIN_TONES[(idx * 2 + 1) % SKIN_TONES.length],
      hairStyle: VALID_HAIR_STYLES.includes(npc.hairStyle)
        ? npc.hairStyle
        : VALID_HAIR_STYLES[(idx * 3) % VALID_HAIR_STYLES.length],
      hairColor: HAIR_COLORS[(idx * 2) % HAIR_COLORS.length],
      outfitStyle: VALID_OUTFITS.includes(npc.outfitStyle)
        ? npc.outfitStyle
        : VALID_OUTFITS[idx % VALID_OUTFITS.length],
      outfitColor: OUTFIT_COLORS[(idx + 1) % OUTFIT_COLORS.length],
      eyewear: VALID_EYEWEAR.includes(npc.eyewear) ? npc.eyewear : 'none',
    },
  }));

  const validNpcIds = new Set(npcs.map((n: any) => n.id));
  const rawNodes: any[] = Array.isArray(raw.nodes) ? raw.nodes : [];

  const nodesMap: Record<string, StoryNode> = {};
  const nodeOrder: string[] = [];

  rawNodes.forEach((node) => {
    const id = String(node.id || '').trim();
    if (!id) return;
    if (!nodesMap[id]) nodeOrder.push(id);

    const setting: BackdropKey = VALID_BACKDROPS.includes(node.setting)
      ? node.setting
      : 'boardroom';
    const stageNpcIds = (Array.isArray(node.stageNpcIds) ? node.stageNpcIds : [])
      .filter((nid: string) => validNpcIds.has(nid))
      .slice(0, 2);
    if (stageNpcIds.length === 0 && npcs.length > 0) {
      stageNpcIds.push(npcs[0].id);
    }

    const dialogue = (Array.isArray(node.dialogue) ? node.dialogue : []).map((d: any, dIdx: number) => ({
      id: `beat_${id}_${dIdx}_${Date.now()}`,
      speakerId:
        d.speakerId === 'player' || d.speakerId === 'narrator' || validNpcIds.has(d.speakerId)
          ? d.speakerId
          : stageNpcIds[0] || 'narrator',
      expression: VALID_EXPRESSIONS.includes(d.expression) ? d.expression : 'neutral',
      text: String(d.text || ''),
    }));

    const isEnding = Boolean(node.isEnding) || !Array.isArray(node.choices) || node.choices.length === 0;

    nodesMap[id] = {
      id,
      chapterLabel: String(node.chapterLabel || 'Scene'),
      setting,
      stageNpcIds,
      includePlayerOnStage: true,
      dialogue:
        dialogue.length > 0
          ? dialogue
          : [
              {
                id: `beat_${id}_0_${Date.now()}`,
                speakerId: stageNpcIds[0] || 'narrator',
                expression: 'neutral',
                text: 'Everyone looks to you for your response.',
              },
            ],
      isEnding,
      endingTitle: isEnding ? String(node.endingTitle || 'Scenario Complete') : undefined,
      endingOutcomeType: isEnding
        ? ['optimal', 'mixed', 'strained'].includes(node.endingOutcomeType)
          ? node.endingOutcomeType
          : 'mixed'
        : undefined,
      endingSummary: isEnding
        ? String(node.endingSummary || 'Your choices shaped the final outcome.')
        : undefined,
      choices: !isEnding
        ? (node.choices || []).slice(0, 3).map((c: any, cIdx: number) => ({
            id: String(c.id || `${id}_c${cIdx + 1}`),
            label: String(c.label || `Option ${cIdx + 1}`),
            approachLabel: String(c.approachLabel || 'Collaborative'),
            isCorrect: Boolean(c.isCorrect),
            feedback: String(c.feedback || 'Your team reacts immediately to your response.'),
            nextNodeId: String(c.nextNodeId || ''),
          }))
        : undefined,
    };
  });

  const endingIds = nodeOrder.filter((id) => nodesMap[id].isEnding);
  if (endingIds.length === 0 && nodeOrder.length > 0) {
    const lastId = nodeOrder[nodeOrder.length - 1];
    nodesMap[lastId].isEnding = true;
    nodesMap[lastId].choices = undefined;
    nodesMap[lastId].endingTitle = nodesMap[lastId].endingTitle || 'Scenario Resolution';
    nodesMap[lastId].endingOutcomeType = 'mixed';
    nodesMap[lastId].endingSummary =
      nodesMap[lastId].endingSummary || 'Your decisions guided the team to closure.';
    endingIds.push(lastId);
  }

  const fallbackEndingId = endingIds[0];
  const nonEndingIds = nodeOrder.filter((id) => !nodesMap[id].isEnding);
  const idLookup = new Map<string, string>();
  nodeOrder.forEach((id) => idLookup.set(id.toLowerCase(), id));

  for (const id of nodeOrder) {
    const node = nodesMap[id];
    if (!node.isEnding && node.choices) {
      const hasCorrect = node.choices.some((c) => c.isCorrect);
      if (!hasCorrect && node.choices.length > 0) {
        node.choices[0].isCorrect = true;
      }
      for (const choice of node.choices) {
        const rawTarget = String(choice.nextNodeId || '').trim();
        const resolved = nodesMap[rawTarget]
          ? rawTarget
          : idLookup.get(rawTarget.toLowerCase()) || '';

        if (resolved && resolved !== id && nodesMap[resolved]) {
          choice.nextNodeId = resolved;
        } else {
          const currentIdx = nonEndingIds.indexOf(id);
          const nextBranch =
            currentIdx !== -1 && currentIdx + 1 < nonEndingIds.length
              ? nonEndingIds[currentIdx + 1]
              : fallbackEndingId;
          choice.nextNodeId = nextBranch;
        }
      }
    }
  }

  const startNodeId = nodesMap[raw.startNodeId] ? raw.startNodeId : nodeOrder[0];

  return {
    id: `scenario_${Date.now()}`,
    topic: String(raw.topic || opts.topic),
    description: String(
      raw.description || `An interactive branching scenario exploring ${opts.topic}.`
    ),
    timed: Boolean(opts.timed),
    secondsPerDecision: Math.max(5, Math.min(300, Number(opts.secondsPerDecision) || 25)),
    pointsPerCorrect: Math.max(0, Number(opts.pointsPerCorrect) || 100),
    createdAt: new Date().toISOString(),
    npcs,
    startNodeId,
    nodeOrder,
    nodes: nodesMap,
  };
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // --- Kahoot-Style Hosted Sessions ---
  app.post('/api/sessions', (req, res) => {
    const scenario = req.body?.scenario as Scenario | undefined;
    const requestedCode = req.body?.code ? String(req.body.code).replace(/\s+/g, '') : undefined;
    const forceNew = Boolean(req.body?.forceNew);

    if (!scenario || !scenario.nodes) {
      res.status(400).json({ error: 'Valid scenario payload is required.' });
      return;
    }

    const existing = requestedCode ? sessionsMap.get(requestedCode) : undefined;
    const canReuse = !forceNew && existing && !isSessionExpired(existing);
    const code = canReuse && requestedCode ? requestedCode : generateSessionCode();

    const prev = canReuse ? existing : undefined;
    const session: HostedSession = {
      code,
      scenario,
      createdAt: prev?.createdAt || new Date().toISOString(),
      isActive: true,
      expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
      participants: prev?.participants || [],
    };
    sessionsMap.set(code, session);
    saveSessionsToDisk();
    broadcastSessionUpdate(code);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ code, session });
  });

  app.get('/api/sessions/:code', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const code = String(req.params.code || '').replace(/\s+/g, '');
    const session = sessionsMap.get(code);
    if (!session) {
      res.status(404).json({ error: 'Game session not found. Check the PIN and try again.' });
      return;
    }
    if (isSessionExpired(session)) {
      res.status(410).json({ error: 'This session link has expired.', expired: true });
      return;
    }
    res.json({ session });
  });

  // Register participant as soon as they start playing
  app.post('/api/sessions/:code/join', (req, res) => {
    const code = String(req.params.code || '').replace(/\s+/g, '');
    const session = sessionsMap.get(code);
    if (!session || isSessionExpired(session)) {
      res.status(410).json({ error: 'This session link has expired.' });
      return;
    }

    const body = req.body as Partial<ParticipantResult>;
    const participantId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const participant: ParticipantResult = {
      id: participantId,
      playerName: String(body.playerName || 'Participant').slice(0, 40),
      playerRole: String(body.playerRole || '').slice(0, 40),
      status: 'playing',
      currentSceneLabel: String(body.currentSceneLabel || 'Starting'),
      totalPoints: 0,
      maxPossiblePoints: 0,
      correctCount: 0,
      totalDecisions: 0,
      endingTitle: 'In Progress',
      completedAt: new Date().toISOString(),
      decisions: [],
    };

    session.participants.push(participant);
    sessionsMap.set(code, session);
    saveSessionsToDisk();
    broadcastSessionUpdate(code);
    res.json({ participantId, participants: session.participants });
  });

  // Update participant live score & answers after each decision
  app.post('/api/sessions/:code/progress', (req, res) => {
    const code = String(req.params.code || '').replace(/\s+/g, '');
    const session = sessionsMap.get(code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    const body = req.body as Partial<ParticipantResult> & { participantId?: string };
    const existingIdx = body.participantId
      ? session.participants.findIndex((p) => p.id === body.participantId)
      : -1;
    const prevRecord = existingIdx !== -1 ? session.participants[existingIdx] : undefined;

    const decisions =
      Array.isArray(body.decisions) && body.decisions.length >= (prevRecord?.decisions?.length || 0)
        ? sanitizeDecisions(body.decisions)
        : prevRecord?.decisions || [];

    const updatedRecord: ParticipantResult = {
      id: body.participantId || `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      playerName: String(body.playerName || prevRecord?.playerName || 'Participant').slice(0, 40),
      playerRole: String(body.playerRole || prevRecord?.playerRole || '').slice(0, 40),
      status: body.status === 'completed' ? 'completed' : 'playing',
      currentSceneLabel: String(
        body.currentSceneLabel || prevRecord?.currentSceneLabel || 'Playing'
      ),
      totalPoints: Number(body.totalPoints) || 0,
      maxPossiblePoints: Number(body.maxPossiblePoints) || 0,
      correctCount: Number(body.correctCount) || 0,
      totalDecisions: Number(body.totalDecisions) || decisions.length,
      endingTitle: String(
        body.endingTitle || (body.status === 'completed' ? 'Completed' : 'In Progress')
      ),
      completedAt: new Date().toISOString(),
      decisions,
    };

    if (existingIdx !== -1) {
      session.participants[existingIdx] = updatedRecord;
    } else {
      session.participants.push(updatedRecord);
    }

    session.participants.sort((a, b) => b.totalPoints - a.totalPoints);
    sessionsMap.set(code, session);
    saveSessionsToDisk();
    broadcastSessionUpdate(code);
    res.json({ result: updatedRecord, participants: session.participants });
  });

  app.post('/api/sessions/:code/submit', (req, res) => {
    const code = String(req.params.code || '').replace(/\s+/g, '');
    const session = sessionsMap.get(code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    const body = req.body as Partial<ParticipantResult> & { participantId?: string };
    const existingIdx = body.participantId
      ? session.participants.findIndex((p) => p.id === body.participantId)
      : -1;
    const prevRecord = existingIdx !== -1 ? session.participants[existingIdx] : undefined;

    const decisions =
      Array.isArray(body.decisions) && body.decisions.length >= (prevRecord?.decisions?.length || 0)
        ? sanitizeDecisions(body.decisions)
        : prevRecord?.decisions || [];

    const result: ParticipantResult = {
      id: body.participantId || `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      playerName: String(body.playerName || prevRecord?.playerName || 'Participant').slice(0, 40),
      playerRole: String(body.playerRole || prevRecord?.playerRole || '').slice(0, 40),
      status: 'completed',
      currentSceneLabel: String(body.endingTitle || 'Completed'),
      totalPoints: Number(body.totalPoints) || 0,
      maxPossiblePoints: Number(body.maxPossiblePoints) || 0,
      correctCount: Number(body.correctCount) || 0,
      totalDecisions: Number(body.totalDecisions) || decisions.length,
      endingTitle: String(body.endingTitle || 'Completed'),
      completedAt: new Date().toISOString(),
      decisions,
    };

    if (existingIdx !== -1) {
      session.participants[existingIdx] = result;
    } else {
      session.participants.push(result);
    }
    session.participants.sort((a, b) => b.totalPoints - a.totalPoints);
    sessionsMap.set(code, session);
    saveSessionsToDisk();
    broadcastSessionUpdate(code);
    res.json({ result, participants: session.participants });
  });

  app.post('/api/sessions/:code/end', (req, res) => {
    const code = String(req.params.code || '').replace(/\s+/g, '');
    const session = sessionsMap.get(code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    session.isActive = false;
    session.expiresAt = new Date().toISOString();
    sessionsMap.set(code, session);
    saveSessionsToDisk();
    broadcastSessionUpdate(code);
    res.json({ ok: true });
  });

  app.get('/api/sessions/:code/results', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const code = String(req.params.code || '').replace(/\s+/g, '');
    const session = sessionsMap.get(code);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json({
      participants: session.participants,
      isActive: !isSessionExpired(session),
    });
  });

  // --- AI Scenario Draft ---
  app.post('/api/scenarios/generate', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error:
            'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
        });
        return;
      }

      const body = req.body as GenerateRequestBody;
      const topic = String(body?.topic || '').trim();
      if (!topic) {
        res.status(400).json({ error: 'Please enter a scenario topic before generating.' });
        return;
      }

      const contextNote = body.context?.trim()
        ? `Workplace Context: ${body.context.trim()}`
        : 'Workplace Context: Modern collaborative organization.';

      const prompt = `Design an interactive Episode-style branching professional development scenario game.

Topic: ${topic}
${contextNote}

Requirements:
1. Create 2 or 3 memorable colleagues (NPCs) with realistic roles and competing priorities.
2. Build a TRUE branching directed acyclic graph (DAG) of 6 to 8 nodes total:
   - Start at node "n1".
   - Optimal choices route into collaborative branches while suboptimal choices route into escalating tension or recovery branches.
   - Ensure NO cycles. Every choice's nextNodeId must move forward toward one of 3 distinct endings ("end_optimal", "end_mixed", "end_strained").
3. Every non-ending node MUST have 3 realistic first-person spoken choices (because the chosen option appears inside the player's speech bubble!) with exactly ONE choice marked isCorrect: true, and concrete coaching feedback.
4. Write crisp dialogue beats (2-4 beats per node) using {playerName} and {playerRole} where natural.
5. Choose settings from: boardroom, open_office, coffee_lounge, hospital, auditorium.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert instructional designer and interactive fiction writer creating branching professional development simulations. Return valid JSON matching the schema with zero cyclic links.',
          responseMimeType: 'application/json',
          responseSchema: scenarioResponseSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });

      const jsonStr = (response.text ?? '').trim();
      if (!jsonStr) {
        res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(jsonStr);
      const scenario = normalizeScenario(parsed, body);
      res.json({ scenario });
    } catch (err: any) {
      console.error('Scenario generation error:', err);
      const status = err?.status || 500;
      const msg =
        err?.message ||
        'Unable to generate scenario right now. Please verify your API key and try again.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  });

  // Never serve HTML for unmatched or errored /api/* routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      const status = err?.status || err?.statusCode || 500;
      res.status(status).json({
        error: err?.message || 'Unexpected API error.',
      });
      return;
    }
    next(err);
  });

  // WebSocket handling for live Kahoot/Quizizz participant answers
  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname !== '/ws/sessions') {
      return;
    }
    const code = (reqUrl.searchParams.get('code') || '').replace(/\s+/g, '');
    wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
      wss.emit('connection', ws, request, code);
    });
  });

  wss.on('connection', (ws: WebSocket, _request: http.IncomingMessage, code: string) => {
    if (!code) {
      ws.close();
      return;
    }

    if (!sessionSubscribers.has(code)) {
      sessionSubscribers.set(code, new Set());
    }
    sessionSubscribers.get(code)!.add(ws);

    const session = sessionsMap.get(code);
    if (session) {
      ws.send(
        JSON.stringify({
          type: 'session:state',
          code,
          participants: session.participants,
          isActive: !isSessionExpired(session),
        })
      );
    }

    ws.on('close', () => {
      const set = sessionSubscribers.get(code);
      if (set) {
        set.delete(ws);
        if (set.size === 0) sessionSubscribers.delete(code);
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BranchPoint server listening on http://localhost:${PORT}`);
  });
}

startServer();
