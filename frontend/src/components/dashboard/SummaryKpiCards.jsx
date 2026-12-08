import { motion } from 'framer-motion';
import { TrendingUp } from 'lucide-react';

export default function SummaryKpiCards({ metricsData = null }) {
  const kpis = metricsData
    ? [
        {
          id: 'total-evals',
          title: 'Total Evaluations',
          value: metricsData.total_evaluations.toLocaleString(),
          trend: `${metricsData.active_projects_count || 0} Projects`,
          bars: [],
        },
        {
          id: 'total-cost',
          title: 'Total Cost (USD)',
          value: `$${Number(metricsData.total_estimated_cost_usd || 0).toFixed(4)}`,
          trend: `${(metricsData.total_token_consumption || 0).toLocaleString()} tokens`,
          bars: [],
        },
        {
          id: 'avg-score',
          title: 'Average Score',
          value: `${(Number(metricsData.average_quality_score || 0) * 10).toFixed(1)}%`,
          trend: `${Math.round(metricsData.average_latency_ms || 0)}ms avg`,
          bars: [],
        },
      ]
    : [
        { id: 'total-evals', title: 'Total Evaluations', value: '—', trend: 'No data yet', bars: [] },
        { id: 'total-cost', title: 'Total Cost (USD)', value: '—', trend: 'No data yet', bars: [] },
        { id: 'avg-score', title: 'Average Score', value: '—', trend: 'No data yet', bars: [] },
      ];

  return (
    <div className="grid sm:grid-cols-3 gap-5">
      {kpis.map((kpi, idx) => (
        <motion.div
          key={kpi.id}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: idx * 0.06 }}
          className="sailido-card p-5 flex items-end justify-between gap-4 hover:shadow-[0_8px_24px_rgba(37,99,235,0.08)] transition-shadow"
        >
          <div>
            <div className="text-[12.5px] font-medium text-slate-400">
              {kpi.title}
            </div>
            <div className="text-[26px] font-extrabold text-slate-900 tracking-tight mt-1.5 leading-none">
              {kpi.value}
            </div>
            <div className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-600">
              <span className="w-5 h-5 rounded-md bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <TrendingUp className="w-3 h-3" />
              </span>
              <span>{kpi.trend}</span>
            </div>
          </div>

          {/* 3 Mini Vertical Sparkline Bars (matching Sailido KPI cards) */}
          <div className="flex items-end gap-1.5 h-12 shrink-0">
            {kpi.bars.map((h, bIdx) => (
              <motion.div
                key={bIdx}
                initial={{ height: 4 }}
                animate={{ height: `${h}%` }}
                transition={{ duration: 0.65, delay: 0.15 + bIdx * 0.08 }}
                className={`w-2.5 rounded-t-sm ${
                  bIdx === 1
                    ? 'bg-[#2563EB]'
                    : bIdx === 2
                    ? 'bg-[#DBEAFE]'
                    : 'bg-[#EFF6FF]'
                }`}
              />
            ))}
          </div>
        </motion.div>
      ))}
    </div>
  );
}
