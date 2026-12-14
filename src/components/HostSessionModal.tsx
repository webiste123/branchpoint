import React, { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Copy, Check, Users, RefreshCw, Loader2, Lock, AlertTriangle } from 'lucide-react';
import type { Scenario, ParticipantResult } from '../types/scenario';

const HOST_SESSIONS_KEY = 'branchpoint_host_sessions_v1';

function getStoredHostCode(scenarioId: string): string | undefined {
  try {
    const raw = localStorage.getItem(HOST_SESSIONS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    return map[scenarioId];
  } catch {
    return undefined;
  }
}

function setStoredHostCode(scenarioId: string, code: string) {
  try {
    const raw = localStorage.getItem(HOST_SESSIONS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[scenarioId] = code;
    localStorage.setItem(HOST_SESSIONS_KEY, JSON.stringify(map));
  } catch {}
}

function clearStoredHostCode(scenarioId: string) {
  try {
    const raw = localStorage.getItem(HOST_SESSIONS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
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
  const [participants, setParticipants] = useState<ParticipantResult[]>([]);
  const [sessionActive, setSessionActive] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const isPrivatePreviewUrl =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  const createOrReuseSession = useCallback(
    async (forceNew = false) => {
      setLoading(true);
      setError(null);
      try {
        const savedCode = forceNew ? undefined : getStoredHostCode(scenario.id);
        const res = await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenario, code: savedCode, forceNew }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Could not start live session.');
        setStoredHostCode(scenario.id, data.code);
        setCode(data.code);
        setParticipants(data.session?.participants || []);
        setSessionActive(data.session?.isActive !== false);
      } catch (err: any) {
        setError(err?.message || 'Unable to host session.');
      } finally {
        setLoading(false);
      }
    },
    [scenario]
  );

  useEffect(() => {
    createOrReuseSession(false);
  }, [createOrReuseSession]);

  const fetchResults = useCallback(async () => {
    if (!code) return;
    try {
      const res = await fetch(`/api/sessions/${code}/results?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setParticipants(data.participants || []);
        if (typeof data.isActive === 'boolean') {
          setSessionActive(data.isActive);
        }
      }
    } catch {}
  }, [code]);

  useEffect(() => {
    if (!code) return;
    fetchResults();
    const interval = setInterval(fetchResults, 2000);
    return () => clearInterval(interval);
  }, [code, fetchResults]);

  const joinUrl = code ? `${window.location.origin}/?join=${code}` : '';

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
      await fetch(`/api/sessions/${code}/end`, { method: 'POST' });
      clearStoredHostCode(scenario.id);
      setSessionActive(false);
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-blue-600">Live Participant Session</p>
            <h2 className="text-lg font-semibold text-slate-900 truncate">
              {scenario.topic}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {isPrivatePreviewUrl && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Private Preview Mode:</span> Links created from
                the <span className="font-mono">ais-dev</span> workspace preview require your
                Google sign-in for security. Publish or open your public Shared App URL before
                sharing the QR code so external players can join without logging in.
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
              <p className="text-sm text-slate-600">Preparing QR code & live Game PIN...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
              {error}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              {/* Left: Scannable QR Code */}
              <div className="md:col-span-5 flex flex-col items-center p-5 rounded-xl bg-slate-50 border border-slate-200">
                {sessionActive ? (
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
                    <QRCodeSVG value={joinUrl} size={184} level="M" />
                  </div>
                ) : (
                  <div className="w-[184px] h-[184px] rounded-xl bg-slate-200 flex flex-col items-center justify-center text-slate-600 text-xs gap-2">
                    <Lock className="w-6 h-6" />
                    <span>Session Link Expired</span>
                  </div>
                )}
                <p className="text-xs text-slate-500 mt-3 text-center">
                  {sessionActive
                    ? 'Link expires automatically after the session or when ended.'
                    : 'Create a new PIN below to host another session.'}
                </p>
              </div>

              {/* Right: Game PIN, Link & Controls */}
              <div className="md:col-span-7 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-1">Game PIN</div>
                    <div className="text-4xl font-mono font-bold tracking-widest text-slate-900 tabular-nums">
                      {code?.slice(0, 3)} {code?.slice(3)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sessionActive ? (
                      <button
                        type="button"
                        onClick={handleEndSession}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        End Session
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => createOrReuseSession(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                      >
                        New Session PIN
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Join Link</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={joinUrl}
                      className="flex-1 px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>
                    {scenario.timed
                      ? `Timed · ${scenario.secondsPerDecision}s`
                      : 'Untimed'}{' '}
                    · {scenario.pointsPerCorrect} pts / question
                  </span>
                  {sessionActive && (
                    <button
                      type="button"
                      onClick={() => createOrReuseSession(true)}
                      className="text-blue-600 hover:underline font-medium"
                    >
                      Reset PIN
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Live Kahoot-Style Participant Leaderboard */}
          {!loading && !error && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-500" />
                  Live Participant Leaderboard ({participants.length})
                </h3>
                <button
                  type="button"
                  onClick={fetchResults}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh
                </button>
              </div>

              {participants.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                  Waiting for participants to join. Players appear here immediately when they
                  start and update live after each decision.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {participants.map((p, idx) => (
                    <div
                      key={p.id}
                      className="px-4 py-3 flex items-center justify-between gap-4 bg-white"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {p.playerName}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {p.status === 'playing' ? 'Playing now' : p.endingTitle}
                          </div>
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-sm font-bold text-slate-900">
                          {p.totalPoints} pts
                        </div>
                        <div className="text-xs text-emerald-700">
                          {p.correctCount}/{p.totalDecisions} correct
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
