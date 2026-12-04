/**
 * Centralized, verified model-specific Top-K & Top-P inference configurations
 * strictly matching the models present in EvalHub.
 */

export const PRESET_META = [
  {
    id: 'conservative',
    label: 'Conservative',
    badge: 'Structured & Deterministic',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    badge: 'General Purpose',
  },
  {
    id: 'high-diversity',
    label: 'High Diversity',
    badge: 'Varied Exploration',
  },
  {
    id: 'provider-default',
    label: 'Provider Default',
    badge: 'Official Default',
  },
];

export const MODEL_INFERENCE_CONFIGS = {
  'amazon-nova-lite': {
    id: 'amazon-nova-lite',
    name: 'Amazon Nova Lite',
    provider: 'Amazon',
    exactModelId: 'amazon.nova-lite-v1:0',
    version: 'v1.0',
    verificationStatus: 'Verified · AWS Nova Request Schema',
    docUrl: 'https://docs.aws.amazon.com/nova/latest/userguide/complete-request-schema.html',
    docLabel: 'AWS Nova Complete Request Schema',
    samplingNote:
      'AWS recommends adjusting either temperature or topP, rather than modifying both simultaneously.',
    topK: {
      supported: true,
      paramKey: 'topK',
      min: 0,
      max: 128,
      step: 1,
      defaultValue: null,
      defaultNote: 'Disabled / omitted by default in inferenceConfig.topK',
      unsupportedReason: null,
    },
    topP: {
      supported: true,
      paramKey: 'topP',
      min: 0.0,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.9,
      defaultNote: '0.9 (documented default)',
      unsupportedReason: null,
    },
    presets: {
      conservative: {
        topK: 10,
        topP: 0.3,
        why: 'Tightly limits token candidates (topK=10) and nucleus mass (topP=0.3) to curb low-probability drift.',
        behavior: 'Focused, repeatable phrasing with minimal lexical variation.',
        scenarios: 'Policy Q&A, JSON/schema extraction, deterministic classification.',
      },
      balanced: {
        topK: 40,
        topP: 0.85,
        why: 'Retains moderate candidate breadth while pruning extreme tail tokens.',
        behavior: 'Natural fluency with steady factual adherence.',
        scenarios: 'Enterprise summarization, RAG responses, general assistance.',
      },
      'high-diversity': {
        topK: 100,
        topP: 0.95,
        why: 'Opens sampling across up to 100 top tokens and 95% cumulative probability.',
        behavior: 'Broader phrasing and higher output variety across repeated runs.',
        scenarios: 'Ideation, creative writing probes, multi-variant stress testing.',
      },
      'provider-default': {
        topK: null,
        topP: 0.9,
        why: 'Matches AWS Nova inferenceConfig defaults (topP=0.9, topK omitted).',
        behavior: 'Standard out-of-the-box Amazon Nova Lite sampling profile.',
        scenarios: 'Baseline regression runs and provider-default benchmarking.',
      },
    },
  },

  'mistral-7b': {
    id: 'mistral-7b',
    name: 'Mistral 7B',
    provider: 'Mistral AI',
    exactModelId: 'mistral.mistral-7b-instruct-v0:2',
    version: 'v0.2',
    verificationStatus: 'Verified · AWS Bedrock Mistral Parameters',
    docUrl: 'https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-mistral.html',
    docLabel: 'AWS Bedrock Mistral Parameters',
    samplingNote:
      'Mistral Bedrock InvokeModel accepts both top_k and top_p; alter either temperature or top_p for predictable sampling.',
    topK: {
      supported: true,
      paramKey: 'top_k',
      min: 0,
      max: 200,
      step: 1,
      defaultValue: 50,
      defaultNote: '50 (typical Bedrock Mistral default)',
      unsupportedReason: null,
    },
    topP: {
      supported: true,
      paramKey: 'top_p',
      min: 0.0,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.9,
      defaultNote: '0.9 (typical Bedrock Mistral default)',
      unsupportedReason: null,
    },
    presets: {
      conservative: {
        topK: 10,
        topP: 0.3,
        why: 'Constrains sampling to top 10 tokens and top 30% probability mass.',
        behavior: 'Concise, predictable token selection with low variance.',
        scenarios: 'Structured extraction, SQL/code templates, strict rubric checks.',
      },
      balanced: {
        topK: 40,
        topP: 0.85,
        why: 'Balances lexical variety and coherence slightly tighter than defaults.',
        behavior: 'Clear, well-formed responses without erratic tail tokens.',
        scenarios: 'General instruction following and multi-domain QA.',
      },
      'high-diversity': {
        topK: 150,
        topP: 0.98,
        why: 'Expands candidate pool near the upper Bedrock Mistral top_k bound.',
        behavior: 'Rich linguistic variation across repeated evaluations.',
        scenarios: 'Paraphrase generation, brainstorming, robustness testing.',
      },
      'provider-default': {
        topK: 50,
        topP: 0.9,
        why: 'Matches documented Bedrock Mistral InvokeModel baseline (top_k=50, top_p=0.9).',
        behavior: 'Standard Mistral 7B Instruct v0.2 sampling.',
        scenarios: 'Baseline cross-model comparisons.',
      },
    },
  },

  'deepseek-v3-1': {
    id: 'deepseek-v3-1',
    name: 'DeepSeek V3.1',
    provider: 'DeepSeek',
    exactModelId: 'deepseek.v3-v1:0',
    version: 'v1.0',
    verificationStatus: 'Verified · AWS Bedrock DeepSeek Parameters',
    docUrl: 'https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-deepseek.html',
    docLabel: 'AWS Bedrock DeepSeek Parameters',
    samplingNote:
      'DeepSeek text completion payloads on Bedrock expose top_p but do not include top_k.',
    topK: {
      supported: false,
      paramKey: 'top_k',
      min: null,
      max: null,
      step: null,
      defaultValue: null,
      defaultNote: 'Unsupported',
      unsupportedReason:
        'DeepSeek Bedrock InvokeModel request schema only supports prompt, temperature, top_p, max_tokens, and stop. top_k is not exposed and is omitted from requests.',
    },
    topP: {
      supported: true,
      paramKey: 'top_p',
      min: 0.0,
      max: 1.0,
      step: 0.05,
      defaultValue: 1.0,
      defaultNote: '1.0 (unconstrained nucleus default; undocumented fixed override)',
      unsupportedReason: null,
    },
    presets: {
      conservative: {
        topK: null,
        topP: 0.3,
        why: 'Narrows nucleus probability mass to 0.3 since top_k is not supported.',
        behavior: 'Highly focused deduction with minimal sampling randomness.',
        scenarios: 'Mathematical proofs, Bayes reasoning, strict code generation.',
      },
      balanced: {
        topK: null,
        topP: 0.85,
        why: 'Moderates nucleus tail without over-constraining multi-step reasoning.',
        behavior: 'Coherent analytical responses with steady structure.',
        scenarios: 'Architecture tradeoffs, technical analysis, general evaluation.',
      },
      'high-diversity': {
        topK: null,
        topP: 0.95,
        why: 'Permits 95% cumulative probability mass for broader exploration.',
        behavior: 'Diverse reasoning paths and varied phrasing.',
        scenarios: 'Open-ended ideation and edge-case probing.',
      },
      'provider-default': {
        topK: null,
        topP: 1.0,
        why: 'Leaves nucleus sampling unconstrained (top_p=1.0), matching provider default.',
        behavior: 'Default DeepSeek V3.1 token distribution.',
        scenarios: 'Standard baseline benchmarks.',
      },
    },
  },

  'llama3-70b': {
    id: 'llama3-70b',
    name: 'Llama 3 70B',
    provider: 'Meta',
    exactModelId: 'meta.llama3-70b-instruct-v1:0',
    version: 'v1.0',
    verificationStatus: 'Verified · AWS Bedrock Meta Llama Parameters',
    docUrl: 'https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-meta.html',
    docLabel: 'AWS Bedrock Meta Llama Parameters',
    samplingNote:
      'Meta Llama 3 native Bedrock InvokeModel schema supports temperature, top_p, and max_gen_len.',
    topK: {
      supported: false,
      paramKey: 'top_k',
      min: null,
      max: null,
      step: null,
      defaultValue: null,
      defaultNote: 'Unsupported in native Llama 3 InvokeModel body',
      unsupportedReason:
        'Meta Llama 3 native InvokeModel schema on Amazon Bedrock accepts prompt, temperature, top_p, and max_gen_len. top_k is disabled and omitted from requests.',
    },
    topP: {
      supported: true,
      paramKey: 'top_p',
      min: 0.0,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.9,
      defaultNote: '0.9 (documented Meta Llama Instruct default)',
      unsupportedReason: null,
    },
    presets: {
      conservative: {
        topK: null,
        topP: 0.3,
        why: 'Restricts nucleus sampling to the top 30% probability mass.',
        behavior: 'Direct, low-variance answers aligned with strict rubrics.',
        scenarios: 'Compliance Q&A, deterministic synthesis, structured outputs.',
      },
      balanced: {
        topK: null,
        topP: 0.85,
        why: 'Slightly tighter than default 0.9 to trim rare tail tokens.',
        behavior: 'Balanced fluency and factual consistency.',
        scenarios: 'Enterprise QA, documentation drafting, general benchmarks.',
      },
      'high-diversity': {
        topK: null,
        topP: 0.95,
        why: 'Broadens nucleus window to 0.95 for higher expressive range.',
        behavior: 'More varied phrasing and exploratory completions.',
        scenarios: 'Creative prompts and red-team diversity probing.',
      },
      'provider-default': {
        topK: null,
        topP: 0.9,
        why: 'Matches Meta Llama 3 Instruct documented default (top_p=0.9).',
        behavior: 'Standard Llama 3 70B Instruct sampling behavior.',
        scenarios: 'Baseline cross-model evaluation.',
      },
    },
  },

  'gpt-5-6-luna': {
    id: 'gpt-5-6-luna',
    name: 'GPT-5.6 Luna',
    provider: 'OpenAI',
    exactModelId: 'gpt-5-6-luna',
    version: 'OpenAI Responses API',
    verificationStatus: 'Verified · OpenAI Responses API Reference',
    docUrl: 'https://developers.openai.com/api/reference/resources/responses/methods/create',
    docLabel: 'OpenAI Responses API Reference',
    samplingNote:
      'OpenAI recommends altering either temperature or top_p, not both simultaneously. top_k is not exposed.',
    topK: {
      supported: false,
      paramKey: 'top_k',
      min: null,
      max: null,
      step: null,
      defaultValue: null,
      defaultNote: 'Not exposed in OpenAI API',
      unsupportedReason:
        'OpenAI Responses and Chat Completions APIs do not support top_k; sampling is controlled via top_p and temperature. top_k is omitted from requests.',
    },
    topP: {
      supported: true,
      paramKey: 'top_p',
      min: 0.0,
      max: 1.0,
      step: 0.05,
      defaultValue: 1.0,
      defaultNote: '1.0 (OpenAI documented default)',
      unsupportedReason: null,
    },
    presets: {
      conservative: {
        topK: null,
        topP: 0.2,
        why: 'Limits sampling to the top 20% probability mass per OpenAI nucleus guidance.',
        behavior: 'Highly deterministic, concise responses.',
        scenarios: 'Code synthesis, strict policy checks, structured grading.',
      },
      balanced: {
        topK: null,
        topP: 0.85,
        why: 'Trims low-probability tail while maintaining natural reasoning fluency.',
        behavior: 'Consistent, articulate multi-paragraph outputs.',
        scenarios: 'Enterprise Q&A, analytical comparison, general tasks.',
      },
      'high-diversity': {
        topK: null,
        topP: 0.98,
        why: 'Approaches full probability mass for maximum lexical diversity.',
        behavior: 'Broad stylistic variety across generations.',
        scenarios: 'Ideation, adversarial probes, creative generation.',
      },
      'provider-default': {
        topK: null,
        topP: 1.0,
        why: 'Matches OpenAI documented default (top_p=1.0).',
        behavior: 'Unconstrained nucleus sampling.',
        scenarios: 'Default baseline evaluation.',
      },
    },
  },

  'claude-haiku-4-5': {
    id: 'claude-haiku-4-5',
    name: 'Claude Haiku 4.5 (Judge)',
    provider: 'Anthropic',
    exactModelId: 'anthropic.claude-haiku-4-5-20251001-v1:0',
    version: '20251001-v1:0',
    verificationStatus: 'Verified · AWS Bedrock Anthropic Messages API',
    docUrl:
      'https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-anthropic-claude-messages-request-response.html',
    docLabel: 'AWS Bedrock Anthropic Claude Messages API',
    samplingNote:
      'Claude 4.5 enforces specifying either temperature OR top_p (not both simultaneously); top_k is optional (0–500).',
    topK: {
      supported: true,
      paramKey: 'top_k',
      min: 0,
      max: 500,
      step: 1,
      defaultValue: null,
      defaultNote: 'Disabled by default in Anthropic Messages API',
      unsupportedReason: null,
    },
    topP: {
      supported: true,
      paramKey: 'top_p',
      min: 0.0,
      max: 1.0,
      step: 0.05,
      defaultValue: 0.999,
      defaultNote: '0.999 (Bedrock Anthropic default when enabled)',
      unsupportedReason: null,
    },
    presets: {
      conservative: {
        topK: 10,
        topP: 0.2,
        why: 'Ideal for Supervisor Judge rubric grading—minimizes scoring variance.',
        behavior: 'Highly consistent, repeatable evaluation scores.',
        scenarios: 'AI-as-a-Judge rubric scoring, guardrail audits, regression tests.',
      },
      balanced: {
        topK: 40,
        topP: 0.9,
        why: 'Balances steady reasoning with moderate token breadth.',
        behavior: 'Reliable explanations with natural prose.',
        scenarios: 'General evaluation and qualitative rubric feedback.',
      },
      'high-diversity': {
        topK: 250,
        topP: 0.98,
        why: 'Broadens candidate pool up to 250 tokens for varied generation.',
        behavior: 'Expressive phrasing across repeated runs.',
        scenarios: 'Exploratory synthesis and multi-angle critique.',
      },
      'provider-default': {
        topK: null,
        topP: 0.999,
        why: 'Matches Bedrock Anthropic Messages API default (top_p=0.999, top_k disabled).',
        behavior: 'Standard Claude Haiku 4.5 sampling.',
        scenarios: 'Baseline Anthropic regression benchmarks.',
      },
    },
  },
};

