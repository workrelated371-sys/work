import { useState, useRef, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Database,
  Download,
  FlaskConical,
  Cpu,
  CheckCircle2,
  LifeBuoy,
  ShieldCheck,
  ArrowRight,
  Check,
  UploadCloud,
  Trash2,
  RefreshCw,
  AlertCircle,
  KeyRound,
  Lock,
} from 'lucide-react';
import {
  DATASET_CATALOG,
  MODEL_PERFORMANCE_LIST,
  RECENT_EVALUATION_RUNS,
} from '../../data/sailidoDashboardData';
import RecentRunsTable from './RecentRunsTable';
import { evalhubApi } from '../../services/evalhubApi';
import { downloadCSV, downloadJSON } from '../../utils/downloads';
import { useToast } from '../Toast';

export function ExperimentsView({ onNewEval }) {
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-3 gap-5">
        {[
          { name: 'RAG Prompt v3 vs v2', delta: '+4.2% Accuracy', status: 'Winning' },
          { name: 'Zero-Shot vs Few-Shot', delta: '-35ms Latency', status: 'Active' },
          { name: 'Guardrails Strict Mode', delta: '0 PII Leaks', status: 'Verified' },
        ].map((exp) => (
          <div key={exp.name} className="sailido-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                <FlaskConical className="w-4 h-4" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                {exp.status}
              </span>
            </div>
            <div className="text-sm font-bold text-slate-900">{exp.name}</div>
            <div className="text-xs font-semibold text-[#2563EB]">{exp.delta}</div>
          </div>
        ))}
      </div>

      <div className="sailido-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Start a New Experiment</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Run side-by-side prompt benchmarks across Claude Haiku 4.5, GPT-4o-mini, and Gemini Flash.
          </p>
        </div>
        <button
          onClick={onNewEval}
          className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
        >
          New Evaluation
        </button>
      </div>
    </div>
  );
}

