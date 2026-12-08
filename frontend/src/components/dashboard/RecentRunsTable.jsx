import { ChevronRight } from 'lucide-react';
import { RECENT_EVALUATION_RUNS } from '../../data/sailidoDashboardData';

export default function RecentRunsTable({
  searchQuery = '',
  liveRuns = [],
  onViewAll,
  onSelectRun,
}) {
  const sourceRows =
    liveRuns.length > 0
      ? liveRuns.map((r) => ({
          id: r.run_id,
          name: `${r.run_type === 'dataset' ? 'Batch Evaluation' : 'Evaluation Run'} (${r.evaluation_mode || 'live'})`,
          model: r.target_model_id,
          dataset: r.dataset_id || 'single-prompt',
          score: Math.round((r.average_score || 0) * 10 * 10) / 10,
          cost: `$${Number(r.total_cost_usd || 0).toFixed(4)}`,
          status:
            r.status === 'completed'
              ? 'Completed'
              : r.status === 'running'
              ? 'Running'
              : 'Failed',
          date: r.created_at ? new Date(r.created_at).toLocaleDateString() : '',
          raw: r,
        }))
      : RECENT_EVALUATION_RUNS;

  const q = searchQuery.trim().toLowerCase();
  const rows = sourceRows.filter(
    (r) =>
      !q ||
      r.id.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q) ||
      r.model.toLowerCase().includes(q) ||
      r.dataset.toLowerCase().includes(q)
  );

  const badgeStyle = (status) => {
    if (status === 'Completed') return 'bg-emerald-50 text-emerald-700';
    if (status === 'Running') return 'bg-[#EFF6FF] text-[#2563EB]';
    return 'bg-amber-50 text-amber-700';
  };

  return (
    <div className="sailido-card overflow-hidden">
      <div className="px-6 py-5 flex items-center justify-between border-b border-[#F1F3F9]">
        <h3 className="text-[16px] font-bold text-slate-900">
          Recent Evaluation Runs
        </h3>
        <button
          onClick={onViewAll}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#EEF0F6] text-xs font-semibold text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors cursor-pointer"
        >
          View All <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 border-b border-[#F1F3F9]">
              <th className="px-6 py-3.5">Run Name</th>
              <th className="px-4 py-3.5">Model</th>
              <th className="px-4 py-3.5">Dataset</th>
              <th className="px-4 py-3.5">Score</th>
              <th className="px-4 py-3.5">Cost</th>
              <th className="px-6 py-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F3F9] text-[13px]">
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={() => onSelectRun && onSelectRun(r)}
                className="hover:bg-[#F7F8FC] transition-colors cursor-pointer"
              >
                <td className="px-6 py-3.5">
                  <div className="font-semibold text-slate-900">{r.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {r.id} · {r.date}
                  </div>
                </td>
                <td className="px-4 py-3.5 font-medium text-slate-700">{r.model}</td>
                <td className="px-4 py-3.5 text-slate-500">{r.dataset}</td>
                <td className="px-4 py-3.5 font-bold text-slate-900">{r.score}%</td>
                <td className="px-4 py-3.5 font-semibold text-slate-700">{r.cost}</td>
                <td className="px-6 py-3.5">
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeStyle(
                      r.status
                    )}`}
                  >
                    {r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
