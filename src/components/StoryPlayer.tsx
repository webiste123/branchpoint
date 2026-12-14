import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  ArrowRight,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import type {
  Scenario,
  PlayerProfile,
  StoryChoice,
  DecisionRecord,
  CompletedRun,
  Expression,
} from '../types/scenario';
import { BACKDROPS } from '../data/backdrops';
import { CharacterAvatar } from './CharacterAvatar';

interface StoryPlayerProps {
  scenario: Scenario;
  playerProfile: PlayerProfile;
  isGuestSession?: boolean;
  onProgress?: (stats: {
    totalPoints: number;
    maxPossiblePoints: number;
    correctCount: number;
    totalDecisions: number;
  }) => void;
  onComplete: (run: CompletedRun) => void;
  onExit: () => void;
}

export const StoryPlayer: React.FC<StoryPlayerProps> = ({
  scenario,
  playerProfile,
  isGuestSession = false,
  onProgress,
  onComplete,
  onExit,
}) => {
  const effectivePlayer = scenario.playerCharacter || playerProfile;

  const orderedIds = useMemo(() => {
    const base =
      scenario.nodeOrder && scenario.nodeOrder.length > 0
        ? scenario.nodeOrder.filter((id) => Boolean(scenario.nodes[id]))
        : Object.keys(scenario.nodes);
    const missing = Object.keys(scenario.nodes).filter((id) => !base.includes(id));
    return [...base, ...missing];
  }, [scenario]);

  const initialStartId = useMemo(() => {
    if (scenario.nodes[scenario.startNodeId]) return scenario.startNodeId;
    return orderedIds[0];
  }, [scenario, orderedIds]);

  const [currentNodeId, setCurrentNodeId] = useState<string>(initialStartId);
  const [beatIndex, setBeatIndex] = useState<number>(0);
  const [selectedChoiceResult, setSelectedChoiceResult] = useState<{
    choice: StoryChoice;
    timedOut: boolean;
    pointsEarned: number;
  } | null>(null);

  const [score, setScore] = useState<number>(0);
  const [maxPossibleSoFar, setMaxPossibleSoFar] = useState<number>(0);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);

  const [trustMap, setTrustMap] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    scenario.npcs.forEach((npc) => {
      init[npc.id] = npc.initialTrust;
    });
    return init;
  });

  const [timeLeft, setTimeLeft] = useState<number>(scenario.secondsPerDecision);
  const lastTickRef = useRef<number | null>(null);

  const currentNode =
    scenario.nodes[currentNodeId] || scenario.nodes[initialStartId];
  const backdrop = BACKDROPS[currentNode?.setting || 'boardroom'] || BACKDROPS.boardroom;
  const backdropImageUrl = currentNode?.customBackdropUrl || backdrop.imageUrl;

  const currentQuestionPoints =
    currentNode?.pointsOverride !== undefined
      ? currentNode.pointsOverride
      : scenario.pointsPerCorrect;

  const playableDialogue = useMemo(() => {
    if (!currentNode) return [];
    return currentNode.dialogue.filter((b) => b.text.trim().length > 0);
  }, [currentNode]);

  const hasChoices = !currentNode?.isEnding && (currentNode?.choices?.length ?? 0) > 0;
  const isDialogueFinished =
    playableDialogue.length === 0 || beatIndex >= playableDialogue.length - 1;

  const nextSequentialNodeId = useMemo(() => {
    const idx = orderedIds.indexOf(currentNode?.id || '');
    if (idx !== -1 && idx + 1 < orderedIds.length) {
      return orderedIds[idx + 1];
    }
    return null;
  }, [orderedIds, currentNode]);

  const [decisionPopupOpen, setDecisionPopupOpen] = useState<boolean>(false);

  useEffect(() => {
    setBeatIndex(0);
    setSelectedChoiceResult(null);
    if (playableDialogue.length === 0 && hasChoices) {
      setDecisionPopupOpen(true);
    } else {
      setDecisionPopupOpen(false);
    }
  }, [currentNodeId, playableDialogue.length, hasChoices]);

  const showDecisionPopup =
    hasChoices && decisionPopupOpen && !selectedChoiceResult;

  useEffect(() => {
    if (showDecisionPopup && scenario.timed) {
      setTimeLeft(scenario.secondsPerDecision);
      lastTickRef.current = null;
    }
  }, [showDecisionPopup, currentNodeId, scenario.timed, scenario.secondsPerDecision]);

  useEffect(() => {
    if (!showDecisionPopup || !scenario.timed) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        const next = prev - 1;
        lastTickRef.current = next;
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [showDecisionPopup, scenario.timed]);

  useEffect(() => {
    if (showDecisionPopup && scenario.timed && timeLeft === 0 && currentNode?.choices) {
      const fallbackChoice =
        currentNode.choices.find((c) => !c.isCorrect) || currentNode.choices[0];
      handleSelectChoice(fallbackChoice, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, showDecisionPopup, scenario.timed]);

  const interpolateText = (raw: string) => {
    return raw
      .replace(/\{playerName\}/g, effectivePlayer.name || 'Player')
      .replace(/\{playerRole\}/g, effectivePlayer.role || 'Team Lead');
  };

  const currentBeat =
    playableDialogue.length > 0
      ? playableDialogue[Math.min(beatIndex, playableDialogue.length - 1)]
      : null;

  const characterExpressions = useMemo(() => {
    const map: Record<string, Expression> = { player: 'neutral' };
    scenario.npcs.forEach((n) => {
      map[n.id] = 'neutral';
    });
    for (let i = 0; i <= Math.min(beatIndex, playableDialogue.length - 1); i++) {
      const beat = playableDialogue[i];
      if (beat && beat.speakerId !== 'narrator') {
        map[beat.speakerId] = beat.expression;
      }
    }
    if (selectedChoiceResult && currentNode) {
      if (selectedChoiceResult.choice.isCorrect && !selectedChoiceResult.timedOut) {
        map.player = 'determined';
        currentNode.stageNpcIds.forEach((id) => {
          map[id] = 'happy';
        });
      } else {
        map.player = 'concerned';
        currentNode.stageNpcIds.forEach((id) => {
          map[id] = 'frustrated';
        });
      }
    }
    return map;
  }, [beatIndex, playableDialogue, scenario.npcs, selectedChoiceResult, currentNode]);

  const handleSelectChoice = (choice: StoryChoice, timedOut = false) => {
    if (selectedChoiceResult || !currentNode) return;

    const earned = !timedOut && choice.isCorrect ? currentQuestionPoints : 0;
    const isOptimal = !timedOut && choice.isCorrect;

    const nextScore = isOptimal ? score + earned : score;
    const nextMax = maxPossibleSoFar + currentQuestionPoints;
    const nextCorrect = isOptimal ? correctCount + 1 : correctCount;
    const nextDecisionCount = decisions.length + 1;

    setScore(nextScore);
    setMaxPossibleSoFar(nextMax);
    setCorrectCount(nextCorrect);

    const impacts = timedOut
      ? currentNode.stageNpcIds.map((npcId) => ({
          npcId,
          delta: -8,
          reason: 'Timed out',
        }))
      : choice.relationshipImpacts;

    setTrustMap((prev) => {
      const updated = { ...prev };
      impacts.forEach((imp) => {
        const cur = updated[imp.npcId] ?? 50;
        updated[imp.npcId] = Math.max(0, Math.min(100, cur + imp.delta));
      });
      return updated;
    });

    const record: DecisionRecord = {
      nodeId: currentNode.id,
      chapterLabel: currentNode.chapterLabel,
      choiceId: choice.id,
      choiceLabel: timedOut
        ? 'No response selected before timer expired'
        : choice.label || 'Selected option',
      approachLabel: timedOut ? 'Timed Out' : choice.approachLabel || 'Response',
      isCorrect: isOptimal,
      timedOut,
      pointsEarned: earned,
      feedback: timedOut ? '' : choice.feedback || '',
      relationshipImpacts: impacts,
    };

    setDecisionPopupOpen(false);
    setDecisions((prev) => [...prev, record]);
    setSelectedChoiceResult({ choice, timedOut, pointsEarned: earned });

    if (onProgress) {
      onProgress({
        totalPoints: nextScore,
        maxPossiblePoints: nextMax,
        correctCount: nextCorrect,
        totalDecisions: nextDecisionCount,
      });
    }
  };

  const handleFinishEnding = () => {
    const run: CompletedRun = {
      id: `run_${Date.now()}`,
      scenarioId: scenario.id,
      scenarioTopic: scenario.topic,
      playerName: effectivePlayer.name || 'Participant',
      playerRole: effectivePlayer.role || 'Participant',
      completedAt: new Date().toISOString(),
      totalPoints: score,
      maxPossiblePoints: maxPossibleSoFar || decisions.length * scenario.pointsPerCorrect,
      correctCount,
      totalDecisions: decisions.length,
      endingTitle: currentNode?.endingTitle || currentNode?.chapterLabel || 'Scenario Complete',
      endingOutcomeType: currentNode?.endingOutcomeType || 'mixed',
      finalTrust: trustMap,
      decisions,
    };
    onComplete(run);
  };

  const handleAdvanceNextNode = () => {
    if (!selectedChoiceResult) return;
    const rawTarget = selectedChoiceResult.choice.nextNodeId;
    const validTarget =
      rawTarget && rawTarget !== currentNode?.id && scenario.nodes[rawTarget]
        ? rawTarget
        : nextSequentialNodeId;

    setSelectedChoiceResult(null);
    setDecisionPopupOpen(false);
    setBeatIndex(0);

    if (validTarget && scenario.nodes[validTarget]) {
      setCurrentNodeId(validTarget);
    } else {
      handleFinishEnding();
    }
  };

  const handleAdvanceDialogue = () => {
    if (selectedChoiceResult || showDecisionPopup) return;
    if (playableDialogue.length > 0 && beatIndex < playableDialogue.length - 1) {
      setBeatIndex((i) => i + 1);
    } else if (hasChoices) {
      setDecisionPopupOpen(true);
    }
  };

  const stageNpcs = (currentNode?.stageNpcIds || [])
    .map((id) => scenario.npcs.find((n) => n.id === id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));

  const timerRatio = scenario.timed
    ? Math.max(0, Math.min(100, (timeLeft / scenario.secondsPerDecision) * 100))
    : 100;

  if (!currentNode) return null;

  const activeSpeakerType: 'player' | 'npc' | 'narrator' | 'none' = selectedChoiceResult
    ? 'player'
    : !currentBeat
    ? 'none'
    : currentBeat.speakerId === 'player'
    ? 'player'
    : currentBeat.speakerId === 'narrator'
    ? 'narrator'
    : 'npc';

  const playerBubbleText = selectedChoiceResult
    ? selectedChoiceResult.timedOut
      ? '...'
      : selectedChoiceResult.choice.label
    : currentBeat && activeSpeakerType === 'player'
    ? interpolateText(currentBeat.text)
    : null;

  const npcBubbleText =
    !selectedChoiceResult && currentBeat && activeSpeakerType === 'npc'
      ? interpolateText(currentBeat.text)
      : null;

  const certificateEnabled = scenario.certificate?.enabled !== false;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col overflow-hidden select-none">
      {/* Full-Screen Background Layer */}
      <div className={`absolute inset-0 bg-gradient-to-br ${backdrop.fallbackGradient}`}>
        <img
          src={backdropImageUrl}
          alt={backdrop.label}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-opacity duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/15 to-slate-950/35" />
      </div>

      {/* Minimal Top Bar: Exit button ONLY when facilitator is testing (hidden for guest players & no HUD clutter) */}
      {!isGuestSession && (
        <div className="relative z-30 flex items-center justify-end px-5 sm:px-8 pt-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-950/55 hover:bg-slate-900/80 backdrop-blur-md border border-white/15 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      )}

      {/* Main Theatrical Stage Area */}
      <div className="relative z-20 flex-1 flex flex-col justify-end px-4 sm:px-10 pb-6 sm:pb-8 max-w-7xl w-full mx-auto">
        {/* Clean Speech Bubbles Row (NO name or title inside bubbles) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end mb-2">
          {/* Left: Player Speech Bubble */}
          <div className="md:col-span-6 flex justify-start">
            {playerBubbleText && !showDecisionPopup && (
              <div
                onClick={selectedChoiceResult ? handleAdvanceNextNode : handleAdvanceDialogue}
                className="relative max-w-md bg-white text-slate-900 rounded-2xl px-5 py-4 shadow-2xl border border-slate-200 cursor-pointer"
              >
                <p className="text-sm sm:text-[15px] leading-relaxed text-slate-800 font-medium">
                  “{playerBubbleText}”
                </p>

                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectedChoiceResult) {
                        handleAdvanceNextNode();
                      } else {
                        handleAdvanceDialogue();
                      }
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    {!selectedChoiceResult && isDialogueFinished && hasChoices
                      ? 'Respond'
                      : 'Continue'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="hidden sm:block absolute -bottom-2.5 left-12 w-5 h-5 bg-white border-r border-b border-slate-200 rotate-45" />
              </div>
            )}
          </div>

          {/* Right: Co-Character Speech Bubble */}
          <div className="md:col-span-6 flex justify-end">
            {npcBubbleText && !showDecisionPopup && (
              <div
                onClick={handleAdvanceDialogue}
                className="relative max-w-md bg-white text-slate-900 rounded-2xl px-5 py-4 shadow-2xl border border-slate-200 cursor-pointer"
              >
                <p className="text-sm sm:text-[15px] leading-relaxed text-slate-800">
                  “{npcBubbleText}”
                </p>

                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAdvanceDialogue();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    {isDialogueFinished && hasChoices ? 'Respond' : 'Continue'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="hidden sm:block absolute -bottom-2.5 right-14 w-5 h-5 bg-white border-r border-b border-slate-200 rotate-45" />
              </div>
            )}
          </div>
        </div>

        {/* Characters Standing on Stage */}
        <div className="flex items-end justify-between gap-4 pt-2">
          {/* Player Avatar (Left) */}
          <div className="flex flex-col items-center">
            {currentNode.includePlayerOnStage !== false && (
              <>
                <CharacterAvatar
                  appearance={effectivePlayer}
                  expression={characterExpressions.player}
                  isSpeaking={activeSpeakerType === 'player'}
                  dimmed={activeSpeakerType === 'npc' && !selectedChoiceResult}
                  className="w-36 h-48 sm:w-52 sm:h-68"
                  alt={effectivePlayer.name}
                />
                <div className="mt-1 px-3 py-1 rounded-md bg-slate-950/70 backdrop-blur-sm border border-white/10 text-center">
                  <div className="text-xs font-semibold text-white">
                    {effectivePlayer.name || 'Player'}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Co-Characters (Right — no Trust% shown during gameplay) */}
          <div className="flex items-end gap-2 sm:gap-6">
            {stageNpcs.map((npc) => (
              <div key={npc.id} className="flex flex-col items-center">
                <CharacterAvatar
                  appearance={npc.avatar}
                  expression={characterExpressions[npc.id] || 'neutral'}
                  flipHorizontal={!npc.avatar.customImageUrl && !npc.avatar.expressionImages?.neutral}
                  isSpeaking={
                    activeSpeakerType === 'npc' && currentBeat?.speakerId === npc.id
                  }
                  dimmed={
                    activeSpeakerType === 'player' ||
                    (activeSpeakerType === 'npc' && currentBeat?.speakerId !== npc.id)
                  }
                  className="w-36 h-48 sm:w-52 sm:h-68"
                  alt={npc.name}
                />
                <div className="mt-1 px-3 py-1 rounded-md bg-slate-950/70 backdrop-blur-sm border border-white/10 text-center">
                  <div className="text-xs font-semibold text-white">{npc.name}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Narrator Caption Bar */}
        {activeSpeakerType === 'narrator' &&
          currentBeat &&
          !showDecisionPopup &&
          !selectedChoiceResult && (
            <div
              onClick={handleAdvanceDialogue}
              className="mt-4 bg-slate-950/85 backdrop-blur-md border border-white/15 rounded-xl p-4 sm:p-5 text-white cursor-pointer hover:border-white/30"
            >
              <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
                {interpolateText(currentBeat.text)}
              </p>
              {!(currentNode.isEnding && isDialogueFinished) && (
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAdvanceDialogue();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-300 hover:text-blue-200"
                  >
                    {isDialogueFinished && hasChoices ? 'Respond' : 'Continue'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

        {/* Ending CTA (Only reveal results / certificate once game ends!) */}
        {currentNode.isEnding && isDialogueFinished && !selectedChoiceResult && (
          <div className="mt-4 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl p-5 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {currentNode.endingTitle || 'Scenario Complete'}
              </h2>
              {currentNode.endingSummary && (
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  {currentNode.endingSummary}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleFinishEnding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              {certificateEnabled ? 'View Certificate' : 'View Results'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Non-ending scene with no choices: continue sequentially or finish */}
        {!currentNode.isEnding &&
          isDialogueFinished &&
          !hasChoices &&
          !selectedChoiceResult && (
            <div className="mt-4 flex justify-end">
              {nextSequentialNodeId ? (
                <button
                  type="button"
                  onClick={() => setCurrentNodeId(nextSequentialNodeId)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-lg"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishEnding}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 shadow-lg"
                >
                  {certificateEnabled ? 'View Certificate' : 'Finish'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
      </div>

      {/* FAINT TRANSLUCENT DECISION POPUP OVERLAY (no points/results revealed) */}
      {showDecisionPopup && currentNode.choices && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-slate-950/35 backdrop-blur-[3px]">
          <div className="w-full max-w-2xl bg-slate-900/70 backdrop-blur-md border border-white/20 rounded-2xl p-6 sm:p-7 shadow-2xl text-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg sm:text-xl font-semibold text-white">
                What do you say next?
              </h2>

              {scenario.timed && (
                <div
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums ${
                    timeLeft <= 5
                      ? 'bg-rose-950/85 border-rose-400/70 text-rose-100'
                      : timeLeft <= 10
                      ? 'bg-amber-950/80 border-amber-400/60 text-amber-100'
                      : 'bg-slate-950/60 border-white/20 text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{String(timeLeft).padStart(2, '0')}s</span>
                </div>
              )}
            </div>

            {scenario.timed && (
              <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    timeLeft <= 5
                      ? 'bg-rose-500'
                      : timeLeft <= 10
                      ? 'bg-amber-400'
                      : 'bg-blue-400'
                  }`}
                  style={{ width: `${timerRatio}%` }}
                />
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              {currentNode.choices.map((choice, idx) => (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => handleSelectChoice(choice, false)}
                  className="w-full text-left p-4 rounded-xl bg-white/85 hover:bg-white text-slate-900 border border-white/40 transition-all group shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-md bg-slate-900/10 group-hover:bg-blue-600 group-hover:text-white text-slate-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 leading-snug">
                        “{choice.label || `Option ${idx + 1}`}”
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