export function DatasetsView({
  selectedDataset = 'truthfulqa-golden',
  customDatasetMeta = null,
  onNewEval,
  onSelectForPrompts,
  onContinueToModels,
}) {
  const showToast = useToast();
  const fileInputRef = useRef(null);
  const validIds = [...DATASET_CATALOG.map((d) => d.id), 'custom-upload'];
  const [chosenId, setChosenId] = useState(
    validIds.includes(selectedDataset) ? selectedDataset : 'truthfulqa-golden'
  );
  const [customFile, setCustomFile] = useState(customDatasetMeta);
  const [backendDatasets, setBackendDatasets] = useState([]);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    evalhubApi
      .listDatasets()
      .then((list) => {
        if (Array.isArray(list)) setBackendDatasets(list);
      })
      .catch(() => {});
  }, []);

  const handleFileSelected = async (file) => {
    setUploadError('');
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isValidExt =
      lowerName.endsWith('.csv') || lowerName.endsWith('.json') || lowerName.endsWith('.jsonl');
    if (!isValidExt) {
      const msg = 'Unsupported file type. Please upload a .csv, .json, or .jsonl file.';
      setUploadError(msg);
      showToast(msg, 'error');
      return;
    }
    if (file.size === 0) {
      const msg = 'The selected file is empty. Please choose a non-empty file.';
      setUploadError(msg);
      showToast(msg, 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      const msg = 'File exceeds 10 MB limit. Please upload a smaller dataset file.';
      setUploadError(msg);
      showToast(msg, 'error');
      return;
    }

    try {
      const uploaded = await evalhubApi.uploadDataset(file, file.name, 'Uploaded via Datasets page');
      const meta = {
        name: uploaded.filename || file.name,
        size: file.size,
        count: uploaded.record_count || 1,
        dataset_id: uploaded.dataset_id,
      };
      setCustomFile(meta);
      setBackendDatasets((prev) => [uploaded, ...prev]);
      setChosenId('custom-upload');
      showToast(
        `Uploaded "${file.name}" to backend (${meta.count} prompt${meta.count > 1 ? 's' : ''}).`,
        'success'
      );
    } catch (err) {
      const msg = err?.message || 'Dataset upload failed.';
      setUploadError(msg);
      showToast(msg, 'error');
    }
  };

  const handleRemoveFile = (e) => {
    e.stopPropagation();
    setCustomFile(null);
    setUploadError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (chosenId === 'custom-upload') {
      setChosenId('truthfulqa-golden');
    }
  };

  const proceedWithSelection = (dsId = chosenId) => {
    if (dsId === 'custom-upload' && !customFile) {
      const msg = 'Please upload a valid .csv or .json dataset file before continuing.';
      setUploadError(msg);
      showToast(msg, 'error');
      return;
    }
    const metaToPass = dsId === 'custom-upload' ? customFile : null;
    if (onSelectForPrompts) {
      onSelectForPrompts(dsId, metaToPass);
    } else if (onContinueToModels) {
      onContinueToModels(dsId, metaToPass);
    } else if (onNewEval) {
      onNewEval(dsId, metaToPass);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-2 gap-5">
        {DATASET_CATALOG.map((ds) => {
          const isSelected = chosenId === ds.id;
          return (
            <div
              key={ds.id}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              onClick={() => setChosenId(ds.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setChosenId(ds.id);
                }
              }}
              className={`sailido-card p-6 flex flex-col justify-between gap-4 cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                isSelected
                  ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20 bg-[#EFF6FF]/35'
                  : 'hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      isSelected
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#EFF6FF] text-[#2563EB]'
                    }`}
                  >
                    <Database className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#F7F8FC] border border-[#EEF0F6] text-[11px] font-semibold text-slate-600">
                      {ds.prompts.toLocaleString()} Prompts
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold">
                        <Check className="w-3 h-3" /> Selected
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15px] font-bold text-slate-900">{ds.name}</h3>
                  <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB] text-[11px] font-semibold">
                    {ds.benchmark}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{ds.domain}</p>
              </div>
              <div className="pt-3 border-t border-[#F1F3F9] flex items-center justify-between text-xs">
                <span className="font-mono text-[11px] text-slate-400 truncate pr-2">
                  {ds.file}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setChosenId(ds.id);
                    proceedWithSelection(ds.id);
                  }}
                  className="text-[#2563EB] font-semibold hover:underline cursor-pointer"
                >
                  Select Dataset →
                </button>
              </div>
            </div>
          );
        })}

        {/* Upload Custom Dataset Card */}
        <div
          role="button"
          tabIndex={0}
          aria-pressed={chosenId === 'custom-upload'}
          onClick={() => {
            setChosenId('custom-upload');
            if (!customFile) {
              fileInputRef.current?.click();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setChosenId('custom-upload');
              if (!customFile) {
                fileInputRef.current?.click();
              }
            }
          }}
          className={`sailido-card p-6 sm:col-span-2 flex flex-col justify-between gap-4 cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
            chosenId === 'custom-upload'
              ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20 bg-[#EFF6FF]/35'
              : 'hover:border-slate-300'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,.jsonl"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  chosenId === 'custom-upload'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#EFF6FF] text-[#2563EB]'
                }`}
              >
                <UploadCloud className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  Upload custom dataset
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload a local <span className="font-mono font-semibold">.csv</span> or{' '}
                  <span className="font-mono font-semibold">.json</span> file (max 10 MB).
                </p>
              </div>
            </div>

            {chosenId === 'custom-upload' && customFile && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold">
                <Check className="w-3 h-3" /> Selected
              </span>
            )}
          </div>

          {customFile ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-[#EEF0F6]">
              <div className="text-xs">
                <div className="font-bold text-slate-900">{customFile.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {customFile.count} prompt{customFile.count > 1 ? 's' : ''} ·{' '}
                  {(customFile.size / 1024).toFixed(1)} KB
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Replace
                </button>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between pt-2 border-t border-[#F1F3F9]">
              <span className="text-xs text-slate-400">No file selected yet</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setChosenId('custom-upload');
                  fileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-bold cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" /> Choose CSV or JSON
              </button>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-600"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>
      </div>

      {backendDatasets.length > 0 && (
        <div className="sailido-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Saved Backend Datasets ({backendDatasets.length})
            </h3>
            <span className="text-[11px] text-slate-400">Persisted in FastAPI / MongoDB</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {backendDatasets.map((bd) => (
              <div
                key={bd.dataset_id}
                onClick={() => {
                  const meta = {
                    name: bd.filename || bd.name,
                    size: 1024,
                    count: bd.record_count || 1,
                    dataset_id: bd.dataset_id,
                  };
                  setCustomFile(meta);
                  setChosenId('custom-upload');
                  proceedWithSelection('custom-upload');
                }}
                className="p-3.5 rounded-xl border border-[#EEF0F6] hover:border-[#2563EB] bg-[#F7F8FC] cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{bd.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {bd.record_count} cases · {(bd.file_format || 'csv').toUpperCase()}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#2563EB] shrink-0">Use →</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => proceedWithSelection(chosenId)}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2563EB]"
        >
          Use Selected Dataset <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function ModelsView() {
  const [backendModels, setBackendModels] = useState([]);
  const [judgeConfig, setJudgeConfig] = useState(null);
  const [comparison, setComparison] = useState([]);

  useEffect(() => {
    Promise.all([
      evalhubApi.listModels(false).catch(() => []),
      evalhubApi.getJudgeConfig().catch(() => null),
      evalhubApi.getModelComparison().catch(() => ({ models: [] })),
    ]).then(([mods, jCfg, cmp]) => {
      if (Array.isArray(mods)) setBackendModels(mods);
      if (jCfg) setJudgeConfig(jCfg);
      if (Array.isArray(cmp?.models)) setComparison(cmp.models);
    });
  }, []);

  const chartData =
    comparison.some((c) => c.evaluation_count > 0)
      ? comparison.map((c) => ({
          name: c.model_name || c.model_id,
          score: Math.round((c.avg_quality_score || 0) * 10 * 10) / 10,
        }))
      : MODEL_PERFORMANCE_LIST;

  return (
    <div className="space-y-5">
      {judgeConfig && (
        <div className="sailido-card p-4 flex flex-wrap items-center justify-between gap-3 bg-[#EFF6FF]/60 border-[#2563EB]/25">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">
                Fixed Judge LLM: {judgeConfig.model_name || judgeConfig.model_id}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {judgeConfig.model_id} · Provider: {judgeConfig.provider}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white border border-[#2563EB]/25 text-[#2563EB] text-[11px] font-semibold">
            Locked Judge
          </span>
        </div>
      )}

      <div className="sailido-card p-6">
        <h3 className="text-[16px] font-bold text-slate-900 mb-5">
          Model Score Comparison (%)
        </h3>
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748B', fontSize: 11 }}
              />
              <YAxis
                domain={[0, 100]}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #EEF0F6',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="score" fill="#2563EB" radius={[8, 8, 0, 0]} barSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(backendModels.length > 0 ? backendModels : MODEL_PERFORMANCE_LIST).map((m) => {
          const isBackend = Boolean(m.model_id);
          const cmpRow = isBackend
            ? comparison.find((c) => c.model_id === m.model_id)
            : null;
          const displayScore = cmpRow?.evaluation_count
            ? `${Math.round(cmpRow.avg_quality_score * 10 * 10) / 10}%`
            : isBackend
            ? `${Math.round((m.context_window || 8192) / 1024)}k ctx`
            : `${m.score}%`;

          return (
            <div key={m.model_id || m.id} className="sailido-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Cpu className="w-4 h-4" />
                </div>
                <span className="text-sm font-extrabold text-slate-900">{displayScore}</span>
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {m.model_name || m.name}
                </div>
                <div className="text-xs text-slate-400 font-mono truncate">
                  {m.model_id || m.provider}
                </div>
              </div>
              <div className="flex justify-between text-xs pt-2 border-t border-[#F1F3F9] text-slate-500">
                <span>
                  {isBackend
                    ? `Family: ${m.model_family}`
                    : `Latency: ${m.latency}`}
                </span>
                <span>
                  {isBackend
                    ? m.is_active
                      ? 'Active'
                      : 'Inactive'
                    : `${m.costPer1k} / 1k`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EvaluationsView({ searchQuery, onNewEval }) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="text-xs text-slate-500 font-medium">
          Showing all recent LLM evaluation runs
        </div>
        <button
          onClick={onNewEval}
          className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
        >
          + New Evaluation
        </button>
      </div>
      <RecentRunsTable searchQuery={searchQuery} onViewAll={() => {}} />
    </div>
  );
}

export function ReportsView() {
  const showToast = useToast();

  const handleExport = async (fmt) => {
    try {
      const runs = await evalhubApi.listRuns('', 100).catch(() => []);
      const results = await evalhubApi.listResults({ limit: 100 }).catch(() => []);
      const rows = runs.length > 0 ? runs : RECENT_EVALUATION_RUNS;
      if (fmt === 'csv') {
        downloadCSV(rows, 'evalhub-evaluation-report');
        showToast('Evaluation report exported as CSV', 'success');
      } else {
        downloadJSON(
          {
            generatedAt: new Date().toISOString(),
            runs: rows,
            results,
          },
          'evalhub-evaluation-report'
        );
        showToast('Evaluation report exported as JSON', 'success');
      }
    } catch {
      showToast('Failed to export report', 'error');
    }
  };

  return (
    <div className="sailido-card p-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h3 className="text-base font-bold text-slate-900">Export Evaluation Reports</h3>
        <p className="text-xs text-slate-400 mt-1">
          Download complete scorecards, model cost breakdowns, and run history.
        </p>
      </div>
      <div className="flex gap-2.5">
        <button
          onClick={() => handleExport('csv')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#EEF0F6] text-xs font-semibold text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
        <button
          onClick={() => handleExport('json')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export JSON
        </button>
      </div>
    </div>
  );
}

export function SettingsView() {
  const showToast = useToast();
  const [judgeConfig, setJudgeConfig] = useState(null);
  const [providerStatus, setProviderStatus] = useState(null);
  const [apiKeyStatus, setApiKeyStatus] = useState(null);
  const [byokInput, setByokInput] = useState('');
  const [testingConn, setTestingConn] = useState(false);

  const loadSettings = () => {
    Promise.all([
      evalhubApi.getJudgeConfig().catch(() => null),
      evalhubApi.getProviderStatus().catch(() => null),
      evalhubApi.getApiKeyStatus().catch(() => null),
    ]).then(([jCfg, pSt, kSt]) => {
      if (jCfg) setJudgeConfig(jCfg);
      if (pSt) setProviderStatus(pSt);
      if (kSt) setApiKeyStatus(kSt);
    });
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveApiKey = async () => {
    if (!byokInput.trim()) {
      showToast('Enter a valid NVIDIA API key first.', 'error');
      return;
    }
    try {
      await evalhubApi.saveApiKey(byokInput.trim());
      setByokInput('');
      loadSettings();
      showToast('NVIDIA API key saved cleanly (BYOK active).', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to save API key.', 'error');
    }
  };

  const handleClearApiKey = async () => {
    try {
      await evalhubApi.clearApiKey();
      loadSettings();
      showToast('Custom BYOK API key cleared.', 'info');
    } catch (err) {
      showToast(err?.message || 'Failed to clear API key.', 'error');
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const res = await evalhubApi.testConnection();
      showToast(res?.message || `Connection status: ${res?.status}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Connection test failed.', 'error');
    } finally {
      setTestingConn(false);
    }
  };

  return (
    <div className="sailido-card p-6 max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-slate-900">Backend &amp; Provider Configuration</h3>
        <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] text-[11px] font-semibold">
          {providerStatus?.active_provider || 'NVIDIA Build'}
        </span>
      </div>

      {/* Fixed Judge LLM */}
      <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold text-slate-500">Fixed Judge LLM</div>
          <div className="text-sm font-bold text-slate-900 mt-0.5">
            {judgeConfig?.model_name || 'meta/llama-3.1-70b-instruct'}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {judgeConfig?.model_id || 'meta/llama-3.1-70b-instruct'}
          </div>
        </div>
        <Lock className="w-4 h-4 text-[#2563EB]" />
      </div>

      {/* BYOK NVIDIA API Key */}
      <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <KeyRound className="w-4 h-4 text-[#2563EB]" />
            <span>Bring Your Own NVIDIA API Key (BYOK)</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              apiKeyStatus?.is_configured
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {apiKeyStatus?.is_configured
              ? `Configured (${apiKeyStatus.masked_key || apiKeyStatus.source})`
              : 'Simulated / Not Set'}
          </span>
        </div>

        <input
          type="password"
          value={byokInput}
          onChange={(e) => setByokInput(e.target.value)}
          placeholder="nvapi-..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] bg-white text-sm font-mono outline-none focus:border-[#2563EB]"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSaveApiKey}
            className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
          >
            Save API Key
          </button>
          <button
            type="button"
            disabled={testingConn}
            onClick={handleTestConnection}
            className="px-4 py-2 rounded-xl border border-[#EEF0F6] bg-white hover:border-[#2563EB] text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {testingConn ? 'Testing…' : 'Test Connection'}
          </button>
          {apiKeyStatus?.source === 'custom_byok' && (
            <button
              type="button"
              onClick={handleClearApiKey}
              className="px-4 py-2 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-600 cursor-pointer"
            >
              Clear Custom Key
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function SupportView() {
  return (
    <div className="sailido-card p-6 max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
          <LifeBuoy className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">CloudThat EvalHub Support</h3>
          <p className="text-xs text-slate-400">Enterprise SLA &amp; benchmark guidance</p>
        </div>
      </div>
      <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] text-xs text-slate-600 space-y-2">
        <div className="flex items-center gap-2 font-semibold text-slate-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Amazon Bedrock &amp; OpenAI Connectors Healthy
        </div>
        <p>Contact CloudThat Engineering at support@cloudthat.com for custom dataset onboarding.</p>
      </div>
    </div>
  );
}
