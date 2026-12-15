import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Copy,
  Check,
  Users,
  RefreshCw,
  Loader2,
  Lock,
  AlertTriangle,
  BarChart3,
  ListChecks,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { Scenario, ParticipantResult, StoryNode } from '../types/scenario';
import { safeFetchJson, encodeScenarioForStaticShare } from '../utils/api';
import {
  createOrReuseFirebaseSession,
  subscribeToFirebaseSession,
  endFirebaseSession,
} from '../utils/firebaseSessions';

class QrErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function getUtf8ByteLength(text: string): number {
  try {
    return new TextEncoder().encode(text).length;
  } catch {
    return text.length * 2;
  }
}

const HOST_SESSIONS_KEY = 'branchpoint_host_sessions_v1';

const OPTION_BAR_COLORS = [
  'bg-[#E21B3C]',
  'bg-[#1368CE]',
  'bg-[#D89E00]',
  'bg-[#26890C]',
];

interface StoredHostInfo {
  code: string;
  hostKey?: string;
}

function getStoredHostInfo(scenarioId: string): StoredHostInfo | undefined {
  try {
    const raw = localStorage.getItem(HOST_SESSIONS_KEY);
    const map: Record<string, string | StoredHostInfo> = raw ? JSON.parse(raw) : {};
    const entry = map[scenarioId];
    if (!entry) return undefined;
    if (typeof entry === 'string') return { code: entry };
    if (entry.code) return entry;
    return undefined;
  } catch {
    return undefined;
  }
}

function setStoredHostInfo(scenarioId: string, code: string, hostKey?: string) {
  try {
    const raw = localStorage.getItem(HOST_SESSIONS_KEY);
    const map: Record<string, string | StoredHostInfo> = raw ? JSON.parse(raw) : {};
    map[scenarioId] = hostKey ? { code, hostKey } : { code };
    localStorage.setItem(HOST_SESSIONS_KEY, JSON.stringify(map));
  } catch {}
}

function clearStoredHostInfo(scenarioId: string) {
  try {
    const raw = localStorage.getItem(HOST_SESSIONS_KEY);
    const map: Record<string, string | StoredHostInfo> = raw ? JSON.parse(raw) : {};
    delete map[scenarioId];
    localStorage.setItem(HOST_SESSIONS_KEY, JSON.stringify(map));
  } catch {}
}

interface HostSessionModalProps {
  scenario: Scenario;
  onClose: () => void;
}

