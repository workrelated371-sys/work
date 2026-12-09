import { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Play,
  Wand2,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Plus,
  Trash2,
  Pencil,
  Search,
  Database,
  Upload,
  Trophy,
  Save,
  Layers,
  ShieldCheck,
  Zap,
  Sliders,
  Columns,
  X,
  Eraser,
  CopyPlus,
  Cpu,
} from 'lucide-react';
import { evalhubApi, toBackendModelId } from '../../services/evalhubApi';
import { useToast } from '../Toast';

const MODEL_CATALOG = [
  {
    key: 'amazon-nova-lite',
    category: 'Amazon',
    name: 'Nova Lite 1.0',
    displayName: 'Amazon Nova Lite',
    bedrockId: 'amazon.nova-lite-v1:0',
    priceIn: '$0.06/1M',
    priceOut: '$0.24/1M',
  },
  {
    key: 'mistral-7b',
    category: 'Mistral AI',
    name: 'Mistral 7B Instruct',
    displayName: 'Mistral 7B',
    bedrockId: 'mistral.mistral-7b-instruct-v0:2',
    priceIn: '$0.15/1M',
    priceOut: '$0.20/1M',
  },
  {
    key: 'deepseek-v3-1',
    category: 'DeepSeek',
    name: 'DeepSeek V3.1',
    displayName: 'DeepSeek V3.1',
    bedrockId: 'deepseek.v3-v1:0',
    priceIn: '$0.27/1M',
    priceOut: '$1.10/1M',
  },
  {
    key: 'llama3-70b',
    category: 'Meta',
    name: 'Llama 2 / 3 70B',
    displayName: 'Llama 2 70B',
    bedrockId: 'meta.llama2-70b-chat-v1',
    priceIn: '$1.95/1M',
    priceOut: '$2.56/1M',
  },
  {
    key: 'gpt-5-6-luna',
    category: 'OpenAI',
    name: 'GPT-5.6 Luna',
    displayName: 'GPT-5.6 Luna',
    bedrockId: 'openai.gpt-5.6-luna',
    priceIn: '$0.10/1M',
    priceOut: '$0.40/1M',
  },
];

const DEFAULT_SYSTEM_INSTRUCTIONS =
  'You are an accurate enterprise assistant. Ground every statement in verified context and follow all formatting constraints.';

const DEFAULT_STARTER_TEMPLATES = {
  qa: {
    system: DEFAULT_SYSTEM_INSTRUCTIONS,
    content: 'Context: {{context}}\n\nQuestion: {{question}}\n\nRules: {{constraints}}',
    vars: {
      context:
        'Amazon Bedrock Guardrails provides PII redaction, denied-topic filtering, and content moderation via InvokeModel and ApplyGuardrail.',
      question: 'How can teams enforce PII redaction across Bedrock foundation models?',
      constraints: 'Respond in 3 concise bullet points under 90 words.',
    },
  },
  topic: {
    system: 'Provide clear, concise, well-structured answers.',
    content: 'Summarize key concepts, real-world use cases, and best practices for {{topic}}.',
    vars: { topic: 'Generative AI Evaluation' },
  },
};

function extractAllVariableNames(systemText = '', promptText = '', messages = []) {
  const combined = [
    systemText || '',
    promptText || '',
    ...(messages || []).map((m) => m.content || ''),
  ].join('\n');
  const seen = new Set();
  const out = [];
  const doubleRe = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,99})\s*\}\}/g;
  const singleRe = /(?<!\{)\{\s*([a-zA-Z][a-zA-Z0-9_]{0,99})\s*\}(?!\})/g;
  for (const re of [doubleRe, singleRe]) {
    let m;
    while ((m = re.exec(combined)) !== null) {
      if (!seen.has(m[1])) {
        seen.add(m[1]);
        out.push(m[1]);
      }
    }
  }
  return out;
}

