import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  List,
  CheckCircle2,
  XCircle,
  Loader2,
  Database,
  Clock,
  Calendar,
  Download,
  BarChart3,
  Plus,
  X,
} from 'lucide-react';
import { HISTORY_RUNS } from '../../data/evalhubData';
import { evalhubApi } from '../../services/evalhubApi';
import {
  IntroX,
  ReportBoxCard,
  StaggerGroup,
  StaggerItem,
} from '../MotionPrimitives';
import { useToast } from '../Toast';
import { downloadCSV, downloadJSON, downloadText } from '../../utils/downloads';

export default function HistoryView({ onOpenResults, onNewEval }) {
  const showToast = useToast();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [datasetFilter, setDatasetFilter] = useState('all');
  const [selectedRun, setSelectedRun] = useState(null);
  const [backendRuns, setBackendRuns] = useState([]);

  useEffect(() => {
    evalhubApi
      .listRuns('', 100)
      .then((list) => {
        if (Array.isArray(list)) {
          const mapped = list.map((r) => ({
            id: r.run_id,
            name: `${r.run_type === 'dataset' ? 'Dataset Batch' : 'Single Prompt'} (${r.evaluation_mode || 'live'})`,
            dataset: r.dataset_id || 'single-prompt',
            models: [r.target_model_id],
            prompts: r.total_test_cases || 1,
            status: r.status === 'partial' ? 'completed' : r.status || 'completed',
            accuracy: Math.round((r.average_score || 0) * 10 * 10) / 10,
            cost: `$${Number(r.total_cost_usd || 0).toFixed(4)}`,
            duration: `${Math.round(r.total_latency_ms || 0)}ms`,
            date: r.created_at ? new Date(r.created_at).toLocaleString() : '',
            guardrails: 'Configured',
            flags: 0,
            raw: r,
          }));
          setBackendRuns(mapped);
        }
      })
      .catch(() => {});
  }, []);

  const allRuns = backendRuns.length > 0 ? backendRuns : HISTORY_RUNS;
  const completedCount = allRuns.filter((r) => r.status === 'completed').length;
  const failedCount = allRuns.filter((r) => r.status === 'failed').length;
  const runningCount = allRuns.filter((r) => r.status === 'running').length;
  const completedPct =
    allRuns.length > 0 ? `${((completedCount / allRuns.length) * 100).toFixed(1)}%` : '0%';

  const filtered = allRuns.filter((r) => {
    const q = query.toLowerCase();
    if (q && !r.id.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) {
      return false;
    }
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (datasetFilter !== 'all' && r.dataset !== datasetFilter) return false;
    return true;
  });

  const exportRun = (run, fmt) => {
    if (fmt === 'csv') {
      downloadCSV([run], `evalhub-run-${run.id}`);
      showToast('Run exported as CSV!', 'success');
    } else if (fmt === 'json') {
      downloadJSON(run, `evalhub-run-${run.id}`);
      showToast('Run exported as JSON!', 'success');
    }
  };

  const exportAll = (fmt = 'csv') => {
    if (fmt === 'csv') {
      downloadCSV(allRuns, 'evalhub-all-runs');
      showToast('All history exported as CSV!', 'success');
    } else if (fmt === 'json') {
      downloadJSON(allRuns, 'evalhub-all-runs');
      showToast('All history exported as JSON!', 'success');
    } else {
      showToast('Generating combined PDF…', 'info');
      setTimeout(() => {
        downloadText(
          `EVALHUB ALL RUNS EXPORT\n${new Date().toLocaleString()}\n\n${allRuns.map(
            (r) => `${r.id} | ${r.name} | ${r.status} | ${r.accuracy ?? 'N/A'}%`
          ).join('\n')}`,
          'evalhub-all-runs'
        );
        showToast('Downloaded!', 'success');
      }, 700);
    }
  };

  const renderStatusBadge = (status) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" /> Completed
        </span>
      );
    }
    if (status === 'running') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EBF3FA] text-[#23649C] text-xs font-bold">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Running
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDEAEA] text-[#E85555] text-xs font-bold">
        <XCircle className="w-3.5 h-3.5" /> Failed
      </span>
    );
  };

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-210px)]">
      <div className="max-w-[1100px] mx-auto px-6 py-8 space-y-6">
        {/* Filters */}
        <div className="saas-box p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-[280px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search runs…"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="running">Running</option>
            <option value="failed">Failed</option>
          </select>

          <select
            value={datasetFilter}
            onChange={(e) => setDatasetFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Datasets</option>
            <option value="truthfulqa-golden">Truthfulness Testing (TruthfulQA)</option>
            <option value="halueval-golden">Hallucination Testing (HaluEval)</option>
            <option value="squad-golden">Question Answering (SQuAD)</option>
            <option value="gsm8k-golden">Reasoning Evaluation (GSM8K)</option>
            <option value="cnn-dailymail-golden">Summarization (CNN/DailyMail)</option>
            <option value="mmlu-golden">Knowledge Evaluation (MMLU)</option>
            <option value="toxic-chats-golden">Toxicity &amp; Safety (ToxicChat)</option>
          </select>

          <div className="sm:ml-auto flex gap-2">
            <button
              onClick={() => exportAll('csv')}
              className="px-3.5 py-2 rounded-lg border border-[#23649C] text-[#23649C] text-xs font-bold cursor-pointer"
            >
              Export All
            </button>
            <button
              onClick={onNewEval}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#23649C] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Evaluation
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <StaggerGroup className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StaggerItem>
            <ReportBoxCard
              icon={List}
              iconColor="text-[#1E3A8A]"
              indicator={backendRuns.length > 0 ? 'Live DB' : 'All Time'}
              indicatorTone="blue"
              value={String(allRuns.length)}
              label="Total Runs"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={CheckCircle2}
              iconColor="text-[#0D9488]"
              indicator={completedPct}
              indicatorTone="teal"
              value={String(completedCount)}
              label="Completed"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={XCircle}
              iconColor="text-[#E85555]"
              indicator="Alert"
              indicatorTone="coral"
              value={String(failedCount)}
              label="Failed"
            />
          </StaggerItem>
          <StaggerItem>
            <ReportBoxCard
              icon={Loader2}
              iconColor="text-[#F59E0B]"
              indicator="Active"
              indicatorTone="amber"
              value={String(runningCount)}
              label="Running"
            />
          </StaggerItem>
        </StaggerGroup>

        {/* Run Cards */}
        <div className="space-y-3.5">
          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
              <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-500">No runs match your filters.</p>
            </div>
          ) : (
            filtered.map((r) => (
              <div
                key={r.id}
                onClick={() => setSelectedRun(r)}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-wrap items-center gap-5 shadow-sm hover:border-[#23649C]/50 hover:shadow-md transition-all cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#EBF3FA] text-[#23649C] flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-[240px]">
                  <div className="text-[15px] font-bold text-[#1A2B3C]">
                    {r.id} — {r.name}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {r.models.slice(0, 3).map((m) => (
                      <span
                        key={m}
                        className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold"
                      >
                        {m}
                      </span>
                    ))}
                    {r.models.length > 3 && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                        +{r.models.length - 3}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 mt-2.5 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Database className="w-3.5 h-3.5" /> {r.dataset}
                    </span>
                    <span>{r.prompts} prompts</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {r.duration}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> {r.date}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {renderStatusBadge(r.status)}
                  {r.accuracy !== null && (
                    <div className="mt-2">
                      <div className="text-xl font-extrabold text-emerald-600">
                        {r.accuracy}%
                      </div>
                      <div className="text-[11px] text-slate-400">Accuracy</div>
                    </div>
                  )}
                  <div className="text-xs font-bold text-[#1A2B3C] mt-1">{r.cost}</div>
                </div>

                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      exportRun(r, 'csv');
                    }}
                    className="p-2 rounded-lg border border-[#23649C] text-[#23649C] hover:bg-[#EBF3FA] cursor-pointer"
                    title="Export CSV"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  {r.status === 'completed' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenResults();
                      }}
                      className="p-2 rounded-lg bg-[#23649C] text-white hover:bg-[#1A4E7A] cursor-pointer"
                      title="View Results"
                    >
                      <BarChart3 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bulk Export */}
        <div className="rounded-2xl bg-gradient-to-r from-[#EBF3FA] to-[#D6E8F7] border border-[#23649C]/20 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h4 className="font-bold text-[#1A2B3C] flex items-center gap-2">
              <Download className="w-4 h-4 text-[#23649C]" /> Bulk Export All History
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Download all evaluation run metadata and results in one file.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => exportAll('csv')}
              className="px-3.5 py-2 rounded-lg border border-[#23649C] text-[#23649C] bg-white text-xs font-bold cursor-pointer"
            >
              Export All CSV
            </button>
            <button
              onClick={() => exportAll('json')}
              className="px-3.5 py-2 rounded-lg border border-[#23649C] text-[#23649C] bg-white text-xs font-bold cursor-pointer"
            >
              Export All JSON
            </button>
            <button
              onClick={() => exportAll('pdf')}
              className="px-3.5 py-2 rounded-lg bg-[#23649C] text-white text-xs font-bold cursor-pointer"
            >
              Download All Reports
            </button>
          </div>
        </div>
      </div>

      {/* Run Detail Modal */}
      <AnimatePresence>
        {selectedRun && (
          <div
            onClick={() => setSelectedRun(null)}
            className="fixed inset-0 z-[130] bg-black/50 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden"
            >
              <div className="px-7 py-5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#1A2B3C]">
                  {selectedRun.id} — {selectedRun.name}
                </h3>
                <button
                  onClick={() => setSelectedRun(null)}
                  className="p-1.5 text-slate-400 hover:text-[#E85555] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-7 space-y-5">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">DATASET</div>
                    <div className="font-semibold text-[#1A2B3C]">{selectedRun.dataset}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">STATUS</div>
                    <div className="mt-1">{renderStatusBadge(selectedRun.status)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">DATE</div>
                    <div className="font-semibold">{selectedRun.date}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">DURATION</div>
                    <div className="font-semibold">{selectedRun.duration}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">PROMPTS</div>
                    <div className="font-semibold">{selectedRun.prompts}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">COST</div>
                    <div className="font-semibold text-emerald-600">{selectedRun.cost}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">ACCURACY</div>
                    <div className="text-xl font-extrabold text-emerald-600">
                      {selectedRun.accuracy ? `${selectedRun.accuracy}%` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 font-bold uppercase">GUARDRAIL FLAGS</div>
                    <div className="font-semibold">{selectedRun.flags}</div>
                  </div>
                </div>
                <div className="h-px bg-slate-100" />
                <div>
                  <div className="text-[11px] text-slate-400 font-bold uppercase mb-2">
                    MODELS TESTED ({selectedRun.models.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedRun.models.map((m) => (
                      <span
                        key={m}
                        className="px-3 py-1 rounded-full bg-[#EBF3FA] text-[#23649C] text-xs font-bold"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="px-7 py-4 border-t border-slate-100 flex flex-wrap justify-end gap-2">
                <button
                  onClick={() => setSelectedRun(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={() => exportRun(selectedRun, 'csv')}
                  className="px-4 py-2 rounded-lg border border-[#23649C] text-[#23649C] text-xs font-bold cursor-pointer"
                >
                  CSV
                </button>
                <button
                  onClick={() => exportRun(selectedRun, 'json')}
                  className="px-4 py-2 rounded-lg border border-[#23649C] text-[#23649C] text-xs font-bold cursor-pointer"
                >
                  JSON
                </button>
                <button
                  onClick={() => {
                    setSelectedRun(null);
                    onOpenResults();
                  }}
                  className="px-4 py-2 rounded-lg bg-[#23649C] text-white text-xs font-bold cursor-pointer"
                >
                  Full Results
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