export const HostSessionModal: React.FC<HostSessionModalProps> = ({
  scenario,
  onClose,
}) => {
  const [code, setCode] = useState<string | null>(null);
  const [hostKey, setHostKey] = useState<string | undefined>(undefined);
  const [hostingBackend, setHostingBackend] = useState<'firebase' | 'api' | null>(null);
  const [participants, setParticipants] = useState<ParticipantResult[]>([]);
  const [sessionActive, setSessionActive] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [staticFallbackUrl, setStaticFallbackUrl] = useState<string | null>(null);
  const [fallbackReason, setFallbackReason] = useState<'static' | 'timeout' | 'unreachable' | null>(null);
  const [staticMediaStripped, setStaticMediaStripped] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [liveTab, setLiveTab] = useState<'questions' | 'participants'>('questions');
  const [expandedParticipantIds, setExpandedParticipantIds] = useState<Record<string, boolean>>({});

  const requestIdRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const pollInFlightRef = useRef(false);

  const isPrivatePreviewUrl =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  const baseAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  const activateOfflineFallback = useCallback(
    async (reason: 'static' | 'timeout' | 'unreachable'): Promise<boolean> => {
      const { encoded, strippedCustomMedia } = await encodeScenarioForStaticShare(scenario);
      if (!encoded) return false;
      setCode(null);
      setStaticFallbackUrl(`${baseAppUrl}#play=${encoded}`);
      setFallbackReason(reason);
      setStaticMediaStripped(strippedCustomMedia);
      setError(null);
      return true;
    },
    [scenario, baseAppUrl]
  );

  const createOrReuseSession = useCallback(
    async (forceNew = false) => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const currentReqId = ++requestIdRef.current;

      setLoading(true);
      setError(null);
      setStaticFallbackUrl(null);
      setFallbackReason(null);
      setStaticMediaStripped(false);
      if (forceNew) {
        setCode(null);
        setHostKey(undefined);
        setHostingBackend(null);
      }

      try {
        const stored = forceNew ? undefined : getStoredHostInfo(scenario.id);

        // 1. Primary: Live Firebase Firestore session (login-free, works on GitHub Pages & everywhere)
        try {
          const fbSession = await createOrReuseFirebaseSession({
            scenario,
            savedCode: stored?.code,
            savedHostKey: stored?.hostKey,
            forceNew,
          });
          if (requestIdRef.current !== currentReqId || controller.signal.aborted) {
            return;
          }
          setStoredHostInfo(scenario.id, fbSession.code, fbSession.hostKey);
          setCode(fbSession.code);
          setHostKey(fbSession.hostKey);
          setHostingBackend('firebase');
          setSessionActive(fbSession.isActive);
          setStaticMediaStripped(fbSession.mediaTrimmed);
          return;
        } catch (fbErr) {
          if (requestIdRef.current !== currentReqId || controller.signal.aborted) {
            return;
          }
          console.warn('Firestore session unavailable, checking backend API:', fbErr);
        }

        // 2. Secondary: Full app Express/WebSocket server API
        const result = await safeFetchJson<{
          code: string;
          session: { participants: ParticipantResult[]; isActive?: boolean };
        }>('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenario, code: stored?.code, forceNew }),
          signal: controller.signal,
          timeoutMs: 7000,
        });

        if (requestIdRef.current !== currentReqId || result.isAborted) {
          return;
        }

        const shouldFallback =
          result.isHtmlFallback ||
          result.isTimeout ||
          result.isNetworkError ||
          result.status >= 500 ||
          result.status === 413;

        if (shouldFallback) {
          const reason = result.isHtmlFallback
            ? 'static'
            : result.isTimeout
            ? 'timeout'
            : 'unreachable';
          const ok = await activateOfflineFallback(reason);
          if (requestIdRef.current !== currentReqId) return;
          if (ok) return;
          throw new Error(
            result.error || 'Could not reach live server or package this scenario for offline sharing.'
          );
        }

        if (!result.ok || !result.data?.code) {
          throw new Error(result.error || 'Could not start live session.');
        }

        setStoredHostInfo(scenario.id, result.data.code);
        setCode(result.data.code);
        setHostKey(undefined);
        setHostingBackend('api');
        setParticipants(result.data.session?.participants || []);
        setSessionActive(result.data.session?.isActive !== false);
      } catch (err: any) {
        if (requestIdRef.current !== currentReqId || controller.signal.aborted) {
          return;
        }
        setError(err?.message || 'Unable to generate Game PIN and QR code.');
      } finally {
        if (requestIdRef.current === currentReqId) {
          setLoading(false);
        }
      }
    },
    [scenario, activateOfflineFallback]
  );

  useEffect(() => {
    createOrReuseSession(false);
    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
    };
  }, [createOrReuseSession]);

  const fetchResults = useCallback(async () => {
    if (!code || hostingBackend !== 'api' || pollInFlightRef.current) return;
    pollInFlightRef.current = true;
    try {
      const result = await safeFetchJson<{
        participants: ParticipantResult[];
        isActive?: boolean;
      }>(`/api/sessions/${code}/results?t=${Date.now()}`, {
        cache: 'no-store',
        timeoutMs: 5000,
      });
      if (result.ok && result.data) {
        setParticipants(result.data.participants || []);
        if (typeof result.data.isActive === 'boolean') {
          setSessionActive(result.data.isActive);
        }
      }
    } catch {
      // Resilient polling skips transient timeouts without breaking UI
    } finally {
      pollInFlightRef.current = false;
    }
  }, [code, hostingBackend]);

  // Real-time Firestore listener (primary) or WebSocket + polling (API fallback)
  useEffect(() => {
    if (!code || !hostingBackend) return;

    if (hostingBackend === 'firebase') {
      const unsubscribe = subscribeToFirebaseSession(code, {
        onParticipants: (list) => setParticipants(list),
        onSessionStatus: (active) => setSessionActive(active),
        onError: (err) => console.warn('Live listener error:', err),
      });
      return unsubscribe;
    }

    fetchResults();

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closedByUnmount = false;

    const connectWs = () => {
      try {
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${wsProtocol}//${window.location.host}/ws/sessions?code=${encodeURIComponent(code)}`;
        ws = new WebSocket(wsUrl);
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg?.type === 'session:state') {
              setParticipants(msg.participants || []);
              if (typeof msg.isActive === 'boolean') {
                setSessionActive(msg.isActive);
              }
            }
          } catch {}
        };
        ws.onclose = () => {
          if (!closedByUnmount) {
            reconnectTimer = window.setTimeout(connectWs, 3000);
          }
        };
      } catch {}
    };

    connectWs();
    const pollInterval = window.setInterval(fetchResults, 4000);

    return () => {
      closedByUnmount = true;
      window.clearInterval(pollInterval);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [code, hostingBackend, fetchResults]);

  const joinUrl = staticFallbackUrl || (code ? `${baseAppUrl}?join=${code}` : '');

  const handleCopyLink = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleEndSession = async () => {
    if (!code) return;
    try {
      if (hostingBackend === 'firebase' && hostKey) {
        const ok = await endFirebaseSession(code, hostKey);
        if (ok) {
          clearStoredHostInfo(scenario.id);
          setSessionActive(false);
        }
        return;
      }
      const res = await safeFetchJson(`/api/sessions/${code}/end`, {
        method: 'POST',
        timeoutMs: 6000,
      });
      if (res.ok) {
        clearStoredHostInfo(scenario.id);
        setSessionActive(false);
      }
    } catch {}
  };

  // Ordered decision scenes for Kahoot-style breakdown
  const decisionScenes: StoryNode[] = useMemo(() => {
    const order =
      scenario.nodeOrder && scenario.nodeOrder.length > 0
        ? scenario.nodeOrder.filter((id) => Boolean(scenario.nodes[id]))
        : Object.keys(scenario.nodes);
    const missing = Object.keys(scenario.nodes).filter((id) => !order.includes(id));
    return [...order, ...missing]
      .map((id) => scenario.nodes[id])
      .filter((n) => n && !n.isEnding && (n.choices?.length || 0) > 0);
  }, [scenario]);

  // Live latest answer events across all participants
  const liveAnswerEvents = useMemo(() => {
    const events: {
      key: string;
      playerName: string;
      sceneLabel: string;
      choiceLabel: string;
      isCorrect: boolean;
      timedOut: boolean;
      pointsEarned: number;
    }[] = [];
    participants.forEach((p) => {
      (p.decisions || []).forEach((d, idx) => {
        events.push({
          key: `${p.id}_${d.nodeId}_${idx}`,
          playerName: p.playerName,
          sceneLabel: d.chapterLabel,
          choiceLabel: d.choiceLabel,
          isCorrect: d.isCorrect,
          timedOut: d.timedOut,
          pointsEarned: d.pointsEarned,
        });
      });
    });
    return events.reverse().slice(0, 8);
  }, [participants]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B0740]/70 backdrop-blur-sm">
      <div className="w-full max-w-4xl bg-white border-2 border-purple-200 rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-purple-100 bg-[#46178F] text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-purple-200">
              {staticFallbackUrl ? 'Static QR Share Mode' : 'Live Kahoot-Style Session'}
            </p>
            <h2 className="text-lg font-bold truncate font-display">{scenario.topic}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-purple-200 hover:text-white rounded-xl hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {isPrivatePreviewUrl && !staticFallbackUrl && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Private Preview Mode:</span> Links created from the{' '}
                <span className="font-mono">ais-dev</span> workspace preview require your Google
                sign-in. Open your public Shared App URL before sharing so external participants can
                join without signing in.
              </div>
            </div>
          )}

          {staticFallbackUrl && (
            <div className="p-3.5 rounded-2xl bg-purple-50 border-2 border-purple-200 text-xs text-[#46178F] flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 flex-1 min-w-[220px]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    {fallbackReason === 'timeout'
                      ? 'Live Server Timed Out:'
                      : fallbackReason === 'unreachable'
                      ? 'Live Server Unreachable:'
                      : 'Static Hosting Mode:'}
                  </span>{' '}
                  {fallbackReason === 'static'
                    ? 'Your current host does not run a live backend API, so a self-contained solo-play QR/link was generated instead'
                    : 'Could not reach the live game server in time, so an offline solo-play QR/link was generated instead'}
                  {staticMediaStripped
                    ? ' (uploaded images were omitted to fit the link).'
                    : '.'}{' '}
                  To see participants&apos; answers live, host from the active app server.
                </div>
              </div>
              {fallbackReason !== 'static' && (
                <button
                  type="button"
                  onClick={() => createOrReuseSession(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-white bg-[#46178F] rounded-xl hover:bg-[#5c23b5] shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Live Server
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#46178F] mx-auto" />
              <p className="text-sm font-semibold text-slate-600">
                Preparing QR code & live Game PIN...
              </p>
              <button
                type="button"
                onClick={async () => {
                  if (activeAbortRef.current) activeAbortRef.current.abort();
                  requestIdRef.current++;
                  const ok = await activateOfflineFallback('unreachable');
                  setLoading(false);
                  if (!ok) setError('Could not package this scenario for offline sharing.');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#46178F] bg-purple-50 border border-purple-200 rounded-xl hover:bg-purple-100"
              >
                Use Offline Share Link Now
              </button>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-200 text-sm font-semibold text-rose-800 flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => createOrReuseSession(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold text-white bg-[#46178F] rounded-xl hover:bg-[#5c23b5]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setLoading(true);
                    const ok = await activateOfflineFallback('unreachable');
                    setLoading(false);
                    if (!ok) setError('Could not package this scenario for offline sharing.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#46178F] bg-white border border-purple-200 rounded-xl hover:bg-purple-50"
                >
                  Offline Link
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              {/* Left: Scannable QR Code */}
              <div className="md:col-span-5 flex flex-col items-center p-5 rounded-2xl bg-[#F7F5FF] border-2 border-purple-100">
                {sessionActive || staticFallbackUrl ? (
                  joinUrl && getUtf8ByteLength(joinUrl) <= 2400 ? (
                    <QrErrorBoundary
                      key={joinUrl}
                      fallback={
                        <div className="w-[184px] h-[184px] p-4 rounded-2xl bg-white border-2 border-purple-200 flex flex-col items-center justify-center text-center text-[#46178F] text-xs font-bold gap-2">
                          <span>Play Link Ready</span>
                          <span className="text-[11px] font-medium text-slate-500">
                            Use Copy Link on the right to share this scenario.
                          </span>
                        </div>
                      }
                    >
                      <div className="p-3 bg-white rounded-2xl border-2 border-purple-200 shadow-sm">
                        <QRCodeSVG value={joinUrl} size={184} level="L" />
                      </div>
                    </QrErrorBoundary>
                  ) : (
                    <div className="w-[184px] h-[184px] p-4 rounded-2xl bg-white border-2 border-purple-200 flex flex-col items-center justify-center text-center text-[#46178F] text-xs font-bold gap-2">
                      <span>Play Link Ready</span>
                      <span className="text-[11px] font-medium text-slate-500">
                        This scenario is too detailed for a QR code on static hosting—use Copy Link
                        on the right to share.
                      </span>
                    </div>
                  )
                ) : (
                  <div className="w-[184px] h-[184px] rounded-2xl bg-slate-200 flex flex-col items-center justify-center text-slate-600 text-xs font-bold gap-2">
                    <Lock className="w-6 h-6" />
                    <span>Session Link Expired</span>
                  </div>
                )}
                <p className="text-xs font-medium text-slate-500 mt-3 text-center">
                  {staticFallbackUrl
                    ? getUtf8ByteLength(joinUrl) <= 2400
                      ? 'Scan to play solo on any phone.'
                      : 'Share the copied link with participants.'
                    : sessionActive
                    ? 'Link expires automatically after the session or when ended.'
                    : 'Create a new PIN below to host another session.'}
                </p>
              </div>

              {/* Right: Game PIN, Link & Controls */}
              <div className="md:col-span-7 space-y-4">
                {!staticFallbackUrl && code && (
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-500 mb-1">Game PIN</div>
                      <div className="text-4xl font-mono font-bold tracking-widest text-[#46178F] tabular-nums">
                        {code.slice(0, 3)} {code.slice(3)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sessionActive ? (
                        <button
                          type="button"
                          onClick={handleEndSession}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 border-2 border-rose-200 rounded-xl hover:bg-rose-100"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          End Session
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => createOrReuseSession(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-white bg-[#46178F] rounded-xl hover:bg-[#5c23b5]"
                        >
                          New Session PIN
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold text-slate-500 mb-1">Join Link</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={joinUrl}
                      className="flex-1 px-3 py-2 text-xs font-mono text-slate-700 bg-[#F7F5FF] border-2 border-purple-100 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold text-white bg-[#46178F] rounded-xl hover:bg-[#5c23b5] whitespace-nowrap"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied!' : 'Copy Link'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 pt-1">
                  <span>
                    {scenario.timed
                      ? `Timed · ${scenario.secondsPerDecision}s`
                      : 'Untimed'}{' '}
                    · {scenario.pointsPerCorrect} pts / question
                  </span>
                  {!staticFallbackUrl && sessionActive && (
                    <button
                      type="button"
                      onClick={() => createOrReuseSession(true)}
                      className="text-[#46178F] hover:underline font-bold"
                    >
                      Reset PIN
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* LIVE KAHOOT & QUIZIZZ ANSWERS DASHBOARD */}
          {!loading && !error && !staticFallbackUrl && (
            <div className="pt-5 border-t-2 border-purple-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-purple-100/80 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setLiveTab('questions')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                        liveTab === 'questions'
                          ? 'bg-[#46178F] text-white shadow-xs'
                          : 'text-slate-700 hover:text-[#46178F]'
                      }`}
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      Live Question Answers
                    </button>
                    <button
                      type="button"
                      onClick={() => setLiveTab('participants')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                        liveTab === 'participants'
                          ? 'bg-[#46178F] text-white shadow-xs'
                          : 'text-slate-700 hover:text-[#46178F]'
                      }`}
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      Participants & Answers ({participants.length})
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={fetchResults}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#46178F] hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>

              {/* Recent Live Answers Feed */}
              {liveAnswerEvents.length > 0 && (
                <div className="p-3 rounded-2xl bg-[#F7F5FF] border border-purple-200/70 space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#46178F]">
                    Live Answer Stream
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {liveAnswerEvents.slice(0, 4).map((ev) => (
                      <div
                        key={ev.key}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-purple-100 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-slate-900">{ev.playerName}</span>
                          <span className="text-slate-500"> · {ev.sceneLabel}: </span>
                          <span className="text-slate-700 font-medium">
                            {ev.timedOut ? 'Timed out' : `“${ev.choiceLabel}”`}
                          </span>
                        </div>
                        {ev.isCorrect ? (
                          <span className="text-[#26890C] font-extrabold shrink-0">
                            +{ev.pointsEarned}
                          </span>
                        ) : (
                          <span className="text-rose-600 font-bold shrink-0">0 pts</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {participants.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#F7F5FF] border-2 border-dashed border-purple-200 text-center space-y-1">
                  <Users className="w-6 h-6 text-[#46178F] mx-auto mb-1" />
                  <p className="text-sm font-bold text-slate-800">
                    Waiting for participants to join
                  </p>
                  <p className="text-xs text-slate-500">
                    Answers and live scores update automatically here the moment each player chooses!
                  </p>
                </div>
              ) : liveTab === 'questions' ? (
                /* KAHOOT-STYLE LIVE QUESTION BREAKDOWN */
                <div className="space-y-4">
                  {decisionScenes.map((scene, sIdx) => {
                    const answersForScene = participants
                      .map((p) => ({
                        player: p,
                        decision: p.decisions?.find((d) => d.nodeId === scene.id),
                      }))
                      .filter((item) => Boolean(item.decision));

                    const totalAnswers = answersForScene.length;
                    const correctAnswers = answersForScene.filter(
                      (a) => a.decision?.isCorrect
                    ).length;
                    const accuracyPct =
                      totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0;
                    const timedOutPlayers = answersForScene
                      .filter((a) => a.decision?.timedOut)
                      .map((a) => a.player.playerName);

                    return (
                      <div
                        key={scene.id}
                        className="p-4 rounded-2xl border-2 border-purple-100 bg-[#F7F5FF]/60 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-extrabold uppercase text-[#46178F]">
                              Question {sIdx + 1}
                            </span>
                            <h3 className="text-sm font-bold text-slate-900">
                              {scene.chapterLabel}
                            </h3>
                          </div>
                          <div className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                            {totalAnswers}/{participants.length} answered ·{' '}
                            <span className="text-[#26890C]">{accuracyPct}% correct</span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {(scene.choices || []).map((choice, cIdx) => {
                            const pickers = answersForScene
                              .filter(
                                (a) =>
                                  !a.decision?.timedOut && a.decision?.choiceId === choice.id
                              )
                              .map((a) => a.player.playerName);
                            const pct =
                              totalAnswers > 0
                                ? Math.round((pickers.length / totalAnswers) * 100)
                                : 0;
                            const barColor =
                              OPTION_BAR_COLORS[cIdx % OPTION_BAR_COLORS.length];

                            return (
                              <div
                                key={choice.id}
                                className="p-3 rounded-xl bg-white border border-purple-100 space-y-1.5"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-2 min-w-0">
                                    <span
                                      className={`w-3 h-3 rounded-sm shrink-0 mt-1 ${barColor}`}
                                    />
                                    <span
                                      dir="auto"
                                      className="text-xs font-bold text-slate-900 leading-snug"
                                    >
                                      “{choice.label || `Option ${cIdx + 1}`}”
                                    </span>
                                    {choice.isCorrect && (
                                      <CheckCircle2 className="w-4 h-4 text-[#26890C] shrink-0" />
                                    )}
                                  </div>
                                  <span className="text-xs font-mono font-bold text-slate-700 shrink-0 tabular-nums">
                                    {pickers.length} ({pct}%)
                                  </span>
                                </div>

                                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full transition-all duration-300 ${barColor}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>

                                {pickers.length > 0 && (
                                  <div className="text-[11px] font-semibold text-slate-500">
                                    Picked by: {pickers.join(', ')}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {timedOutPlayers.length > 0 && (
                            <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5 px-1">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              Timed out: {timedOutPlayers.join(', ')}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* QUIZIZZ-STYLE PARTICIPANT LEADERBOARD + ANSWER MATRIX */
                <div className="border-2 border-purple-100 rounded-2xl overflow-hidden divide-y divide-purple-100">
                  {participants.map((p, idx) => {
                    const isExpanded = Boolean(expandedParticipantIds[p.id]);
                    const pDecisions = p.decisions || [];
                    return (
                      <div key={p.id} className="bg-white">
                        <div
                          onClick={() =>
                            setExpandedParticipantIds((prev) => ({
                              ...prev,
                              [p.id]: !prev[p.id],
                            }))
                          }
                          className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-[#F7F5FF]/60"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-xl bg-[#46178F] text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                                {p.playerName}
                                {pDecisions.length > 0 &&
                                  (isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                                  ))}
                              </div>
                              <div className="text-xs font-medium text-slate-500 truncate">
                                {p.status === 'playing'
                                  ? `Playing · ${p.currentSceneLabel || 'Active'}`
                                  : `Finished · ${p.endingTitle}`}
                              </div>
                            </div>
                          </div>

                          {/* Live Per-Question Answer Indicators */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {pDecisions.map((d, dIdx) => (
                              <span
                                key={`${d.nodeId}_${dIdx}`}
                                title={`${d.chapterLabel}: ${d.choiceLabel}`}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                  d.timedOut
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : d.isCorrect
                                    ? 'bg-emerald-50 text-[#26890C] border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                Q{dIdx + 1}
                                {d.timedOut ? (
                                  <Clock className="w-3 h-3" />
                                ) : d.isCorrect ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : (
                                  <XCircle className="w-3 h-3" />
                                )}
                              </span>
                            ))}
                          </div>

                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-sm font-bold text-[#46178F]">
                              {p.totalPoints} pts
                            </div>
                            <div className="text-xs font-bold text-[#26890C]">
                              {p.correctCount}/{p.totalDecisions} correct
                            </div>
                          </div>
                        </div>

                        {/* Expanded Exact Spoken Answers List */}
                        {isExpanded && pDecisions.length > 0 && (
                          <div className="px-4 pb-3.5 pt-1 bg-[#F7F5FF]/70 space-y-1.5 border-t border-purple-100">
                            {pDecisions.map((d, dIdx) => (
                              <div
                                key={`${d.nodeId}_${dIdx}`}
                                className="flex items-start justify-between gap-3 text-xs p-2 rounded-xl bg-white border border-purple-100"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-[#46178F]">
                                    {d.chapterLabel}:
                                  </span>{' '}
                                  <span dir="auto" className="text-slate-800 font-medium">
                                    {d.timedOut ? 'Timed out' : `“${d.choiceLabel}”`}
                                  </span>
                                </div>
                                <span
                                  className={`font-mono font-bold shrink-0 ${
                                    d.isCorrect ? 'text-[#26890C]' : 'text-rose-600'
                                  }`}
                                >
                                  {d.isCorrect ? `+${d.pointsEarned}` : '0'} pts
                                </span>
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
          )}
        </div>
      </div>
    </div>
  );
};
