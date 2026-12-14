import React, { useState } from 'react';
import { Play, Clock, Pencil, Trash2, UserCog, Plus, QrCode, Users } from 'lucide-react';
import type { Scenario, PlayerProfile } from '../types/scenario';
import { BACKDROPS } from '../data/backdrops';
import { CharacterAvatar } from './CharacterAvatar';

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
  playerProfile,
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
    <div className="max-w-7xl mx-auto px-6 py-10 space-y-12">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5 py-2">
          <p className="text-xs font-medium text-blue-600">
            Interactive Professional Development
          </p>
          <h1 className="text-4xl sm:text-[44px] font-semibold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
            Decisions That Shape Stories, Trust, and Team Outcomes
          </h1>
          <p className="text-base text-slate-600 max-w-xl leading-relaxed">
            Create custom branching workplace scenarios, customize or upload characters, share a
            live QR code for participants to join, and award a certificate of completion.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {featured ? (
              <button
                type="button"
                onClick={() => onPlayScenario(featured)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                Play Latest Scenario
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenGenerator}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Create Your First Scenario
              </button>
            )}

            <button
              type="button"
              onClick={onOpenJoinGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              Join with PIN
            </button>

            <button
              type="button"
              onClick={onOpenCharacter}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              <UserCog className="w-4 h-4" />
              Customize Character
            </button>
          </div>
        </div>

        {/* Visual Stage Preview Card */}
        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[290px]">
          <img
            src={BACKDROPS.boardroom.imageUrl}
            alt="Interactive workplace scenario stage"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />

          <div className="relative z-10 h-full flex items-end justify-between px-6 pt-8">
            <div className="pb-5 max-w-[55%] space-y-1">
              <div className="text-xs font-medium text-blue-300">Ready on Stage</div>
              <div className="text-lg font-semibold text-white truncate">
                {playerProfile.name}
              </div>
              <div className="text-xs text-slate-300 truncate">{playerProfile.role}</div>
            </div>
            <CharacterAvatar
              appearance={playerProfile}
              expression="happy"
              className="w-40 h-52 shrink-0"
              isSpeaking
              alt={playerProfile.name}
            />
          </div>
        </div>
      </section>

      {/* Scenario Catalog */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">Your Scenarios</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Edit scenes, host via QR code for participants, or launch full-screen play.
            </p>
          </div>

          {scenarios.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {scenarios.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">No Scenarios Created Yet</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Start by entering a topic, choosing timed or untimed settings and points per
              question, and building your branching scenes and decisions.
            </p>
            <button
              type="button"
              onClick={onOpenGenerator}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Scenario
            </button>
          </div>
        ) : filteredScenarios.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">
              No scenarios match this timing filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredScenarios.map((scenario) => {
              const startNode = scenario.nodes[scenario.startNodeId];
              const setting = startNode?.setting || 'boardroom';
              const backdrop = BACKDROPS[setting] || BACKDROPS.boardroom;
              const backdropUrl = startNode?.customBackdropUrl || backdrop.imageUrl;
              const nodeCount = Object.keys(scenario.nodes).length;

              return (
                <article
                  key={scenario.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="relative h-40 w-full bg-slate-900 overflow-hidden">
                    <img
                      src={backdropUrl}
                      alt={scenario.topic}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 text-xs text-white/90 font-medium">
                      {nodeCount} Scene(s) ·{' '}
                      {scenario.timed ? `Timed ${scenario.secondsPerDecision}s` : 'Untimed'}
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <h3 className="text-lg font-semibold text-slate-900 leading-snug">
                        {scenario.topic}
                      </h3>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="text-xs text-slate-600">Points / Question:</label>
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
                          className="w-24 px-2.5 py-1 text-xs font-mono font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-600"
                        />
                      </div>

                      {scenario.npcs.length > 0 && (
                        <div className="text-xs text-slate-500">
                          With:{' '}
                          <span className="text-slate-700 font-medium">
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
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {scenario.timed ? 'Switch to Untimed' : 'Enable Timer'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditScenario(scenario)}
                            title="Edit scenes, conversations, and decisions"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteScenario(scenario.id)}
                            title="Delete scenario"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onHostQrSession(scenario)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          Share QR
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlayScenario(scenario)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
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
