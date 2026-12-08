import { useState, useEffect } from 'react';
import {
  Sliders,
  ExternalLink,
  RotateCcw,
  AlertCircle,
  Info,
  Check,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import {
  MODEL_INFERENCE_CONFIGS,
  PRESET_META,
  buildEffectivePayload,
  validateModelInference,
} from '../../data/modelInferenceConfig';

const SIMPLE_PRESET_DESCRIPTIONS = {
  conservative: 'Focused and predictable answers with minimal variation.',
  balanced: 'A practical mix of accuracy and natural phrasing for most tasks.',
  'high-diversity': 'More creative and varied wording for open-ended prompts.',
  'provider-default': 'Uses the model provider’s recommended default sampling values.',
};

export default function InferenceParamsConfigurator({
  selectedModelIds,
  inferenceState,
  onChangeModelConfig,
}) {
  const [modelSettingsOpen, setModelSettingsOpen] = useState(false);
  const [techDetailsOpen, setTechDetailsOpen] = useState(false);

  const availableIds = [
    ...selectedModelIds.filter((id) => MODEL_INFERENCE_CONFIGS[id]),
    'claude-haiku-4-5',
  ];

  const [activeModelId, setActiveModelId] = useState(
    availableIds[0] || 'amazon-nova-lite'
  );

  useEffect(() => {
    if (!availableIds.includes(activeModelId) && availableIds.length > 0) {
      setActiveModelId(availableIds[0]);
    }
  }, [availableIds, activeModelId]);

  const spec = MODEL_INFERENCE_CONFIGS[activeModelId];
  if (!spec) return null;

  const currentCfg = inferenceState[activeModelId] || {
    preset: 'provider-default',
    topK: spec.topK.defaultValue === null ? '' : String(spec.topK.defaultValue),
    topP: spec.topP.defaultValue === null ? '' : String(spec.topP.defaultValue),
  };

  const validation = validateModelInference(activeModelId, currentCfg);
  const effectivePayload = buildEffectivePayload(activeModelId, currentCfg);

  const selectPreset = (presetId) => {
    const preset = spec.presets[presetId];
    if (!preset) return;
    onChangeModelConfig(activeModelId, {
      preset: presetId,
      topK: preset.topK === null ? '' : String(preset.topK),
      topP: preset.topP === null ? '' : String(preset.topP),
    });
  };

  return (
    <div className="rounded-xl border border-[#EEF0F6] bg-[#F7F8FC] overflow-hidden">
      {/* Collapsed "Model settings" Header */}
      <button
        type="button"
        aria-expanded={modelSettingsOpen}
        onClick={() => setModelSettingsOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 text-left cursor-pointer hover:bg-slate-100/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
          {modelSettingsOpen ? (
            <ChevronDown className="w-4 h-4 text-[#2563EB]" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400" />
          )}
          <Sliders className="w-3.5 h-3.5 text-[#2563EB]" />
          Model settings
        </span>
      </button>

      {modelSettingsOpen && (
        <div className="p-4 sm:p-5 bg-white border-t border-[#EEF0F6] space-y-5">
          {/* Model Selector */}
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-2">Model</div>
            <div className="flex flex-wrap gap-2">
              {availableIds.map((id) => {
                const m = MODEL_INFERENCE_CONFIGS[id];
                const isActive = id === activeModelId;
                const mVal = validateModelInference(id, inferenceState[id]);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveModelId(id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      isActive
                        ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                        : 'bg-[#F7F8FC] text-slate-700 border-[#EEF0F6] hover:border-slate-300'
                    }`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>{m.name}</span>
                    {!mVal.isValid && (
                      <span className="w-2 h-2 rounded-full bg-red-400" title="Validation error" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Supported Presets */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-semibold text-slate-600">
                Presets ({spec.name})
              </span>
              <button
                type="button"
                onClick={() => selectPreset('provider-default')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset to Provider Default
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {PRESET_META.map((meta) => {
                const pData = spec.presets[meta.id];
                const isSelected = currentCfg.preset === meta.id;
                return (
                  <button
                    key={meta.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => selectPreset(meta.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      isSelected
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]/25 bg-[#EFF6FF]/70'
                        : 'border-[#EEF0F6] bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-bold text-slate-900">{meta.label}</span>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold">
                          <Check className="w-2.5 h-2.5" /> Selected
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      {spec.topK.supported && (
                        <span className="px-2 py-0.5 rounded bg-white border border-[#EEF0F6] text-[11px] font-mono text-slate-700">
                          Top-K: {pData.topK === null ? 'Default' : pData.topK}
                        </span>
                      )}
                      {spec.topP.supported && (
                        <span className="px-2 py-0.5 rounded bg-white border border-[#EEF0F6] text-[11px] font-mono text-[#2563EB]">
                          Top-P: {pData.topP}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {SIMPLE_PRESET_DESCRIPTIONS[meta.id]}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Separate Collapsed "Technical details" Section */}
          <div className="rounded-xl border border-[#EEF0F6] bg-[#F7F8FC] overflow-hidden">
            <button
              type="button"
              aria-expanded={techDetailsOpen}
              onClick={() => setTechDetailsOpen((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-left cursor-pointer hover:bg-slate-100/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                {techDetailsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#2563EB]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
                Technical details
              </span>
            </button>

            {techDetailsOpen && (
              <div className="p-4 bg-white border-t border-[#EEF0F6] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap gap-4">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Provider
                      </span>
                      <span className="font-semibold text-slate-800">{spec.provider}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Model ID
                      </span>
                      <span className="font-mono text-[11px] text-[#2563EB]">
                        {spec.exactModelId}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Version
                      </span>
                      <span className="font-semibold text-slate-800">{spec.version}</span>
                    </div>
                  </div>
                  <a
                    href={spec.docUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {spec.docLabel}
                  </a>
                </div>

                <div className="flex items-start gap-2 p-3 rounded-lg bg-[#EFF6FF] text-slate-700 text-[11px]">
                  <Info className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                  <span>{spec.samplingNote}</span>
                </div>

                {/* Supported Custom Parameter Inputs */}
                <div className="grid sm:grid-cols-2 gap-4">
                  {spec.topK.supported && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Top-K ({spec.topK.paramKey})
                        </label>
                        <span className="text-[11px] text-slate-400">
                          Range: {spec.topK.min} – {spec.topK.max}
                        </span>
                      </div>
                      <input
                        type="number"
                        step={spec.topK.step}
                        value={currentCfg.topK}
                        placeholder="Optional (default)"
                        onChange={(e) =>
                          onChangeModelConfig(activeModelId, {
                            ...currentCfg,
                            preset: 'custom',
                            topK: e.target.value,
                          })
                        }
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${
                          validation.topKError
                            ? 'border-red-400 bg-red-50'
                            : 'border-[#EEF0F6] focus:border-[#2563EB]'
                        }`}
                      />
                      {validation.topKError && (
                        <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-red-600">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          {validation.topKError}
                        </div>
                      )}
                    </div>
                  )}

                  {spec.topP.supported && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Top-P ({spec.topP.paramKey})
                        </label>
                        <span className="text-[11px] text-slate-400">
                          Range: {spec.topP.min} – {spec.topP.max}
                        </span>
                      </div>
                      <input
                        type="number"
                        step={spec.topP.step}
                        value={currentCfg.topP}
                        onChange={(e) =>
                          onChangeModelConfig(activeModelId, {
                            ...currentCfg,
                            preset: 'custom',
                            topP: e.target.value,
                          })
                        }
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${
                          validation.topPError
                            ? 'border-red-400 bg-red-50'
                            : 'border-[#EEF0F6] focus:border-[#2563EB]'
                        }`}
                      />
                      {validation.topPError && (
                        <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-red-600">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          {validation.topPError}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Effective Payload ({spec.name})
                  </div>
                  <pre className="p-3 rounded-lg bg-[#0C1028] text-slate-100 text-[11px] font-mono overflow-x-auto">
                    {JSON.stringify(effectivePayload, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