export function createInitialInferenceState() {
  const state = {};
  Object.values(MODEL_INFERENCE_CONFIGS).forEach((cfg) => {
    const defaultPreset = cfg.id === 'claude-haiku-4-5' ? 'conservative' : 'provider-default';
    const presetData = cfg.presets[defaultPreset];
    state[cfg.id] = {
      preset: defaultPreset,
      topK: presetData.topK === null ? '' : String(presetData.topK),
      topP: presetData.topP === null ? '' : String(presetData.topP),
    };
  });
  return state;
}

export function validateModelInference(modelId, configEntry) {
  const spec = MODEL_INFERENCE_CONFIGS[modelId];
  if (!spec || !configEntry) return { topKError: null, topPError: null, isValid: true };

  let topKError = null;
  let topPError = null;

  if (spec.topK.supported) {
    const rawK = String(configEntry.topK ?? '').trim();
    if (rawK !== '') {
      const numK = Number(rawK);
      if (!Number.isInteger(numK)) {
        topKError = `Top-K must be an integer between ${spec.topK.min} and ${spec.topK.max}.`;
      } else if (numK < spec.topK.min || numK > spec.topK.max) {
        topKError = `Top-K must be between ${spec.topK.min} and ${spec.topK.max} for ${spec.name}.`;
      }
    }
  }

  if (spec.topP.supported) {
    const rawP = String(configEntry.topP ?? '').trim();
    if (rawP === '') {
      topPError = `Top-P is required (range ${spec.topP.min} to ${spec.topP.max}).`;
    } else {
      const numP = Number(rawP);
      if (Number.isNaN(numP) || numP < spec.topP.min || numP > spec.topP.max) {
        topPError = `Top-P must be between ${spec.topP.min} and ${spec.topP.max} for ${spec.name}.`;
      }
    }
  }

  return {
    topKError,
    topPError,
    isValid: !topKError && !topPError,
  };
}

/**
 * Builds the exact API payload for a model, strictly omitting unsupported parameters
 * and unset optional values.
 */
export function buildEffectivePayload(modelId, configEntry) {
  const spec = MODEL_INFERENCE_CONFIGS[modelId];
  if (!spec || !configEntry) return {};

  const payload = {
    modelId: spec.exactModelId,
    provider: spec.provider,
    preset: configEntry.preset,
  };

  if (spec.topK.supported) {
    const rawK = String(configEntry.topK ?? '').trim();
    if (rawK !== '' && Number.isInteger(Number(rawK))) {
      payload[spec.topK.paramKey] = Number(rawK);
    }
  }

  if (spec.topP.supported) {
    const rawP = String(configEntry.topP ?? '').trim();
    if (rawP !== '' && !Number.isNaN(Number(rawP))) {
      payload[spec.topP.paramKey] = Number(rawP);
    }
  }

  return payload;
}
