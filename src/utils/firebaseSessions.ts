import {
  doc,
  collection,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import type { Scenario, ParticipantResult, DecisionRecord } from '../types/scenario';

function randomToken(len = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const arr = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[arr[i] % chars.length];
  }
  return out;
}

function generateSixDigitPin(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function byteLength(str: string): number {
  try {
    return new TextEncoder().encode(str).length;
  } catch {
    return str.length * 2;
  }
}

async function downscaleDataUrl(dataUrl: string, maxDim = 320, quality = 0.65): Promise<string> {
  if (!dataUrl.startsWith('data:image/') || typeof document === 'undefined') {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function prepareScenarioForFirestore(scenario: Scenario): Promise<{
  cleanScenario: Scenario;
  mediaTrimmed: boolean;
}> {
  const cloned = stripUndefined(JSON.parse(JSON.stringify(scenario)) as Scenario);
  cloned.id = String(cloned.id || `sc_${Date.now()}`).slice(0, 128);
  cloned.topic = String(cloned.topic || 'Untitled Scenario').slice(0, 200);
  cloned.startNodeId = String(cloned.startNodeId || Object.keys(cloned.nodes || {})[0] || 'node_1').slice(0, 128);

  if (byteLength(JSON.stringify(cloned)) <= 720_000) {
    return { cleanScenario: cloned, mediaTrimmed: false };
  }

  // First pass: downscale custom data-URL images to keep uploaded visuals while fitting < 1MB
  const shrinkAvatar = async (av: any) => {
    if (!av) return;
    if (typeof av.customImageUrl === 'string' && av.customImageUrl.startsWith('data:image/')) {
      av.customImageUrl = await downscaleDataUrl(av.customImageUrl, 320, 0.65);
    }
    if (av.expressionImages && typeof av.expressionImages === 'object') {
      for (const k of Object.keys(av.expressionImages)) {
        const val = av.expressionImages[k];
        if (typeof val === 'string' && val.startsWith('data:image/')) {
          av.expressionImages[k] = await downscaleDataUrl(val, 280, 0.6);
        }
      }
    }
  };

  await shrinkAvatar(cloned.playerCharacter);
  for (const npc of cloned.npcs || []) {
    await shrinkAvatar(npc.avatar);
  }
  for (const node of Object.values(cloned.nodes || {})) {
    if (typeof node.customBackdropUrl === 'string' && node.customBackdropUrl.startsWith('data:image/')) {
      node.customBackdropUrl = await downscaleDataUrl(node.customBackdropUrl, 480, 0.65);
    }
  }
  if (
    typeof cloned.certificate?.templateImageUrl === 'string' &&
    cloned.certificate.templateImageUrl.startsWith('data:image/')
  ) {
    cloned.certificate.templateImageUrl = await downscaleDataUrl(
      cloned.certificate.templateImageUrl,
      640,
      0.65
    );
  }

  if (byteLength(JSON.stringify(cloned)) <= 820_000) {
    return { cleanScenario: cloned, mediaTrimmed: false };
  }

  // Fallback pass: strip heaviest custom uploads if scenario still exceeds Firestore's 1MB doc limit
  let mediaTrimmed = false;
  if (cloned.certificate?.templateImageUrl?.startsWith('data:')) {
    delete cloned.certificate.templateImageUrl;
    mediaTrimmed = true;
  }
  for (const node of Object.values(cloned.nodes || {})) {
    if (node.customBackdropUrl?.startsWith('data:')) {
      delete node.customBackdropUrl;
      mediaTrimmed = true;
    }
  }
  if (byteLength(JSON.stringify(cloned)) > 820_000) {
    const stripAv = (av: any) => {
      if (!av) return;
      if (av.expressionImages) {
        delete av.expressionImages;
        mediaTrimmed = true;
      }
      if (av.customImageUrl?.startsWith('data:')) {
        delete av.customImageUrl;
        mediaTrimmed = true;
      }
    };
    stripAv(cloned.playerCharacter);
    (cloned.npcs || []).forEach((n) => stripAv(n.avatar));
  }

  return { cleanScenario: cloned, mediaTrimmed };
}

type FirestoreDecisionPayload = Pick<
  DecisionRecord,
  'nodeId' | 'chapterLabel' | 'choiceId' | 'choiceLabel' | 'isCorrect' | 'pointsEarned' | 'timedOut'
>;

function sanitizeDecisions(
  decisions: DecisionRecord[] | undefined
): FirestoreDecisionPayload[] {
  if (!Array.isArray(decisions)) return [];
  return decisions.slice(0, 100).map((d) => ({
    nodeId: String(d.nodeId || '').slice(0, 128),
    chapterLabel: String(d.chapterLabel || '').slice(0, 120),
    choiceId: String(d.choiceId || '').slice(0, 128),
    choiceLabel: String(d.choiceLabel || '').slice(0, 300),
    isCorrect: Boolean(d.isCorrect),
    pointsEarned: Math.max(0, Math.min(1_000_000, Number(d.pointsEarned) || 0)),
    timedOut: Boolean(d.timedOut),
  }));
}

async function withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = globalThis.setTimeout(() => {
          reject(new Error('Connection to cloud session database timed out.'));
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== null) globalThis.clearTimeout(timer);
  }
}

function isPermissionError(err: any): boolean {
  const msg = String(err?.message || err?.code || '').toLowerCase();
  return msg.includes('permission') || msg.includes('insufficient permissions');
}

export interface FirebaseHostedSessionResult {
  code: string;
  hostKey: string;
  isActive: boolean;
  mediaTrimmed: boolean;
}

export async function createOrReuseFirebaseSession(params: {
  scenario: Scenario;
  savedCode?: string;
  savedHostKey?: string;
  forceNew?: boolean;
}): Promise<FirebaseHostedSessionResult> {
  const { scenario, savedCode, savedHostKey, forceNew = false } = params;
  const { cleanScenario, mediaTrimmed } = await prepareScenarioForFirestore(scenario);

  if (!forceNew && savedCode && savedHostKey && /^[0-9]{6}$/.test(savedCode)) {
    const sessionPath = `sessions/${savedCode}`;
    try {
      const snap = await withTimeout(getDoc(doc(db, 'sessions', savedCode)), 7000);
      if (snap.exists()) {
        const data = snap.data();
        const notExpired =
          !data.expiresAt || new Date(String(data.expiresAt)).getTime() > Date.now();
        const sameScenario =
          JSON.stringify(data.scenario) === JSON.stringify(cleanScenario);
        if (data.isActive === true && notExpired && sameScenario) {
          return {
            code: savedCode,
            hostKey: savedHostKey,
            isActive: true,
            mediaTrimmed,
          };
        }
      }
    } catch (err) {
      if (isPermissionError(err)) {
        handleFirestoreError(err, OperationType.GET, sessionPath);
      }
      // Otherwise proceed to allocate a fresh session or bubble timeout
      throw err;
    }
  }

  let code = generateSixDigitPin();
  for (let i = 0; i < 6; i++) {
    const probePath = `sessions/${code}`;
    try {
      const existingSnap = await withTimeout(getDoc(doc(db, 'sessions', code)), 6000);
      if (!existingSnap.exists()) break;
      code = generateSixDigitPin();
    } catch (err) {
      if (isPermissionError(err)) {
        handleFirestoreError(err, OperationType.GET, probePath);
      }
      throw err;
    }
  }

  const hostKey = randomToken(24);
  const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
  const sessionRef = doc(db, 'sessions', code);
  const controlRef = doc(db, 'sessions', code, 'private', 'control');

  try {
    const batch = writeBatch(db);
    batch.set(sessionRef, {
      code,
      isActive: true,
      expiresAt,
      scenario: cleanScenario,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(controlRef, {
      hostKey,
      createdAt: serverTimestamp(),
    });
    await withTimeout(batch.commit(), 9000);
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `sessions/${code}`);
    }
    throw err;
  }

  return {
    code,
    hostKey,
    isActive: true,
    mediaTrimmed,
  };
}

export function subscribeToFirebaseSession(
  code: string,
  callbacks: {
    onParticipants: (participants: ParticipantResult[]) => void;
    onSessionStatus?: (isActive: boolean) => void;
    onError?: (err: unknown) => void;
  }
): () => void {
  const participantsPath = `sessions/${code}/participants`;
  const q = query(collection(db, 'sessions', code, 'participants'), limit(100));

  const unsubParticipants = onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => {
        const data = d.data();
        const rawDecisions = Array.isArray(data.decisions) ? data.decisions : [];
        const decisions: DecisionRecord[] = rawDecisions.map((dec: any) => ({
          nodeId: String(dec?.nodeId || ''),
          chapterLabel: String(dec?.chapterLabel || ''),
          choiceId: String(dec?.choiceId || ''),
          choiceLabel: String(dec?.choiceLabel || ''),
          approachLabel: String(dec?.approachLabel || ''),
          isCorrect: Boolean(dec?.isCorrect),
          timedOut: Boolean(dec?.timedOut),
          pointsEarned: Number(dec?.pointsEarned) || 0,
          feedback: String(dec?.feedback || ''),
        }));

        const item: ParticipantResult = {
          id: String(data.id || d.id),
          playerName: String(data.playerName || 'Participant'),
          playerRole: String(data.playerRole || ''),
          status: data.status === 'completed' ? 'completed' : 'playing',
          currentSceneLabel: data.currentSceneLabel
            ? String(data.currentSceneLabel)
            : undefined,
          totalPoints: Number(data.totalPoints) || 0,
          maxPossiblePoints: Number(data.maxPossiblePoints) || 0,
          correctCount: Number(data.correctCount) || 0,
          totalDecisions: Number(data.totalDecisions) || 0,
          endingTitle: String(data.endingTitle || ''),
          decisions,
          completedAt: String(data.completedAt || ''),
        };

        return {
          item,
          joinedAt: String(data.joinedAt || ''),
        };
      });

      rows.sort((a, b) => {
        if (b.item.totalPoints !== a.item.totalPoints) {
          return b.item.totalPoints - a.item.totalPoints;
        }
        if (b.item.correctCount !== a.item.correctCount) {
          return b.item.correctCount - a.item.correctCount;
        }
        return a.joinedAt.localeCompare(b.joinedAt);
      });
      callbacks.onParticipants(rows.map((r) => r.item));
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.LIST, participantsPath);
      }
      callbacks.onError?.(error);
    }
  );

  const sessionPath = `sessions/${code}`;
  const unsubSession = onSnapshot(
    doc(db, 'sessions', code),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const expired =
          data.isActive === false ||
          (data.expiresAt && Date.now() > new Date(String(data.expiresAt)).getTime());
        callbacks.onSessionStatus?.(!expired);
      }
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.GET, sessionPath);
      }
      callbacks.onError?.(error);
    }
  );

  return () => {
    unsubParticipants();
    unsubSession();
  };
}

