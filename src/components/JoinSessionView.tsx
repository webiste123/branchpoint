import React, { useState, useEffect } from 'react';
import { ArrowRight, Loader2, Play, AlertTriangle, Lock } from 'lucide-react';
import type { Scenario, PlayerProfile } from '../types/scenario';
import { CharacterAvatar } from './CharacterAvatar';
import { DEFAULT_PLAYER_PROFILE } from './CharacterCustomizer';
import { BACKDROPS } from '../data/backdrops';
import { safeFetchJson, decodeScenarioFromStaticShare } from '../utils/api';
import { getFirebaseSession, joinFirebaseSession } from '../utils/firebaseSessions';

const COMPLETED_SESSIONS_KEY = 'branchpoint_completed_sessions_v1';

export function markSessionCompletedLocally(code: string) {
  try {
    const raw = localStorage.getItem(COMPLETED_SESSIONS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(code)) {
      localStorage.setItem(COMPLETED_SESSIONS_KEY, JSON.stringify([...list, code]));
    }
  } catch {}
}

function isSessionCompletedLocally(code: string): boolean {
  try {
    const raw = localStorage.getItem(COMPLETED_SESSIONS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    return list.includes(code);
  } catch {
    return false;
  }
}

interface JoinSessionViewProps {
  initialCode?: string;
  initialStaticPlay?: string;
  isGuestLocked?: boolean;
  defaultProfile: PlayerProfile;
  onStartHostedPlay: (
    scenario: Scenario,
    profile: PlayerProfile,
    code: string,
    participantId: string,
    participantKey?: string
  ) => void;
  onBackHome: () => void;
}

export const JoinSessionView: React.FC<JoinSessionViewProps> = ({
  initialCode = '',
  initialStaticPlay = '',
  isGuestLocked = false,
  defaultProfile,
  onStartHostedPlay,
  onBackHome,
}) => {
  const [pinInput, setPinInput] = useState<string>(initialCode);
  const [loading, setLoading] = useState<boolean>(Boolean(initialCode || initialStaticPlay));
  const [joiningPlay, setJoiningPlay] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [expiredMessage, setExpiredMessage] = useState<string | null>(null);
  const [sessionCode, setSessionCode] = useState<string | null>(null);
  const [sessionBackend, setSessionBackend] = useState<'firebase' | 'api' | null>(null);
  const [isStaticPlayMode, setIsStaticPlayMode] = useState<boolean>(Boolean(initialStaticPlay));
  const [scenario, setScenario] = useState<Scenario | null>(null);

  const [playerName, setPlayerName] = useState<string>('');

  const fetchSession = async (codeToLoad: string) => {
    const clean = codeToLoad.replace(/\s+/g, '');
    if (!clean) {
      setError('Please enter a 6-digit Game PIN.');
      return;
    }

    if (isSessionCompletedLocally(clean)) {
      setExpiredMessage('You have already completed this session. This link has expired.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setExpiredMessage(null);

    try {
      // 1. Primary: Check Firestore session
      try {
        const fbRes = await getFirebaseSession(clean);
        if (fbRes.found) {
          if (fbRes.expired) {
            setExpiredMessage('This session link has expired.');
            return;
          }
          if (fbRes.scenario) {
            setSessionCode(clean);
            setSessionBackend('firebase');
            setIsStaticPlayMode(false);
            setScenario(fbRes.scenario);
            return;
          }
        }
      } catch (fbErr) {
        console.warn('Firestore join lookup fallback to API:', fbErr);
      }

      // 2. Fallback: Check Express backend API
      const result = await safeFetchJson<{
        expired?: boolean;
        session?: { scenario: Scenario };
      }>(`/api/sessions/${clean}?t=${Date.now()}`, {
        cache: 'no-store',
        timeoutMs: 8000,
      });

      if (result.status === 410 || result.data?.expired) {
        setExpiredMessage(result.error || 'This session link has expired.');
        return;
      }
      if (!result.ok || !result.data?.session) {
        throw new Error(
          result.isHtmlFallback
            ? 'Game session not found. Check the 6-digit PIN and try again.'
            : result.error || 'Session not found.'
        );
      }
      setSessionCode(clean);
      setSessionBackend('api');
      setIsStaticPlayMode(false);
      setScenario(result.data.session.scenario);
    } catch (err: any) {
      setError(err?.message || 'Unable to join game session.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (initialStaticPlay) {
      (async () => {
        const decoded = await decodeScenarioFromStaticShare(initialStaticPlay);
        if (cancelled) return;
        if (decoded) {
          setScenario(decoded);
          setSessionCode(`static_${decoded.id}`);
          setSessionBackend(null);
          setIsStaticPlayMode(true);
          setLoading(false);
          return;
        }
        setError('Invalid or corrupted shared scenario link.');
        setLoading(false);
      })();
      return () => {
        cancelled = true;
      };
    }
    if (initialCode) {
      fetchSession(initialCode);
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode, initialStaticPlay]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchSession(pinInput);
  };

  const handleBeginPlay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenario || !sessionCode || joiningPlay) return;

    setJoiningPlay(true);
    setError(null);

    const assignedPlayer = scenario.playerCharacter || defaultProfile || DEFAULT_PLAYER_PROFILE;
    const finalProfile: PlayerProfile = {
      ...assignedPlayer,
      name: playerName.trim() || assignedPlayer.name || 'Participant',
    };

    if (isStaticPlayMode) {
      onStartHostedPlay(scenario, finalProfile, '', `static_${Date.now()}`);
      setJoiningPlay(false);
      return;
    }

    const startLabel = scenario.nodes[scenario.startNodeId]?.chapterLabel || 'Starting';

    if (sessionBackend === 'firebase') {
      try {
        const joined = await joinFirebaseSession(sessionCode, {
          playerName: finalProfile.name,
          playerRole: finalProfile.role || '',
          currentSceneLabel: startLabel,
        });
        onStartHostedPlay(
          scenario,
          finalProfile,
          sessionCode,
          joined.participantId,
          joined.participantKey
        );
      } catch (err: any) {
        setError(err?.message || 'Unable to join session.');
      } finally {
        setJoiningPlay(false);
      }
      return;
    }

    try {
      const result = await safeFetchJson<{ participantId?: string }>(
        `/api/sessions/${sessionCode}/join`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          timeoutMs: 8000,
          body: JSON.stringify({
            playerName: finalProfile.name,
            playerRole: finalProfile.role || '',
            currentSceneLabel: startLabel,
          }),
        }
      );

      if (result.status === 410) {
        setExpiredMessage(result.error || 'This session link has expired.');
        setJoiningPlay(false);
        return;
      }
      const participantId = result.data?.participantId || `p_${Date.now()}`;
      onStartHostedPlay(scenario, finalProfile, sessionCode, participantId);
    } catch {
      onStartHostedPlay(scenario, finalProfile, sessionCode, `p_${Date.now()}`);
    } finally {
      setJoiningPlay(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-9 h-9 animate-spin text-[#46178F] mx-auto" />
          <p className="text-sm font-bold text-[#46178F]">Loading scenario...</p>
        </div>
      </div>
    );
  }

  if (expiredMessage) {
    return (
      <div className="max-w-md mx-auto px-6 py-20">
        <div className="bg-white border-2 border-purple-100 rounded-3xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-purple-100 text-[#46178F] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Session Link Expired
          </h1>
          <p className="text-sm font-medium text-slate-600">{expiredMessage}</p>
        </div>
      </div>
    );
  }

  if (!scenario || !sessionCode) {
    return (
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border-2 border-purple-100 rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#46178F] mb-1">
              Join Live Session
            </p>
            <h1 className="text-3xl font-bold text-slate-900 font-display">
              Enter Game PIN
            </h1>
            <p className="text-sm font-medium text-slate-600 mt-1">
              Enter the 6-digit PIN shared by your facilitator.
            </p>
          </div>

          <form onSubmit={handleJoinSubmit} noValidate className="space-y-4">
            <input
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, ''))}
              className="w-full px-4 py-3.5 text-center text-3xl font-mono font-bold tracking-widest text-[#46178F] bg-[#F7F5FF] border-2 border-purple-200 rounded-2xl focus:outline-none focus:bg-white focus:border-[#46178F]"
            />

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-800">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-extrabold text-white bg-[#46178F] hover:bg-[#5c23b5] border-b-4 border-[#2b0b5e] rounded-2xl active:translate-y-0.5"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {!isGuestLocked && (
            <button
              type="button"
              onClick={onBackHome}
              className="w-full text-xs font-bold text-slate-500 hover:text-[#46178F]"
            >
              Back
            </button>
          )}
        </div>
      </div>
    );
  }

  const assignedPlayer = scenario.playerCharacter || defaultProfile || DEFAULT_PLAYER_PROFILE;

  return (
    <div className="max-w-xl mx-auto px-6 py-12">
      <form
        onSubmit={handleBeginPlay}
        noValidate
        className="bg-white border-2 border-purple-100 rounded-3xl overflow-hidden shadow-sm"
      >
        <div className="relative h-48 bg-slate-900 flex items-end justify-between px-6 pt-6">
          <img
            src={BACKDROPS.boardroom.imageUrl}
            alt="Stage backdrop"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B0740]/90 via-slate-950/30 to-transparent" />
          <div className="relative z-10 pb-4 text-white">
            <h1 dir="auto" className="text-xl font-bold font-display">
              {scenario.topic}
            </h1>
          </div>
          <CharacterAvatar
            appearance={assignedPlayer}
            expression="happy"
            className="w-32 h-40 relative z-10 shrink-0"
            alt={assignedPlayer.name}
          />
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label
              htmlFor="guest-name"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Your Name
            </label>
            <input
              id="guest-name"
              type="text"
              dir="auto"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="w-full px-4 py-3 text-sm font-bold text-slate-900 bg-[#F7F5FF] border-2 border-purple-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#46178F]"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={joiningPlay}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-extrabold text-white bg-[#26890C] hover:bg-[#1f7209] border-b-4 border-[#155205] rounded-2xl transition-all active:translate-y-0.5 disabled:opacity-60"
          >
            {joiningPlay ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-white" />
            )}
            Play Now!
          </button>
        </div>
      </form>
    </div>
  );
};
