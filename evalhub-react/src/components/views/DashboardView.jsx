import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  History,
  ListChecks,
  DollarSign,
  ShieldAlert,
  BarChart3,
  Download,
  Plus,
} from 'lucide-react';
import { BENCHMARK_MODELS } from '../../data/evalhubData';
import {
  IntroX,
  IntroY,
  ReportBoxCard,
  ScaleReveal,
  StaggerGroup,
  StaggerItem,
  SOFT_EASE,
} from '../MotionPrimitives';
import { useToast } from '../Toast';
import { downloadCSV, downloadJSON, downloadText } from '../../utils/downloads';

const TREND_RUNS = [
  { label: 'Run 1', val: 87.0, height: 130, success: false },
  { label: 'Run 2', val: 89.0, height: 146, success: false },
  { label: 'Run 3', val: 90.0, height: 155, success: false },
  { label: 'Run 4', val: 92.0, height: 168, success: false },
  { label: 'Run 5 ★', val: 94.8, height: 184, success: true },
];

function useCountUp(target, duration = 900) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

export default function DashboardView({ onNewEval, onFullResults }) {
  const showToast = useToast();
  const kpi1 = useCountUp(12, 950);
  const kpi2 = useCountUp(1800, 1100);
  const kpi4 = useCountUp(42, 850);

  const doDownload = (fmt = 'csv') => {
    const data = BENCHMARK_MODELS.map((m) => ({
      Model: m.name,
      Provider: m.provider,
      AvgAccuracy: `${m.accuracy}%`,
      AvgLatency: `${m.latency}ms`,
      AvgCost: `$${m.cost.toFixed(4)}`,
      Flags: m.flags,
    }));
    if (fmt === 'csv') {
      downloadCSV(data, 'evalhub-dashboard-report');
      showToast('CSV downloaded!', 'success');
    } else if (fmt === 'json') {
      downloadJSON(
        { generated: new Date().toISOString(), models: data },
        'evalhub-dashboard-report'
      );
      showToast('JSON downloaded!', 'success');
    } else {
      showToast('Generating PDF report…', 'info');
      setTimeout(() => {
        downloadText(
          `EVALHUB DASHBOARD REPORT\n${new Date().toLocaleString()}\n\n${data
            .map((m) => JSON.stringify(m))
            .join('\n')}`,
          'evalhub-dashboard-report'
        );
        showToast('PDF downloaded!', 'success');
      }, 800);
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-210px)]">
      <div className="max-w-[1200px] mx-auto px-6 py-8 space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-slate-500 text-sm">
            Your AI model evaluation hub — rankings, trends, and performance insights.
          </p>
          <div className="flex gap-2.5">
            <button
              onClick={() => doDownload('csv')}
              className="px-4 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] bg-white hover:bg-[#EBF3FA] text-xs font-bold cursor-pointer transition-colors"
            >
              Export CSV
            </button>
            <button
              onClick={onNewEval}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] text-white text-xs font-bold shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> New Evaluation
            </button>
          </div>
        </div>
        {/* CloudThat Demo .report-box Stacked KPI Cards */}
        <StaggerGroup className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StaggerItem>
            <ReportBoxCard
              icon={History}
              iconColor="text-[#1E3A8A]"
              indicator="+33% ↑"
              indicatorTone="teal"
              value={kpi1}
              label="Total Eval Runs"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={ListChecks}
              iconColor="text-[#06B6D4]"
              indicator="+450 ↑"
              indicatorTone="teal"
              value={kpi2.toLocaleString()}
              label="Total Prompts Run"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={DollarSign}
              iconColor="text-[#0D9488]"
              indicator="-12% ↓"
              indicatorTone="blue"
              value="$0.24"
              label="Total Spend"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={ShieldAlert}
              iconColor="text-[#F59E0B]"
              indicator="Guardrails ON"
              indicatorTone="coral"
              value={kpi4}
              label="Safety Flags Total"
            />
          </StaggerItem>
        </StaggerGroup>

        {/* BEST MODEL SPOTLIGHT */}
        <ScaleReveal>
          <div className="saas-box border-l-4 border-l-[#0D9488] p-6 flex flex-wrap items-center gap-6">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0D9488] mb-1">
                🏆 Current Best Model
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#1A2B3C]">
                Claude Haiku 4.5
              </div>
              <div className="text-sm text-slate-500 mt-0.5">
                Anthropic · Most Accurate across all evaluation runs
              </div>
            </div>
            <div className="flex flex-wrap gap-7 sm:ml-auto text-center">
              <div>
                <div className="text-2xl font-extrabold text-[#0D9488]">95.2%</div>
                <div className="text-[11px] text-slate-400 uppercase font-semibold">Accuracy</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#1A2B3C]">320ms</div>
                <div className="text-[11px] text-slate-400 uppercase font-semibold">Avg Latency</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#1E3A8A]">$0.0010</div>
                <div className="text-[11px] text-slate-400 uppercase font-semibold">Cost/Run</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#0D9488]">0</div>
                <div className="text-[11px] text-slate-400 uppercase font-semibold">Safety Flags</div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={onFullResults}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer hover:bg-[#1E40AF] transition-colors"
              >
                <BarChart3 className="w-3.5 h-3.5" /> Full Results
              </button>
              <button
                onClick={() => doDownload('csv')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] text-xs font-bold cursor-pointer hover:bg-[#EBF3FA] transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Export
              </button>
            </div>
          </div>
        </ScaleReveal>

        {/* CHARTS ROW */}
        <div className="grid lg:grid-cols-2 gap-6">
          <IntroY className="saas-box p-6">
            <div className="pb-4 mb-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#1A2B3C]">Accuracy Over Time</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Average accuracy per evaluation run (last 5 runs)
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-[11px] font-bold">
                +7.8% Trend
              </span>
            </div>
            <div className="bg-[#F8FAFC] border border-slate-200/70 rounded-xl p-6 min-h-[230px] flex items-end justify-center gap-4 sm:gap-7">
              {TREND_RUNS.map((r, i) => (
                <div key={r.label} className="group flex flex-col items-center gap-2">
                  <span className="text-[11px] font-bold text-[#1A2B3C] transition-transform group-hover:-translate-y-0.5">
                    {r.val}%
                  </span>
                  <motion.div
                    initial={{ height: 4 }}
                    whileInView={{ height: r.height }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.75, delay: i * 0.08, ease: SOFT_EASE }}
                    className={`w-10 rounded-t-lg transition-all group-hover:brightness-110 ${
                      r.success
                        ? 'bg-gradient-to-t from-[#0D9488] to-[#06B6D4]'
                        : 'bg-gradient-to-t from-[#1E3A8A] to-[#23649C]'
                    }`}
                  />
                  <span className="text-[11px] font-medium text-slate-500">{r.label}</span>
                </div>
              ))}
            </div>
          </IntroY>

          <IntroY delay={0.08} className="saas-box p-6">
            <div className="pb-4 mb-5 border-b border-slate-100">
              <h3 className="text-base font-bold text-[#1A2B3C]">
                Cost vs Accuracy Tradeoff
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Model efficiency comparison</p>
            </div>
            <div className="space-y-4 py-2">
              {BENCHMARK_MODELS.map((m, i) => (
                <div key={m.id}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="font-semibold text-[#1A2B3C]">{m.name}</span>
                    <span className="text-slate-500 text-xs font-medium">
                      {m.accuracy}% · ${m.cost.toFixed(4)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${m.accuracy}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.9, delay: i * 0.06, ease: SOFT_EASE }}
                      className={`h-full rounded-full ${
                        i === 0
                          ? 'bg-gradient-to-r from-[#0D9488] to-[#06B6D4]'
                          : i === BENCHMARK_MODELS.length - 1
                          ? 'bg-gradient-to-r from-[#E85555] to-[#F59E0B]'
                          : 'bg-gradient-to-r from-[#1E3A8A] to-[#23649C]'
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </IntroY>
        </div>

        {/* FULL RANKINGS TABLE */}
        <IntroY className="saas-box overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#1A2B3C]">
                Model Rankings — All Runs
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Aggregated scores from all evaluation runs
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => doDownload('csv')}
                className="px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] text-xs font-bold cursor-pointer hover:bg-[#EBF3FA]"
              >
                Export CSV
              </button>
              <button
                onClick={onNewEval}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer hover:bg-[#1E40AF]"
              >
                <Plus className="w-3.5 h-3.5" /> New Run
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#1E3A8A] text-white text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Rank</th>
                  <th className="px-4 py-3.5">Model</th>
                  <th className="px-4 py-3.5">Provider</th>
                  <th className="px-4 py-3.5">Avg Accuracy</th>
                  <th className="px-4 py-3.5">Avg Latency</th>
                  <th className="px-4 py-3.5">Avg Cost</th>
                  <th className="px-4 py-3.5">Safety Flags</th>
                  <th className="px-4 py-3.5">Runs</th>
                  <th className="px-4 py-3.5">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {BENCHMARK_MODELS.map((m, idx) => (
                  <tr key={m.id} className="hover:bg-[#EBF3FA]/50 transition-colors">
                    <td className="px-4 py-3.5 font-bold">
                      {['🥇', '🥈', '🥉', '4', '5'][idx]}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#1A2B3C]">{m.name}</td>
                    <td className="px-4 py-3.5 text-slate-600">{m.provider}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          m.accuracy >= 92
                            ? 'bg-[#0D9488]/10 text-[#0D9488]'
                            : m.accuracy >= 88
                            ? 'bg-[#EBF3FA] text-[#1E3A8A]'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {m.accuracy}%
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {m.latency === 210 ? (
                        <strong className="text-[#0D9488]">210ms ⚡</strong>
                      ) : (
                        `${m.latency}ms`
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {m.cost === 0.0003 ? (
                        <strong className="text-[#0D9488]">$0.0003 💰</strong>
                      ) : (
                        `$${m.cost.toFixed(4)}`
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          m.flags === 0
                            ? 'bg-[#0D9488]/10 text-[#0D9488]'
                            : m.flags >= 4
                            ? 'bg-[#FDEAEA] text-[#E85555]'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {m.flags}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">{m.runs}</td>
                    <td className="px-4 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EBF3FA] text-[#1E3A8A] text-xs font-bold">
                        {m.verdict}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </IntroY>

        {/* DOWNLOAD PANEL */}
        <div className="rounded-2xl bg-gradient-to-r from-[#EBF3FA] to-[#DBEAFE] border border-[#1E3A8A]/15 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h4 className="font-bold text-[#1A2B3C] flex items-center gap-2">
              <Download className="w-4 h-4 text-[#1E3A8A]" /> Export Dashboard Report
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Download a complete performance report with all metrics, charts data, and model rankings.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => doDownload('csv')}
              className="px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] bg-white text-xs font-bold cursor-pointer"
            >
              CSV
            </button>
            <button
              onClick={() => doDownload('json')}
              className="px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] bg-white text-xs font-bold cursor-pointer"
            >
              JSON
            </button>
            <button
              onClick={() => doDownload('pdf')}
              className="px-3.5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
            >
              Full PDF Report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
