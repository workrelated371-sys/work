import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Play,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Database,
  Thermometer,
  UploadCloud,
  Lock,
  Rocket,
  Loader2,
  BarChart3,
  Info,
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
import InferenceParamsConfigurator from './InferenceParamsConfigurator';
import { Reveal } from '../MotionPrimitives';
import { useToast } from '../Toast';

export default function EvaluateView({ initialDataset = 'enterprise-qa', onViewResults }) {
  const showToast = useToast();
  const fileInputRef = useRef(null);

  const [step, setStep] = useState(1);
  const [dataset, setDataset] = useState(initialDataset);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [customUploadedCount, setCustomUploadedCount] = useState(1);
  const [dragActive, setDragActive] = useState(false);

  const [promptScope, setPromptScope] = useState('single');
  const [selectedPromptVal, setSelectedPromptVal] = useState(`${initialDataset}::PROMPT-001`);
  const [customPromptText, setCustomPromptText] = useState('');
  const [evalName, setEvalName] = useState('Q4-2026 Bedrock Benchmark');
  const [evalDesc, setEvalDesc] = useState('');

  const [selectedModels, setSelectedModels] = useState(WIZARD_MODELS.map((m) => m.id));
  const [inferenceState, setInferenceState] = useState(createInitialInferenceState);
  const [topK, setTopK] = useState('3');
  const [maxTokens, setMaxTokens] = useState(512);
  const [temperature, setTemperature] = useState(0.7);
  const [guardrails, setGuardrails] = useState('enabled');
  const [concurrency, setConcurrency] = useState('5');
  const [notifyEmail, setNotifyEmail] = useState('');

  const [launching, setLaunching] = useState(false);
  const [isRunningView, setIsRunningView] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [runningStatus, setRunningStatus] = useState('Initializing evaluation pipeline…');
  const [completedStepIdx, setCompletedStepIdx] = useState(1);
  const [pipelineDone, setPipelineDone] = useState(false);

  const promptCount =
    dataset === 'custom-upload'
      ? customUploadedCount
      : promptScope === 'single'
      ? 1
      : 150;

  const chosenModels = WIZARD_MODELS.filter((m) => selectedModels.includes(m.id));
  const totalInferences = promptCount * chosenModels.length;

  const estCost = chosenModels.reduce((acc, m) => acc + m.cost * promptCount, 0);
  const maxTime = chosenModels.reduce((acc, m) => Math.max(acc, m.time), 0);
  const estTimeLabel =
    maxTime === 0 ? '—' : promptCount === 1 ? '< 10 sec' : `~${maxTime} min`;

  const dsLabel =
    dataset === 'custom-upload'
      ? uploadedFile
        ? `Custom (${uploadedFile.name})`
        : 'Custom Upload'
      : dataset || '—';

  const onDatasetChange = (val) => {
    setDataset(val);
    if (DATASET_META[val]) {
      setSelectedPromptVal(`${val}::PROMPT-001`);
    }
  };

  const handleFileProcess = (file) => {
    if (!file) return;
    setUploadedFile(file);
    if (file.name.toLowerCase().startsWith('prompt_') || file.size < 4000) {
      setCustomUploadedCount(1);
      showToast(`Single prompt file "${file.name}" loaded (1 prompt).`, 'success');
    } else {
      setCustomUploadedCount(150);
      showToast(`Dataset file "${file.name}" loaded (150 prompts).`, 'success');
    }
  };

  const toggleModel = (id) => {
    setSelectedModels((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const nextStep = (current) => {
    if (current === 1) {
      if (!dataset) {
        showToast('Please select a dataset.', 'error');
        return;
      }
      if (!evalName.trim()) {
        showToast('Please enter an evaluation name.', 'error');
        return;
      }
    }
    if (current === 2 && selectedModels.length < 1) {
      showToast('Please select at least one model.', 'error');
      return;
    }
    if (current === 3) {
      const idsToValidate = [...selectedModels, 'claude-haiku-4-5'];
      for (const id of idsToValidate) {
        const res = validateModelInference(id, inferenceState[id]);
        if (!res.isValid) {
          const name = MODEL_INFERENCE_CONFIGS[id]?.name || id;
          showToast(`Invalid Top-K/Top-P for ${name}: ${res.topKError || res.topPError}`, 'error');
          return;
        }
      }
    }
    setStep(current + 1);
  };

  const getSelectedPromptText = () => {
    if (promptCount !== 1) return '';
    if (selectedPromptVal === 'custom') {
      return customPromptText.trim() || 'Custom user prompt';
    }
    const [secId, pId] = selectedPromptVal.split('::');
    const sec = PROMPT_SECTIONS.find((s) => s.id === secId);
    const found = sec?.prompts.find((p) => p.id === pId);
    return found?.label || selectedPromptVal;
  };

  const launchEvaluation = () => {
    setLaunching(true);

    const testedModels = (chosenModels.length ? chosenModels : WIZARD_MODELS)
      .map((m) => ({
        id: m.id,
        name: m.name,
        provider: m.provider.split(' · ')[0],
        accuracy: m.accuracy,
        latency: m.latency,
        cost: m.cost,
        flags: m.flags,
      }))
      .sort((a, b) => b.accuracy - a.accuracy)
      .map((m, i) => ({ ...m, rank: i + 1, isBest: i === 0 }));

    const bestModel = testedModels[0];
    const effectiveInferenceConfigs = [...selectedModels, 'claude-haiku-4-5'].reduce(
      (acc, id) => {
        if (MODEL_INFERENCE_CONFIGS[id]) {
          acc[id] = buildEffectivePayload(id, inferenceState[id]);
        }
        return acc;
      },
      {}
    );

    const runPayload = {
      runId: 'RUN-' + Math.random().toString(36).substring(2, 8).toUpperCase(),
      evalName: evalName.trim() || 'Benchmark Evaluation',
      dataset,
      promptScope: promptCount === 1 ? 'single' : 'batch',
      promptText: getSelectedPromptText(),
      promptsCount: promptCount,
      modelsCount: testedModels.length,
      totalInferences: promptCount * testedModels.length,
      judgeModel: 'Claude Haiku 4.5',
      topK: parseInt(topK, 10),
      maxTokens,
      temperature,
      inferenceConfigs: effectiveInferenceConfigs,
      guardrails,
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

    setTimeout(() => {
      setLaunching(false);
      setIsRunningView(true);
      setPipelineDone(false);
      setCompletedStepIdx(1);
      setProgressPct(0);
      showToast('Evaluation launched successfully!', 'success');

      const pLabel = promptCount === 1 ? '1 prompt' : `${promptCount} prompts`;
      const stages = [
        { idx: 2, pct: 15, msg: `Loading ${pLabel} from S3 (dataset/${dataset}/)…` },
        { idx: 3, pct: 40, msg: `Testing all ${testedModels.length} models on ${pLabel} (${runPayload.totalInferences} total inferences via Bedrock)…` },
        { idx: 4, pct: 65, msg: `Running AWS Guardrails safety check on ${runPayload.totalInferences} responses…` },
        { idx: 5, pct: 85, msg: `Claude Haiku 4.5 grading responses & computing Best Model + Top-${topK}…` },
        { idx: 6, pct: 95, msg: 'Saving leaderboard metrics to DynamoDB & S3…' },
      ];

      stages.forEach((st, i) => {
        setTimeout(() => {
          setCompletedStepIdx(st.idx);
          setProgressPct(st.pct);
          setRunningStatus(st.msg);
        }, (i + 1) * 1100);
      });

      setTimeout(() => {
        setCompletedStepIdx(7);
        setProgressPct(100);
        setPipelineDone(true);
        setRunningStatus(
          `Evaluation complete! Best Model: ${bestModel.name} (${bestModel.accuracy}% accuracy). Top-${topK} rankings ready.`
        );
        showToast(`Evaluation complete! Best Model: ${bestModel.name}`, 'success', 4500);
      }, (stages.length + 1) * 1100);
    }, 650);
  };

  const progressSteps = [
    { id: 1, title: 'Authentication & Setup', desc: 'Cognito token validated, Lambda initialized' },
    { id: 2, title: 'Loading Dataset from S3', desc: `Fetching ${promptCount} prompt(s) from S3 bucket…` },
    { id: 3, title: 'Running Models via Amazon Bedrock', desc: 'Sending prompts to selected foundation models…' },
    { id: 4, title: 'Guardrails Safety Check', desc: 'Checking prompts & responses for safety…' },
    { id: 5, title: 'AI Judge Scoring', desc: 'Claude Haiku 4.5 scoring responses against rubrics…' },
    { id: 6, title: 'Saving Results to DynamoDB & S3', desc: 'Storing metrics, scores, latency, cost…' },
  ];

  const railSteps = [
    {
      n: 1,
      title: 'Dataset',
      meta: dataset ? `${dsLabel} · ${promptCount === 1 ? '1 prompt' : `${promptCount}`}` : 'Select S3 suite',
    },
    {
      n: 2,
      title: 'Models',
      meta: `${chosenModels.length} selected`,
    },
    {
      n: 3,
      title: 'Parameters',
      meta: `Top-${topK} · ${guardrails === 'enabled' ? 'Guardrails' : 'Fast'}`,
    },
    {
      n: 4,
      title: 'Launch',
      meta: `${totalInferences.toLocaleString()} calls`,
    },
  ];

  const activeStepIdx = isRunningView ? 4 : step;
  const railProgressPct = ((activeStepIdx - 1) / 3) * 100;

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-210px)]">
      {/* Unified Connected Mission-Control Pipeline Rail */}
      <div className="bg-white border-b border-slate-100 py-6 px-6 sm:px-10">
        <div className="max-w-[1200px] mx-auto">
          <div className="relative">
            {/* Background & Active Progress Line (Desktop) */}
            <div className="hidden sm:block absolute top-5 left-[10%] right-[10%] h-[2px] bg-slate-200 z-0">
              <motion.div
                animate={{ width: `${railProgressPct}%` }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="h-full bg-gradient-to-r from-[#1E3A8A] via-[#23649C] to-[#0D9488]"
              />
            </div>

            <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-4">
              {railSteps.map((s) => {
                const active = step === s.n && !isRunningView;
                const done = step > s.n || isRunningView;
                return (
                  <button
                    key={s.n}
                    type="button"
                    disabled={isRunningView}
                    onClick={() => setStep(s.n)}
                    className="group flex flex-col items-center text-center cursor-pointer disabled:cursor-default"
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold border-2 transition-all ${
                        active
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-[0_6px_18px_rgba(30,58,138,0.28)] scale-105'
                          : done
                          ? 'bg-[#0D9488] text-white border-[#0D9488]'
                          : 'bg-white text-slate-500 border-slate-300 group-hover:border-[#1E3A8A]'
                      }`}
                    >
                      {done ? <Check className="w-4 h-4" /> : s.n}
                    </div>
                    <div
                      className={`text-xs font-bold mt-2 transition-colors ${
                        active ? 'text-[#1E3A8A]' : done ? 'text-[#0D9488]' : 'text-[#1A2B3C]'
                      }`}
                    >
                      {s.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate max-w-[160px] mt-0.5">
                      {s.meta}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-6 py-8 grid lg:grid-cols-12 gap-7 items-start">
        {/* Main Interactive Studio Area */}
        <main className="lg:col-span-8">
          {!isRunningView && step === 1 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm space-y-6">
              <div className="pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-[#1A2B3C]">Step 1 — Select Dataset</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Choose the prompt dataset stored in your S3 bucket or upload your own.
                </p>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                  S3 Dataset <span className="text-[#E85555]">*</span>
                </label>
                <select
                  value={dataset}
                  onChange={(e) => onDatasetChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C] bg-white"
                >
                  <option value="">— Select a dataset —</option>
                  <option value="enterprise-qa">enterprise-qa</option>
                  <option value="coding-benchmark">coding-benchmark</option>
                  <option value="reasoning-eval">reasoning-eval</option>
                  <option value="safety-red-team">safety-red-team</option>
                  <option value="custom-upload">Upload Custom Dataset</option>
                </select>
              </div>

              {DATASET_META[dataset] && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-[#EBF8FF] border border-[#90CDF4] text-[#1A4E7A] text-sm">
                  <Info className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">{DATASET_META[dataset].title}</div>
                    <p className="text-xs mt-1 leading-relaxed">{DATASET_META[dataset].desc}</p>
                    <div className="flex flex-wrap gap-4 mt-2.5 text-xs font-medium">
                      <span className="flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5" /> {DATASET_META[dataset].path}
                      </span>
                      <span className="font-bold">150 Prompts Available</span>
                      <span className="flex items-center gap-1">
                        <Thermometer className="w-3.5 h-3.5" /> Low / Med / High Temp
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {dataset === 'custom-upload' && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handleFileProcess(e.dataTransfer.files[0]);
                  }}
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                    dragActive
                      ? 'border-[#23649C] bg-[#EBF3FA]'
                      : 'border-slate-300 hover:border-[#23649C]'
                  }`}
                >
                  <UploadCloud className="w-8 h-8 mx-auto text-[#23649C] mb-2" />
                  <p className="text-sm font-semibold text-[#1A2B3C]">
                    {uploadedFile
                      ? `${uploadedFile.name} loaded (${customUploadedCount} prompt${
                          customUploadedCount > 1 ? 's' : ''
                        })`
                      : 'Drop your prompt file here or click to browse'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports single prompt file (e.g. prompt_001.json) or full dataset (JSON/CSV) — Max 10MB
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.jsonl,.csv"
                    className="hidden"
                    onChange={(e) => handleFileProcess(e.target.files[0])}
                  />
                </div>
              )}

              {dataset !== 'custom-upload' && (
                <>
                  <div>
                    <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                      How Many Prompts to Test? <span className="text-[#E85555]">*</span>
                    </label>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label
                        onClick={() => setPromptScope('single')}
                        className={`p-4 rounded-xl border-2 cursor-pointer flex items-start gap-3 transition-all ${
                          promptScope === 'single'
                            ? 'border-[#23649C] bg-[#EBF3FA]'
                            : 'border-slate-200 hover:border-[#23649C]/40'
                        }`}
                      >
                        <input
                          type="radio"
                          checked={promptScope === 'single'}
                          onChange={() => setPromptScope('single')}
                          className="mt-1 accent-[#23649C]"
                        />
                        <div>
                          <div className="text-sm font-bold text-[#1A2B3C]">
                            Single Prompt (1 Prompt)
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Select exactly 1 prompt to test across all 5 models and find the best one.
                          </div>
                        </div>
                      </label>

                      <label
                        onClick={() => setPromptScope('batch')}
                        className={`p-4 rounded-xl border-2 cursor-pointer flex items-start gap-3 transition-all ${
                          promptScope === 'batch'
                            ? 'border-[#23649C] bg-[#EBF3FA]'
                            : 'border-slate-200 hover:border-[#23649C]/40'
                        }`}
                      >
                        <input
                          type="radio"
                          checked={promptScope === 'batch'}
                          onChange={() => setPromptScope('batch')}
                          className="mt-1 accent-[#23649C]"
                        />
                        <div>
                          <div className="text-sm font-bold text-[#1A2B3C]">
                            All 150 Prompts (Batch Run)
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Run the entire 150-prompt benchmark dataset across all 5 models.
                          </div>
                        </div>
                      </label>
                    </div>
                  </div>

                  {promptScope === 'single' && (
                    <div>
                      <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                        Select Prompt to Test (Prompts 1 to 10 per Section){' '}
                        <span className="text-[#E85555]">*</span>
                      </label>
                      <select
                        value={selectedPromptVal}
                        onChange={(e) => setSelectedPromptVal(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C] bg-white"
                      >
                        {PROMPT_SECTIONS.map((sec) => (
                          <optgroup key={sec.id} label={sec.label}>
                            {sec.prompts.map((p) => (
                              <option key={`${sec.id}::${p.id}`} value={`${sec.id}::${p.id}`}>
                                {p.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                        <optgroup label="Custom Prompt">
                          <option value="custom">-- Enter custom prompt text manually --</option>
                        </optgroup>
                      </select>

                      {selectedPromptVal === 'custom' && (
                        <textarea
                          rows={3}
                          value={customPromptText}
                          onChange={(e) => setCustomPromptText(e.target.value)}
                          placeholder="Type your custom prompt here..."
                          className="w-full mt-3 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
                        />
                      )}
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                  Evaluation Name <span className="text-[#E85555]">*</span>
                </label>
                <input
                  type="text"
                  value={evalName}
                  onChange={(e) => setEvalName(e.target.value)}
                  placeholder="e.g. Q4-2024 Benchmark Run"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={evalDesc}
                  onChange={(e) => setEvalDesc(e.target.value)}
                  placeholder="Optional notes about this evaluation run…"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => nextStep(1)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#23649C] hover:bg-[#1A4E7A] text-white text-sm font-semibold cursor-pointer"
                >
                  Next: Select Models <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!isRunningView && step === 2 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-[#1A2B3C]">
                    Step 2 — Select Models to Test
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Choose models from Amazon Bedrock to test against the selected prompt dataset.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedModels(WIZARD_MODELS.map((m) => m.id))}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#23649C] text-[#23649C] hover:bg-[#EBF3FA] cursor-pointer"
                  >
                    Select All Models
                  </button>
                  <button
                    onClick={() => setSelectedModels([])}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Clear
                  </button>
                  <span className="px-3 py-1 rounded-full bg-[#EBF3FA] text-[#23649C] text-xs font-bold">
                    {chosenModels.length} selected
                  </span>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {WIZARD_MODELS.map((m) => {
                  const selected = selectedModels.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      onClick={() => toggleModel(m.id)}
                      className={`relative p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#23649C] bg-[#EBF3FA]'
                          : 'border-slate-200 hover:border-[#23649C]/40'
                      }`}
                    >
                      <span
                        className={`absolute top-3 right-3 w-5 h-5 rounded-full flex items-center justify-center text-white text-xs ${
                          selected ? 'bg-[#23649C]' : 'bg-slate-200'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                      </span>
                      <div className="text-sm font-bold text-[#1A2B3C]">{m.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{m.provider}</div>
                      <div className="flex gap-1.5 flex-wrap mt-2.5">
                        {m.tags.map((t) => (
                          <span
                            key={t}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-white/80 text-slate-600 font-semibold border border-slate-200/70"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <div className="mt-2.5 text-[11px] text-slate-500">
                        ~${m.cost.toFixed(4)}/run · ~{m.time} min
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <span>
                  EvalHub evaluates all selected Bedrock models side-by-side to determine the{' '}
                  <strong>Best Model</strong> and compute the <strong>Top-K ranking</strong>.
                </span>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  onClick={() => nextStep(2)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#23649C] hover:bg-[#1A4E7A] text-white text-sm font-semibold cursor-pointer"
                >
                  Next: Configure <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!isRunningView && step === 3 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm space-y-6">
              <div className="pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-[#1A2B3C]">
                  Step 3 — Evaluation Configuration
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Fine-tune how the evaluation is run, scored, and secured.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                    Judge Model{' '}
                    <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[#EBF3FA] text-[#23649C] text-[10px] font-bold">
                      Supervisor Agent
                    </span>
                  </label>
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#EBF3FA] border border-[#23649C]/30">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#23649C]" />
                      <span className="text-sm font-bold text-[#1A2B3C]">Claude Haiku 4.5</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                      <Lock className="w-3 h-3" /> Fixed
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                    Top-K Best Model Recommendation
                  </label>
                  <select
                    value={topK}
                    onChange={(e) => setTopK(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#23649C]"
                  >
                    <option value="1">Top-1 (Best Model Winner Only)</option>
                    <option value="3">Top-3 Models (Podium Rankings)</option>
                    <option value="5">Top-5 Models (Complete Tested Ranking)</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                    Max Tokens per Response
                  </label>
                  <input
                    type="number"
                    min={64}
                    max={4096}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                    Temperature
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={temperature}
                    onChange={(e) => setTemperature(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
                  />
                </div>
              </div>

              {/* Dynamic Model-Specific Top-K & Top-P Recommendations */}
              <InferenceParamsConfigurator
                selectedModelIds={selectedModels}
                inferenceState={inferenceState}
                onChangeModelConfig={(id, cfg) =>
                  setInferenceState((prev) => ({ ...prev, [id]: cfg }))
                }
              />

              <div>
                <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                  AWS Guardrails
                </label>
                <div className="space-y-2.5">
                  <label
                    onClick={() => setGuardrails('enabled')}
                    className={`flex items-center justify-between p-3.5 rounded-xl border-2 cursor-pointer ${
                      guardrails === 'enabled'
                        ? 'border-[#23649C] bg-[#EBF3FA]'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        checked={guardrails === 'enabled'}
                        onChange={() => setGuardrails('enabled')}
                        className="accent-[#23649C]"
                      />
                      <span className="text-sm font-medium text-[#1A2B3C]">
                        Enabled — Check all prompts &amp; responses
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                      Recommended
                    </span>
                  </label>

                  <label
                    onClick={() => setGuardrails('disabled')}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border-2 cursor-pointer ${
                      guardrails === 'disabled'
                        ? 'border-[#23649C] bg-[#EBF3FA]'
                        : 'border-slate-200'
                    }`}
                  >
                    <input
                      type="radio"
                      checked={guardrails === 'disabled'}
                      onChange={() => setGuardrails('disabled')}
                      className="accent-[#23649C]"
                    />
                    <span className="text-sm font-medium text-[#1A2B3C]">
                      Disabled — Skip safety checks (faster)
                    </span>
                  </label>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                    Concurrency Level
                  </label>
                  <select
                    value={concurrency}
                    onChange={(e) => setConcurrency(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white outline-none focus:border-[#23649C]"
                  >
                    <option value="1">Sequential (1 at a time) — Slower, cheapest</option>
                    <option value="5">Moderate (5 parallel) — Balanced</option>
                    <option value="10">High (10 parallel) — Fastest, may hit rate limits</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-[#1A2B3C] mb-2">
                    Notify on Completion
                  </label>
                  <input
                    type="email"
                    value={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.value)}
                    placeholder="admin@cloudthat.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#23649C]"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  onClick={() => nextStep(3)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#23649C] hover:bg-[#1A4E7A] text-white text-sm font-semibold cursor-pointer"
                >
                  Review &amp; Launch <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!isRunningView && step === 4 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm space-y-6">
              <div className="pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-[#1A2B3C]">
                  Step 4 — Review &amp; Launch
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Confirm your configuration before launching the evaluation run.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Evaluation Name
                  </div>
                  <div className="font-bold text-[#1A2B3C]">{evalName || '—'}</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Dataset / Prompt Count
                  </div>
                  <div className="font-bold text-[#1A2B3C]">
                    {dsLabel} ·{' '}
                    <span className="text-[#23649C]">
                      {promptCount === 1 ? '1 Single Prompt' : `${promptCount} Prompts`}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Judge Model
                  </div>
                  <div className="font-bold text-[#1A2B3C]">
                    Claude Haiku 4.5 (Supervisor Agent)
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Guardrails &amp; Top-K
                  </div>
                  <div className="font-bold text-[#1A2B3C]">
                    {guardrails === 'enabled' ? 'Enabled' : 'Disabled'} · Top-{topK} Goal · Temp{' '}
                    {temperature} · {maxTokens} tokens
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-100" />

              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase text-slate-400">
                    Models Tested ({chosenModels.length})
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#EBF3FA] text-[#23649C] text-xs font-bold">
                    {totalInferences.toLocaleString()} Total Inferences ({promptCount} ×{' '}
                    {chosenModels.length})
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {chosenModels.map((m) => (
                    <span
                      key={m.id}
                      className="px-3 py-1 rounded-full bg-[#EBF3FA] text-[#23649C] text-xs font-bold"
                    >
                      {m.name}
                    </span>
                  ))}
                </div>
              </div>

              {/* Reproducible Per-Model Inference Parameters Summary */}
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div className="text-xs font-bold uppercase text-slate-400 mb-2.5">
                  Reproducible Model Inference Settings (Sanitized)
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {[...selectedModels, 'claude-haiku-4-5'].map((id) => {
                    const spec = MODEL_INFERENCE_CONFIGS[id];
                    if (!spec) return null;
                    const eff = buildEffectivePayload(id, inferenceState[id]);
                    const topKVal = !spec.topK.supported
                      ? 'Unsupported (omitted)'
                      : eff[spec.topK.paramKey] !== undefined
                      ? eff[spec.topK.paramKey]
                      : 'Default (omitted)';
                    const topPVal = eff[spec.topP.paramKey] ?? 'Default';
                    return (
                      <div
                        key={id}
                        className="bg-white rounded-lg border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-[#1A2B3C]">{spec.name}</div>
                          <div className="text-[10px] text-slate-400">{eff.preset}</div>
                        </div>
                        <div className="text-right font-mono text-[11px] text-[#1E3A8A]">
                          <div>K: {topKVal}</div>
                          <div>P: {topPVal}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#EBF8FF] border border-[#90CDF4] text-[#1A4E7A] text-sm">
                <Info className="w-5 h-5 shrink-0 mt-0.5" />
                <span>
                  Once launched, your evaluation run will be processed by{' '}
                  <strong>AWS Lambda + Amazon Bedrock</strong> and persisted to{' '}
                  <strong>localStorage (evalhub_active_run)</strong>.
                </span>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  disabled={launching}
                  onClick={launchEvaluation}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-[#E85555] hover:bg-[#C73E3E] text-white text-sm font-bold shadow-lg cursor-pointer disabled:opacity-60"
                >
                  {launching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Launching…
                    </>
                  ) : (
                    <>
                      <Rocket className="w-4 h-4" /> Launch Evaluation
                    </>
                  )}
                </motion.button>
              </div>
            </div>
          )}

          {/* LIVE 6-STEP PIPELINE EXECUTION */}
          {isRunningView && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm space-y-6">
              <div className="pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-[#1A2B3C]">
                  Evaluation In Progress
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Orchestrating Amazon Bedrock inference, AWS Guardrails, and Claude Haiku 4.5 scoring.
                </p>
              </div>

              <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl bg-[#EBF3FA] border border-[#23649C]/20">
                {pipelineDone ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Loader2 className="w-5 h-5 text-[#23649C] animate-spin shrink-0" />
                )}
                <span className="text-sm font-semibold text-[#23649C]">{runningStatus}</span>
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
                          ? 'border-[#23649C]/35 bg-[#EBF3FA]/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-600'
                            : isCurrent
                            ? 'bg-[#EBF3FA] text-[#23649C]'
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
                        <h4 className="text-sm font-semibold text-[#1A2B3C]">{ps.title}</h4>
                        <p className="text-xs text-slate-500">{ps.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <div className="flex justify-between text-xs font-bold mb-2">
                  <span className="text-[#1A2B3C]">Overall Progress</span>
                  <span className="text-[#23649C]">{progressPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <motion.div
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.5 }}
                    className="h-full rounded-full bg-gradient-to-r from-[#23649C] to-[#3A9BD5]"
                  />
                </div>
              </div>

              {pipelineDone && (
                <div className="flex justify-center pt-2 gap-3">
                  <button
                    onClick={onViewResults}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#23649C] hover:bg-[#1A4E7A] text-white text-sm font-bold shadow-md cursor-pointer"
                  >
                    <BarChart3 className="w-4 h-4" /> View Results
                  </button>
                  <button
                    onClick={() => {
                      setIsRunningView(false);
                      setStep(1);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-600 cursor-pointer"
                  >
                    <Play className="w-4 h-4" /> Run Another
                  </button>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Right Sticky Live AWS Blueprint Dock */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
          <div className="rounded-2xl bg-gradient-to-br from-[#0C1028] via-[#132354] to-[#1E3A8A] text-white p-6 shadow-[0_18px_44px_rgba(12,16,40,0.22)] border border-white/10 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#06B6D4]">
                  Live Run Blueprint
                </div>
                <div className="text-base font-extrabold mt-0.5 truncate max-w-[200px]">
                  {evalName.trim() || 'Untitled Run'}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold text-[#0D9488] border border-white/15">
                Top-{topK}
              </span>
            </div>

            {/* Live AWS Execution Chain */}
            <div className="space-y-2.5 text-xs">
              {[
                { label: 'S3 Source', val: dsLabel, active: Boolean(dataset) },
                {
                  label: 'Bedrock Fleet',
                  val: `${chosenModels.length} model${chosenModels.length === 1 ? '' : 's'}`,
                  active: chosenModels.length > 0,
                },
                {
                  label: 'AWS Guardrails',
                  val: guardrails === 'enabled' ? 'Enabled' : 'Bypassed',
                  active: guardrails === 'enabled',
                },
                { label: 'Supervisor Judge', val: 'Claude Haiku 4.5', active: true },
              ].map((node) => (
                <div
                  key={node.label}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.07] border border-white/10"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        node.active ? 'bg-[#0D9488]' : 'bg-white/30'
                      }`}
                    />
                    <span className="text-white/75">{node.label}</span>
                  </div>
                  <span className="font-bold text-white truncate max-w-[140px]">
                    {node.val}
                  </span>
                </div>
              ))}
            </div>

            {/* Telemetry Readout */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-center">
              <div className="bg-white/[0.06] rounded-xl p-2.5">
                <div className="text-lg font-extrabold text-white">
                  {totalInferences.toLocaleString()}
                </div>
                <div className="text-[10px] text-white/60 uppercase font-semibold">
                  Calls
                </div>
              </div>
              <div className="bg-white/[0.06] rounded-xl p-2.5">
                <div className="text-lg font-extrabold text-[#06B6D4]">
                  {estCost > 0 ? `$${estCost.toFixed(3)}` : '$0.00'}
                </div>
                <div className="text-[10px] text-white/60 uppercase font-semibold">
                  Est. Cost
                </div>
              </div>
              <div className="bg-white/[0.06] rounded-xl p-2.5">
                <div className="text-lg font-extrabold text-white">{estTimeLabel}</div>
                <div className="text-[10px] text-white/60 uppercase font-semibold">
                  Est. Time
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
