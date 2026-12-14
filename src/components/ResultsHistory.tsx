import React from 'react';
import { Award, Trash2, ArrowRight } from 'lucide-react';
import type { CompletedRun } from '../types/scenario';

interface ResultsHistoryProps {
  runs: CompletedRun[];
  onViewRun: (run: CompletedRun) => void;
  onClearHistory: () => void;
  onBrowseScenarios: () => void;
}

export const ResultsHistory: React.FC<ResultsHistoryProps> = ({
  runs,
  onViewRun,
  onClearHistory,
  onBrowseScenarios,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-600 mb-1">Participant Performance</p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            Completed Certificates & Results
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Review total points, correct answer counts, and certificates earned across sessions.
          </p>
        </div>

        {runs.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-rose-700 hover:border-rose-200 transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear History
          </button>
        )}
      </div>

      {runs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <Award className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">No Completed Runs Yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Complete any branching scenario to view your certificate, total points, and correct
            answers recorded here.
          </p>
          <button
            type="button"
            onClick={onBrowseScenarios}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Browse Scenarios
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-100">
            {runs.map((run) => {
              const pct =
                run.totalDecisions > 0
                  ? Math.round((run.correctCount / run.totalDecisions) * 100)
                  : 0;
              return (
                <div
                  key={run.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{run.playerName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(run.completedAt).toLocaleDateString()}</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 truncate">
                      {run.scenarioTopic} — {run.endingTitle}
                    </h2>
                  </div>

                  <div className="flex items-center gap-6 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {run.totalPoints} pts
                      </div>
                      <div className="text-xs text-slate-500">
                        {run.correctCount}/{run.totalDecisions} correct ({pct}%)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewRun(run)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      View Certificate
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