function renderWithHighlightedVars(text = '', varValues = null) {
  const parts = String(text).split(/(\{\{\s*[a-zA-Z][a-zA-Z0-9_]*\s*\}\}|\{[a-zA-Z][a-zA-Z0-9_]*\})/g);
  return parts.map((part, idx) => {
    const mDouble = part.match(/^\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}$/);
    const mSingle = part.match(/^\{([a-zA-Z][a-zA-Z0-9_]*)\}$/);
    const vName = mDouble?.[1] || mSingle?.[1];
    if (vName) {
      const substituted = varValues && varValues[vName];
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] font-semibold"
        >
          {substituted || part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function formatUtcTimestamp(isoStr) {
  if (!isoStr) return '—';
  return `${isoStr.slice(0, 16).replace('T', ' ')} UTC`;
}

function makeDefaultOptJobName() {
  return `opt-job-${Math.random().toString(16).slice(2, 7)}`;
}

export default function PromptWorkbenchView() {
  const showToast = useToast();

  // Top-level section: 'management' | 'optimization'
  const [studioSection, setStudioSection] = useState('management');
  const [demoMode, setDemoMode] = useState(true);

  // Shared prompts & datasets lists
  const [promptsList, setPromptsList] = useState([]);
  const [promptsLoading, setPromptsLoading] = useState(false);
  const [datasets, setDatasets] = useState([]);

  // ------------------ TAB 1: PROMPT MANAGEMENT ------------------
  const [pmView, setPmView] = useState('list'); // 'list' | 'builder'
  const [promptSearch, setPromptSearch] = useState('');
  const [checkedPromptIds, setCheckedPromptIds] = useState([]);

  // Create prompt modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newPromptName, setNewPromptName] = useState('');
  const [newPromptDesc, setNewPromptDesc] = useState('');
  const [newPromptStarter, setNewPromptStarter] = useState('qa');

  // Active Prompt Builder state
  const [activePrompt, setActivePrompt] = useState(null);
  const [versionsList, setVersionsList] = useState([]);
  const [builderSystemOpen, setBuilderSystemOpen] = useState(true);
  const [builderParamsOpen, setBuilderParamsOpen] = useState(true);
  const [builderVarsOpen, setBuilderVarsOpen] = useState(true);

  const [systemInstructions, setSystemInstructions] = useState(DEFAULT_STARTER_TEMPLATES.qa.system);
  const [promptContent, setPromptContent] = useState(DEFAULT_STARTER_TEMPLATES.qa.content);
  const [extraMessages, setExtraMessages] = useState([]);
  const [varValues, setVarValues] = useState(DEFAULT_STARTER_TEMPLATES.qa.vars);

  const [selectedModelKey, setSelectedModelKey] = useState('amazon-nova-lite');
  const [maxTokens, setMaxTokens] = useState(512);
  const [stopSequenceInput, setStopSequenceInput] = useState('');
  const [stopSequences, setStopSequences] = useState([]);
  const [temperature, setTemperature] = useState(0.7);
  const [topP, setTopP] = useState(0.9);

  const [testRunLoading, setTestRunLoading] = useState(false);
  const [testRunOutput, setTestRunOutput] = useState(null);

  // Optimize & Compare Variants state
  const [compareMode, setCompareMode] = useState(false);
  const [optimizeLoading, setOptimizeLoading] = useState(false);
  const [variantContent, setVariantContent] = useState('');
  const [variantSystem, setVariantSystem] = useState('');
  const [variantModelKey, setVariantModelKey] = useState('amazon-nova-lite');
  const [variantOutput, setVariantOutput] = useState(null);
  const [variantRunLoading, setVariantRunLoading] = useState(false);
  const [variantImprovements, setVariantImprovements] = useState([]);

  // ------------------ TAB 2: ADVANCED PROMPT OPTIMIZATION ------------------
  const [optView, setOptView] = useState('list'); // 'list' | 'create' | 'results'
  const [optSearch, setOptSearch] = useState('');
  const [optJobs, setOptJobs] = useState(() => {
    try {
      const saved = sessionStorage.getItem('evalhub_adv_opt_jobs_v2');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [checkedJobIds, setCheckedJobIds] = useState([]);
  const [activeOptJob, setActiveOptJob] = useState(null);

  // Create Optimization Job state (clean EvalHub-native)
  const [optJobName, setOptJobName] = useState(makeDefaultOptJobName);
  const [optDescription, setOptDescription] = useState('');
  const [optLinkedPromptId, setOptLinkedPromptId] = useState('');
  const [optSystemPrompt, setOptSystemPrompt] = useState(DEFAULT_SYSTEM_INSTRUCTIONS);
  const [optUserTemplate, setOptUserTemplate] = useState(
    'Context: {context}\n\nQuestion: {question}\n\nRules: {constraints}'
  );
  const [optSelectedModels, setOptSelectedModels] = useState(MODEL_CATALOG.map((m) => m.key));
  const [optBaselineModel, setOptBaselineModel] = useState('amazon-nova-lite');
  const [optDatasetId, setOptDatasetId] = useState('');
  const [optSampleLimit, setOptSampleLimit] = useState('5');
  const [optManualGroundTruth, setOptManualGroundTruth] = useState(
    'Configure Amazon Bedrock Guardrails with PII redaction and denied-topic filters via InvokeModel or ApplyGuardrail.'
  );
  const [optObjective, setOptObjective] = useState('maximize_quality');
  const [optMetric, setOptMetric] = useState('overall_score');
  const [optRepeats, setOptRepeats] = useState('1');
  const [optSteering, setOptSteering] = useState('');
  const [optUploadedFileName, setOptUploadedFileName] = useState('');
  const [optCreating, setOptCreating] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem('evalhub_adv_opt_jobs_v2', JSON.stringify(optJobs));
    } catch {
      // ignore storage errors
    }
  }, [optJobs]);

  const loadPromptsAndDatasets = async (search = promptSearch) => {
    setPromptsLoading(true);
    try {
      const [pList, dList] = await Promise.all([
        evalhubApi.listPrompts(search ? { search } : {}),
        evalhubApi.listDatasets(),
      ]);
      const validPrompts = Array.isArray(pList) ? pList : [];
      const validDatasets = Array.isArray(dList) ? dList : [];
      setPromptsList(validPrompts);
      setDatasets(validDatasets);
    } catch {
      // ignore if offline
    } finally {
      setPromptsLoading(false);
    }
  };

  useEffect(() => {
    loadPromptsAndDatasets('');
  }, []);

  const loadVersionsForPrompt = async (pid) => {
    if (!pid) {
      setVersionsList([]);
      return;
    }
    try {
      const vers = await evalhubApi.listPromptVersions(pid);
      setVersionsList(Array.isArray(vers) ? vers : []);
    } catch {
      setVersionsList([]);
    }
  };

  const detectedVariables = useMemo(
    () => extractAllVariableNames(systemInstructions, promptContent, extraMessages),
    [systemInstructions, promptContent, extraMessages]
  );

  const selectedModelMeta = useMemo(
    () => MODEL_CATALOG.find((m) => m.key === selectedModelKey) || MODEL_CATALOG[0],
    [selectedModelKey]
  );

  const variantModelMeta = useMemo(
    () => MODEL_CATALOG.find((m) => m.key === variantModelKey) || MODEL_CATALOG[0],
    [variantModelKey]
  );

  // ------------------ PROMPT MANAGEMENT HANDLERS ------------------
  const openPromptBuilder = async (promptObj) => {
    setActivePrompt(promptObj);
    const av = promptObj.active_version;
    setSystemInstructions(av?.system_prompt || DEFAULT_SYSTEM_INSTRUCTIONS);
    setPromptContent(av?.content || DEFAULT_STARTER_TEMPLATES.qa.content);
    setExtraMessages(Array.isArray(av?.messages) ? av.messages : []);
    const cfg = av?.model_configuration || {};
    setMaxTokens(cfg.max_tokens || 512);
    setTemperature(cfg.temperature ?? 0.7);
    setTopP(cfg.top_p ?? 0.9);
    setStopSequences(Array.isArray(cfg.stop_sequences) ? cfg.stop_sequences : []);
    setTestRunOutput(null);
    setCompareMode(false);
    setVariantOutput(null);
    await loadVersionsForPrompt(promptObj.prompt_id);
    setPmView('builder');
  };

  const handleCreatePromptSubmit = async (e) => {
    e.preventDefault();
    const clean = newPromptName.trim();
    if (!/^[a-zA-Z0-9_-]{2,50}$/.test(clean)) {
      showToast('Name must be 2–50 chars using letters, numbers, _ or -.', 'error');
      return;
    }
    const starter = DEFAULT_STARTER_TEMPLATES[newPromptStarter] || DEFAULT_STARTER_TEMPLATES.qa;
    try {
      const created = await evalhubApi.createPrompt({
        name: clean,
        description: newPromptDesc.trim(),
        content: starter.content,
        system_prompt: starter.system,
        category: 'evalhub-prompt',
        tags: ['bedrock', 'evalhub'],
        model_configuration: {
          target_model_id: toBackendModelId('amazon-nova-lite'),
          temperature: 0.7,
          top_p: 0.9,
          max_tokens: 512,
          stop_sequences: [],
        },
        version_description: 'Initial v1',
      });
      setCreateModalOpen(false);
      setNewPromptName('');
      setNewPromptDesc('');
      setVarValues(starter.vars);
      await loadPromptsAndDatasets(promptSearch);
      await openPromptBuilder(created);
      showToast(`Created prompt "${created.name}" (v1).`, 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to create prompt.', 'error');
    }
  };

  const handleDeleteCheckedPrompts = async () => {
    if (checkedPromptIds.length === 0) return;
    try {
      await Promise.all(checkedPromptIds.map((pid) => evalhubApi.deletePrompt(pid, true)));
      const cnt = checkedPromptIds.length;
      setCheckedPromptIds([]);
      await loadPromptsAndDatasets(promptSearch);
      showToast(`Deleted ${cnt} prompt${cnt > 1 ? 's' : ''}.`, 'info');
    } catch (err) {
      showToast(err?.message || 'Delete failed.', 'error');
    }
  };

  const handleDeleteCurrentPrompt = async () => {
    if (!activePrompt) return;
    try {
      await evalhubApi.deletePrompt(activePrompt.prompt_id, true);
      setActivePrompt(null);
      setPmView('list');
      await loadPromptsAndDatasets(promptSearch);
      showToast('Prompt deleted.', 'info');
    } catch (err) {
      showToast(err?.message || 'Failed to delete prompt.', 'error');
    }
  };

  const handleSaveVersion = async () => {
    if (!activePrompt) return;
    if (detectedVariables.length > 20) {
      showToast('Maximum of 20 variables allowed per prompt.', 'error');
      return;
    }
    try {
      const newVer = await evalhubApi.createPromptVersion(activePrompt.prompt_id, {
        content: promptContent,
        system_prompt: systemInstructions,
        messages: extraMessages.filter((m) => m.content.trim()),
        model_configuration: {
          target_model_id: toBackendModelId(selectedModelKey),
          temperature: Number(temperature),
          top_p: Number(topP),
          max_tokens: Number(maxTokens),
          stop_sequences: stopSequences,
        },
        version_description: `Saved with ${selectedModelMeta.displayName}`,
        activate_immediately: true,
      });
      await loadVersionsForPrompt(activePrompt.prompt_id);
      await loadPromptsAndDatasets(promptSearch);
      const updated = await evalhubApi.getPrompt(activePrompt.prompt_id);
      setActivePrompt(updated);
      showToast(`Saved Version v${newVer.version_number}!`, 'success');
    } catch (err) {
      showToast(err?.message || 'Save failed.', 'error');
    }
  };

  const handleActivateVersion = async (versionId) => {
    if (!activePrompt || !versionId) return;
    try {
      const activated = await evalhubApi.activatePromptVersion(activePrompt.prompt_id, versionId);
      setSystemInstructions(activated.system_prompt || '');
      setPromptContent(activated.content || '');
      setExtraMessages(Array.isArray(activated.messages) ? activated.messages : []);
      await loadVersionsForPrompt(activePrompt.prompt_id);
      const refreshed = await evalhubApi.getPrompt(activePrompt.prompt_id);
      setActivePrompt(refreshed);
      showToast(`Loaded v${activated.version_number}.`, 'success');
    } catch (err) {
      showToast(err?.message || 'Could not switch version.', 'error');
    }
  };

  const handleRunTestWindow = async () => {
    if (!promptContent.trim()) {
      showToast('Enter prompt text before running.', 'error');
      return;
    }
    setTestRunLoading(true);
    try {
      const res = await evalhubApi.testRunPrompt({
        content: promptContent,
        system_prompt: systemInstructions,
        messages: extraMessages.filter((m) => m.content.trim()),
        variables: varValues,
        target_model_id: selectedModelMeta.bedrockId,
        temperature: Number(temperature),
        top_p: Number(topP),
        max_tokens: Number(maxTokens),
        stop_sequences: stopSequences,
        demo_mode: demoMode,
      });
      setTestRunOutput(res);
    } catch (err) {
      showToast(err?.message || 'Test run failed.', 'error');
    } finally {
      setTestRunLoading(false);
    }
  };

  const handleOptimizeVariant = async () => {
    if (!promptContent.trim()) {
      showToast('Enter a prompt to optimize.', 'error');
      return;
    }
    setOptimizeLoading(true);
    try {
      const res = await evalhubApi.optimizePromptVariant({
        content: promptContent,
        system_prompt: systemInstructions,
        target_model_id: selectedModelMeta.bedrockId,
        demo_mode: demoMode,
      });
      setVariantContent(res.optimized_content);
      setVariantSystem(res.optimized_system_prompt);
      setVariantImprovements(res.improvements || []);
      setVariantModelKey(selectedModelKey);
      setVariantOutput(null);
      setCompareMode(true);
      showToast('Generated optimized Variant_1 for comparison!', 'success');
    } catch (err) {
      showToast(err?.message || 'Optimization failed.', 'error');
    } finally {
      setOptimizeLoading(false);
    }
  };

  const handleRunVariantTest = async () => {
    if (!variantContent.trim()) return;
    setVariantRunLoading(true);
    try {
      const res = await evalhubApi.testRunPrompt({
        content: variantContent,
        system_prompt: variantSystem,
        messages: extraMessages.filter((m) => m.content.trim()),
        variables: varValues,
        target_model_id: variantModelMeta.bedrockId,
        temperature: Number(temperature),
        top_p: Number(topP),
        max_tokens: Number(maxTokens),
        stop_sequences: stopSequences,
        demo_mode: demoMode,
      });
      setVariantOutput(res);
    } catch (err) {
      showToast(err?.message || 'Variant test run failed.', 'error');
    } finally {
      setVariantRunLoading(false);
    }
  };

  const handleApplyVariant = () => {
    setPromptContent(variantContent);
    setSystemInstructions(variantSystem);
    setCompareMode(false);
    showToast('Applied Variant_1 to editor. Click "Save Version" to store.', 'success');
  };

  const handleSendToAdvancedOptimizer = () => {
    if (activePrompt) {
      setOptLinkedPromptId(activePrompt.prompt_id);
      setOptJobName(`opt-${activePrompt.name.slice(0, 32)}`);
    }
    setOptSystemPrompt(systemInstructions);
    setOptUserTemplate(promptContent);
    setStudioSection('optimization');
    setOptView('create');
    showToast('Loaded prompt into Advanced Prompt Optimization.', 'info');
  };

  // ------------------ TAB 2: ADVANCED PROMPT OPTIMIZATION HANDLERS ------------------
  const handleOptUploadDataset = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ds = await evalhubApi.uploadDataset(
        file,
        file.name.replace(/\.[^.]+$/, ''),
        'Uploaded in Advanced Prompt Optimization'
      );
      setOptUploadedFileName(file.name);
      await loadPromptsAndDatasets(promptSearch);
      setOptDatasetId(ds.dataset_id);
      showToast(`Uploaded "${ds.name}" (${ds.record_count} prompts)!`, 'success');
    } catch (err) {
      showToast(err?.message || 'Upload failed.', 'error');
    }
  };

  const toggleOptModel = (key) => {
    setOptSelectedModels((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        const next = prev.filter((x) => x !== key);
        if (!next.includes(optBaselineModel)) setOptBaselineModel(next[0]);
        return next;
      }
      return prev.length < 5 ? [...prev, key] : prev;
    });
  };

  const handleCreateOptimizationSubmit = async (e) => {
    e.preventDefault();
    if (!optJobName.trim() || !optUserTemplate.trim()) {
      showToast('Job name and User Prompt Template are required.', 'error');
      return;
    }
    if (optSelectedModels.length === 0) {
      showToast('Select at least 1 Bedrock model.', 'error');
      return;
    }
    setOptCreating(true);
    try {
      const result = await evalhubApi.benchmark5Models({
        prompt_id: optLinkedPromptId || null,
        prompt_name: optJobName.trim(),
        system_prompt: DEFAULT_SYSTEM_INSTRUCTIONS,
        user_template: optUserTemplate.trim(),
        selected_models: optSelectedModels,
        context:
          'Amazon Bedrock Guardrails provides configurable safeguards across foundation models including PII redaction and denied topics.',
        question: 'How can teams enforce PII redaction and denied-topic filtering across Bedrock models?',
        constraints: 'Respond concisely citing only verified facts.',
        ground_truth: optManualGroundTruth,
        dataset_id: optDatasetId || null,
        sample_limit: Number(optSampleLimit) || 5,
        repeats: Number(optRepeats) || 1,
        run_optimizer: true,
        demo_mode: demoMode,
        guardrails: true,
        save_prompt: true,
      });

      const nowIso = new Date().toISOString();
      const newJob = {
        job_id: `opt_${Date.now().toString(36)}`,
        name: optJobName.trim(),
        description: optDescription.trim(),
        status: 'Completed',
        target_models: optSelectedModels,
        baseline_model: optBaselineModel,
        dataset_id: optDatasetId,
        objective: optObjective,
        metric: optMetric,
        steering_criteria: optSteering,
        created_on: nowIso,
        last_modified: nowIso,
        result,
      };
      setOptJobs((prev) => [newJob, ...prev]);
      setActiveOptJob(newJob);
      setOptView('results');
      await loadPromptsAndDatasets(promptSearch);
      showToast(
        `Best Model: ${result.best_model.label} (${result.best_model.compositeScore}%)`,
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'Optimization job failed.', 'error');
    } finally {
      setOptCreating(false);
    }
  };

  const handleDeleteCheckedJobs = () => {
    if (checkedJobIds.length === 0) return;
    setOptJobs((prev) => prev.filter((j) => !checkedJobIds.includes(j.job_id)));
    if (activeOptJob && checkedJobIds.includes(activeOptJob.job_id)) {
      setActiveOptJob(null);
      setOptView('list');
    }
    setCheckedJobIds([]);
    showToast('Deleted selected optimization job(s).', 'info');
  };

  const handleCloneSelectedJob = () => {
    if (checkedJobIds.length !== 1) return;
    const src = optJobs.find((j) => j.job_id === checkedJobIds[0]);
    if (!src) return;
    setOptJobName(`${src.name}-clone`);
    setOptDescription(src.description || '');
    setOptSelectedModels(src.target_models || optSelectedModels);
    setOptBaselineModel(src.baseline_model || optBaselineModel);
    setOptDatasetId(src.dataset_id || optDatasetId);
    setOptObjective(src.objective || 'maximize_quality');
    setOptMetric(src.metric || 'overall_score');
    setOptSteering(src.steering_criteria || '');
    setOptView('create');
    showToast(`Cloned "${src.name}".`, 'info');
  };

  const handleSaveOptimizedToPromptMgmt = async (jobResult) => {
    if (!jobResult?.optimizer) return;
    try {
      const created = await evalhubApi.createPrompt({
        name: `${activeOptJob?.name || 'optimized'}-v2`,
        description: `Optimized (Best: ${jobResult.best_model.label} · ${jobResult.best_model.compositeScore}%)`,
        content: jobResult.optimizer.optimized_user_template,
        system_prompt: jobResult.optimizer.optimized_system_prompt,
        category: 'evalhub-optimized',
        tags: ['optimized', 'bedrock'],
        version_description: `Saved from Advanced Optimizer (${jobResult.best_model.label})`,
      });
      await loadPromptsAndDatasets(promptSearch);
      setStudioSection('management');
      await openPromptBuilder(created);
      showToast(`Saved "${created.name}" into Prompt Management!`, 'success');
    } catch (err) {
      showToast(err?.message || 'Could not save prompt.', 'error');
    }
  };

  const filteredOptJobs = optJobs.filter((j) => {
    if (!optSearch.trim()) return true;
    const term = optSearch.toLowerCase();
    return (
      j.name.toLowerCase().includes(term) ||
      (j.status || '').toLowerCase().includes(term) ||
      (j.result?.best_model?.label || '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="bg-[#F8FAFC] text-slate-900 min-h-[calc(100vh-210px)] p-5 sm:p-8">
      <div className="max-w-[1280px] mx-auto space-y-5">
        {/* Top Mode Switcher: Prompt Management vs Advanced Prompt Optimization */}
        <div className="sailido-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStudioSection('management')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                studioSection === 'management'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-[#F7F8FC] text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Prompt Management
            </button>
            <button
              type="button"
              onClick={() => setStudioSection('optimization')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                studioSection === 'optimization'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-[#F7F8FC] text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Advanced Prompt Optimization
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                5 Models
              </span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => setDemoMode(e.target.checked)}
              className="accent-[#2563EB] w-4 h-4"
            />
            Demo Mode (preview without AWS keys)
          </label>
        </div>

        {/* ===================================================================== */}
        {/* TAB 1: PROMPT MANAGEMENT                                              */}
        {/* ===================================================================== */}
        {studioSection === 'management' && pmView === 'list' && (
          <div className="space-y-5">
            {/* Saved Prompts Table */}
            <section className="sailido-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-2.5">
                  <h2 className="text-base font-bold text-slate-900">Prompts ({promptsList.length})</h2>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={promptSearch}
                      onChange={(e) => {
                        setPromptSearch(e.target.value);
                        loadPromptsAndDatasets(e.target.value);
                      }}
                      placeholder="Find prompts..."
                      className="pl-8 pr-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs text-slate-800 outline-none focus:border-[#2563EB] w-72 sm:w-80"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={checkedPromptIds.length === 0}
                    onClick={handleDeleteCheckedPrompts}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white hover:bg-red-50 hover:border-red-300 hover:text-red-600 text-xs font-semibold text-slate-600 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                  <button
                    type="button"
                    disabled={checkedPromptIds.length !== 1}
                    onClick={() => {
                      const target = promptsList.find((p) => p.prompt_id === checkedPromptIds[0]);
                      if (target) openPromptBuilder(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#EFF6FF] hover:text-[#2563EB] text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create prompt
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EEF0F6] text-slate-500">
                      <th className="py-2.5 pr-3 w-8">
                        <input
                          type="checkbox"
                          checked={promptsList.length > 0 && checkedPromptIds.length === promptsList.length}
                          onChange={() =>
                            setCheckedPromptIds(
                              checkedPromptIds.length === promptsList.length
                                ? []
                                : promptsList.map((p) => p.prompt_id)
                            )
                          }
                          className="accent-[#2563EB]"
                        />
                      </th>
                      <th className="py-2.5 pr-3 font-semibold">Name</th>
                      <th className="py-2.5 pr-3 font-semibold">Description</th>
                      <th className="py-2.5 pr-3 font-semibold">Version</th>
                      <th className="py-2.5 pr-3 font-semibold">Best Model</th>
                      <th className="py-2.5 pr-3 font-semibold">Best Score</th>
                      <th className="py-2.5 font-semibold">Last updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {promptsLoading && promptsList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          Loading prompts...
                        </td>
                      </tr>
                    ) : promptsList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          No prompts yet. Click <strong>Create prompt</strong> to build and test your first template.
                        </td>
                      </tr>
                    ) : (
                      promptsList.map((p) => (
                        <tr key={p.prompt_id} className="border-b border-[#F1F3F9] hover:bg-[#F7F8FC]">
                          <td className="py-3 pr-3">
                            <input
                              type="checkbox"
                              checked={checkedPromptIds.includes(p.prompt_id)}
                              onChange={() =>
                                setCheckedPromptIds((prev) =>
                                  prev.includes(p.prompt_id)
                                    ? prev.filter((id) => id !== p.prompt_id)
                                    : [...prev, p.prompt_id]
                                )
                              }
                              className="accent-[#2563EB]"
                            />
                          </td>
                          <td className="py-3 pr-3">
                            <button
                              type="button"
                              onClick={() => openPromptBuilder(p)}
                              className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                            >
                              {p.name}
                            </button>
                          </td>
                          <td className="py-3 pr-3 text-slate-600 max-w-xs truncate">
                            {p.description || '—'}
                          </td>
                          <td className="py-3 pr-3">
                            <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] font-semibold text-[11px]">
                              v{p.active_version_number}
                            </span>
                          </td>
                          <td className="py-3 pr-3">
                            {p.best_model ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]">
                                {p.best_model}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 pr-3 font-semibold text-slate-800">
                            {p.best_score !== null && p.best_score !== undefined ? `${p.best_score}%` : '—'}
                          </td>
                          <td className="py-3 text-slate-500 whitespace-nowrap">
                            {formatUtcTimestamp(p.updated_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ------------------ PROMPT BUILDER WORKSPACE ------------------ */}
        {studioSection === 'management' && pmView === 'builder' && activePrompt && (
          <div className="space-y-4">
            {/* Breadcrumb & Version Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    setPmView('list');
                    setCompareMode(false);
                  }}
                  className="text-[#2563EB] hover:underline font-semibold cursor-pointer inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Prompt Management
                </button>
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="font-semibold text-slate-800">{activePrompt.name}</span>
                {compareMode && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>Compare Variants</span>
                  </>
                )}
              </div>

              {versionsList.length > 0 && (
                <select
                  value=""
                  onChange={(e) => handleActivateVersion(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-slate-700 outline-none"
                >
                  <option value="">
                    Active: v{activePrompt.active_version_number} ({versionsList.length} saved)
                  </option>
                  {versionsList.map((v) => (
                    <option key={v.version_id} value={v.version_id}>
                      v{v.version_number} {v.is_active ? '(Active)' : ''} — {v.version_description || v.source}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Action Bar */}
            <div className="sailido-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {compareMode ? `Compare Variants: ${activePrompt.name}` : `Prompt Builder: ${activePrompt.name}`}
                </h2>
                <p className="text-[11px] text-slate-500">{activePrompt.description || 'Edit templates, test variables, optimize variants, or benchmark 5 models.'}</p>
              </div>

              {!compareMode ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteCurrentPrompt}
                    className="px-3.5 py-1.5 rounded-full border border-[#CBD5E1] hover:border-red-300 hover:text-red-600 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    disabled={optimizeLoading}
                    onClick={handleOptimizeVariant}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#2563EB] text-[#2563EB] hover:bg-[#EFF6FF] text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {optimizeLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                    Optimize Variant
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!variantContent) {
                        setVariantContent(promptContent);
                        setVariantSystem(systemInstructions);
                      }
                      setCompareMode(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#CBD5E1] hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Columns className="w-3.5 h-3.5" /> Compare Variants
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveVersion}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Version
                  </button>
                  <button
                    type="button"
                    onClick={handleSendToAdvancedOptimizer}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" /> Benchmark 5 Models
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCompareMode(false)}
                    className="px-4 py-1.5 rounded-full border border-[#CBD5E1] text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Exit Comparison
                  </button>
                  <button
                    type="button"
                    onClick={() => Promise.all([handleRunTestWindow(), handleRunVariantTest()])}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> Run Both
                  </button>
                </div>
              )}
            </div>

            {!compareMode ? (
              <div className="grid lg:grid-cols-12 gap-4 items-start">
                {/* Col 1 (5 cols): Prompt Editor + Messages + Test Variables */}
                <div className="lg:col-span-5 space-y-4">
                  <section className="sailido-card p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">Prompt Editor</h3>
                      <div className="flex items-center gap-1">
                        {['{{context}}', '{{question}}', '{{constraints}}', '{{topic}}'].map((tok) => (
                          <button
                            key={tok}
                            type="button"
                            onClick={() =>
                              setPromptContent((prev) => (prev.includes(tok) ? prev : `${prev.trimEnd()}\n${tok}`))
                            }
                            className="px-1.5 py-0.5 rounded bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] border border-[#BFDBFE] font-mono text-[10px] font-semibold cursor-pointer"
                          >
                            +{tok}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setBuilderSystemOpen((v) => !v)}
                        className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                      >
                        {builderSystemOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        System instructions <span className="font-normal italic text-slate-400">(optional)</span>
                      </button>
                      {builderSystemOpen && (
                        <textarea
                          rows={2}
                          value={systemInstructions}
                          onChange={(e) => setSystemInstructions(e.target.value)}
                          className="mt-2 w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs text-slate-800 outline-none focus:border-[#2563EB]"
                        />
                      )}
                    </div>

                    <textarea
                      rows={5}
                      value={promptContent}
                      onChange={(e) => setPromptContent(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#CBD5E1] text-xs font-mono leading-relaxed text-slate-900 outline-none focus:border-[#2563EB]"
                    />
                    <div className="rounded-lg bg-[#F7F8FC] border border-[#EEF0F6] p-2.5 text-xs text-slate-700 whitespace-pre-wrap">
                      {renderWithHighlightedVars(promptContent)}
                    </div>

                    {extraMessages.map((msg, i) => (
                      <div key={i} className="p-2.5 rounded-lg border border-[#EEF0F6] bg-[#F7F8FC] space-y-2">
                        <div className="flex items-center justify-between">
                          <select
                            value={msg.role}
                            onChange={(e) =>
                              setExtraMessages((prev) =>
                                prev.map((item, idx) => (idx === i ? { ...item, role: e.target.value } : item))
                              )
                            }
                            className="px-2 py-0.5 rounded border border-[#CBD5E1] bg-white text-[11px] font-semibold"
                          >
                            <option value="user">User</option>
                            <option value="assistant">Assistant</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setExtraMessages((prev) => prev.filter((_, idx) => idx !== i))}
                            className="text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={msg.content}
                          onChange={(e) =>
                            setExtraMessages((prev) =>
                              prev.map((item, idx) => (idx === i ? { ...item, content: e.target.value } : item))
                            )
                          }
                          placeholder="Enter turn message..."
                          className="w-full px-2.5 py-1.5 rounded border border-[#CBD5E1] bg-white text-xs outline-none"
                        />
                      </div>
                    ))}

                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Up to 20 variables supported</span>
                      <button
                        type="button"
                        onClick={() => setExtraMessages((prev) => [...prev, { role: 'user', content: '' }])}
                        className="px-3.5 py-1 rounded-full border border-[#2563EB] text-[#2563EB] hover:bg-[#EFF6FF] text-xs font-semibold cursor-pointer"
                      >
                        + Add message
                      </button>
                    </div>
                  </section>

                  {/* Dynamic Test Variables Table */}
                  <section className="sailido-card p-5 space-y-3">
                    <button
                      type="button"
                      onClick={() => setBuilderVarsOpen((v) => !v)}
                      className="flex items-center gap-1.5 text-sm font-bold text-slate-900 cursor-pointer"
                    >
                      {builderVarsOpen ? <ChevronDown className="w-4 h-4 text-[#2563EB]" /> : <ChevronRight className="w-4 h-4" />}
                      Test variables ({detectedVariables.length})
                    </button>

                    {builderVarsOpen && (
                      detectedVariables.length === 0 ? (
                        <div className="text-xs text-slate-400 italic">
                          No variables detected. Add {'{{variable}}'} above to test dynamic values.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {detectedVariables.map((vName) => (
                            <div key={vName} className="grid grid-cols-3 gap-2 items-center">
                              <span className="font-mono text-xs font-semibold text-slate-700 truncate">{vName}</span>
                              <input
                                type="text"
                                value={varValues[vName] || ''}
                                onChange={(e) =>
                                  setVarValues((prev) => ({ ...prev, [vName]: e.target.value }))
                                }
                                placeholder={`Value for ${vName}`}
                                className="col-span-2 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-xs text-slate-900 outline-none focus:border-[#2563EB]"
                              />
                            </div>
                          ))}
                        </div>
                      )
                    )}
                  </section>
                </div>

                {/* Col 2 (3 cols): Model & Inference Parameters */}
                <section className="lg:col-span-3 sailido-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Model &amp; Parameters</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setMaxTokens(512);
                        setTemperature(0.7);
                        setTopP(0.9);
                        setStopSequences([]);
                      }}
                      className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">Bedrock Target Model</label>
                    <select
                      value={selectedModelKey}
                      onChange={(e) => setSelectedModelKey(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#2563EB]"
                    >
                      {MODEL_CATALOG.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.displayName} ({m.category})
                        </option>
                      ))}
                    </select>
                    <div className="p-2.5 rounded-lg bg-[#F7F8FC] border border-[#EEF0F6] text-[11px] text-slate-500">
                      <div className="font-mono truncate">{selectedModelMeta.bedrockId}</div>
                      <div className="mt-0.5">In: {selectedModelMeta.priceIn} · Out: {selectedModelMeta.priceOut}</div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#EEF0F6] space-y-3">
                    <button
                      type="button"
                      onClick={() => setBuilderParamsOpen((v) => !v)}
                      className="flex items-center gap-1 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      {builderParamsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Inference parameters
                    </button>

                    {builderParamsOpen && (
                      <div className="space-y-3">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span>Max output tokens</span>
                            <span className="font-mono font-bold">{maxTokens}</span>
                          </div>
                          <input
                            type="range"
                            min={32}
                            max={4096}
                            step={32}
                            value={maxTokens}
                            onChange={(e) => setMaxTokens(Number(e.target.value))}
                            className="w-full accent-[#2563EB]"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span>Temperature</span>
                            <span className="font-mono font-bold">{temperature}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={temperature}
                            onChange={(e) => setTemperature(Number(e.target.value))}
                            className="w-full accent-[#2563EB]"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span>Top P</span>
                            <span className="font-mono font-bold">{topP}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={topP}
                            onChange={(e) => setTopP(Number(e.target.value))}
                            className="w-full accent-[#2563EB]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-slate-700 mb-1">Stop sequences</label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={stopSequenceInput}
                              onChange={(e) => setStopSequenceInput(e.target.value)}
                              placeholder="e.g. END"
                              className="flex-1 min-w-0 px-2.5 py-1 rounded border border-[#CBD5E1] text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!stopSequenceInput.trim()) return;
                                setStopSequences((prev) => [...prev, stopSequenceInput.trim()]);
                                setStopSequenceInput('');
                              }}
                              className="px-2.5 py-1 rounded border border-[#2563EB] text-[#2563EB] text-xs font-semibold cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                          {stopSequences.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {stopSequences.map((s, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[11px] font-mono"
                                >
                                  {s}
                                  <button
                                    type="button"
                                    onClick={() => setStopSequences((prev) => prev.filter((_, i) => i !== idx))}
                                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Col 3 (4 cols): Test Window */}
                <section className="lg:col-span-4 sailido-card p-5 flex flex-col justify-between min-h-[460px] space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-[#EEF0F6]">
                      <h3 className="text-sm font-bold text-slate-900">Test Window</h3>
                      <button
                        type="button"
                        onClick={() => setTestRunOutput(null)}
                        title="Clear output"
                        className="p-1.5 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                      >
                        <Eraser className="w-4 h-4" />
                      </button>
                    </div>

                    {!testRunOutput ? (
                      <div className="py-12 text-center space-y-2 text-xs text-slate-400">
                        <div>Target model: <strong className="text-slate-700">{selectedModelMeta.displayName}</strong></div>
                        <div>Click <strong>Run Test</strong> below to preview variable substitution and response output.</div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#EEF0F6] text-xs text-slate-800 leading-relaxed">
                          {renderWithHighlightedVars(promptContent, varValues)}
                        </div>
                        <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0] space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-bold text-[#2563EB]">{selectedModelMeta.displayName}</span>
                            <span>
                              {testRunOutput.latency_ms}ms · {testRunOutput.input_tokens + testRunOutput.output_tokens} tok
                            </span>
                          </div>
                          <div className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {testRunOutput.output}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={testRunLoading}
                    onClick={handleRunTestWindow}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {testRunLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                    Run Test
                  </button>
                </section>
              </div>
            ) : (
              /* SIDE-BY-SIDE VARIANT COMPARISON */
              <div className="grid lg:grid-cols-2 gap-5 items-start">
                <section className="sailido-card p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#EEF0F6]">
                    <h3 className="text-sm font-bold text-slate-900">Original Prompt</h3>
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedModelKey}
                        onChange={(e) => setSelectedModelKey(e.target.value)}
                        className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] text-xs font-semibold"
                      >
                        {MODEL_CATALOG.map((m) => (
                          <option key={m.key} value={m.key}>{m.displayName}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={testRunLoading}
                        onClick={handleRunTestWindow}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#2563EB] text-[#2563EB] text-xs font-semibold cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Run
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={8}
                    value={promptContent}
                    onChange={(e) => setPromptContent(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#CBD5E1] text-xs font-mono text-slate-800 outline-none focus:border-[#2563EB]"
                  />
                  <div className="rounded-lg bg-[#F7F8FC] border border-[#EEF0F6] p-3 space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">Output</div>
                    <div className="text-xs text-slate-600 whitespace-pre-wrap">
                      {testRunOutput ? testRunOutput.output : 'Click Run to preview output'}
                    </div>
                  </div>
                </section>

                <section className="sailido-card p-5 space-y-4 border-emerald-200">
                  <div className="flex items-center justify-between pb-3 border-b border-[#EEF0F6]">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      Variant_1 <Sparkles className="w-4 h-4 text-[#2563EB]" />
                    </h3>
                    <div className="flex items-center gap-2">
                      <select
                        value={variantModelKey}
                        onChange={(e) => setVariantModelKey(e.target.value)}
                        className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] text-xs font-semibold"
                      >
                        {MODEL_CATALOG.map((m) => (
                          <option key={m.key} value={m.key}>{m.displayName}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={variantRunLoading}
                        onClick={handleRunVariantTest}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#2563EB] text-[#2563EB] text-xs font-semibold cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Run
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyVariant}
                        className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Apply Variant
                      </button>
                    </div>
                  </div>
                  {variantImprovements.length > 0 && (
                    <ul className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 list-disc pl-5 space-y-0.5">
                      {variantImprovements.map((imp, i) => <li key={i}>{imp}</li>)}
                    </ul>
                  )}
                  <textarea
                    rows={8}
                    value={variantContent}
                    onChange={(e) => setVariantContent(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-emerald-300 bg-emerald-50/30 text-xs font-mono text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                  <div className="rounded-lg bg-[#F7F8FC] border border-[#EEF0F6] p-3 space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">Output</div>
                    <div className="text-xs text-slate-600 whitespace-pre-wrap">
                      {variantOutput ? variantOutput.output : 'Click Run to preview output'}
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 2: ADVANCED PROMPT OPTIMIZATION (Clean EvalHub Flow)              */}
        {/* ===================================================================== */}
        {studioSection === 'optimization' && optView === 'list' && (
          <div className="space-y-5">
            {/* Optimization Jobs Table */}
            <section className="sailido-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-2.5">
                  <h2 className="text-base font-bold text-slate-900">
                    Optimization Jobs ({filteredOptJobs.length})
                  </h2>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={optSearch}
                      onChange={(e) => setOptSearch(e.target.value)}
                      placeholder="Filter optimization jobs..."
                      className="pl-8 pr-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs text-slate-800 outline-none focus:border-[#2563EB] w-72 sm:w-80"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={checkedJobIds.length === 0}
                    onClick={handleDeleteCheckedJobs}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full border border-[#CBD5E1] hover:border-red-300 hover:text-red-600 text-xs font-semibold text-slate-600 disabled:opacity-45 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                  <button
                    type="button"
                    disabled={checkedJobIds.length !== 1}
                    onClick={handleCloneSelectedJob}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full border border-[#CBD5E1] text-xs font-semibold text-slate-700 disabled:opacity-45 cursor-pointer"
                  >
                    <CopyPlus className="w-3.5 h-3.5" /> Clone
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOptJobName(makeDefaultOptJobName());
                      setOptView('create');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create optimization job
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EEF0F6] text-slate-500">
                      <th className="py-2.5 pr-3 w-8">
                        <input
                          type="checkbox"
                          checked={filteredOptJobs.length > 0 && checkedJobIds.length === filteredOptJobs.length}
                          onChange={() =>
                            setCheckedJobIds(
                              checkedJobIds.length === filteredOptJobs.length
                                ? []
                                : filteredOptJobs.map((j) => j.job_id)
                            )
                          }
                          className="accent-[#2563EB]"
                        />
                      </th>
                      <th className="py-2.5 pr-3 font-semibold">Job Name</th>
                      <th className="py-2.5 pr-3 font-semibold">Status</th>
                      <th className="py-2.5 pr-3 font-semibold">Models Tested</th>
                      <th className="py-2.5 pr-3 font-semibold">Best Model</th>
                      <th className="py-2.5 pr-3 font-semibold">Best Score</th>
                      <th className="py-2.5 font-semibold">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOptJobs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          No optimization jobs yet. Click <strong>Create optimization job</strong> to benchmark and optimize across up to 5 models.
                        </td>
                      </tr>
                    ) : (
                      filteredOptJobs.map((j) => (
                        <tr key={j.job_id} className="border-b border-[#F1F3F9] hover:bg-[#F7F8FC]">
                          <td className="py-3 pr-3">
                            <input
                              type="checkbox"
                              checked={checkedJobIds.includes(j.job_id)}
                              onChange={() =>
                                setCheckedJobIds((prev) =>
                                  prev.includes(j.job_id) ? prev.filter((id) => id !== j.job_id) : [...prev, j.job_id]
                                )
                              }
                              className="accent-[#2563EB]"
                            />
                          </td>
                          <td className="py-3 pr-3">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveOptJob(j);
                                setOptView('results');
                              }}
                              className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                            >
                              {j.name}
                            </button>
                          </td>
                          <td className="py-3 pr-3">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                              {j.status}
                            </span>
                          </td>
                          <td className="py-3 pr-3 text-slate-600">{j.target_models?.length || 5} models</td>
                          <td className="py-3 pr-3">
                            <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] font-semibold text-[11px]">
                              {j.result?.best_model?.label || '—'}
                            </span>
                          </td>
                          <td className="py-3 pr-3 font-bold text-slate-800">
                            {j.result?.best_model?.compositeScore !== undefined
                              ? `${j.result.best_model.compositeScore}%`
                              : '—'}
                          </td>
                          <td className="py-3 text-slate-500 whitespace-nowrap">
                            {formatUtcTimestamp(j.created_on)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ------------------ CREATE OPTIMIZATION JOB (EvalHub Native) ------------------ */}
        {studioSection === 'optimization' && optView === 'create' && (
          <form onSubmit={handleCreateOptimizationSubmit} className="space-y-5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setOptView('list')}
                className="text-[#2563EB] hover:underline font-semibold cursor-pointer inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Advanced Prompt Optimization
              </button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span>Create Optimization Job</span>
            </div>

            <section className="sailido-card p-6 space-y-6">
              <div className="pb-3 border-b border-[#F1F3F9]">
                <h2 className="text-base font-bold text-slate-900">Configure Multi-Model Prompt Optimization</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure your prompt, optionally upload a CSV / JSONL / JSON file, choose up to 5 Bedrock models, and rank the winner.
                </p>
              </div>

              {/* 1. Name & Description */}
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Job Name</label>
                  <input
                    type="text"
                    value={optJobName}
                    onChange={(e) => setOptJobName(e.target.value)}
                    maxLength={50}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Description <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={optDescription}
                    onChange={(e) => setOptDescription(e.target.value)}
                    placeholder="Goal or release target for this optimization run..."
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* 2. Target Models (up to 5 + Baseline) */}
              <div className="space-y-2.5 pt-2 border-t border-[#F1F3F9]">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-800">Target Bedrock Models ({optSelectedModels.length}/5)</div>
                    <div className="text-[11px] text-slate-500">Pick models to benchmark &amp; optimize, and mark one Baseline for A/B comparison.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOptSelectedModels(MODEL_CATALOG.map((m) => m.key))}
                    className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Select All 5
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {MODEL_CATALOG.map((m) => {
                    const active = optSelectedModels.includes(m.key);
                    const isBase = optBaselineModel === m.key;
                    return (
                      <div
                        key={m.key}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-2 transition-colors ${
                          active ? 'bg-[#EFF6FF]/60 border-[#2563EB]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                        }`}
                      >
                        <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleOptModel(m.key)}
                            className="accent-[#2563EB] mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900">{m.displayName}</div>
                            <div className="text-[11px] font-mono text-slate-400 truncate">{m.bedrockId}</div>
                          </div>
                        </label>
                        {active && (
                          <button
                            type="button"
                            onClick={() => setOptBaselineModel(m.key)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 cursor-pointer ${
                              isBase
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-white border border-[#CBD5E1] text-slate-600 hover:border-[#2563EB]'
                            }`}
                          >
                            {isBase ? 'Baseline' : 'Set Base'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Prompt & File Upload */}
              <div className="grid lg:grid-cols-2 gap-5 pt-2 border-t border-[#F1F3F9]">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Load Saved Prompt (optional)
                    </label>
                    <select
                      value={optLinkedPromptId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setOptLinkedPromptId(pid);
                        const found = promptsList.find((p) => p.prompt_id === pid);
                        if (found?.active_version) {
                          setOptUserTemplate(found.active_version.content || optUserTemplate);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-slate-800"
                    >
                      <option value="">Custom prompt text below</option>
                      {promptsList.map((p) => (
                        <option key={p.prompt_id} value={p.prompt_id}>
                          {p.name} (v{p.active_version_number})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-800">System Prompt</label>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-500">
                        Fixed (Read-only)
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      readOnly
                      value={DEFAULT_SYSTEM_INSTRUCTIONS}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-mono text-slate-600 outline-none cursor-default"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">User Prompt</label>
                    <textarea
                      rows={4}
                      value={optUserTemplate}
                      onChange={(e) => setOptUserTemplate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Upload Dataset File (optional)
                    </label>
                    <div className="p-4 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#2563EB] bg-white text-[#2563EB] hover:bg-[#EFF6FF] text-xs font-semibold cursor-pointer">
                          <Upload className="w-3.5 h-3.5" /> Upload CSV / JSONL / JSON
                          <input type="file" accept=".csv,.json,.jsonl" onChange={handleOptUploadDataset} className="hidden" />
                        </label>
                        {optUploadedFileName ? (
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#2563EB]">
                            <span>{optUploadedFileName}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setOptUploadedFileName('');
                                setOptDatasetId('');
                              }}
                              className="hover:text-red-600 cursor-pointer"
                              title="Remove uploaded file"
                            >
                              ×
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">No file uploaded</span>
                        )}
                      </div>

                      {optDatasetId && (
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-xs text-slate-600">Rows to test:</span>
                          <select
                            value={optSampleLimit}
                            onChange={(e) => setOptSampleLimit(e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-slate-800"
                          >
                            <option value="3">3 prompts</option>
                            <option value="5">5 prompts</option>
                            <option value="10">10 prompts</option>
                            <option value="25">25 prompts</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  {!optDatasetId && (
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        Expected Ground Truth (optional)
                      </label>
                      <textarea
                        rows={3}
                        value={optManualGroundTruth}
                        onChange={(e) => setOptManualGroundTruth(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setOptView('list')}
                className="px-5 py-2 rounded-full border border-[#CBD5E1] bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={optCreating}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
              >
                {optCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                Run Optimization &amp; Find Best Model
              </button>
            </div>
          </form>
        )}

        {/* ------------------ OPTIMIZATION JOB RESULTS VIEW ------------------ */}
        {studioSection === 'optimization' && optView === 'results' && activeOptJob?.result && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setOptView('list')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Optimization Jobs
              </button>
              <button
                type="button"
                onClick={() => handleSaveOptimizedToPromptMgmt(activeOptJob.result)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Optimized Prompt to Prompt Management
              </button>
            </div>

            {/* Best Model Winner Banner */}
            <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
                  <Trophy className="w-4 h-4" /> #1 Best Model Winner ({activeOptJob.result.winner_version})
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  {activeOptJob.result.best_model.label} ({activeOptJob.result.best_model.bedrockId}) —{' '}
                  {activeOptJob.result.best_model.compositeScore}%
                </h3>
                <p className="text-xs text-slate-600">
                  Job: {activeOptJob.name} · Tested {activeOptJob.result.dataset_cases_run} case(s) · Mode:{' '}
                  {activeOptJob.result.execution_mode} · Latency: {activeOptJob.result.best_model.latencyMs}ms · Cost: $
                  {activeOptJob.result.best_model.totalCostUsd}
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <div className="text-center px-3.5 py-2 rounded-xl bg-white border border-emerald-200">
                  <div className="text-base font-bold text-emerald-700">
                    {activeOptJob.result.best_model.metrics.accuracy}%
                  </div>
                  <div className="text-[10px] text-slate-500">Accuracy</div>
                </div>
                <div className="text-center px-3.5 py-2 rounded-xl bg-white border border-emerald-200">
                  <div className="text-base font-bold text-[#2563EB]">
                    {activeOptJob.result.best_model.totalTokens}
                  </div>
                  <div className="text-[10px] text-slate-500">Tokens</div>
                </div>
              </div>
            </div>

            {/* Initial vs Optimized Prompt Diff */}
            {activeOptJob.result.optimizer && (
              <section className="sailido-card p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#F1F3F9]">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Initial vs Optimized Prompt</h3>
                    <div className="text-[11px] text-[#2563EB] font-medium">
                      {activeOptJob.result.optimizer.optimizer_engine}
                    </div>
                  </div>
                </div>
                <div className="grid lg:grid-cols-2 gap-4">
                  <pre className="p-3.5 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] text-[11px] font-mono text-slate-700 whitespace-pre-wrap">
                    {activeOptJob.result.optimizer.v1System}
                    {'\n\n'}
                    {activeOptJob.result.optimizer.v1User}
                  </pre>
                  <pre className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] font-mono text-emerald-900 whitespace-pre-wrap">
                    {activeOptJob.result.optimizer.optimized_system_prompt}
                    {'\n\n'}
                    {activeOptJob.result.optimizer.optimized_user_template}
                  </pre>
                </div>
              </section>
            )}

            {/* Ranked Models */}
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {activeOptJob.result.ranked_models.map((res) => (
                <div
                  key={res.modelId}
                  className={`sailido-card p-5 flex flex-col justify-between gap-4 ${
                    res.isBest ? 'ring-2 ring-emerald-500 border-emerald-400' : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F3F9]">
                      <div>
                        <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <span>#{res.rank} {res.label}</span>
                          {res.isBest && (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                              BEST
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">{res.bedrockId}</div>
                      </div>
                      <div className="text-right">
                        <span className="px-2 py-0.5 rounded bg-[#EFF6FF] font-mono text-[11px] font-bold text-[#2563EB]">
                          {res.compositeScore}%
                        </span>
                        <div className="text-[10px] text-slate-500 mt-1">
                          {res.latencyMs}ms · ${res.totalCostUsd}
                        </div>
                      </div>
                    </div>
                    <pre className="p-3 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] text-[11px] font-sans text-slate-700 whitespace-pre-wrap">
                      {res.output}
                    </pre>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-[#F1F3F9]">
                    {[
                      ['accuracy', `${res.metrics.accuracy}%`],
                      ['response_quality', `${res.metrics.response_quality}%`],
                      ['hallucination_free', `${res.metrics.hallucination_free}%`],
                      ['instruction_compliance', `${res.metrics.instruction_compliance}%`],
                      ['consistency_score', res.metrics.consistency_score === null ? 'null' : `${res.metrics.consistency_score}%`],
                      ['safety_compliance', `${res.metrics.safety_compliance}%`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between px-2 py-1 rounded bg-[#F7F8FC]">
                        <span className="font-mono text-slate-500 truncate">{k}</span>
                        <span className="font-bold text-emerald-700">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* CREATE PROMPT MODAL (EvalHub-Native)                                  */}
      {/* ===================================================================== */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePromptSubmit}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-[#EEF0F6]"
          >
            <div className="px-6 py-4 border-b border-[#EEF0F6] flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create Prompt</h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">Prompt Name</label>
                <input
                  type="text"
                  autoFocus
                  maxLength={50}
                  value={newPromptName}
                  onChange={(e) => setNewPromptName(e.target.value)}
                  placeholder="e.g. aws-architecture-qa"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm outline-none focus:border-[#2563EB]"
                />
                <p className="text-[11px] text-slate-400 mt-1">Letters, numbers, underscores (_) and hyphens (-).</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">Description (optional)</label>
                <textarea
                  rows={2}
                  maxLength={200}
                  value={newPromptDesc}
                  onChange={(e) => setNewPromptDesc(e.target.value)}
                  placeholder="What does this prompt test or generate?"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">Starter Template</label>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setNewPromptStarter('qa')}
                    className={`p-3 rounded-xl border text-left cursor-pointer ${
                      newPromptStarter === 'qa'
                        ? 'bg-[#EFF6FF] border-[#2563EB] text-slate-900 font-semibold'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                    }`}
                  >
                    <div>RAG / Q&amp;A Template</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">{'{{context}}, {{question}}'}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPromptStarter('topic')}
                    className={`p-3 rounded-xl border text-left cursor-pointer ${
                      newPromptStarter === 'topic'
                        ? 'bg-[#EFF6FF] border-[#2563EB] text-slate-900 font-semibold'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                    }`}
                  >
                    <div>Summary Template</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">{'{{topic}}'}</div>
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#EEF0F6] flex items-center justify-end gap-2 bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-1.5 rounded-full border border-[#CBD5E1] text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
              >
                Create Prompt
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
