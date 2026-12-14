import React, { useState, useEffect } from 'react';
import { ArrowRight, Loader2, Play, AlertTriangle, Lock } from 'lucide-react';
import type { Scenario, PlayerProfile } from '../types/scenario';
import { CharacterAvatar } from './CharacterAvatar';
import { DEFAULT_PLAYER_PROFILE } from './CharacterCustomizer';
import { BACKDROPS } from '../data/backdrops';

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
  isGuestLocked?: boolean;
  defaultProfile: PlayerProfile;
  onStartHostedPlay: (
    scenario: Scenario,
    profile: PlayerProfile,
    code: string,
    participantId: string
  ) => void;
  onBackHome: () => void;
}

export const JoinSessionView: React.FC<JoinSessionViewProps> = ({
  initialCode = '',
  isGuestLocked = false,
  defaultProfile,
  onStartHostedPlay,
  onBackHome,
}) => {
  const [pinInput, setPinInput] = useState<string>(initialCode);
  const [loading, setLoading] = useState<boolean>(Boolean(initialCode));
  const [joiningPlay, setJoiningPlay] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [expiredMessage, setExpiredMessage] = useState<string | null>(null);
  const [sessionCode, setSessionCode] = useState<string | null>(null);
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
      const res = await fetch(`/api/sessions/${clean}?t=${Date.now()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.status === 410 || data?.expired) {
        setExpiredMessage(data?.error || 'This session link has expired.');
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || 'Session not found.');
      }
      setSessionCode(clean);
      setScenario(data.session.scenario);
    } catch (err: any) {
      setError(err?.message || 'Unable to join game session.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      fetchSession(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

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

    try {
      const res = await fetch(`/api/sessions/${sessionCode}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: finalProfile.name,
          playerRole: finalProfile.role || '',
        }),
      });
      const data = await res.json();
      if (res.status === 410) {
        setExpiredMessage(data?.error || 'This session link has expired.');
        setJoiningPlay(false);
        return;
      }
      const participantId = data?.participantId || `p_${Date.now()}`;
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
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
          <p className="text-sm text-slate-600">Loading scenario...</p>
        </div>
      </div>
    );
  }

  if (expiredMessage) {
    return (
      <div className="max-w-md mx-auto px-6 py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Session Link Expired</h1>
          <p className="text-sm text-slate-600">{expiredMessage}</p>
        </div>
      </div>
    );
  }

  if (!scenario || !sessionCode) {
    return (
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div>
            <p className="text-xs font-medium text-blue-600 mb-1">Join Live Session</p>
            <h1 className="text-2xl font-semibold text-slate-900">Enter Game PIN</h1>
            <p className="text-sm text-slate-600 mt-1">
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
              className="w-full px-4 py-3 text-center text-2xl font-mono font-bold tracking-widest text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-600"
            />

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {!isGuestLocked && (
            <button
              type="button"
              onClick={onBackHome}
              className="w-full text-xs text-slate-500 hover:text-slate-900"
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
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm"
      >
        <div className="relative h-48 bg-slate-900 flex items-end justify-between px-6 pt-6">
          <img
            src={BACKDROPS.boardroom.imageUrl}
            alt="Stage backdrop"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
          <div className="relative z-10 pb-4 text-white">
            <h1 className="text-xl font-semibold">{scenario.topic}</h1>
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
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Your Name
            </label>
            <input
              id="guest-name"
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="w-full px-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={joiningPlay}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-60"
          >
            {joiningPlay ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            Play Now
          </button>
        </div>
      </form>
    </div>
  );
};
