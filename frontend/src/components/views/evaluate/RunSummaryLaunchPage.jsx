import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Rocket, ShieldCheck } from 'lucide-react';
import {
  MODEL_INFERENCE_CONFIGS,
  buildEffectivePayload,
} from '../../../data/modelInferenceConfig';
import { ALL_EVALUATION_METRICS } from '../../../data/evaluationMetrics';
import { getActiveGuardrailProtections } from '../../../data/guardrailsConfig';

export default function RunSummaryLaunchPage({
  evalName,
  topK,
  promptCount,
  selectedModels,
  totalInferences,
  dsLabel,
  guardrailConfig,
  selectedMetrics = ['helpfulness'],
  customMetrics = [],
  estCost,
  estTimeLabel,
  inferenceState,
  launching,
  onBack,
  onLaunch,
}) {
  const configuredIds = [...selectedModels, 'claude-haiku-4-5'];
  const selectedMetricItems = [...ALL_EVALUATION_METRICS, ...customMetrics].filter((m) =>
    selectedMetrics.includes(m.id)
  );
  const activeProtections = getActiveGuardrailProtections(guardrailConfig);

  return (
    <section
      aria-labelledby="page-summary-heading"
      className="sailido-card p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F3F9]">
        <div>
          <h2 id="page-summary-heading" className="text-lg font-bold text-slate-900">
            Run Summary &amp; Launch
          </h2>
          <p className="text-xs text-slate-500">
            Verify all parameters, sanitized per-model payloads, and cost estimates before launching.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold">
          Top-{topK} Goal
        </span>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6]">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Prompts</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{promptCount}</div>
        </div>
        <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6]">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Models</div>
          <div className="text-2xl font-extrabold text-[#2563EB] mt-1">
            {selectedModels.length}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6]">
          <div className="text-[11px] font-semibold uppercase text-slate-400">
            Estimated Calls
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {totalInferences.toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6]">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Est. Cost</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {estCost > 0 ? `$${estCost.toFixed(4)}` : '$0.0000'}
          </div>
        </div>
      </div>

      {/* Metadata Details */}
      <div className="grid sm:grid-cols-2 gap-4 p-5 rounded-2xl bg-[#F7F8FC] border border-[#EEF0F6] text-xs">
        <div className="flex justify-between">
          <span className="text-slate-500">Evaluation Name</span>
          <span className="font-bold text-slate-900">{evalName || '—'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Dataset</span>
          <span className="font-bold text-slate-900">{dsLabel}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Judge Model</span>
          <span className="font-bold text-slate-900">Claude Haiku 4.5</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Guardrails</span>
          {!guardrailConfig?.enabled ? (
            <span className="font-semibold text-slate-500">Disabled</span>
          ) : activeProtections.length === 0 ? (
            <span className="font-semibold text-amber-700">Enabled (no policies active)</span>
          ) : (
            <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
              <ShieldCheck className="w-3.5 h-3.5" /> Enabled ({activeProtections.length} polic{activeProtections.length === 1 ? 'y' : 'ies'})
            </span>
          )}
        </div>
        {guardrailConfig?.enabled && activeProtections.length > 0 && (
          <div className="sm:col-span-2 pt-2 border-t border-[#E6EAF4] flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-500">Active Guardrail Protections</span>
            <div className="flex flex-wrap justify-end gap-1.5">
              {activeProtections.map((p) => (
                <span
                  key={p.id}
                  className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]"
                >
                  {p.label}: {p.detail}
                </span>
              ))}
            </div>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-slate-500">Top-K Goal</span>
          <span className="font-bold text-[#2563EB]">Top-{topK}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Estimated Time</span>
          <span className="font-bold text-slate-900">{estTimeLabel}</span>
        </div>
        <div className="sm:col-span-2 pt-2 border-t border-[#E6EAF4] flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-500">Evaluation Metrics ({selectedMetricItems.length})</span>
          <div className="flex flex-wrap justify-end gap-1.5">
            {selectedMetricItems.map((m) => (
              <span
                key={m.id}
                className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#2563EB]/20 text-[#2563EB] font-semibold text-[11px]"
              >
                {m.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Reproducible Sanitized Per-Model Inference Summary */}
      <div className="space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Verified Per-Model Inference Configuration
        </div>
        <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
          {configuredIds.map((id) => {
            const spec = MODEL_INFERENCE_CONFIGS[id];
            if (!spec) return null;
            const payload = buildEffectivePayload(id, inferenceState[id]);
            const kDisplay = !spec.topK.supported
              ? 'Unsupported (omitted)'
              : payload[spec.topK.paramKey] !== undefined
              ? payload[spec.topK.paramKey]
              : 'Omitted (default)';
            const pDisplay = payload[spec.topP.paramKey] ?? 'Default';
            return (
              <div
                key={id}
                className="p-3 rounded-xl bg-white border border-[#EEF0F6] flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold text-slate-900">{spec.name}</div>
                  <div className="text-[11px] text-slate-400 capitalize">{payload.preset}</div>
                </div>
                <div className="text-right font-mono text-[11px] text-[#2563EB]">
                  <div>Top-K: {kDisplay}</div>
                  <div>Top-P: {pDisplay}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F3F9]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <motion.button
          whileTap={{ scale: 0.98 }}
          type="button"
          disabled={launching}
          onClick={onLaunch}
          className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold shadow-[0_8px_22px_rgba(37,99,235,0.28)] cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2563EB]"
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
    </section>
  );
}
