/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import type { Scenario, PlayerProfile, CompletedRun } from './types/scenario';
import {
  CharacterCustomizer,
  DEFAULT_PLAYER_PROFILE,
} from './components/CharacterCustomizer';
import { ScenarioLibrary } from './components/ScenarioLibrary';
import { FacilitatorStudio } from './components/FacilitatorStudio';
import { StoryPlayer } from './components/StoryPlayer';
import { FinalDebrief } from './components/FinalDebrief';
import { ResultsHistory } from './components/ResultsHistory';
import { HostSessionModal } from './components/HostSessionModal';
import { JoinSessionView, markSessionCompletedLocally } from './components/JoinSessionView';

type AppView =
  | 'library'
  | 'facilitator'
  | 'character'
  | 'results'
  | 'playing'
  | 'debrief'
  | 'join';

const STORAGE_KEYS = {
  PROFILE: 'branchpoint_player_profile_v3',
  SCENARIOS: 'branchpoint_scenarios_v3',
  SAVED_TOPICS: 'branchpoint_saved_topics_v3',
  RUN_HISTORY: 'branchpoint_completed_runs_v3',
};

export default function App() {
  const urlJoinCode =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('join') || ''
      : '';

  const isGuestLocked = Boolean(urlJoinCode);

  const [view, setView] = useState<AppView>(urlJoinCode ? 'join' : 'library');

  const [playerProfile, setPlayerProfile] = useState<PlayerProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PROFILE);
      return saved ? { ...DEFAULT_PLAYER_PROFILE, ...JSON.parse(saved) } : DEFAULT_PLAYER_PROFILE;
    } catch {
      return DEFAULT_PLAYER_PROFILE;
    }
  });

  const [scenarios, setScenarios] = useState<Scenario[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SCENARIOS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [savedTopics, setSavedTopics] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SAVED_TOPICS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [completedRuns, setCompletedRuns] = useState<CompletedRun[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.RUN_HISTORY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeScenario, setActiveScenario] = useState<Scenario | null>(null);
  const [editingScenario, setEditingScenario] = useState<Scenario | null>(null);
  const [isEditingInStudio, setIsEditingInStudio] = useState<boolean>(false);
  const [studioDraftScenario, setStudioDraftScenario] = useState<Scenario | null>(null);
  const [headerSavedFeedback, setHeaderSavedFeedback] = useState<boolean>(false);

  const [exitReturnView, setExitReturnView] = useState<'library' | 'facilitator'>('library');
  const [activeRun, setActiveRun] = useState<CompletedRun | null>(null);
  const [playSessionKey, setPlaySessionKey] = useState<number>(1);

  // QR Hosting & Participant Join state
  const [hostingScenario, setHostingScenario] = useState<Scenario | null>(null);
  const [joinedSessionCode, setJoinedSessionCode] = useState<string | null>(null);
  const [joinedParticipantId, setJoinedParticipantId] = useState<string | null>(null);
  const [joinedParticipantProfile, setJoinedParticipantProfile] =
    useState<PlayerProfile | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(playerProfile));
    } catch {}
  }, [playerProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SCENARIOS, JSON.stringify(scenarios));
    } catch {}
  }, [scenarios]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SAVED_TOPICS, JSON.stringify(savedTopics));
    } catch {}
  }, [savedTopics]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.RUN_HISTORY, JSON.stringify(completedRuns));
    } catch {}
  }, [completedRuns]);

  const handleAddTopic = (topic: string) => {
    const clean = topic.trim();
    if (!clean) return;
    setSavedTopics((prev) =>
      prev.some((t) => t.toLowerCase() === clean.toLowerCase()) ? prev : [clean, ...prev]
    );
  };

  const handleDeleteTopic = (topic: string) => {
    setSavedTopics((prev) => prev.filter((t) => t !== topic));
  };

  const handleSaveScenario = useCallback((scenario: Scenario) => {
    setScenarios((prev) => {
      const exists = prev.some((s) => s.id === scenario.id);
      if (exists) {
        return prev.map((s) => (s.id === scenario.id ? scenario : s));
      }
      return [scenario, ...prev];
    });
    setEditingScenario(scenario);
  }, []);

  const handleDeleteScenario = (scenarioId: string) => {
    setScenarios((prev) => prev.filter((s) => s.id !== scenarioId));
  };

  const handleToggleScenarioTimed = (scenarioId: string) => {
    setScenarios((prev) =>
      prev.map((s) => (s.id === scenarioId ? { ...s, timed: !s.timed } : s))
    );
  };

  const handleUpdateScenarioPoints = (scenarioId: string, points: number) => {
    setScenarios((prev) =>
      prev.map((s) => (s.id === scenarioId ? { ...s, pointsPerCorrect: points } : s))
    );
  };

  const handleStartScenario = (
    scenario: Scenario,
    returnTo: 'library' | 'facilitator' = 'library'
  ) => {
    if (isGuestLocked) return;
    setJoinedSessionCode(null);
    setJoinedParticipantId(null);
    setJoinedParticipantProfile(null);
    setExitReturnView(returnTo);
    setActiveScenario(scenario);
    if (returnTo === 'facilitator') {
      setEditingScenario(scenario);
    }
    setPlaySessionKey((k) => k + 1);
    setView('playing');
  };

  const handleStartHostedPlay = (
    scenario: Scenario,
    participant: PlayerProfile,
    code: string,
    participantId: string
  ) => {
    setJoinedSessionCode(code);
    setJoinedParticipantId(participantId);
    setJoinedParticipantProfile(participant);
    setActiveScenario(scenario);
    setPlaySessionKey((k) => k + 1);
    setView('playing');
  };

  const handleHostedProgress = useCallback(
    async (stats: {
      totalPoints: number;
      maxPossiblePoints: number;
      correctCount: number;
      totalDecisions: number;
    }) => {
      if (!joinedSessionCode || !joinedParticipantId) return;
      try {
        await fetch(`/api/sessions/${joinedSessionCode}/progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            participantId: joinedParticipantId,
            playerName: joinedParticipantProfile?.name || 'Participant',
            playerRole: joinedParticipantProfile?.role || '',
            status: 'playing',
            ...stats,
          }),
        });
      } catch {}
    },
    [joinedSessionCode, joinedParticipantId, joinedParticipantProfile]
  );

  const handleEditScenario = (scenario: Scenario) => {
    if (isGuestLocked) return;
    setEditingScenario(scenario);
    setView('facilitator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenNewScenario = () => {
    if (isGuestLocked) return;
    setEditingScenario(null);
    setIsEditingInStudio(false);
    setStudioDraftScenario(null);
    setView('facilitator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHeaderPrimaryClick = () => {
    if (view === 'facilitator' && isEditingInStudio && studioDraftScenario) {
      handleSaveScenario(studioDraftScenario);
      setHeaderSavedFeedback(true);
      setTimeout(() => setHeaderSavedFeedback(false), 1400);
      return;
    }
    handleOpenNewScenario();
  };

  const handleCompleteRun = async (run: CompletedRun) => {
    if (!joinedSessionCode) {
      setCompletedRuns((prev) => [run, ...prev].slice(0, 30));
    }
    setActiveRun(run);
    setView('debrief');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (joinedSessionCode) {
      markSessionCompletedLocally(joinedSessionCode);
      try {
        await fetch(`/api/sessions/${joinedSessionCode}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            participantId: joinedParticipantId,
            playerName: run.playerName,
            playerRole: run.playerRole,
            totalPoints: run.totalPoints,
            maxPossiblePoints: run.maxPossiblePoints,
            correctCount: run.correctCount,
            totalDecisions: run.totalDecisions,
            endingTitle: run.endingTitle,
          }),
        });
      } catch {}
    }
  };

  const handleEditorStateChange = useCallback(
    (isEditing: boolean, currentScenario: Scenario | null) => {
      setIsEditingInStudio(isEditing);
      setStudioDraftScenario(currentScenario);
    },
    []
  );

  const isHostedParticipant = isGuestLocked || Boolean(joinedSessionCode);
  const hideFacilitatorHeader =
    view === 'playing' || view === 'join' || isHostedParticipant;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {!hideFacilitatorHeader && (
        <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => {
                setJoinedSessionCode(null);
                setView('library');
              }}
              className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-blue-600 transition-colors"
            >
              BranchPoint
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => setView('library')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === 'library'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Scenarios
              </button>
              <button
                type="button"
                onClick={handleOpenNewScenario}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === 'facilitator'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Story Studio
              </button>
              <button
                type="button"
                onClick={() => setView('character')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === 'character'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Character
              </button>
              <button
                type="button"
                onClick={() => setView('results')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === 'results' || view === 'debrief'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Results
              </button>
            </nav>

            <div className="shrink-0">
              <button
                type="button"
                onClick={handleHeaderPrimaryClick}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                {view === 'facilitator' && isEditingInStudio
                  ? headerSavedFeedback
                    ? 'Saved!'
                    : 'Save Scenario'
                  : 'Create Scenario'}
              </button>
            </div>
          </div>

          <nav className="flex md:hidden items-center gap-4 px-6 pb-2.5 overflow-x-auto text-xs font-medium border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={() => setView('library')}
              className={`whitespace-nowrap shrink-0 ${
                view === 'library' ? 'text-blue-600 font-semibold' : 'text-slate-600'
              }`}
            >
              Scenarios
            </button>
            <button
              type="button"
              onClick={handleOpenNewScenario}
              className={`whitespace-nowrap shrink-0 ${
                view === 'facilitator' ? 'text-blue-600 font-semibold' : 'text-slate-600'
              }`}
            >
              Story Studio
            </button>
            <button
              type="button"
              onClick={() => setView('character')}
              className={`whitespace-nowrap shrink-0 ${
                view === 'character' ? 'text-blue-600 font-semibold' : 'text-slate-600'
              }`}
            >
              Character
            </button>
            <button
              type="button"
              onClick={() => setView('results')}
              className={`whitespace-nowrap shrink-0 ${
                view === 'results' ? 'text-blue-600 font-semibold' : 'text-slate-600'
              }`}
            >
              Results
            </button>
          </nav>
        </header>
      )}

      <main className="flex-1">
        {!isHostedParticipant && view === 'library' && (
          <ScenarioLibrary
            scenarios={scenarios}
            playerProfile={playerProfile}
            onPlayScenario={(s) => handleStartScenario(s, 'library')}
            onEditScenario={handleEditScenario}
            onHostQrSession={(s) => setHostingScenario(s)}
            onToggleScenarioTimed={handleToggleScenarioTimed}
            onUpdateScenarioPoints={handleUpdateScenarioPoints}
            onDeleteScenario={handleDeleteScenario}
            onOpenGenerator={handleOpenNewScenario}
            onOpenCharacter={() => setView('character')}
            onOpenJoinGame={() => setView('join')}
          />
        )}

        {!isHostedParticipant && view === 'facilitator' && (
          <FacilitatorStudio
            key={editingScenario?.id || 'create_new'}
            savedTopics={savedTopics}
            onAddTopic={handleAddTopic}
            onDeleteTopic={handleDeleteTopic}
            initialScenario={editingScenario}
            playerProfile={playerProfile}
            onSaveScenario={handleSaveScenario}
            onPlayScenario={(s) => handleStartScenario(s, 'facilitator')}
            onHostQrSession={(s) => setHostingScenario(s)}
            onEditorStateChange={handleEditorStateChange}
          />
        )}

        {!isHostedParticipant && view === 'character' && (
          <CharacterCustomizer
            profile={playerProfile}
            onChange={setPlayerProfile}
            onDone={() => setView('library')}
          />
        )}

        {view === 'join' && (
          <JoinSessionView
            initialCode={urlJoinCode}
            isGuestLocked={isGuestLocked}
            defaultProfile={playerProfile}
            onStartHostedPlay={handleStartHostedPlay}
            onBackHome={() => {
              if (!isGuestLocked) {
                setView('library');
              }
            }}
          />
        )}

        {view === 'playing' && activeScenario && (
          <StoryPlayer
            key={`${activeScenario.id}_${playSessionKey}`}
            scenario={
              joinedParticipantProfile
                ? { ...activeScenario, playerCharacter: joinedParticipantProfile }
                : activeScenario
            }
            playerProfile={joinedParticipantProfile || playerProfile}
            isGuestSession={isHostedParticipant}
            onProgress={joinedSessionCode ? handleHostedProgress : undefined}
            onComplete={handleCompleteRun}
            onExit={() => {
              if (!isHostedParticipant) {
                setView(exitReturnView);
              }
            }}
          />
        )}

        {view === 'debrief' && activeRun && (
          <FinalDebrief
            run={activeRun}
            scenario={
              activeScenario?.id === activeRun.scenarioId
                ? activeScenario
                : scenarios.find((s) => s.id === activeRun.scenarioId)
            }
            isParticipantMode={isHostedParticipant}
            backLabel={
              exitReturnView === 'facilitator'
                ? 'Back to Editing Panel'
                : 'Back to Scenarios'
            }
            onReplay={() => {
              if (isHostedParticipant) return;
              const target =
                scenarios.find((s) => s.id === activeRun.scenarioId) || activeScenario;
              if (target) {
                handleStartScenario(target, exitReturnView);
              } else {
                setView('library');
              }
            }}
            onBack={() => {
              if (!isHostedParticipant) {
                setView(exitReturnView);
              }
            }}
          />
        )}

        {!isHostedParticipant && view === 'results' && (
          <ResultsHistory
            runs={completedRuns}
            onViewRun={(run) => {
              setActiveRun(run);
              setExitReturnView('library');
              setView('debrief');
            }}
            onClearHistory={() => setCompletedRuns([])}
            onBrowseScenarios={() => setView('library')}
          />
        )}
      </main>

      {!isHostedParticipant && hostingScenario && (
        <HostSessionModal
          scenario={hostingScenario}
          onClose={() => setHostingScenario(null)}
        />
      )}
    </div>
  );
}
