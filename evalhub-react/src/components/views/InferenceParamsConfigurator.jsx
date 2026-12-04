import { useState, useEffect } from 'react';
import {
  Sliders,
  ExternalLink,
  CheckCircle2,
  Ban,
  RotateCcw,
  AlertCircle,
  Info,
  Sparkles,
} from 'lucide-react';
import {
  MODEL_INFERENCE_CONFIGS,
  PRESET_META,
  buildEffectivePayload,
  validateModelInference,
} from '../../data/modelInferenceConfig';

export default function InferenceParamsConfigurator({
  selectedModelIds,
  inferenceState,
  onChangeModelConfig,
}) {
  const availableIds = [
    ...selectedModelIds.filter((id) => MODEL_INFERENCE_CONFIGS[id]),
    'claude-haiku-4-5',
  ];

  const [activeModelId, setActiveModelId] = useState(
    availableIds[0] || 'amazon-nova-lite'
  );

  // Keep activeModelId valid if Step 2 selection changes, without mutating configs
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
    if (presetId === 'custom') {
      onChangeModelConfig(activeModelId, {
        ...currentCfg,
        preset: 'custom',
      });
      return;
    }
    const preset = spec.presets[presetId];
    if (!preset) return;
    onChangeModelConfig(activeModelId, {
      preset: presetId,
      topK: preset.topK === null ? '' : String(preset.topK),
      topP: preset.topP === null ? '' : String(preset.topP),
    });
  };

  const resetToProviderDefault = () => {
    selectPreset('provider-default');
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#1E3A8A]" />
            <h3 className="text-base font-bold text-[#1A2B3C]">
              Model-Specific Top-K &amp; Top-P Inference Configuration
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Each model retains its own verified parameter support, ranges, and presets for reproducible evaluation.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0D9488]/10 text-[#0D9488] text-[11px] font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {spec.verificationStatus}
        </span>
      </div>

      {/* Model Switcher Tabs */}
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          Configure Parameters For Model
        </div>
        <div className="flex flex-wrap gap-2">
          {availableIds.map((id) => {
            const m = MODEL_INFERENCE_CONFIGS[id];
            const isActive = id === activeModelId;
            const mState = inferenceState[id];
            const mVal = validateModelInference(id, mState);
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveModelId(id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                  isActive
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-sm'
                    : 'bg-white text-[#1A2B3C] border-slate-200 hover:border-[#1E3A8A]/40'
                }`}
              >
                <span>{m.name}</span>
                {!mVal.isValid && (
                  <span className="w-2 h-2 rounded-full bg-[#E85555]" title="Validation error" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Model Metadata & Official Doc Reference */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="block text-[10px] font-bold uppercase text-slate-400">Provider</span>
            <span className="font-bold text-[#1A2B3C]">{spec.provider}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase text-slate-400">Model ID</span>
            <span className="font-mono text-[11px] font-semibold text-[#1E3A8A]">
              {spec.exactModelId}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase text-slate-400">Version</span>
            <span className="font-semibold text-[#1A2B3C]">{spec.version}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase text-slate-400">Support</span>
            <span className="font-semibold text-[#1A2B3C]">
              {spec.topK.supported ? 'Top-K ✓' : 'Top-K ✕'} ·{' '}
              {spec.topP.supported ? 'Top-P ✓' : 'Top-P ✕'}
            </span>
          </div>
        </div>

        <a
          href={spec.docUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EBF3FA] text-[#1E3A8A] text-xs font-bold hover:bg-[#DBEAFE] transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          {spec.docLabel}
        </a>
      </div>

      {/* Sampling Guidance Note */}
      <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EBF8FF] border border-[#90CDF4] text-[#1A4E7A] text-xs">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{spec.samplingNote}</span>
      </div>

      {/* Preset Cards Grid */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Recommended Presets for {spec.name}
          </span>
          <button
            type="button"
            onClick={resetToProviderDefault}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#1E3A8A] hover:underline cursor-pointer"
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
                onClick={() => selectPreset(meta.id)}
                className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'border-[#1E3A8A] bg-[#EBF3FA]/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-[#1E3A8A]/40'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-bold text-[#1A2B3C]">{meta.label}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isSelected
                          ? 'bg-[#1E3A8A] text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {meta.badge}
                    </span>
                  </div>

                  {/* Top-K & Top-P Values Displayed Together */}
                  <div className="flex flex-wrap gap-2 mb-3">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        !spec.topK.supported
                          ? 'bg-slate-100 text-slate-400 line-through'
                          : 'bg-white border border-slate-200 text-[#1A2B3C]'
                      }`}
                    >
                      Top-K:{' '}
                      {!spec.topK.supported
                        ? 'Unsupported'
                        : pData.topK === null
                        ? 'Disabled (default)'
                        : pData.topK}
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        !spec.topP.supported
                          ? 'bg-slate-100 text-slate-400'
                          : 'bg-white border border-slate-200 text-[#1E3A8A]'
                      }`}
                    >
                      Top-P: {spec.topP.supported ? pData.topP : 'Unsupported'}
                    </span>
                  </div>

                  <p className="text-[11.5px] text-slate-600 leading-relaxed mb-1.5">
                    <strong className="text-[#1A2B3C]">Why:</strong> {pData.why}
                  </p>
                  <p className="text-[11.5px] text-slate-600 leading-relaxed mb-1.5">
                    <strong className="text-[#1A2B3C]">Behavior:</strong> {pData.behavior}
                  </p>
                  <p className="text-[11.5px] text-slate-500 leading-relaxed">
                    <strong className="text-[#1A2B3C]">Scenarios:</strong> {pData.scenarios}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Custom Preset Option Card */}
        <button
          type="button"
          onClick={() => selectPreset('custom')}
          className={`mt-3 w-full p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
            currentCfg.preset === 'custom'
              ? 'border-[#E85555] bg-[#FDEAEA]/50'
              : 'border-slate-200 bg-white hover:border-[#1E3A8A]/40'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#E85555]" />
            <div>
              <div className="text-sm font-bold text-[#1A2B3C]">Custom Configuration</div>
              <div className="text-xs text-slate-500">
                Manually specify supported Top-K and Top-P values within documented ranges.
              </div>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
              currentCfg.preset === 'custom'
                ? 'bg-[#E85555] text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {currentCfg.preset === 'custom' ? 'Active' : 'Manual'}
          </span>
        </button>
      </div>

      {/* Custom / Parameter Controls */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          {/* Top-K Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#1A2B3C]">
                Top-K ({spec.topK.paramKey})
              </label>
              <span className="text-[11px] font-semibold text-slate-400">
                {spec.topK.supported
                  ? `Range: ${spec.topK.min} – ${spec.topK.max} (int)`
                  : 'Unsupported'}
              </span>
            </div>

            {spec.topK.supported ? (
              <>
                <input
                  type="number"
                  step={spec.topK.step}
                  value={currentCfg.topK}
                  placeholder="Optional (leave blank for default)"
                  onChange={(e) =>
                    onChangeModelConfig(activeModelId, {
                      ...currentCfg,
                      preset: 'custom',
                      topK: e.target.value,
                    })
                  }
                  className={`w-full px-3 py-2 rounded-lg border text-sm outline-none ${
                    validation.topKError
                      ? 'border-[#E85555] bg-[#FDEAEA]/30'
                      : 'border-slate-300 focus:border-[#1E3A8A]'
                  }`}
                />
                <div className="text-[11px] text-slate-400 mt-1">
                  Default: {spec.topK.defaultNote}
                </div>
                {validation.topKError && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E85555]">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {validation.topKError}
                  </div>
                )}
              </>
            ) : (
              <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                <Ban className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-700">
                    Top-K Disabled (Unsupported by {spec.provider})
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {spec.topK.unsupportedReason}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Top-P Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#1A2B3C]">
                Top-P ({spec.topP.paramKey})
              </label>
              <span className="text-[11px] font-semibold text-slate-400">
                {spec.topP.supported
                  ? `Range: ${spec.topP.min} – ${spec.topP.max}`
                  : 'Unsupported'}
              </span>
            </div>

            {spec.topP.supported ? (
              <>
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
                  className={`w-full px-3 py-2 rounded-lg border text-sm outline-none ${
                    validation.topPError
                      ? 'border-[#E85555] bg-[#FDEAEA]/30'
                      : 'border-slate-300 focus:border-[#1E3A8A]'
                  }`}
                />
                <div className="text-[11px] text-slate-400 mt-1">
                  Default: {spec.topP.defaultNote}
                </div>
                {validation.topPError && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E85555]">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {validation.topPError}
                  </div>
                )}
              </>
            ) : (
              <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                <Ban className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-700">Top-P Disabled</div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {spec.topP.unsupportedReason}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Effective API Request Preview (Sanitized: omits unsupported params) */}
        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            <span>Effective Inference Payload ({spec.name})</span>
            <span className="text-[#0D9488]">Unsupported parameters omitted</span>
          </div>
          <pre className="p-3 rounded-lg bg-[#0C1028] text-slate-100 text-[11.5px] font-mono overflow-x-auto">
            {JSON.stringify(effectivePayload, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}
