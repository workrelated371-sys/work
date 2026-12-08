import { CheckSquare, ArrowLeft, ArrowRight } from 'lucide-react';
import EvaluationMetricsSection from './EvaluationMetricsSection';

export default function EvaluationMetricsPage({
  selectedMetrics,
  onToggleMetric,
  customMetrics,
  onAddCustomMetrics,
  onRemoveCustomMetric,
  onBack,
  onContinue,
}) {
  return (
    <section
      aria-labelledby="page-metrics-heading"
      className="sailido-card p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F3F9]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 id="page-metrics-heading" className="text-lg font-bold text-slate-900">
              Evaluation Metrics
            </h2>
            <p className="text-xs text-slate-500">
              Choose the quality and responsible AI dimensions for Claude Haiku 4.5 (Judge) to evaluate.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold">
          {selectedMetrics.length} Selected
        </span>
      </div>

      <EvaluationMetricsSection
        selectedMetrics={selectedMetrics}
        onToggleMetric={onToggleMetric}
        customMetrics={customMetrics}
        onAddCustomMetrics={onAddCustomMetrics}
        onRemoveCustomMetric={onRemoveCustomMetric}
      />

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
          Continue: Scoring &amp; Inference <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