export async function endFirebaseSession(code: string, hostKey: string): Promise<boolean> {
  if (!code || !hostKey) return false;
  const sessionPath = `sessions/${code}`;
  try {
    await withTimeout(
      updateDoc(doc(db, 'sessions', code), {
        isActive: false,
        endToken: hostKey,
        updatedAt: serverTimestamp(),
      }),
      7000
    );
    return true;
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, sessionPath);
    }
    return false;
  }
}

export async function getFirebaseSession(code: string): Promise<{
  found: boolean;
  expired: boolean;
  scenario?: Scenario;
}> {
  const clean = code.replace(/\s+/g, '');
  if (!/^[0-9]{6}$/.test(clean)) {
    return { found: false, expired: false };
  }
  const sessionPath = `sessions/${clean}`;
  try {
    const snap = await withTimeout(getDoc(doc(db, 'sessions', clean)), 8000);
    if (!snap.exists()) {
      return { found: false, expired: false };
    }
    const data = snap.data();
    const expired =
      data.isActive === false ||
      (data.expiresAt && Date.now() > new Date(String(data.expiresAt)).getTime());
    if (expired) {
      return { found: true, expired: true };
    }
    return {
      found: true,
      expired: false,
      scenario: data.scenario as Scenario,
    };
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, sessionPath);
    }
    throw err;
  }
}

