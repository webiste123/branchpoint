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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#F2D5C7]">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          Results
        </h1>

        {runs.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-600 bg-white border-2 border-slate-200 rounded-xl hover:text-rose-700 hover:border-rose-200 transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear History
          </button>
        )}
      </div>

      {runs.length === 0 ? (
        <div className="bg-white border-2 border-[#F2D5C7] rounded-2xl p-10 text-center space-y-4 shadow-sm">
          <Award className="w-9 h-9 text-[#E99F7F] mx-auto" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            No Results Yet
          </h2>
          <button
            type="button"
            onClick={onBrowseScenarios}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] border-b-4 border-[#C46F4D] rounded-xl hover:bg-[#E08C69] active:border-b-0 active:translate-y-0.5 transition-all"
          >
            Browse Scenarios
          </button>
        </div>
      ) : (
        <div className="bg-white border-2 border-[#F2D5C7] rounded-2xl overflow-hidden shadow-sm">
          <div className="divide-y divide-[#F2D5C7]/60">
            {runs.map((run) => {
              const pct =
                run.totalDecisions > 0
                  ? Math.round((run.correctCount / run.totalDecisions) * 100)
                  : 0;
              return (
                <div
                  key={run.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF3ED]/50 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
                      <span>{run.playerName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(run.completedAt).toLocaleDateString()}</span>
                    </div>
                    <h2 className="font-display text-base font-bold text-slate-900 truncate">
                      {run.scenarioTopic} — {run.endingTitle}
                    </h2>
                  </div>

                  <div className="flex items-center gap-6 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-bold text-[#B8542C]">
                        {run.totalPoints} pts
                      </div>
                      <div className="text-xs text-slate-500">
                        {run.correctCount}/{run.totalDecisions} ({pct}%)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewRun(run)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#B8542C] bg-white border-2 border-[#E99F7F]/60 rounded-xl hover:bg-[#FFF3ED] transition-colors whitespace-nowrap"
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
