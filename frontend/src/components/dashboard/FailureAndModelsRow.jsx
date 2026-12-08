import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { motion } from 'framer-motion';
import { MoreHorizontal } from 'lucide-react';
import {
  FAILURE_DISTRIBUTION,
  MODEL_PERFORMANCE_LIST,
} from '../../data/sailidoDashboardData';

const BAR_COLORS = ['#10B981', '#2563EB', '#F59E0B', '#6366F1', '#64748B'];

export default function FailureAndModelsRow({ comparisonRows = [], onViewModels }) {
  const activeModelsList =
    comparisonRows.some((r) => r.evaluation_count > 0)
      ? comparisonRows.map((r, i) => ({
          id: r.model_id,
          name: r.model_name || r.model_id,
          score: Math.round((r.avg_quality_score || 0) * 10 * 10) / 10,
          costPer1k: r.total_cost_usd > 0 ? `$${r.total_cost_usd.toFixed(4)}` : '$0.00',
          barColor: BAR_COLORS[i % BAR_COLORS.length],
        }))
      : MODEL_PERFORMANCE_LIST;

  return (
    <div className="grid md:grid-cols-12 gap-5">
      {/* Left: Failure Distribution Donut */}
      <div className="md:col-span-7 sailido-card p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-[16px] font-bold text-slate-900">
            Failure Distribution
          </h3>
          <span className="px-3 py-1 rounded-xl border border-[#EEF0F6] text-[11px] font-semibold text-slate-500">
            Last 30 Days
          </span>
        </div>

        <div className="grid sm:grid-cols-12 gap-5 items-center">
          <div className="sm:col-span-5 h-[180px] relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={FAILURE_DISTRIBUTION}
                  dataKey="pct"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={74}
                  paddingAngle={3}
                  stroke="none"
                >
                  {FAILURE_DISTRIBUTION.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, name) => [`${value}%`, name]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #EEF0F6',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-lg font-extrabold text-slate-900 leading-none">
                463
              </span>
              <span className="text-[10px] font-semibold text-slate-400 mt-1">
                Total Flags
              </span>
            </div>
          </div>

          <div className="sm:col-span-7 space-y-2.5">
            {FAILURE_DISTRIBUTION.map((cat) => (
              <div
                key={cat.name}
                className="flex items-center justify-between text-[12.5px] px-3 py-1.5 rounded-xl hover:bg-[#F7F8FC] transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="font-medium text-slate-700">
                    {cat.name}{' '}
                    <span className="text-slate-400">({cat.pct}%)</span>
                  </span>
                </div>
                <span className="font-bold text-slate-800">{cat.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Model Performance Progress List */}
      <div className="md:col-span-5 sailido-card p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-[16px] font-bold text-slate-900">
            Model Performance
          </h3>
          <button
            onClick={onViewModels}
            title="View all models"
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {activeModelsList.slice(0, 4).map((m, idx) => (
            <div key={m.id}>
              <div className="flex items-center justify-between text-[12.5px] mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.barColor }} />
                  <span className="font-semibold text-slate-800 truncate">{m.name}</span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-[11px] font-medium text-slate-400">
                    {m.costPer1k}/1k
                  </span>
                  <span className="font-bold text-slate-900">{m.score}%</span>
                </div>
              </div>
              <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${m.score}%` }}
                  transition={{ duration: 0.75, delay: idx * 0.08 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: m.barColor }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