export async function joinFirebaseSession(
  code: string,
  payload: {
    playerName: string;
    playerRole?: string;
    currentSceneLabel?: string;
  }
): Promise<{ participantId: string; participantKey: string }> {
  const participantId = `p_${Date.now()}_${randomToken(6)}`;
  const participantKey = randomToken(20);
  const path = `sessions/${code}/participants/${participantId}`;

  const docData: Record<string, any> = {
    id: participantId,
    participantKey,
    playerName: (payload.playerName || 'Participant').trim().slice(0, 64) || 'Participant',
    status: 'playing',
    totalPoints: 0,
    maxPossiblePoints: 0,
    correctCount: 0,
    totalDecisions: 0,
    decisions: [],
    joinedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  if (payload.playerRole) {
    docData.playerRole = payload.playerRole.slice(0, 64);
  }
  if (payload.currentSceneLabel) {
    docData.currentSceneLabel = payload.currentSceneLabel.slice(0, 120);
  }

  try {
    await withTimeout(
      setDoc(doc(db, 'sessions', code, 'participants', participantId), docData),
      8000
    );
    return { participantId, participantKey };
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    throw err;
  }
}

export async function updateFirebaseParticipantProgress(
  code: string,
  participantId: string,
  participantKey: string,
  payload: {
    playerName: string;
    playerRole?: string;
    currentSceneLabel?: string;
    totalPoints: number;
    maxPossiblePoints: number;
    correctCount: number;
    totalDecisions: number;
    decisions: DecisionRecord[];
  }
): Promise<void> {
  const path = `sessions/${code}/participants/${participantId}`;
  const updateData: Record<string, any> = {
    participantKey,
    playerName: (payload.playerName || 'Participant').trim().slice(0, 64) || 'Participant',
    status: 'playing',
    totalPoints: Math.max(0, Math.min(1_000_000, Number(payload.totalPoints) || 0)),
    maxPossiblePoints: Math.max(0, Math.min(1_000_000, Number(payload.maxPossiblePoints) || 0)),
    correctCount: Math.max(0, Math.min(500, Number(payload.correctCount) || 0)),
    totalDecisions: Math.max(0, Math.min(500, Number(payload.totalDecisions) || 0)),
    decisions: sanitizeDecisions(payload.decisions),
    updatedAt: serverTimestamp(),
  };
  if (payload.playerRole) {
    updateData.playerRole = payload.playerRole.slice(0, 64);
  }
  if (payload.currentSceneLabel) {
    updateData.currentSceneLabel = payload.currentSceneLabel.slice(0, 120);
  }

  try {
    await withTimeout(
      updateDoc(doc(db, 'sessions', code, 'participants', participantId), updateData),
      7000
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }
}

export async function submitFirebaseParticipantResult(
  code: string,
  participantId: string,
  participantKey: string,
  payload: {
    playerName: string;
    playerRole?: string;
    totalPoints: number;
    maxPossiblePoints: number;
    correctCount: number;
    totalDecisions: number;
    endingTitle?: string;
    decisions: DecisionRecord[];
  }
): Promise<void> {
  const path = `sessions/${code}/participants/${participantId}`;
  const updateData: Record<string, any> = {
    participantKey,
    playerName: (payload.playerName || 'Participant').trim().slice(0, 64) || 'Participant',
    status: 'completed',
    totalPoints: Math.max(0, Math.min(1_000_000, Number(payload.totalPoints) || 0)),
    maxPossiblePoints: Math.max(0, Math.min(1_000_000, Number(payload.maxPossiblePoints) || 0)),
    correctCount: Math.max(0, Math.min(500, Number(payload.correctCount) || 0)),
    totalDecisions: Math.max(0, Math.min(500, Number(payload.totalDecisions) || 0)),
    decisions: sanitizeDecisions(payload.decisions),
    completedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  if (payload.playerRole) {
    updateData.playerRole = payload.playerRole.slice(0, 64);
  }
  if (payload.endingTitle) {
    updateData.endingTitle = payload.endingTitle.slice(0, 140);
  }

  try {
    await withTimeout(
      updateDoc(doc(db, 'sessions', code, 'participants', participantId), updateData),
      8000
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }
}
