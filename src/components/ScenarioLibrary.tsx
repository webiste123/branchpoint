import React, { useState } from 'react';
import { Play, Clock, Pencil, Trash2, UserCog, Plus, QrCode, Users } from 'lucide-react';
import type { Scenario, PlayerProfile } from '../types/scenario';
import { BACKDROPS } from '../data/backdrops';

interface ScenarioLibraryProps {
  scenarios: Scenario[];
  playerProfile: PlayerProfile;
  onPlayScenario: (scenario: Scenario) => void;
  onEditScenario: (scenario: Scenario) => void;
  onHostQrSession: (scenario: Scenario) => void;
  onToggleScenarioTimed: (scenarioId: string) => void;
  onUpdateScenarioPoints: (scenarioId: string, points: number) => void;
  onDeleteScenario: (scenarioId: string) => void;
  onOpenGenerator: () => void;
  onOpenCharacter: () => void;
  onOpenJoinGame: () => void;
}

export const ScenarioLibrary: React.FC<ScenarioLibraryProps> = ({
  scenarios,
  onPlayScenario,
  onEditScenario,
  onHostQrSession,
  onToggleScenarioTimed,
  onUpdateScenarioPoints,
  onDeleteScenario,
  onOpenGenerator,
  onOpenCharacter,
  onOpenJoinGame,
}) => {
  const [filter, setFilter] = useState<'all' | 'timed' | 'untimed'>('all');

  const filteredScenarios = scenarios.filter((s) => {
    if (filter === 'timed') return s.timed;
    if (filter === 'untimed') return !s.timed;
    return true;
  });

  const featured = scenarios[0];

  return (
    <div className="max-w-7xl mx-auto px-6 py-10 space-y-10">
      {/* Clean Hero without Ready on Stage Banner or Explanatory Copy */}
      <section className="space-y-6 py-2">
        <h1 className="font-display text-4xl sm:text-[44px] font-bold tracking-tight text-slate-900 leading-[1.1] max-w-3xl [text-wrap:balance]">
          Decisions That Shape Stories
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          {featured ? (
            <button
              type="button"
              onClick={() => onPlayScenario(featured)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] border-b-4 border-[#C46F4D] rounded-xl hover:bg-[#E08C69] active:border-b-0 active:translate-y-0.5 transition-all whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Play Latest
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenGenerator}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] border-b-4 border-[#C46F4D] rounded-xl hover:bg-[#E08C69] active:border-b-0 active:translate-y-0.5 transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Create Scenario
            </button>
          )}

          <button
            type="button"
            onClick={onOpenJoinGame}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#B8542C] bg-white border-2 border-[#E99F7F]/50 rounded-xl hover:bg-[#FFF3ED] transition-colors whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            Join with PIN
          </button>

          <button
            type="button"
            onClick={onOpenCharacter}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-700 hover:text-[#B8542C] transition-colors whitespace-nowrap"
          >
            <UserCog className="w-4 h-4" />
            Character
          </button>
        </div>
      </section>

      {/* Scenario Catalog */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F2D5C7]">
          <h2 className="font-display text-2xl font-bold text-slate-900">Scenarios</h2>

          {scenarios.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-white border border-[#F2D5C7] rounded-xl self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'timed', label: 'Timed' },
                  { id: 'untimed', label: 'Untimed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-[#E99F7F] text-[#23140E] shadow-xs'
                      : 'text-slate-600 hover:text-[#B8542C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {scenarios.length === 0 ? (
          <div className="bg-white border-2 border-[#F2D5C7] rounded-2xl p-10 text-center space-y-4 shadow-sm">
            <h3 className="font-display text-xl font-bold text-slate-900">No Scenarios Yet</h3>
            <button
              type="button"
              onClick={onOpenGenerator}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] border-b-4 border-[#C46F4D] rounded-xl hover:bg-[#E08C69] active:border-b-0 active:translate-y-0.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              Create Scenario
            </button>
          </div>
        ) : filteredScenarios.length === 0 ? (
          <div className="bg-white border-2 border-[#F2D5C7] rounded-2xl p-10 text-center">
            <p className="text-sm font-bold text-slate-900">No matching scenarios.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredScenarios.map((scenario) => {
              const startNode = scenario.nodes[scenario.startNodeId];
              const setting = startNode?.setting || 'boardroom';
              const backdrop = BACKDROPS[setting] || BACKDROPS.boardroom;
              const backdropUrl = startNode?.customBackdropUrl || backdrop.imageUrl;
              const nodeCount = Object.keys(scenario.nodes).length;
              const bgFit = startNode?.backdropFit || 'cover';
              const bgScale = (startNode?.backdropScale ?? 100) / 100;
              const bgPosX = startNode?.backdropPosX ?? 50;
              const bgPosY = startNode?.backdropPosY ?? 50;

              return (
                <article
                  key={scenario.id}
                  className="bg-white border-2 border-[#F2D5C7] rounded-2xl overflow-hidden flex flex-col shadow-sm hover:border-[#E99F7F] transition-colors"
                >
                  <div className="relative h-40 w-full bg-[#2B1811] overflow-hidden">
                    <img
                      src={backdropUrl}
                      alt={scenario.topic}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full ${
                        bgFit === 'contain' ? 'object-contain' : 'object-cover'
                      }`}
                      style={{
                        objectPosition: `${bgPosX}% ${bgPosY}%`,
                        transform: bgScale !== 1 ? `scale(${bgScale})` : undefined,
                        transformOrigin: `${bgPosX}% ${bgPosY}%`,
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent pointer-events-none" />
                    <div className="absolute bottom-3 left-4 right-4 text-xs text-white font-bold">
                      {nodeCount} Scene(s) ·{' '}
                      {scenario.timed ? `Timed ${scenario.secondsPerDecision}s` : 'Untimed'}
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <h3 className="font-display text-lg font-bold text-slate-900 leading-snug">
                        {scenario.topic}
                      </h3>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="text-xs font-bold text-slate-600">
                          Points / Question:
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={String(scenario.pointsPerCorrect)}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[^0-9]/g, '');
                            onUpdateScenarioPoints(
                              scenario.id,
                              cleaned === '' ? 0 : Number(cleaned)
                            );
                          }}
                          className="w-24 px-2.5 py-1 text-xs font-mono font-bold text-slate-900 bg-[#FFF9F6] border-2 border-[#F2D5C7] rounded-lg focus:outline-none focus:bg-white focus:border-[#E99F7F]"
                        />
                      </div>

                      {scenario.npcs.length > 0 && (
                        <div className="text-xs text-slate-500">
                          Cast:{' '}
                          <span className="text-slate-800 font-semibold">
                            {scenario.npcs.map((n) => n.name).join(', ')}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleScenarioTimed(scenario.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#B8542C] transition-colors"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {scenario.timed ? 'Untimed' : 'Timed'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditScenario(scenario)}
                            title="Edit"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-[#B8542C] bg-[#FFF3ED] hover:bg-[#FFE6D9] rounded-lg transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteScenario(scenario.id)}
                            title="Delete"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onHostQrSession(scenario)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-[#B8542C] bg-white border-2 border-[#E99F7F]/60 rounded-xl hover:bg-[#FFF3ED] transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          Share Live
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlayScenario(scenario)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-extrabold text-[#23140E] bg-[#E99F7F] border-b-4 border-[#C46F4D] rounded-xl hover:bg-[#E08C69] active:border-b-0 active:translate-y-0.5 transition-all"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Play
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
