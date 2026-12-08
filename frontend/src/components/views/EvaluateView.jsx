import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Play,
  Loader2,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';
import {
  DATASET_META,
  PROMPT_SECTIONS,
  WIZARD_MODELS,
} from '../../data/evalhubData';
import {
  MODEL_INFERENCE_CONFIGS,
  buildEffectivePayload,
  createInitialInferenceState,
  validateModelInference,
} from '../../data/modelInferenceConfig';
import {
  ALL_EVALUATION_METRICS,
  DEFAULT_EVALUATION_METRICS,
} from '../../data/evaluationMetrics';
import {
  createDefaultGuardrailsConfig,
  buildEffectiveGuardrailPayload,
  getActiveGuardrailProtections,
} from '../../data/guardrailsConfig';
import {
  evalhubApi,
  launchBackendEvaluation,
} from '../../services/evalhubApi';
import DatasetPromptsPage from './evaluate/DatasetPromptsPage';
import CandidateModelsPage from './evaluate/CandidateModelsPage';
import EvaluationMetricsPage from './evaluate/EvaluationMetricsPage';
import ScoringParametersPage from './evaluate/ScoringParametersPage';
import RunSummaryLaunchPage from './evaluate/RunSummaryLaunchPage';
import { SOFT_EASE } from '../MotionPrimitives';
import { useToast } from '../Toast';

const EVAL_PAGES = [
  { num: 1, slug: 'dataset', label: 'Dataset & Prompts' },
  { num: 2, slug: 'models', label: 'Candidate Models' },
  { num: 3, slug: 'metrics', label: 'Evaluation Metrics' },
  { num: 4, slug: 'parameters', label: 'Scoring & Inference' },
  { num: 5, slug: 'launch', label: 'Run Summary & Launch' },
];

const DRAFT_STORAGE_KEY = 'evalhub_eval_draft';

function readEvalDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function EvaluateView({
  initialDataset = 'truthfulqa-golden',
  customDatasetMeta = null,
  initialPage = 1,
  onViewResults,
  onOpenDatasets,
}) {
  const showToast = useToast();
  const draft = readEvalDraft();

  // Multi-page route state (1..5) synced with URL hash
  const [currentPage, setCurrentPage] = useState(initialPage);

  // Shared preserved evaluation state
  const [dataset, setDataset] = useState(initialDataset);
  const [uploadedFile, setUploadedFile] = useState(
    initialDataset === 'custom-upload' ? customDatasetMeta : null
  );
  const [uploadedBackendDatasetId, setUploadedBackendDatasetId] = useState(
    customDatasetMeta?.dataset_id || null
  );
  const [customUploadedCount, setCustomUploadedCount] = useState(
    initialDataset === 'custom-upload' && customDatasetMeta?.count
      ? customDatasetMeta.count
      : 1
  );

  const [promptScope, setPromptScope] = useState(draft.promptScope || 'single');
  const [selectedPromptVal, setSelectedPromptVal] = useState(
    draft.selectedPromptVal || `${initialDataset}::PROMPT-001`
  );
  const resolvePromptLabel = (val) => {
    if (!val || val === 'custom') return '';
    const [secId, pId] = val.split('::');
    const sec = PROMPT_SECTIONS.find((s) => s.id === secId);
    return sec?.prompts.find((p) => p.id === pId)?.label || '';
  };
  const [customPromptText, setCustomPromptText] = useState(
    draft.customPromptText !== undefined
      ? draft.customPromptText
      : resolvePromptLabel(draft.selectedPromptVal || `${initialDataset}::PROMPT-001`)
  );
  const [systemPrompt, setSystemPrompt] = useState(
    draft.systemPrompt !== undefined
      ? draft.systemPrompt
      : 'You are an accurate AWS enterprise assistant. Answer strictly using verified facts and follow all policy and formatting constraints.'
  );
  const [evalName, setEvalName] = useState(
    draft.evalName !== undefined ? draft.evalName : 'Q4-2026 Bedrock Benchmark'
  );
  const [evalDesc, setEvalDesc] = useState(draft.evalDesc || '');

  const [selectedModels, setSelectedModels] = useState(
    Array.isArray(draft.selectedModels) ? draft.selectedModels : WIZARD_MODELS.map((m) => m.id)
  );
  const [selectedMetrics, setSelectedMetrics] = useState(
    Array.isArray(draft.selectedMetrics) ? draft.selectedMetrics : DEFAULT_EVALUATION_METRICS
  );
  const [customMetrics, setCustomMetrics] = useState(
    Array.isArray(draft.customMetrics) ? draft.customMetrics : []
  );
  const [inferenceState, setInferenceState] = useState(createInitialInferenceState);
  const [topK, setTopK] = useState(draft.topK || '3');
  const [maxTokens, setMaxTokens] = useState(draft.maxTokens ?? 512);
  const [temperature, setTemperature] = useState(draft.temperature ?? 0.7);
  const [guardrailConfig, setGuardrailConfig] = useState(
    draft.guardrailConfig || createDefaultGuardrailsConfig
  );
  const [concurrency, setConcurrency] = useState(draft.concurrency || '5');
  const [notifyEmail, setNotifyEmail] = useState(
    draft.notifyEmail !== undefined ? draft.notifyEmail : 'admin@cloudthat.com'
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          promptScope,
          selectedPromptVal,
          customPromptText,
          systemPrompt,
          evalName,
          evalDesc,
          selectedModels,
          selectedMetrics,
          customMetrics,
          topK,
          maxTokens,
          temperature,
          guardrailConfig,
          concurrency,
          notifyEmail,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    promptScope,
    selectedPromptVal,
    customPromptText,
    systemPrompt,
    evalName,
    evalDesc,
    selectedModels,
    selectedMetrics,
    customMetrics,
    topK,
    maxTokens,
    temperature,
    guardrailConfig,
    concurrency,
    notifyEmail,
  ]);

  const [launching, setLaunching] = useState(false);
  const [isRunningView, setIsRunningView] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [runningStatus, setRunningStatus] = useState('Initializing evaluation pipeline…');
  const [completedStepIdx, setCompletedStepIdx] = useState(1);
  const [pipelineDone, setPipelineDone] = useState(false);

  // Sync URL hash with current sub-page for browser Back/Forward navigation
  useEffect(() => {
    const slug = EVAL_PAGES.find((p) => p.num === currentPage)?.slug || 'dataset';
    const targetHash = `#/evaluate/${slug}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, [currentPage]);

  useEffect(() => {
    const onHashChange = () => {
      const h = window.location.hash.replace('#/evaluate/', '');
      const match = EVAL_PAGES.find((p) => p.slug === h);
      if (match && !isRunningView) {
        setCurrentPage(match.num);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isRunningView]);

  const promptCount =
    dataset === 'custom-upload'
      ? customUploadedCount
      : DATASET_META[dataset]?.prompts || (promptScope === 'single' ? 1 : 150);

  const chosenModels = WIZARD_MODELS.filter((m) => selectedModels.includes(m.id));
  const totalInferences = promptCount * chosenModels.length;

  const estCost = chosenModels.reduce((acc, m) => acc + m.cost * promptCount, 0);
  const maxTime = chosenModels.reduce((acc, m) => Math.max(acc, m.time), 0);
  const estTimeLabel =
    maxTime === 0 ? '—' : promptCount === 1 ? '< 10 seconds' : `~${maxTime} min`;

  const dsLabel =
    dataset === 'custom-upload'
      ? uploadedFile
        ? `Custom (${uploadedFile.name})`
        : 'Custom Upload'
      : DATASET_META[dataset]?.title || dataset || '—';

  const onDatasetChange = (val) => {
    setDataset(val);
    if (DATASET_META[val]) {
      setSelectedPromptVal(`${val}::PROMPT-001`);
    }
  };

  const handleSelectPromptChange = (val) => {
    setSelectedPromptVal(val);
    if (val === 'custom') {
      setCustomPromptText('');
    } else {
      setCustomPromptText(resolvePromptLabel(val));
    }
  };

  const handleFileProcess = async (file) => {
    if (!file) return;
    setUploadedFile(file);
    try {
      const dsInfo = await evalhubApi.uploadDataset(file, file.name, 'Uploaded via Evaluate Wizard');
      setUploadedBackendDatasetId(dsInfo.dataset_id);
      setCustomUploadedCount(dsInfo.record_count || 1);
      showToast(
        `Dataset "${file.name}" uploaded to backend (${dsInfo.record_count} prompt${dsInfo.record_count === 1 ? '' : 's'}).`,
        'success'
      );
    } catch (err) {
      const fallbackCount = file.name.toLowerCase().startsWith('prompt_') || file.size < 4000 ? 1 : 150;
      setCustomUploadedCount(fallbackCount);
      showToast(err?.message || `Loaded "${file.name}" locally.`, 'info');
    }
  };

  const toggleModel = (id) => {
    setSelectedModels((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleMetric = (id) => {
    setSelectedMetrics((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddCustomMetrics = (newMetrics) => {
    setCustomMetrics((prev) => [...prev, ...newMetrics]);
    setSelectedMetrics((prev) => [
      ...prev,
      ...newMetrics.map((m) => m.id).filter((id) => !prev.includes(id)),
    ]);
    showToast(`Added ${newMetrics.length} custom metric(s).`, 'success');
  };

  const handleRemoveCustomMetric = (id) => {
    setCustomMetrics((prev) => prev.filter((m) => m.id !== id));
    setSelectedMetrics((prev) => prev.filter((x) => x !== id));
  };

  const validatePage = (pageNum) => {
    if (pageNum === 1) {
      if (!evalName.trim()) {
        showToast('Please enter an evaluation name.', 'error');
        return false;
      }
      if (!dataset) {
        showToast('Please select a dataset.', 'error');
        return false;
      }
      if (dataset === 'custom-upload' && !uploadedFile) {
        showToast('Please upload a valid .csv or .json dataset file.', 'error');
        return false;
      }
    }
    if (pageNum === 2) {
      if (selectedModels.length < 1) {
        showToast('Please select at least one candidate model.', 'error');
        return false;
      }
    }
    if (pageNum === 3) {
      if (selectedMetrics.length < 1) {
        showToast('Please select at least one evaluation metric.', 'error');
        return false;
      }
    }
    if (pageNum === 4) {
      const idsToValidate = [...selectedModels, 'claude-haiku-4-5'];
      for (const id of idsToValidate) {
        const res = validateModelInference(id, inferenceState[id]);
        if (!res.isValid) {
          const name = MODEL_INFERENCE_CONFIGS[id]?.name || id;
          showToast(
            `Invalid Top-K/Top-P for ${name}: ${res.topKError || res.topPError}`,
            'error'
          );
          return false;
        }
      }
    }
    return true;
  };

  const goToPage = (targetNum) => {
    if (isRunningView) return;
    if (targetNum > currentPage) {
      for (let p = currentPage; p < targetNum; p++) {
        if (!validatePage(p)) return;
      }
    }
    setCurrentPage(targetNum);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getSelectedPromptText = () => {
    if (promptCount !== 1) return '';
    if (customPromptText.trim()) {
      return customPromptText.trim();
    }
    if (selectedPromptVal === 'custom') {
      return 'Custom user prompt';
    }
    const [secId, pId] = selectedPromptVal.split('::');
    const sec = PROMPT_SECTIONS.find((s) => s.id === secId);
    const found = sec?.prompts.find((p) => p.id === pId);
    return found?.label || selectedPromptVal;
  };

  const launchEvaluation = async () => {
    if (!validatePage(1) || !validatePage(2) || !validatePage(3) || !validatePage(4)) return;
    setLaunching(true);
    setIsRunningView(true);
    setPipelineDone(false);
    setCompletedStepIdx(1);
    setProgressPct(5);
    setRunningStatus('Initializing backend evaluation pipeline…');

    const activeModels = chosenModels.length ? chosenModels : WIZARD_MODELS;
    const effectiveInferenceConfigs = [...selectedModels, 'claude-haiku-4-5'].reduce(
      (acc, id) => {
        if (MODEL_INFERENCE_CONFIGS[id]) {
          acc[id] = buildEffectivePayload(id, inferenceState[id]);
        }
        return acc;
      },
      {}
    );

    const selectedMetricDetails = [...ALL_EVALUATION_METRICS, ...customMetrics]
      .filter((m) => selectedMetrics.includes(m.id))
      .map((m) => ({ id: m.id, label: m.label }));

    const guardrailsEnabled = getActiveGuardrailProtections(guardrailConfig).length > 0;
    const promptText = getSelectedPromptText();

    try {
      const { project, testedModels } = await launchBackendEvaluation({
        evalName: evalName.trim() || 'Benchmark Evaluation',
        evalDesc,
        systemPrompt: systemPrompt.trim(),
        promptText,
        dataset,
        uploadedBackendDatasetId,
        promptCount,
        chosenModels: activeModels,
        inferenceConfigs: effectiveInferenceConfigs,
        selectedMetrics,
        customMetrics,
        guardrailConfig,
        maxTokens,
        temperature,
        onProgress: (stepIdx, pct, msg) => {
          setCompletedStepIdx(stepIdx);
          setProgressPct(pct);
          setRunningStatus(msg);
        },
      });

      const bestModel = testedModels[0];
      const runPayload = {
        runId: bestModel?.runId || `RUN-${project.project_id}`,
        projectId: project.project_id,
        evalName: evalName.trim() || 'Benchmark Evaluation',
        dataset,
        promptScope: promptCount === 1 ? 'single' : 'batch',
        systemPrompt: systemPrompt.trim(),
        promptText,
        promptsCount: promptCount,
        modelsCount: testedModels.length,
        totalInferences: promptCount * testedModels.length,
        judgeModel: 'Fixed Judge LLM (meta/llama-3.1-70b-instruct)',
        judgeConfig: {
          model: 'meta/llama-3.1-70b-instruct',
          inference: effectiveInferenceConfigs['claude-haiku-4-5'],
          metrics: selectedMetricDetails,
        },
        evaluationMetrics: selectedMetrics,
        topK: parseInt(topK, 10),
        maxTokens,
        temperature,
        inferenceConfigs: effectiveInferenceConfigs,
        guardrails: guardrailsEnabled ? 'enabled' : 'disabled',
        guardrailConfig: buildEffectiveGuardrailPayload(guardrailConfig),
        concurrency,
        notifyEmail,
        bestModel,
        testedModels,
        timestamp: new Date().toISOString(),
      };

      try {
        localStorage.setItem('evalhub_active_run', JSON.stringify(runPayload));
      } catch (e) {
        console.error('Storage error', e);
      }

      setLaunching(false);
      setCompletedStepIdx(7);
      setProgressPct(100);
      setPipelineDone(true);
      setRunningStatus(
        `Evaluation complete! Best Model: ${bestModel.name} (${bestModel.accuracy}% score). Results saved to backend.`
      );
      showToast(`Evaluation complete! Best Model: ${bestModel.name}`, 'success', 4500);
    } catch (err) {
      setLaunching(false);
      setIsRunningView(false);
      showToast(err?.message || 'Backend evaluation pipeline failed.', 'error', 5000);
    }
  };

  const progressSteps = [
    { id: 1, title: 'Project & Configuration Setup', desc: 'Persisting project profile, selected metrics & custom rubrics' },
    { id: 2, title: 'Guardrail Policy Registration', desc: 'Registering guardrail configuration in backend if enabled…' },
    { id: 3, title: 'Invoking Target Models', desc: 'Running selected models & capturing latency/tokens/cost…' },
    {
      id: 4,
      title: 'Guardrails Policy Check',
      desc:
        getActiveGuardrailProtections(guardrailConfig).length > 0
          ? 'Evaluating input & output safety, PII, and denied-topic rules…'
          : 'Skipped (no guardrail policies enabled)',
    },
    { id: 5, title: 'AI Judge Scoring', desc: 'Fixed Judge LLM scoring responses against selected metrics…' },
    { id: 6, title: 'Saving Results to Database', desc: 'Persisting run leaderboard, scores, latency & cost…' },
  ];

  return (
    <div className="bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        {/* Active Sub-Page Content */}
        {isRunningView ? (
          <div className="sailido-card max-w-3xl mx-auto p-7 space-y-6">
            <div className="pb-4 border-b border-[#F1F3F9]">
              <h2 className="text-xl font-bold text-slate-900">Evaluation In Progress</h2>
              <p className="text-xs text-slate-500 mt-1">
                Orchestrating Amazon Bedrock inference, AWS Guardrails, and Claude Haiku 4.5 scoring.
              </p>
            </div>

            <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl bg-[#EFF6FF] border border-[#2563EB]/20">
              {pipelineDone ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <Loader2 className="w-5 h-5 text-[#2563EB] animate-spin shrink-0" />
              )}
              <span className="text-sm font-semibold text-[#2563EB]">{runningStatus}</span>
            </div>

            <div className="space-y-2.5">
              {progressSteps.map((ps) => {
                const isDone = ps.id < completedStepIdx || pipelineDone;
                const isCurrent = ps.id === completedStepIdx && !pipelineDone;
                return (
                  <div
                    key={ps.id}
                    className={`flex items-center gap-3.5 p-3.5 rounded-xl border ${
                      isDone
                        ? 'border-emerald-200 bg-emerald-50/60'
                        : isCurrent
                        ? 'border-[#2563EB]/35 bg-[#EFF6FF]/70'
                        : 'border-[#EEF0F6] bg-white'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        isDone
                          ? 'bg-emerald-100 text-emerald-600'
                          : isCurrent
                          ? 'bg-[#EFF6FF] text-[#2563EB]'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-4 h-4" />
                      ) : isCurrent ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-slate-300" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{ps.title}</h4>
                      <p className="text-xs text-slate-500">{ps.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-2">
                <span className="text-slate-800">Overall Progress</span>
                <span className="text-[#2563EB]">{progressPct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <motion.div
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.5 }}
                  className="h-full rounded-full bg-[#2563EB]"
                />
              </div>
            </div>

            {pipelineDone && (
              <div className="flex justify-center pt-2 gap-3">
                <button
                  type="button"
                  onClick={onViewResults}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold shadow-md cursor-pointer"
                >
                  <BarChart3 className="w-4 h-4" /> View Results
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsRunningView(false);
                    setCurrentPage(1);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  <Play className="w-4 h-4" /> Run Another
                </button>
              </div>
            )}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPage}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.22, ease: SOFT_EASE }}
            >
              {currentPage === 1 && (
                <DatasetPromptsPage
                  evalName={evalName}
                  setEvalName={setEvalName}
                  evalDesc={evalDesc}
                  setEvalDesc={setEvalDesc}
                  systemPrompt={systemPrompt}
                  setSystemPrompt={setSystemPrompt}
                  dataset={dataset}
                  uploadedFile={uploadedFile}
                  customUploadedCount={customUploadedCount}
                  onFileProcess={handleFileProcess}
                  promptScope={promptScope}
                  setPromptScope={setPromptScope}
                  selectedPromptVal={selectedPromptVal}
                  onSelectPromptChange={handleSelectPromptChange}
                  customPromptText={customPromptText}
                  setCustomPromptText={setCustomPromptText}
                  promptCount={promptCount}
                  onContinue={() => goToPage(2)}
                  onOpenDatasets={onOpenDatasets}
                />
              )}

              {currentPage === 2 && (
                <CandidateModelsPage
                  selectedModels={selectedModels}
                  onToggleModel={toggleModel}
                  onSelectAll={() => setSelectedModels(WIZARD_MODELS.map((m) => m.id))}
                  onClearAll={() => setSelectedModels([])}
                  onBack={() => goToPage(1)}
                  onContinue={() => goToPage(3)}
                />
              )}

              {currentPage === 3 && (
                <EvaluationMetricsPage
                  selectedMetrics={selectedMetrics}
                  onToggleMetric={toggleMetric}
                  customMetrics={customMetrics}
                  onAddCustomMetrics={handleAddCustomMetrics}
                  onRemoveCustomMetric={handleRemoveCustomMetric}
                  onBack={() => goToPage(2)}
                  onContinue={() => goToPage(4)}
                />
              )}

              {currentPage === 4 && (
                <ScoringParametersPage
                  maxTokens={maxTokens}
                  setMaxTokens={setMaxTokens}
                  temperature={temperature}
                  setTemperature={setTemperature}
                  guardrailConfig={guardrailConfig}
                  onChangeGuardrailConfig={setGuardrailConfig}
                  selectedMetrics={selectedMetrics}
                  customMetrics={customMetrics}
                  onEditMetrics={() => goToPage(3)}
                  selectedModels={selectedModels}
                  inferenceState={inferenceState}
                  onChangeModelConfig={(id, cfg) =>
                    setInferenceState((prev) => ({ ...prev, [id]: cfg }))
                  }
                  onBack={() => goToPage(3)}
                  onContinue={() => goToPage(5)}
                />
              )}

              {currentPage === 5 && (
                <RunSummaryLaunchPage
                  evalName={evalName}
                  topK={topK}
                  promptCount={promptCount}
                  selectedModels={selectedModels}
                  totalInferences={totalInferences}
                  dsLabel={dsLabel}
                  guardrailConfig={guardrailConfig}
                  selectedMetrics={selectedMetrics}
                  customMetrics={customMetrics}
                  estCost={estCost}
                  estTimeLabel={estTimeLabel}
                  inferenceState={inferenceState}
                  launching={launching}
                  onBack={() => goToPage(4)}
                  onLaunch={launchEvaluation}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
