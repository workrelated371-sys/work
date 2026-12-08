import { useState, useEffect } from 'react';
import {
  Sliders,
  Lock,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  CheckSquare,
} from 'lucide-react';
import InferenceParamsConfigurator from '../InferenceParamsConfigurator';
import GuardrailsSection from './GuardrailsSection';
import { ALL_EVALUATION_METRICS } from '../../../data/evaluationMetrics';
import { evalhubApi } from '../../../services/evalhubApi';

export default function ScoringParametersPage({
  maxTokens,
  setMaxTokens,
  temperature,
  setTemperature,
  guardrailConfig,
  onChangeGuardrailConfig,
  selectedMetrics = ['helpfulness'],
  customMetrics = [],
  onEditMetrics,
  selectedModels,
  inferenceState,
  onChangeModelConfig,
  onBack,
  onContinue,
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [judgeLabel, setJudgeLabel] = useState('meta/llama-3.1-70b-instruct (Fixed EvalHub Judge)');

  useEffect(() => {
    evalhubApi
      .getJudgeConfig()
      .then((cfg) => {
        if (cfg?.model_id) {
          setJudgeLabel(`${cfg.model_name || cfg.model_id} (${cfg.model_id})`);
        }
      })
      .catch(() => {});
  }, []);

  const selectedMetricItems = [...ALL_EVALUATION_METRICS, ...customMetrics].filter((m) =>
    selectedMetrics.includes(m.id)
  );

  return (
    <section
      aria-labelledby="page-params-heading"
      className="sailido-card p-6 sm:p-8 space-y-6"
    >
      <div className="flex items-center gap-3 pb-4 border-b border-[#F1F3F9]">
        <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
          <Sliders className="w-5 h-5" />
        </div>
        <div>
          <h2 id="page-params-heading" className="text-lg font-bold text-slate-900">
            Scoring &amp; Inference
          </h2>
          <p className="text-xs text-slate-500">
            Set the judge, scoring metrics, and guardrails. Technical tuning is in Advanced settings.
          </p>
        </div>
      </div>

      {/* Essential Up-Front Options */}
      <div>
        <span className="block text-xs font-semibold text-slate-600 mb-1.5">
          Judge Model (Fixed)
        </span>
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#2563EB]/25 text-xs font-bold text-slate-900">
          <span>{judgeLabel}</span>
          <Lock className="w-3.5 h-3.5 text-[#2563EB]" />
        </div>
      </div>

      {/* Scoring Metrics Summary */}
      <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <CheckSquare className="w-4 h-4 text-[#2563EB]" />
            <span>Scoring Metrics ({selectedMetricItems.length})</span>
          </div>
          {onEditMetrics && (
            <button
              type="button"
              onClick={onEditMetrics}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              Edit metrics
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {selectedMetricItems.map((m) => (
            <span
              key={m.id}
              className="px-2.5 py-1 rounded-full bg-white border border-[#2563EB]/20 text-[#2563EB] text-[11px] font-semibold"
            >
              {m.label}
            </span>
          ))}
        </div>
      </div>

      {/* Guardrails Section */}
      <GuardrailsSection config={guardrailConfig} onChange={onChangeGuardrailConfig} />

      {/* Collapsible Advanced Settings */}
      <div className="rounded-xl border border-[#EEF0F6] bg-[#F7F8FC] overflow-hidden">
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3.5 text-left cursor-pointer hover:bg-slate-100/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
            {advancedOpen ? (
              <ChevronDown className="w-4 h-4 text-[#2563EB]" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
            Advanced settings
          </span>
          <span className="text-[11px] text-slate-500 font-medium">
            Tokens, temperature &amp; per-model Top-K / Top-P
          </span>
        </button>

        {advancedOpen && (
          <div className="p-4 sm:p-5 bg-white border-t border-[#EEF0F6] space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="max-tokens-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Max Tokens
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  Limits how long the model&apos;s answer can be.
                </p>
                <input
                  id="max-tokens-input"
                  type="number"
                  min={64}
                  max={4096}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] bg-white text-xs font-semibold outline-none focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="temperature-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Temperature
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  Lower values give more consistent answers; higher values give more varied answers.
                </p>
                <input
                  id="temperature-input"
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] bg-white text-xs font-semibold outline-none focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB]/25"
                />
              </div>
            </div>

            <InferenceParamsConfigurator
              selectedModelIds={selectedModels}
              inferenceState={inferenceState}
              onChangeModelConfig={onChangeModelConfig}
            />
          </div>
        )}
      </div>

      <div className="pt-2 flex justify-between border-t border-[#F1F3F9]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2563EB]"
        >
          Continue: Run Summary &amp; Launch <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
