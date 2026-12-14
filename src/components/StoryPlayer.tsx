import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  ArrowRight,
  ChevronRight,
  LogOut,
  Triangle,
  Diamond,
  Circle,
  Square,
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
    currentSceneLabel: string;
    totalPoints: number;
    maxPossiblePoints: number;
    correctCount: number;
    totalDecisions: number;
    decisions: DecisionRecord[];
  }) => void;
  onComplete: (run: CompletedRun) => void;
  onExit: () => void;
}

const KAHOOT_CHOICE_STYLES = [
  {
    bg: 'bg-[#E21B3C] hover:bg-[#c81633] border-[#a50f28]',
    badgeBg: 'bg-black/20',
    Icon: Triangle,
  },
  {
    bg: 'bg-[#1368CE] hover:bg-[#0f58b0] border-[#0b4287]',
    badgeBg: 'bg-black/20',
    Icon: Diamond,
  },
  {
    bg: 'bg-[#D89E00] hover:bg-[#be8b00] border-[#966d00]',
    badgeBg: 'bg-black/20',
    Icon: Circle,
  },
  {
    bg: 'bg-[#26890C] hover:bg-[#1f7209] border-[#165406]',
    badgeBg: 'bg-black/20',
    Icon: Square,
  },
];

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

  const [timeLeft, setTimeLeft] = useState<number>(scenario.secondsPerDecision);
  const lastTickRef = useRef<number | null>(null);

  const currentNode =
    scenario.nodes[currentNodeId] || scenario.nodes[initialStartId];
  const backdrop = BACKDROPS[currentNode?.setting || 'boardroom'] || BACKDROPS.boardroom;
  const backdropImageUrl = currentNode?.customBackdropUrl || backdrop.imageUrl;
  const backdropFit = currentNode?.backdropFit === 'contain' ? 'contain' : 'cover';
  const backdropScale = (currentNode?.backdropScale ?? 100) / 100;
  const backdropPosX = currentNode?.backdropPosX ?? 50;
  const backdropPosY = currentNode?.backdropPosY ?? 50;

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

  // Preserve scene/dialogue expressions unless explicitly changed in Decisions -> characterReactions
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
    if (selectedChoiceResult && !selectedChoiceResult.timedOut) {
      const reactions = selectedChoiceResult.choice.characterReactions;
      if (reactions) {
        Object.entries(reactions).forEach(([charId, expr]) => {
          if (expr) {
            map[charId] = expr;
          }
        });
      }
    }
    return map;
  }, [beatIndex, playableDialogue, scenario.npcs, selectedChoiceResult]);

  const handleSelectChoice = (choice: StoryChoice, timedOut = false) => {
    if (selectedChoiceResult || !currentNode) return;

    const earned = !timedOut && choice.isCorrect ? currentQuestionPoints : 0;
    const isOptimal = !timedOut && choice.isCorrect;

    const nextScore = isOptimal ? score + earned : score;
    const nextMax = maxPossibleSoFar + currentQuestionPoints;
    const nextCorrect = isOptimal ? correctCount + 1 : correctCount;

    setScore(nextScore);
    setMaxPossibleSoFar(nextMax);
    setCorrectCount(nextCorrect);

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
    };

    const nextDecisions = [...decisions, record];

    setDecisionPopupOpen(false);
    setDecisions(nextDecisions);
    setSelectedChoiceResult({ choice, timedOut, pointsEarned: earned });

    if (onProgress) {
      onProgress({
        currentSceneLabel: currentNode.chapterLabel,
        totalPoints: nextScore,
        maxPossiblePoints: nextMax,
        correctCount: nextCorrect,
        totalDecisions: nextDecisions.length,
        decisions: nextDecisions,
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
      {/* Full-Screen Configurable Background Layer */}
      <div className={`absolute inset-0 bg-gradient-to-br ${backdrop.fallbackGradient} overflow-hidden`}>
        <img
          src={backdropImageUrl}
          alt={backdrop.label}
          referrerPolicy="no-referrer"
          style={{
            objectFit: backdropFit,
            objectPosition: `${backdropPosX}% ${backdropPosY}%`,
            transform: `scale(${backdropScale})`,
            transformOrigin: `${backdropPosX}% ${backdropPosY}%`,
          }}
          className="w-full h-full transition-all duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-slate-950/30 pointer-events-none" />
      </div>

      {/* Minimal Top Bar: Exit button ONLY when facilitator is testing */}
      {!isGuestSession && (
        <div className="relative z-30 flex items-center justify-end px-5 sm:px-8 pt-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#46178F]/85 hover:bg-[#46178F] backdrop-blur-md border-b-2 border-[#2b0b5e] rounded-xl transition-all shadow-lg"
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
                className="relative max-w-md bg-white text-slate-900 rounded-3xl px-6 py-4 shadow-2xl border-2 border-[#46178F]/20 cursor-pointer"
              >
                <p dir="auto" className="text-sm sm:text-base leading-relaxed text-slate-900 font-semibold">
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
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#46178F] text-white text-xs font-bold hover:bg-[#5c23b5] transition-colors"
                  >
                    {!selectedChoiceResult && isDialogueFinished && hasChoices
                      ? 'Respond'
                      : 'Continue'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="hidden sm:block absolute -bottom-2.5 left-12 w-5 h-5 bg-white border-r-2 border-b-2 border-[#46178F]/20 rotate-45" />
              </div>
            )}
          </div>

          {/* Right: Co-Character Speech Bubble */}
          <div className="md:col-span-6 flex justify-end">
            {npcBubbleText && !showDecisionPopup && (
              <div
                onClick={handleAdvanceDialogue}
                className="relative max-w-md bg-white text-slate-900 rounded-3xl px-6 py-4 shadow-2xl border-2 border-[#46178F]/20 cursor-pointer"
              >
                <p dir="auto" className="text-sm sm:text-base leading-relaxed text-slate-900 font-semibold">
                  “{npcBubbleText}”
                </p>

                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAdvanceDialogue();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#46178F] text-white text-xs font-bold hover:bg-[#5c23b5] transition-colors"
                  >
                    {isDialogueFinished && hasChoices ? 'Respond' : 'Continue'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="hidden sm:block absolute -bottom-2.5 right-14 w-5 h-5 bg-white border-r-2 border-b-2 border-[#46178F]/20 rotate-45" />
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
                <div className="mt-1 px-3.5 py-1 rounded-xl bg-[#46178F]/85 backdrop-blur-sm border border-white/20 text-center shadow-lg">
                  <div className="text-xs font-bold text-white font-display tracking-wide">
                    {effectivePlayer.name || 'Player'}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Co-Characters (Right) */}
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
                <div className="mt-1 px-3.5 py-1 rounded-xl bg-slate-950/75 backdrop-blur-sm border border-white/20 text-center shadow-lg">
                  <div className="text-xs font-bold text-white font-display tracking-wide">
                    {npc.name}
                  </div>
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
              className="mt-4 bg-[#25076B]/90 backdrop-blur-md border-2 border-white/20 rounded-2xl p-4 sm:p-5 text-white cursor-pointer hover:border-white/40 shadow-2xl"
            >
              <p dir="auto" className="text-sm sm:text-base text-white font-semibold leading-relaxed">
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
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white text-[#46178F] text-xs font-extrabold hover:bg-purple-50"
                  >
                    {isDialogueFinished && hasChoices ? 'Respond' : 'Continue'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

        {/* Ending CTA (Only reveal results / certificate once game ends) */}
        {currentNode.isEnding && isDialogueFinished && !selectedChoiceResult && (
          <div className="mt-4 bg-white/95 backdrop-blur-md border-2 border-[#46178F]/20 rounded-2xl p-5 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-display">
                {currentNode.endingTitle || 'Scenario Complete'}
              </h2>
              {currentNode.endingSummary && (
                <p dir="auto" className="text-xs sm:text-sm text-slate-600 mt-1 font-medium">
                  {currentNode.endingSummary}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleFinishEnding}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-white bg-[#26890C] hover:bg-[#1f7209] border-b-4 border-[#155205] rounded-xl transition-all active:translate-y-0.5 whitespace-nowrap shrink-0 shadow-lg"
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
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-white bg-[#46178F] hover:bg-[#5c23b5] border-b-4 border-[#2b0b5e] rounded-xl shadow-lg active:translate-y-0.5"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishEnding}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-white bg-[#26890C] hover:bg-[#1f7209] border-b-4 border-[#155205] rounded-xl shadow-lg active:translate-y-0.5"
                >
                  {certificateEnabled ? 'View Certificate' : 'Finish'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
      </div>

      {/* PLAYFUL KAHOOT-STYLE TRANSLUCENT DECISION POPUP OVERLAY */}
      {showDecisionPopup && currentNode.choices && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#1B0740]/45 backdrop-blur-[3px]">
          <div className="w-full max-w-2xl bg-[#25076B]/85 backdrop-blur-md border-2 border-white/25 rounded-3xl p-6 sm:p-7 shadow-2xl text-white space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-bold text-white font-display">
                What do you say next?
              </h2>

              {scenario.timed && (
                <div
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border-2 text-sm font-mono font-bold tabular-nums ${
                    timeLeft <= 5
                      ? 'bg-[#E21B3C] border-white/60 text-white animate-pulse'
                      : timeLeft <= 10
                      ? 'bg-[#D89E00] border-white/50 text-white'
                      : 'bg-black/35 border-white/25 text-white'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{String(timeLeft).padStart(2, '0')}s</span>
                </div>
              )}
            </div>

            {scenario.timed && (
              <div className="h-2 w-full bg-white/20 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    timeLeft <= 5
                      ? 'bg-[#FF3355]'
                      : timeLeft <= 10
                      ? 'bg-[#FFB800]'
                      : 'bg-[#00C896]'
                  }`}
                  style={{ width: `${timerRatio}%` }}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 pt-1">
              {currentNode.choices.map((choice, idx) => {
                const style = KAHOOT_CHOICE_STYLES[idx % KAHOOT_CHOICE_STYLES.length];
                const ShapeIcon = style.Icon;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => handleSelectChoice(choice, false)}
                    className={`w-full text-left p-4 rounded-2xl border-b-4 text-white transition-all active:translate-y-0.5 shadow-lg ${style.bg}`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`w-9 h-9 rounded-xl ${style.badgeBg} flex items-center justify-center shrink-0`}
                      >
                        <ShapeIcon className="w-4 h-4 fill-white text-white" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div dir="auto" className="text-sm sm:text-base font-bold text-white leading-snug">
                          “{choice.label || `Option ${idx + 1}`}”
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
