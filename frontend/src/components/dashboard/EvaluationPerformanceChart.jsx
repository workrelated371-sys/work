import { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Calendar } from 'lucide-react';
import { PERFORMANCE_SERIES } from '../../data/sailidoDashboardData';

const METRICS = [
  { id: 'score', label: 'Score', unit: '%' },
  { id: 'cost', label: 'Cost', prefix: '$' },
  { id: 'latency', label: 'Latency', unit: 'ms' },
];

function CustomTooltip({ active, payload, label, metric }) {
  if (!active || !payload || !payload.length) return null;
  const val = payload[0].value;
  return (
    <div className="bg-white rounded-xl border border-[#EEF0F6] shadow-[0_10px_28px_rgba(15,23,42,0.12)] px-3.5 py-2.5 text-center">
      <div className="text-[14px] font-extrabold text-[#2563EB]">
        {metric.prefix || ''}
        {val}
        {metric.unit || ''}
      </div>
      <div className="text-[11px] font-medium text-slate-400 mt-0.5">
        {metric.label} · {label}
      </div>
    </div>
  );
}

export default function EvaluationPerformanceChart({ trendsData = null }) {
  const [range, setRange] = useState('Apr 25 - Apr 29');
  const [metricId, setMetricId] = useState('score');

  const liveSeries =
    trendsData?.timeline?.length > 0
      ? trendsData.timeline.map((pt, i) => ({
          label: pt.timestamp ? pt.timestamp.slice(11, 16) || `Run ${i + 1}` : `Run ${i + 1}`,
          score: Math.round(Number(pt.score || 0) * 10 * 10) / 10,
          cost: Number(pt.cost_usd || 0),
          latency: Math.round(Number(pt.latency_ms || 0)),
        }))
      : null;

  const data = liveSeries || PERFORMANCE_SERIES[range] || PERFORMANCE_SERIES['Apr 25 - Apr 29'];
  const activeMetric = METRICS.find((m) => m.id === metricId) || METRICS[0];

  return (
    <div className="sailido-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="text-[17px] font-bold text-slate-900">
            Evaluation Performance
          </h2>

          {/* Metric Selector Pills */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6]">
            {METRICS.map((m) => (
              <button
                key={m.id}
                onClick={() => setMetricId(m.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  metricId === m.id
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Date Range Selector */}
        <div className="relative inline-flex items-center">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="appearance-none pl-3.5 pr-9 py-2 rounded-xl border border-[#EEF0F6] bg-white text-xs font-semibold text-slate-700 outline-none focus:border-[#2563EB] cursor-pointer"
          >
            {Object.keys(PERFORMANCE_SERIES).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-3 pointer-events-none" />
        </div>
      </div>

      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="evalBlueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#2563EB" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#94A3B8', fontSize: 11, fontWeight: 500 }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#94A3B8', fontSize: 11, fontWeight: 500 }}
              domain={metricId === 'score' ? [80, 100] : ['auto', 'auto']}
              tickFormatter={(v) => `${activeMetric.prefix || ''}${v}${activeMetric.unit || ''}`}
            />
            <Tooltip
              content={<CustomTooltip metric={activeMetric} />}
              cursor={{ stroke: '#2563EB', strokeWidth: 1.5, strokeDasharray: '4 4' }}
            />
            <Area
              type="monotone"
              dataKey={metricId}
              stroke="#2563EB"
              strokeWidth={2.5}
              fill="url(#evalBlueFill)"
              activeDot={{ r: 5, fill: '#2563EB', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
