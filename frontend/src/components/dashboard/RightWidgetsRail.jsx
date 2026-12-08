import { Play, GitCompare, FileBarChart2, DollarSign } from 'lucide-react';
import { MODEL_PERFORMANCE_LIST } from '../../data/sailidoDashboardData';

const COST_COLORS = ['#10B981', '#2563EB', '#F59E0B', '#6366F1', '#64748B'];

export default function RightWidgetsRail({
  comparisonRows = [],
  metricsData = null,
  onNewEvaluation,
  onCompareModels,
  onViewReports,
}) {
  const hasLiveCost = comparisonRows.some((r) => (r.total_cost_usd || 0) > 0);
  const items = hasLiveCost
    ? comparisonRows.map((r, idx) => ({
        id: r.model_id,
        name: r.model_name || r.model_id,
        totalCost: Number(r.total_cost_usd || 0),
        barColor: COST_COLORS[idx % COST_COLORS.length],
      }))
    : MODEL_PERFORMANCE_LIST;

  const totalCost = hasLiveCost
    ? Number(metricsData?.total_estimated_cost_usd || items.reduce((acc, m) => acc + m.totalCost, 0))
    : items.reduce((acc, m) => acc + m.totalCost, 0);

  return (
    <div className="space-y-5">
      {/* Quick Actions Card (matching Sailido Right Panel CTA) */}
      <div className="sailido-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-bold text-slate-900">Quick Actions</h3>
          <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] text-[11px] font-semibold">
            Live
          </span>
        </div>

        <button
          onClick={onNewEvaluation}
          className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(37,99,235,0.28)] transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          New Evaluation
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={onCompareModels}
            className="p-3 rounded-xl border border-[#EEF0F6] hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 text-left transition-all cursor-pointer"
          >
            <GitCompare className="w-4 h-4 text-[#2563EB] mb-1.5" />
            <div className="text-xs font-bold text-slate-800">Compare Models</div>
            <div className="text-[10.5px] text-slate-400">Side-by-side</div>
          </button>

          <button
            onClick={onViewReports}
            className="p-3 rounded-xl border border-[#EEF0F6] hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 text-left transition-all cursor-pointer"
          >
            <FileBarChart2 className="w-4 h-4 text-[#2563EB] mb-1.5" />
            <div className="text-xs font-bold text-slate-800">View Reports</div>
            <div className="text-[10.5px] text-slate-400">CSV &amp; JSON</div>
          </button>
        </div>
      </div>

      {/* Cost Breakdown by Model */}
      <div className="sailido-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900">
              Cost Breakdown by Model
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">Monthly spend allocation</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <DollarSign className="w-4 h-4" />
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Current Spend</div>
            <div className="text-xl font-extrabold text-slate-900 mt-0.5">
              ${totalCost.toFixed(2)}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
            Within Budget
          </span>
        </div>

        <div className="space-y-3">
          {items.map((m) => {
            const pct = totalCost > 0 ? Math.round((m.totalCost / totalCost) * 100) : 0;
            return (
              <div key={m.id}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700">{m.name}</span>
                  <span className="font-bold text-slate-900">
                    ${m.totalCost.toFixed(2)}{' '}
                    <span className="text-slate-400 font-normal">({pct}%)</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: m.barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
