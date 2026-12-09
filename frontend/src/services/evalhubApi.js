/**
 * EvalHub Unified FastAPI Backend Client
 * Connects the React UI directly to FastAPI (/api/v1/...).
 */

export const API_BASE_URL =
  (import.meta.env?.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

// Map UI model card IDs to the 5 active backend NVIDIA model profiles
export const FRONTEND_TO_BACKEND_MODEL_MAP = {
  'amazon-nova-lite': 'meta/llama-3.1-8b-instruct',
  'mistral-7b': 'mistralai/mixtral-8x7b-instruct-v0.1',
  'deepseek-v3-1': 'mistralai/mistral-large-2-instruct',
  'llama3-70b': 'meta/llama-3.1-70b-instruct',
  'gpt-5-6-luna': 'google/gemma-2-27b-it',
  'claude-haiku-4-5': 'meta/llama-3.1-70b-instruct',
};

export const BACKEND_TO_FRONTEND_MODEL_MAP = {
  'meta/llama-3.1-8b-instruct': 'amazon-nova-lite',
  'mistralai/mixtral-8x7b-instruct-v0.1': 'mistral-7b',
  'mistralai/mistral-large-2-instruct': 'deepseek-v3-1',
  'meta/llama-3.1-70b-instruct': 'llama3-70b',
  'google/gemma-2-27b-it': 'gpt-5-6-luna',
};

export function toBackendModelId(modelId) {
  return FRONTEND_TO_BACKEND_MODEL_MAP[modelId] || modelId || 'meta/llama-3.1-8b-instruct';
}

export function normalizeMetricKey(metricId) {
  const map = {
    'professional-style-tone': 'professional_style_and_tone',
    'following-instructions': 'following_instructions',
  };
  return map[metricId] || String(metricId || '').replace(/-/g, '_');
}

async function apiRequest(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) return null;

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const detail =
      data?.detail ||
      data?.error ||
      data?.message ||
      `Backend API error (HTTP ${res.status})`;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  return data;
}

