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
  StageCharacterTransform,
} from '../types/scenario';
import { getCharacterStageTransform } from '../types/scenario';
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

const CHOICE_BADGE_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface BubblePlacement {
  style: React.CSSProperties;
  arrowSide: 'bottom' | 'top' | 'left' | 'right';
  arrowPosPct: number;
}

function computeSpeechBubblePlacement(
  t: StageCharacterTransform,
  hasBottomCard: boolean,
  stageAspect: number,
  isNarrowPortrait: boolean
): BubblePlacement {
  const safeX = Math.max(4, Math.min(96, t.x));
  const charHeight = Math.min(
    (42 * t.scale) / 100,
    ((38 * t.scale) / 100) * Math.max(0.35, stageAspect)
  );
  const charTop = t.y + charHeight;
  const minBottom = hasBottomCard ? 22 : isNarrowPortrait ? 6 : 5;

  // Case A: Enough space above character's head
  if (charTop <= (isNarrowPortrait ? 62 : 58)) {
    const bottomPct = Math.max(
      minBottom,
      Math.min(isNarrowPortrait ? 62 : 55, charTop + 2)
    );
    return {
      style: {
        left: `${safeX}%`,
        bottom: `${bottomPct}%`,
        transform: `translateX(-${safeX}%)`,
      },
      arrowSide: 'bottom',
      arrowPosPct: Math.max(12, Math.min(88, safeX)),
    };
  }

  // Case B: Character placed higher up in background — show bubble below them
  if (t.y >= 34) {
    const maxTop = hasBottomCard ? 44 : 56;
    const topPct = Math.max(8, Math.min(maxTop, 100 - t.y + 2));
    return {
      style: {
        left: `${safeX}%`,
        top: `${topPct}%`,
        transform: `translateX(-${safeX}%)`,
      },
      arrowSide: 'top',
      arrowPosPct: Math.max(12, Math.min(88, safeX)),
    };
  }

  // Portrait narrow phones: avoid cramped side-by-side placement; anchor neatly near top pointing down
  if (isNarrowPortrait) {
    return {
      style: {
        left: `${safeX}%`,
        top: '7%',
        transform: `translateX(-${safeX}%)`,
      },
      arrowSide: 'bottom',
      arrowPosPct: Math.max(12, Math.min(88, safeX)),
    };
  }

  // Case C (wider viewports): Tall/large character spanning lower-to-upper stage — place bubble beside them
  const placeOnRight = safeX < 50;
  const sideX = placeOnRight
    ? Math.min(96, Math.max(58, safeX + 34))
    : Math.max(4, Math.min(42, safeX - 34));
  const bottomPct = Math.max(
    minBottom,
    Math.min(48, Math.max(12, t.y + charHeight * 0.42))
  );

  return {
    style: {
      left: `${sideX}%`,
      bottom: `${bottomPct}%`,
      transform: `translateX(-${sideX}%)`,
    },
    arrowSide: placeOnRight ? 'left' : 'right',
    arrowPosPct: 50,
  };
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

  const [timeLeft, setTimeLeft] = useState<number>(scenario.secondsPerDecision);
  const lastTickRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 720 }
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setStageSize({ width: el.clientWidth, height: el.clientHeight });
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const stageAspect =
    stageSize.height > 0 ? stageSize.width / stageSize.height : 16 / 9;
  const isNarrowPortrait =
    stageSize.width > 0 && (stageSize.width < 640 || stageAspect < 0.9);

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
    <div
      ref={stageRef}
      className="fixed inset-0 h-dvh z-50 bg-slate-950 flex flex-col overflow-hidden select-none"
    >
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
        <div className="relative z-30 flex items-center justify-end px-4 sm:px-8 pt-3 sm:pt-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] border-b-2 border-[#C46F4D] rounded-xl transition-all shadow-lg"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      )}

      {/* Positioned Characters Layer on Scene Background */}
      <div
        style={{ containerType: 'size' }}
        className="absolute inset-0 z-10 pointer-events-none overflow-hidden"
      >
        {currentNode.includePlayerOnStage !== false &&
          (() => {
            const playerTransform = getCharacterStageTransform(currentNode, 'player');
            const playerSpeaking = activeSpeakerType === 'player';
            return (
              <div
                style={{
                  left: `${playerTransform.x}%`,
                  bottom: `${playerTransform.y}%`,
                  height: `min(${(42 * playerTransform.scale) / 100}cqh, ${(38 * playerTransform.scale) / 100}cqw)`,
                  aspectRatio: '220 / 270',
                  transform: 'translateX(-50%)',
                  zIndex: playerSpeaking ? 20 : 10,
                }}
                className="absolute"
              >
                <CharacterAvatar
                  appearance={effectivePlayer}
                  expression={characterExpressions.player}
                  isSpeaking={playerSpeaking}
                  dimmed={activeSpeakerType === 'npc' && !selectedChoiceResult}
                  className="w-full h-full"
                  alt={effectivePlayer.name}
                />
                <div className="absolute bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 sm:px-3 sm:py-1 rounded-lg sm:rounded-xl bg-[#2B1811]/85 backdrop-blur-sm border border-[#E99F7F]/50 text-center shadow-lg whitespace-nowrap max-w-[130%] truncate">
                  <div className="text-[10px] sm:text-xs font-bold text-white font-display tracking-wide truncate">
                    {effectivePlayer.name || 'Player'}
                  </div>
                </div>
              </div>
            );
          })()}

        {stageNpcs.map((npc) => {
          const npcTransform = getCharacterStageTransform(currentNode, npc.id);
          const npcSpeaking =
            activeSpeakerType === 'npc' && currentBeat?.speakerId === npc.id;
          return (
            <div
              key={npc.id}
              style={{
                left: `${npcTransform.x}%`,
                bottom: `${npcTransform.y}%`,
                height: `min(${(42 * npcTransform.scale) / 100}cqh, ${(38 * npcTransform.scale) / 100}cqw)`,
                aspectRatio: '220 / 270',
                transform: 'translateX(-50%)',
                zIndex: npcSpeaking ? 20 : 10,
              }}
              className="absolute"
            >
              <CharacterAvatar
                appearance={npc.avatar}
                expression={characterExpressions[npc.id] || 'neutral'}
                flipHorizontal={
                  !npc.avatar.customImageUrl && !npc.avatar.expressionImages?.neutral
                }
                isSpeaking={npcSpeaking}
                dimmed={
                  activeSpeakerType === 'player' ||
                  (activeSpeakerType === 'npc' && currentBeat?.speakerId !== npc.id)
                }
                className="w-full h-full"
                alt={npc.name}
              />
              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 sm:px-3 sm:py-1 rounded-lg sm:rounded-xl bg-slate-950/75 backdrop-blur-sm border border-white/20 text-center shadow-lg whitespace-nowrap max-w-[130%] truncate">
                <div className="text-[10px] sm:text-xs font-bold text-white font-display tracking-wide truncate">
                  {npc.name}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dynamic Stage Speech Bubble Layer (tracks speaker position & stays within viewport) */}
      {!showDecisionPopup &&
        (playerBubbleText || npcBubbleText) &&
        (() => {
          const isPlayerBubble = Boolean(playerBubbleText);
          const bubbleText = playerBubbleText || npcBubbleText || '';
          const speakerKey = isPlayerBubble
            ? 'player'
            : currentBeat?.speakerId || stageNpcs[0]?.id || 'npc_fallback';
          const speakerTransform =
            speakerKey === 'player' || stageNpcs.some((n) => n.id === speakerKey)
              ? getCharacterStageTransform(currentNode, speakerKey)
              : { x: 80, y: 6, scale: 100 };
          const hasBottomCard =
            (Boolean(currentNode.isEnding) && isDialogueFinished && !selectedChoiceResult) ||
            (!currentNode.isEnding &&
              isDialogueFinished &&
              !hasChoices &&
              !selectedChoiceResult);
          const placement = computeSpeechBubblePlacement(
            speakerTransform,
            hasBottomCard,
            stageAspect,
            isNarrowPortrait
          );

          return (
            <div className="absolute inset-0 z-[25] pointer-events-none px-4 sm:px-10 py-4">
              <div className="relative w-full h-full">
                <div
                  onClick={
                    isPlayerBubble && selectedChoiceResult
                      ? handleAdvanceNextNode
                      : handleAdvanceDialogue
                  }
                  style={placement.style}
                  className="pointer-events-auto absolute w-[min(100%,24rem)] sm:w-[min(100%,26rem)] bg-white text-slate-900 rounded-2xl sm:rounded-3xl px-4 py-3 sm:px-6 sm:py-4 shadow-2xl border-2 border-[#E99F7F]/45 cursor-pointer"
                >
                  <div className="max-h-[32dvh] overflow-y-auto">
                    <p
                      dir="auto"
                      className="text-sm sm:text-base leading-relaxed text-slate-900 font-semibold"
                    >
                      “{bubbleText}”
                    </p>
                  </div>

                  <div className="mt-2.5 flex justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isPlayerBubble && selectedChoiceResult) {
                          handleAdvanceNextNode();
                        } else {
                          handleAdvanceDialogue();
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#E99F7F] text-[#23140E] border-b-2 border-[#C46F4D] text-xs font-extrabold hover:bg-[#E08C69] transition-colors"
                    >
                      {!(isPlayerBubble && selectedChoiceResult) &&
                      isDialogueFinished &&
                      hasChoices
                        ? 'Respond'
                        : 'Continue'}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {placement.arrowSide === 'bottom' && (
                    <div
                      style={{ left: `${placement.arrowPosPct}%` }}
                      className="absolute -bottom-2.5 -translate-x-1/2 w-5 h-5 bg-white border-r-2 border-b-2 border-[#E99F7F]/45 rotate-45"
                    />
                  )}
                  {placement.arrowSide === 'top' && (
                    <div
                      style={{ left: `${placement.arrowPosPct}%` }}
                      className="absolute -top-2.5 -translate-x-1/2 w-5 h-5 bg-white border-l-2 border-t-2 border-[#E99F7F]/45 rotate-45"
                    />
                  )}
                  {placement.arrowSide === 'left' && (
                    <div className="hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 bg-white border-l-2 border-b-2 border-[#E99F7F]/45 rotate-45" />
                  )}
                  {placement.arrowSide === 'right' && (
                    <div className="hidden sm:block absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 bg-white border-r-2 border-t-2 border-[#E99F7F]/45 rotate-45" />
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* Main Theatrical Stage Area (Narrator & Ending Cards) */}
      <div className="relative z-20 flex-1 flex flex-col justify-end px-4 sm:px-10 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-8 max-w-7xl w-full mx-auto pointer-events-none">

        {/* Narrator Caption Bar */}
        {activeSpeakerType === 'narrator' &&
          currentBeat &&
          !showDecisionPopup &&
          !selectedChoiceResult && (
            <div
              onClick={handleAdvanceDialogue}
              className="pointer-events-auto mt-4 bg-[#2B1811]/90 backdrop-blur-md border-2 border-[#E99F7F]/40 rounded-2xl p-4 sm:p-5 text-white cursor-pointer hover:border-[#E99F7F] shadow-2xl"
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
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#E99F7F] text-[#23140E] text-xs font-extrabold hover:bg-[#E08C69]"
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
          <div className="pointer-events-auto mt-4 bg-white/95 backdrop-blur-md border-2 border-[#E99F7F]/40 rounded-2xl p-5 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] border-b-4 border-[#C46F4D] rounded-xl transition-all active:translate-y-0.5 whitespace-nowrap shrink-0 shadow-lg"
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
            <div className="pointer-events-auto mt-4 flex justify-end">
              {nextSequentialNodeId ? (
                <button
                  type="button"
                  onClick={() => setCurrentNodeId(nextSequentialNodeId)}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] border-b-4 border-[#C46F4D] rounded-xl shadow-lg active:translate-y-0.5"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishEnding}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] hover:bg-[#E08C69] border-b-4 border-[#C46F4D] rounded-xl shadow-lg active:translate-y-0.5"
                >
                  {certificateEnabled ? 'View Certificate' : 'Finish'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
      </div>

      {/* KAHOOT-VIBE TRANSLUCENT DECISION POPUP WITH WHITE CHOICE CARDS */}
      {showDecisionPopup && currentNode.choices && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-[#1E110C]/55 backdrop-blur-[3px]">
          <div className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto bg-[#2B1811]/92 backdrop-blur-md border-2 border-[#E99F7F]/40 rounded-2xl sm:rounded-3xl p-4 sm:p-7 shadow-2xl text-white space-y-3.5 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-lg sm:text-2xl font-bold text-white font-display">
                What do you say next?
              </h2>

              {scenario.timed && (
                <div
                  className={`flex items-center gap-2 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl border-2 text-xs sm:text-sm font-mono font-bold tabular-nums ${
                    timeLeft <= 5
                      ? 'bg-[#E21B3C] border-white/60 text-white animate-pulse'
                      : timeLeft <= 10
                      ? 'bg-[#D89E00] border-white/50 text-white'
                      : 'bg-black/35 border-[#E99F7F]/40 text-white'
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
                      : 'bg-[#E99F7F]'
                  }`}
                  style={{ width: `${timerRatio}%` }}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:gap-3 pt-1">
              {currentNode.choices.map((choice, idx) => {
                const badgeLabel = CHOICE_BADGE_LABELS[idx] || String(idx + 1);
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => handleSelectChoice(choice, false)}
                    className="w-full text-left p-3 sm:p-4 rounded-xl sm:rounded-2xl border-b-4 bg-white hover:bg-slate-50 border-slate-300 text-slate-900 transition-all active:border-b-0 active:translate-y-0.5 shadow-lg"
                  >
                    <div className="flex items-center gap-3 sm:gap-3.5">
                      <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-slate-100 text-slate-800 font-display text-xs sm:text-sm font-bold flex items-center justify-center shrink-0">
                        {badgeLabel}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div dir="auto" className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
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
