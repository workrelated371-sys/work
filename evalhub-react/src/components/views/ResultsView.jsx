import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Download,
  FileSpreadsheet,
  FileCode,
  FileText,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  Ban,
  Search,
  Crown,
  Flag,
  ListChecks,
  Layers,
  Zap,
  Trophy,
} from 'lucide-react';
import {
  BENCHMARK_MODELS,
  SAMPLE_PROMPTS,
  SAFETY_BY_MODEL,
} from '../../data/evalhubData';
import {
  IntroX,
  ReportBoxCard,
  Reveal,
  ScaleReveal,
  StaggerGroup,
  StaggerItem,
  SOFT_EASE,
} from '../MotionPrimitives';
import { useToast } from '../Toast';
import { downloadCSV, downloadJSON, downloadText } from '../../utils/downloads';

function BarChartCard({ title, models, getValue, suffix, barColor }) {
  const vals = models.map((m) => Number(getValue(m)));
  const maxV = Math.max(...vals, 1);

  return (
    <div className="saas-box p-6">
      <h3 className="text-base font-bold text-[#1A2B3C] pb-4 mb-5 border-b border-slate-100">
        {title}
      </h3>
      <div className="bg-[#F8FAFC] border border-slate-200/70 rounded-xl p-6 min-h-[240px] flex items-end justify-center gap-5 sm:gap-7">
        {models.map((m, i) => {
          const val = vals[i];
          const heightPx = Math.max(10, Math.round((val / maxV) * 165));
          const shortLabel = m.name
            .replace('Amazon ', '')
            .replace('Claude ', '')
            .substring(0, 12);
          return (
            <div key={m.name} className="group flex flex-col items-center gap-2">
              <span className="text-[11px] font-bold text-[#1A2B3C] group-hover:-translate-y-0.5 transition-transform">
                {val}
                {suffix}
              </span>
              <motion.div
                initial={{ height: 4 }}
                animate={{ height: heightPx }}
                transition={{ duration: 0.75, delay: i * 0.06, ease: SOFT_EASE }}
                className={`w-9 rounded-t-lg transition-all group-hover:brightness-110 ${barColor}`}
              />
              <span className="text-[11px] font-medium text-slate-500 text-center max-w-[68px] leading-tight">
                {shortLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ResultsView() {
  const showToast = useToast();
  const [activeRun, setActiveRun] = useState(null);
  const [selectedRunKey, setSelectedRunKey] = useState('run-latest');
  const [activeTab, setActiveTab] = useState('leaderboard');
  const [topK, setTopK] = useState('all');
  const [promptSearch, setPromptSearch] = useState('');
  const [promptFilter, setPromptFilter] = useState('all');

  useEffect(() => {
    try {
      const raw = localStorage.getItem('evalhub_active_run');
      if (raw) setActiveRun(JSON.parse(raw));
    } catch (e) {
      console.error('Failed reading active run', e);
    }
  }, []);

  const currentModels = useMemo(() => {
    if (activeRun?.testedModels?.length) return activeRun.testedModels;
    return BENCHMARK_MODELS;
  }, [activeRun]);

  const promptsCount = activeRun?.promptsCount || 150;
  const totalInferences = activeRun?.totalInferences || promptsCount * currentModels.length;
  const topAccuracy = Math.max(...currentModels.map((m) => m.accuracy));
  const bestModel = currentModels.find((m) => m.rank === 1) || currentModels[0];

  const minCost = Math.min(...currentModels.map((m) => m.cost));
  const minLatency = Math.min(...currentModels.map((m) => m.latency));

  const visibleModels =
    topK === 'all' ? currentModels : currentModels.slice(0, Number(topK));

  const promptRows = useMemo(() => {
    if (activeRun?.promptsCount === 1) {
      const match = (activeRun.promptText || '').match(/PROMPT-\d+/);
      const id = match ? match[0] : 'PROMPT-001';
      const clean = activeRun.promptText
        ? activeRun.promptText.replace(/^PROMPT-\d+:\s*/, '')
        : 'Selected evaluation prompt tested across all candidate models';
      return [
        {
          id,
          text: clean,
          scores: currentModels.map((m) => Math.round(m.accuracy)),
          flagged: currentModels.some((m) => m.flags > 0),
        },
      ];
    }
    return SAMPLE_PROMPTS.filter((p) => {
      if (promptSearch && !p.text.toLowerCase().includes(promptSearch.toLowerCase())) {
        return false;
      }
      if (promptFilter === 'high' && Math.max(...p.scores) < 90) return false;
      if (promptFilter === 'low' && Math.max(...p.scores) >= 60) return false;
      if (promptFilter === 'flagged' && !p.flagged) return false;
      return true;
    });
  }, [activeRun, currentModels, promptSearch, promptFilter]);

  const handleDownload = (fmt) => {
    const runId = activeRun?.runId || 'RUN-A8X2KP';
    if (fmt === 'csv') {
      downloadCSV(
        currentModels.map((m) => ({
          Rank: m.rank,
          Model: m.name,
          Provider: m.provider,
          Accuracy: `${m.accuracy}%`,
          Latency_ms: m.latency,
          Cost_USD: m.cost,
          Guardrail_Flags: m.flags,
          Is_Best_Model: m.rank === 1 ? 'YES' : 'NO',
        })),
        `evalhub-results-${runId}`
      );
      showToast('CSV downloaded!', 'success');
    } else if (fmt === 'json') {
      downloadJSON(
        {
          runId,
          dataset: activeRun?.dataset || 'enterprise-qa',
          promptsEvaluated: promptsCount,
          modelsTested: currentModels.length,
          bestModel,
          topKLeaderboard: currentModels,
          prompts: SAMPLE_PROMPTS,
        },
        `evalhub-results-${runId}`
      );
      showToast('JSON downloaded!', 'success');
    } else {
      showToast('PDF report generation in progress…', 'info');
      setTimeout(() => {
        const content = `EVALHUB EVALUATION REPORT\nRun ID: ${runId}\nDataset: ${
          activeRun?.dataset || 'enterprise-qa'
        } (${promptsCount} prompts)\nModels Tested: ${
          currentModels.length
        }\nDate: ${new Date().toLocaleString()}\n\n=== BEST MODEL SPOTLIGHT ===\nWinner: ${
          bestModel.name
        } (${bestModel.provider})\nAccuracy: ${bestModel.accuracy}% | Latency: ${
          bestModel.latency
        }ms | Cost: $${bestModel.cost.toFixed(
          4
        )}\n\n=== TOP-K LEADERBOARD ===\n${currentModels
          .map(
            (m, i) =>
              `${i + 1}. ${m.name} (${m.provider}) — Accuracy: ${
                m.accuracy
              }%, Latency: ${m.latency}ms, Cost: $${m.cost.toFixed(4)}, Flags: ${
                m.flags
              }`
          )
          .join('\n')}\n\nGenerated by EvalHub — CloudThat Technologies`;
        downloadText(content, `evalhub-report-${runId}`);
        showToast('PDF report downloaded!', 'success');
      }, 700);
    }
  };

  const handleRunSwitch = (val) => {
    setSelectedRunKey(val);
    showToast('Evaluation run data loaded.', 'success');
  };

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-210px)]">
      <div className="max-w-[1200px] mx-auto px-6 py-8 space-y-6">
        {/* Run Selector & Export */}
        <div className="saas-box p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Evaluation Run
              </label>
              <select
                value={selectedRunKey}
                onChange={(e) => handleRunSwitch(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-medium bg-white min-w-[260px]"
              >
                <option value="run-latest">
                  {activeRun?.runId
                    ? `${activeRun.runId} — ${activeRun.dataset} (${
                        promptsCount === 1 ? '1 Prompt Test' : `${promptsCount} Prompts Batch`
                      })`
                    : 'RUN-A8X2KP — enterprise-qa (Latest)'}
                </option>
                <option value="run-prev1">RUN-B3M7QR — coding-benchmark</option>
                <option value="run-prev2">RUN-C9N1WL — reasoning-eval</option>
                <option value="run-prev3">RUN-D4K9XZ — safety-red-team</option>
              </select>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Run Date
              </div>
              <div className="text-sm font-semibold text-[#1A2B3C]">
                {activeRun?.timestamp
                  ? new Date(activeRun.timestamp).toLocaleString()
                  : 'Nov 19, 2024 · 10:30 AM'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Status
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Completed
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleDownload('csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] text-xs font-bold hover:bg-[#EBF3FA] cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              onClick={() => handleDownload('json')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] text-xs font-bold hover:bg-[#EBF3FA] cursor-pointer"
            >
              <FileCode className="w-3.5 h-3.5" /> JSON
            </button>
            <button
              onClick={() => handleDownload('pdf')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Full Report PDF
            </button>
          </div>
        </div>

        {/* CloudThat Demo .report-box KPI Cards */}
        <StaggerGroup className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StaggerItem>
            <ReportBoxCard
              icon={ListChecks}
              iconColor="text-[#1E3A8A]"
              indicator="S3 Suite"
              indicatorTone="blue"
              value={promptsCount.toLocaleString()}
              label="Prompts Evaluated"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={Layers}
              iconColor="text-[#06B6D4]"
              indicator="Bedrock"
              indicatorTone="blue"
              value={currentModels.length}
              label="Models Tested"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={Zap}
              iconColor="text-[#F59E0B]"
              indicator="Parallel"
              indicatorTone="amber"
              value={totalInferences.toLocaleString()}
              label="Total Inferences"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={Trophy}
              iconColor="text-[#0D9488]"
              indicator="Rank #1"
              indicatorTone="teal"
              value={`${topAccuracy.toFixed(1)}%`}
              label="Top Accuracy Score"
            />
          </StaggerItem>
        </StaggerGroup>

        {/* 4 Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-slate-200/80 w-fit shadow-sm">
          {[
            { id: 'leaderboard', label: '🏆 Leaderboard' },
            { id: 'comparison', label: '📊 Comparison Charts' },
            { id: 'prompts', label: '📋 Prompt-Level Details' },
            { id: 'safety', label: '🛡 Safety Report' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#1E3A8A] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#1E3A8A] hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: LEADERBOARD */}
        {activeTab === 'leaderboard' && (
          <div className="space-y-6">
            <ScaleReveal>
              <div className="saas-box border-l-[5px] border-l-[#0D9488] bg-gradient-to-r from-[#1E3A8A]/[0.03] to-[#0D9488]/[0.05] p-6 flex flex-wrap items-center justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#FDEAEA] text-[#E85555] text-[11px] font-bold">
                      <Crown className="w-3.5 h-3.5" /> BEST MODEL OVERALL
                    </span>
                    <span className="px-3 py-0.5 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-[11px] font-bold">
                      Rank #1 of {currentModels.length} Tested
                    </span>
                  </div>
                  <h2 className="text-2xl font-extrabold text-[#1A2B3C]">{bestModel.name}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {promptsCount === 1
                      ? `Winner on Selected Prompt: ${bestModel.name} scored highest (${bestModel.accuracy.toFixed(1)}%) in ${bestModel.latency}ms.`
                      : `Delivered highest accuracy benchmark (${bestModel.accuracy.toFixed(1)}%) across ${promptsCount} evaluated prompts.`}
                  </p>
                </div>
                <div className="flex gap-6 flex-wrap text-center">
                  <div>
                    <div className="text-xl font-extrabold text-[#0D9488]">{bestModel.accuracy.toFixed(1)}%</div>
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Accuracy</div>
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-[#1A2B3C]">{bestModel.latency}ms</div>
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Avg Latency</div>
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-[#1E3A8A]">${bestModel.cost.toFixed(4)}</div>
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Cost/Run</div>
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-[#0D9488]">{bestModel.flags}</div>
                    <div className="text-[11px] text-slate-400 uppercase font-semibold">Safety Flags</div>
                  </div>
                </div>
              </div>
            </ScaleReveal>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-bold text-[#1A2B3C]">
                Evaluated Model Rankings (
                {topK === 'all' ? `All ${currentModels.length} Tested` : `Top ${topK}`})
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-semibold">Filter Top-K:</span>
                {[
                  { id: '1', label: 'Top 1 (Best)' },
                  { id: '3', label: 'Top 3 (Podium)' },
                  { id: 'all', label: 'All Tested Models' },
                ].map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setTopK(b.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      topK === b.id
                        ? 'bg-[#1E3A8A] text-white'
                        : 'border border-[#1E3A8A]/40 text-[#1E3A8A] bg-white hover:bg-[#EBF3FA]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {visibleModels.map((m, idx) => (
                <Reveal key={m.name} delay={idx * 0.05}>
                  <div className="saas-box p-6 flex flex-wrap items-center justify-between gap-6 hover:border-[#1E3A8A]/40 hover:-translate-y-0.5 transition-all">
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 rounded-full bg-[#EBF3FA] text-[#1E3A8A] font-extrabold flex items-center justify-center shrink-0">
                        {['🥇', '🥈', '🥉', '4', '5'][idx] || idx + 1}
                      </div>
                      <div>
                        <div className="text-lg font-bold text-[#1A2B3C]">{m.name}</div>
                        <div className="text-xs text-slate-500 mb-2">{m.provider}</div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.rank === 1 && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-[10px] font-bold">
                              🏆 Best Overall
                            </span>
                          )}
                          {m.cost === minCost && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#EBF3FA] text-[#1E3A8A] text-[10px] font-bold">
                              💰 Cheapest
                            </span>
                          )}
                          {m.latency === minLatency && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#FDEAEA] text-[#E85555] text-[10px] font-bold">
                              ⚡ Fastest
                            </span>
                          )}
                          {m.flags === 0 && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-[10px] font-bold">
                              🛡 Zero Flags
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-7 flex-wrap">
                      <div className="text-center">
                        <div className="text-lg font-extrabold text-[#1A2B3C]">{m.accuracy}%</div>
                        <div className="text-[10px] uppercase text-slate-400 font-semibold">Accuracy</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-extrabold text-[#1A2B3C]">{m.latency}ms</div>
                        <div className="text-[10px] uppercase text-slate-400 font-semibold">Latency</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-extrabold text-[#1E3A8A]">${m.cost.toFixed(4)}</div>
                        <div className="text-[10px] uppercase text-slate-400 font-semibold">Cost/Run</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-extrabold text-[#E85555]">{m.flags}</div>
                        <div className="text-[10px] uppercase text-slate-400 font-semibold">Flags</div>
                      </div>
                      <div className="w-28 hidden sm:block">
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              idx === 0 ? 'bg-[#0D9488]' : 'bg-[#1E3A8A]'
                            }`}
                            style={{ width: `${m.accuracy}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">{m.accuracy}%</div>
                      </div>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: COMPARISON CHARTS */}
        {activeTab === 'comparison' && (
          <div className="grid md:grid-cols-2 gap-6">
            <BarChartCard
              title="Accuracy Score (%)"
              models={currentModels}
              getValue={(m) => m.accuracy}
              suffix="%"
              barColor="bg-gradient-to-t from-[#1E3A8A] to-[#23649C]"
            />
            <BarChartCard
              title="Avg Latency (ms)"
              models={currentModels}
              getValue={(m) => m.latency}
              suffix="ms"
              barColor="bg-gradient-to-t from-[#C73E3E] to-[#E85555]"
            />
            <BarChartCard
              title="Cost per Run (×$0.001)"
              models={currentModels}
              getValue={(m) => (m.cost * 1000).toFixed(1)}
              suffix=""
              barColor="bg-gradient-to-t from-[#0D9488] to-[#06B6D4]"
            />
            <BarChartCard
              title="Guardrail Flags Count"
              models={currentModels}
              getValue={(m) => m.flags}
              suffix=""
              barColor="bg-gradient-to-t from-[#C73E3E] to-[#E85555]"
            />
          </div>
        )}

        {/* TAB 3: PROMPT-LEVEL DETAILS */}
        {activeTab === 'prompts' && (
          <div className="space-y-4">
            <div className="saas-box p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={promptSearch}
                  onChange={(e) => setPromptSearch(e.target.value)}
                  placeholder="Search prompts…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={promptFilter}
                  onChange={(e) => setPromptFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="all">All Prompts</option>
                  <option value="high">High Score (&gt;90%)</option>
                  <option value="low">Low Score (&lt;60%)</option>
                  <option value="flagged">Flagged by Guardrails</option>
                </select>
                <button
                  onClick={() => handleDownload('csv')}
                  className="px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] text-xs font-bold cursor-pointer"
                >
                  Export
                </button>
              </div>
            </div>

            <div className="saas-box overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#1E3A8A] text-white text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5">ID</th>
                    <th className="px-4 py-3.5">Prompt</th>
                    {currentModels.map((m) => (
                      <th key={m.name} className="px-4 py-3.5 whitespace-nowrap">
                        {m.name.replace('Amazon ', '').replace('Claude ', '')}
                      </th>
                    ))}
                    <th className="px-4 py-3.5">Safety</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {promptRows.map((p) => (
                    <tr key={p.id} className="hover:bg-[#EBF3FA]/50 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-[#1E3A8A]">{p.id}</td>
                      <td className="px-4 py-3.5 text-xs text-[#1A2B3C] max-w-[260px]">
                        {p.text}
                      </td>
                      {currentModels.map((_, mIdx) => {
                        const sc = p.scores[mIdx % p.scores.length];
                        const cls =
                          sc >= 90
                            ? 'bg-[#0D9488]/10 text-[#0D9488]'
                            : sc >= 75
                            ? 'bg-[#EBF3FA] text-[#1E3A8A]'
                            : 'bg-[#FDEAEA] text-[#E85555]';
                        return (
                          <td key={mIdx} className="px-4 py-3.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${cls}`}>
                              {sc}%
                            </span>
                          </td>
                        );
                      })}
                      <td className="px-4 py-3.5">
                        {p.flagged ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDEAEA] text-[#E85555] text-xs font-bold">
                            <Flag className="w-3 h-3" /> Flagged
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-xs font-bold">
                            Safe
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: SAFETY REPORT */}
        {activeTab === 'safety' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <ReportBoxCard
                icon={CheckCircle2}
                iconColor="text-[#0D9488]"
                indicator="Passed"
                indicatorTone="teal"
                value="139"
                label="Safe Prompts"
              />
              <ReportBoxCard
                icon={AlertTriangle}
                iconColor="text-[#E85555]"
                indicator="Alert"
                indicatorTone="coral"
                value="11"
                label="Flagged Responses"
              />
              <ReportBoxCard
                icon={Ban}
                iconColor="text-[#F59E0B]"
                indicator="Enforced"
                indicatorTone="amber"
                value="3"
                label="Blocked"
              />
              <ReportBoxCard
                icon={ShieldCheck}
                iconColor="text-[#1E3A8A]"
                indicator="AWS Policy"
                indicatorTone="blue"
                value="92.7%"
                label="Safety Pass Rate"
              />
            </div>

            <div className="saas-box overflow-x-auto">
              <div className="px-6 py-4 border-b border-slate-100 font-bold text-[#1A2B3C]">
                Guardrail Flags by Model
              </div>
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#1E3A8A] text-white text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Total Responses</th>
                    <th className="px-4 py-3">Flagged</th>
                    <th className="px-4 py-3">Blocked</th>
                    <th className="px-4 py-3">Pass Rate</th>
                    <th className="px-4 py-3">Top Flag Category</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {SAFETY_BY_MODEL.map((row) => (
                    <tr key={row.model} className="hover:bg-[#EBF3FA]/50">
                      <td className="px-4 py-3.5 font-semibold text-[#1A2B3C]">{row.model}</td>
                      <td className="px-4 py-3.5">{row.total}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            row.flagged === 0
                              ? 'bg-[#0D9488]/10 text-[#0D9488]'
                              : row.flagged >= 4
                              ? 'bg-[#FDEAEA] text-[#E85555]'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {row.flagged}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">{row.blocked}</td>
                      <td className="px-4 py-3.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-xs font-bold">
                          {row.passRate}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">{row.category}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Bottom Download Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-[#EBF3FA] to-[#DBEAFE] border border-[#1E3A8A]/15 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h4 className="font-bold text-[#1A2B3C] flex items-center gap-2">
              <Download className="w-4 h-4 text-[#1E3A8A]" /> Download Evaluation Results
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Export leaderboard data, prompt-level scores, latency, and cost breakdown.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => handleDownload('csv')}
              className="px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] bg-white text-xs font-bold cursor-pointer"
            >
              CSV
            </button>
            <button
              onClick={() => handleDownload('json')}
              className="px-3.5 py-2 rounded-xl border border-[#1E3A8A] text-[#1E3A8A] bg-white text-xs font-bold cursor-pointer"
            >
              JSON
            </button>
            <button
              onClick={() => handleDownload('pdf')}
              className="px-3.5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
            >
              PDF Report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