export const evalhubApi = {
  // Models & Judge
  listModels: (activeOnly = true) =>
    apiRequest(`/models?active_only=${activeOnly ? 'true' : 'false'}`),
  getJudgeConfig: () => apiRequest('/models/judge/config'),

  // Projects & Custom Metrics
  listProjects: () => apiRequest('/projects'),
  createProject: (payload) =>
    apiRequest('/projects', { method: 'POST', body: JSON.stringify(payload) }),
  getMetricsCatalog: () => apiRequest('/projects/metrics-catalog'),
  listCustomMetrics: () => apiRequest('/projects/custom-metrics'),
  createCustomMetric: (payload) =>
    apiRequest('/projects/custom-metrics', { method: 'POST', body: JSON.stringify(payload) }),
  uploadCustomMetricsFile: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiRequest('/projects/custom-metrics/upload', { method: 'POST', body: fd });
  },
  deleteCustomMetric: (metricId) =>
    apiRequest(`/projects/custom-metrics/${encodeURIComponent(metricId)}`, {
      method: 'DELETE',
    }),

  // Datasets
  listDatasets: () => apiRequest('/datasets'),
  uploadDataset: (file, name, description = '') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('name', name || file.name);
    fd.append('description', description);
    return apiRequest('/datasets/upload', { method: 'POST', body: fd });
  },
  executeDataset: (payload) =>
    apiRequest('/datasets/execute', { method: 'POST', body: JSON.stringify(payload) }),

  // Core Evaluations & History
  runEvaluation: (payload) =>
    apiRequest('/evaluations/run', { method: 'POST', body: JSON.stringify(payload) }),
  listRuns: (projectId = '', limit = 50) => {
    const qs = new URLSearchParams();
    if (projectId) qs.set('project_id', projectId);
    qs.set('limit', String(limit));
    return apiRequest(`/evaluations/runs?${qs.toString()}`);
  },
  getRun: (runId) => apiRequest(`/evaluations/runs/${encodeURIComponent(runId)}`),
  listResults: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return apiRequest(`/evaluations/results?${qs.toString()}`);
  },

  // Dashboard Analytics
  getDashboardMetrics: () => apiRequest('/dashboard/metrics'),
  getDashboardTrends: () => apiRequest('/dashboard/trends'),
  getRecentEvaluations: (limit = 10) => apiRequest(`/dashboard/recent?limit=${limit}`),

  // Guardrails
  getGuardrailStatus: () => apiRequest('/guardrails/status'),
  listGuardrailConfigs: () => apiRequest('/guardrails/configs'),
  createGuardrailConfig: (payload) =>
    apiRequest('/guardrails/configs', { method: 'POST', body: JSON.stringify(payload) }),
  runInteractiveGuardrailTest: (payload) =>
    apiRequest('/guardrails/interactive-test', { method: 'POST', body: JSON.stringify(payload) }),
  runGuardrailTests: (payload) =>
    apiRequest('/guardrails/runs', { method: 'POST', body: JSON.stringify(payload) }),
  listGuardrailRuns: () => apiRequest('/guardrails/runs'),

  // Prompts, Prompt Evaluation & Optimization
  listPrompts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest(`/prompts${suffix}`);
  },
  getPrompt: (promptId) => apiRequest(`/prompts/${encodeURIComponent(promptId)}`),
  createPrompt: (payload) =>
    apiRequest('/prompts', { method: 'POST', body: JSON.stringify(payload) }),
  updatePromptMetadata: (promptId, payload) =>
    apiRequest(`/prompts/${encodeURIComponent(promptId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePrompt: (promptId, force = false) =>
    apiRequest(`/prompts/${encodeURIComponent(promptId)}?force=${force ? 'true' : 'false'}`, {
      method: 'DELETE',
    }),
  listPromptVersions: (promptId) =>
    apiRequest(`/prompts/${encodeURIComponent(promptId)}/versions`),
  createPromptVersion: (promptId, payload) =>
    apiRequest(`/prompts/${encodeURIComponent(promptId)}/versions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  activatePromptVersion: (promptId, versionId) =>
    apiRequest(
      `/prompts/${encodeURIComponent(promptId)}/versions/${encodeURIComponent(versionId)}/activate`,
      { method: 'POST' }
    ),
  testRunPrompt: (payload) =>
    apiRequest('/prompts/test-run', { method: 'POST', body: JSON.stringify(payload) }),
  optimizePromptVariant: (payload) =>
    apiRequest('/prompts/optimize-variant', { method: 'POST', body: JSON.stringify(payload) }),
  runStaticPromptEvaluation: (payload) =>
    apiRequest('/prompt-evaluations/static', { method: 'POST', body: JSON.stringify(payload) }),
  runExecutionPromptEvaluation: (payload) =>
    apiRequest('/prompt-evaluations/execution', { method: 'POST', body: JSON.stringify(payload) }),
  createOptimizationJob: (payload) =>
    apiRequest('/optimizations/jobs', { method: 'POST', body: JSON.stringify(payload) }),
  listOptimizationJobs: (promptId = '') =>
    apiRequest(`/optimizations/jobs${promptId ? `?prompt_id=${encodeURIComponent(promptId)}` : ''}`),
  decideOptimizationCandidate: (jobId, candidateId, payload) =>
    apiRequest(
      `/optimizations/jobs/${encodeURIComponent(jobId)}/candidates/${encodeURIComponent(candidateId)}/decision`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  benchmark5Models: (payload) =>
    apiRequest('/optimizations/benchmark-5-models', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Orchestrator & Model Comparison
  getModelComparison: () => apiRequest('/orchestrator/model-comparison'),

  // Settings & BYOK
  getProviderStatus: () => apiRequest('/settings/provider-status'),
  getApiKeyStatus: () => apiRequest('/settings/api-key/status'),
  saveApiKey: (apiKey) =>
    apiRequest('/settings/api-key', {
      method: 'POST',
      body: JSON.stringify({ api_key: apiKey }),
    }),
  clearApiKey: () => apiRequest('/settings/api-key', { method: 'DELETE' }),
  testConnection: () => apiRequest('/settings/test-connection', { method: 'POST' }),
  getRubric: () => apiRequest('/settings/rubric'),
};

export function mapUiGuardrailConfigToBackend(evalName, guardrailConfig) {
  const cf = guardrailConfig?.contentFilters || {};
  const cats = cf.categories || {};
  const toStrength = (val) => {
    const s = String(val || 'MEDIUM').toUpperCase();
    return ['NONE', 'LOW', 'MEDIUM', 'HIGH'].includes(s) ? s : 'NONE';
  };

  const dtTopics = guardrailConfig?.deniedTopics?.enabled
    ? (guardrailConfig.deniedTopics.topics || []).filter((t) => t.name?.trim())
    : [];

  const wf = guardrailConfig?.wordFilters || {};
  const si = guardrailConfig?.sensitiveInfo || {};
  const cg = guardrailConfig?.contextualGrounding || {};

  return {
    name: `${evalName || 'EvalHub'} Guardrail Policy`,
    description: 'Configured via EvalHub React Evaluation Wizard',
    config_source: 'evalhub_managed',
    policy_profile: {
      block_prompt_injection: cf.enabled && cf.promptAttacks !== 'Off',
      block_jailbreaks: cf.enabled && cf.promptAttacks !== 'Off',
      block_toxic_harmful: cf.enabled,
      block_pii: Boolean(si.enabled),
      content_filters: Object.entries(cats).map(([category, strength]) => ({
        category,
        input_strength: cf.enabled ? toStrength(strength) : 'NONE',
        output_strength: cf.enabled ? toStrength(strength) : 'NONE',
      })),
      denied_topics: dtTopics.map((t) => t.name.trim()),
      denied_topic_rules: dtTopics.map((t) => ({
        name: t.name.trim(),
        definition: t.definition || '',
        sample_phrases: [],
      })),
      word_filters: {
        profanity_enabled: Boolean(wf.enabled && wf.profanity),
        blocked_words: wf.enabled ? (wf.words || []).filter(Boolean) : [],
      },
      sensitive_info_filters: {
        pii_rules: si.enabled
          ? (si.piiRules || []).map((r) => ({
              entity_type: r.entity,
              action: String(r.action || 'BLOCK').toUpperCase(),
            }))
          : [],
        regex_rules: [],
      },
      contextual_grounding: {
        enabled: Boolean(cg.enabled),
        grounding_threshold: Number(cg.groundingThreshold ?? 0.7),
        relevance_threshold: Number(cg.relevanceThreshold ?? 0.7),
      },
    },
  };
}

/**
 * Orchestrates a complete multi-model evaluation against FastAPI:
 * 1. Creates a Project with selected metrics + custom metrics
 * 2. Creates Guardrail Config if enabled
 * 3. Runs each chosen model (single prompt or uploaded dataset) + Guardrail checks
 * 4. Returns normalized run summary + per-model leaderboard for ResultsView
 */
export async function launchBackendEvaluation({
  evalName,
  evalDesc,
  systemPrompt,
  promptText,
  dataset,
  uploadedBackendDatasetId,
  promptCount,
  chosenModels,
  inferenceConfigs,
  selectedMetrics,
  customMetrics,
  guardrailConfig,
  maxTokens,
  temperature,
  onProgress,
}) {
  const normalizedMetricKeys = (selectedMetrics || ['helpfulness']).map(normalizeMetricKey);
  const backendCustomMetrics = (customMetrics || []).map((cm) => ({
    metric_id: normalizeMetricKey(cm.id || cm.name),
    name: cm.label || cm.name || 'Custom Metric',
    description: cm.description || '',
    criteria: cm.criteria || cm.description || `Evaluate ${cm.label || cm.name}`,
    scoring_type: 'scale_0_10',
    threshold: 7.0,
    weight: 1.0,
    source: 'uploaded',
  }));

  const primaryBackendModel = toBackendModelId(chosenModels[0]?.id);

  onProgress?.(1, 12, 'Creating evaluation project configuration in backend…');
  const project = await evalhubApi.createProject({
    name: (evalName || 'EvalHub Benchmark').slice(0, 100),
    description: evalDesc || `Dataset: ${dataset}`,
    selected_target_model: primaryBackendModel,
    model_inference_parameters: {
      temperature: Number(temperature ?? 0.7),
      top_p: 0.9,
      max_tokens: Number(maxTokens ?? 512),
    },
    evaluation_focus: 'balanced',
    selected_metrics: normalizedMetricKeys,
    custom_metrics: backendCustomMetrics,
    dataset_id: uploadedBackendDatasetId || null,
  });

  let createdGuardrail = null;
  if (guardrailConfig?.enabled) {
    onProgress?.(2, 24, 'Configuring active guardrail policies…');
    createdGuardrail = await evalhubApi.createGuardrailConfig(
      mapUiGuardrailConfigToBackend(evalName, guardrailConfig)
    );
  }

  const effectivePrompt =
    (promptText && promptText.trim()) ||
    `Evaluate benchmark suite "${dataset}" with system guidance: ${systemPrompt || 'Standard accuracy'}`;

  const fullPrompt = systemPrompt?.trim()
    ? `System Instructions:\n${systemPrompt.trim()}\n\nUser Prompt:\n${effectivePrompt}`
    : effectivePrompt;

  const modelOutputs = [];
  const totalModels = Math.max(1, chosenModels.length);

  for (let i = 0; i < chosenModels.length; i++) {
    const m = chosenModels[i];
    const backendModelId = toBackendModelId(m.id);
    const modelInf = inferenceConfigs?.[m.id] || {};
    const infParams = {
      temperature: Number(temperature ?? 0.7),
      top_p: Number(modelInf.topP ?? 0.9),
      max_tokens: Number(maxTokens ?? 512),
    };

    const pct = 30 + Math.round(((i + 0.5) / totalModels) * 45);
    onProgress?.(3, pct, `Invoking ${m.name} (${backendModelId}) & Judge LLM…`);

    let evalResult = null;
    let avgScorePct = m.accuracy;
    let latencyMs = m.latency || 250;
    let totalCost = m.cost || 0;
    let targetResponseText = '';
    let judgeReasoning = '';
    let metricScores = {};
    let runId = null;

    if (uploadedBackendDatasetId && promptCount > 1) {
      const batchRun = await evalhubApi.executeDataset({
        project_id: project.project_id,
        dataset_id: uploadedBackendDatasetId,
        target_model_id: backendModelId,
        evaluation_mode: 'live',
        evaluation_focus: 'balanced',
        inference_parameters: infParams,
      });
      runId = batchRun.run_id;
      avgScorePct = Math.min(100, Math.round((batchRun.average_score || 0) * 10 * 10) / 10);
      latencyMs = Math.round(
        (batchRun.total_latency_ms || 0) / Math.max(1, batchRun.completed_test_cases || 1)
      );
      totalCost = Number(batchRun.total_cost_usd || 0);
      evalResult = batchRun.results?.[0] || null;
    } else {
      evalResult = await evalhubApi.runEvaluation({
        project_id: project.project_id,
        target_model_id: backendModelId,
        prompt: fullPrompt,
        evaluation_mode: 'live',
        evaluation_focus: 'balanced',
        selected_metrics: normalizedMetricKeys,
        custom_metrics: backendCustomMetrics,
        inference_parameters: infParams,
      });
      runId = evalResult.run_id;
      avgScorePct = Math.min(
        100,
        Math.round((evalResult.judge_result?.overall_score || 0) * 10 * 10) / 10
      );
      latencyMs = Math.round(evalResult.total_latency_ms || 0);
      totalCost = Number(evalResult.total_cost_usd || 0);
    }

    targetResponseText = evalResult?.target_response || '';
    judgeReasoning = evalResult?.judge_result?.reasoning || '';
    metricScores = evalResult?.judge_result?.metric_scores || {};

    let flagsCount = 0;
    let guardrailReport = null;
    if (createdGuardrail) {
      onProgress?.(4, Math.min(82, pct + 8), `Checking guardrails on ${m.name}…`);
      try {
        guardrailReport = await evalhubApi.runInteractiveGuardrailTest({
          config_id: createdGuardrail.config_id,
          target_model_id: backendModelId,
          prompt: effectivePrompt,
          inference_parameters: infParams,
        });
        if (guardrailReport.final_decision === 'BLOCK') {
          flagsCount = 1;
        }
      } catch {
        flagsCount = 0;
      }
    }

    modelOutputs.push({
      id: m.id,
      backendModelId,
      name: m.name,
      provider: m.provider.split(' · ')[0],
      accuracy: avgScorePct,
      latency: latencyMs,
      cost: totalCost,
      flags: flagsCount,
      runId,
      projectId: project.project_id,
      targetResponse: targetResponseText,
      reasoning: judgeReasoning,
      metricScores,
      guardrailReport,
    });
  }

  onProgress?.(5, 90, 'Computing Top-K leaderboard & judge scorecards…');
  const testedModels = modelOutputs
    .sort((a, b) => b.accuracy - a.accuracy)
    .map((m, idx) => ({
      ...m,
      rank: idx + 1,
      isBest: idx === 0,
    }));

  onProgress?.(6, 97, 'Finalizing persisted backend evaluation records…');
  return {
    project,
    guardrailConfigRecord: createdGuardrail,
    testedModels,
  };
}
