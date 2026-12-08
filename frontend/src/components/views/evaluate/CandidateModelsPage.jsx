import { Check, Cpu, ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { WIZARD_MODELS } from '../../../data/evalhubData';

export default function CandidateModelsPage({
  selectedModels,
  onToggleModel,
  onSelectAll,
  onClearAll,
  onBack,
  onContinue,
}) {
  return (
    <section
      aria-labelledby="page-models-heading"
      className="sailido-card p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F3F9]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h2 id="page-models-heading" className="text-lg font-bold text-slate-900">
              Candidate Models
            </h2>
            <p className="text-xs text-slate-500">
              Selected models are benchmarked side by side on identical prompts and scored by Claude Haiku 4.5.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSelectAll}
            className="px-3.5 py-1.5 rounded-xl border border-[#EEF0F6] text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            Select All
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="px-3.5 py-1.5 rounded-xl border border-[#EEF0F6] text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            Clear
          </button>
          <span className="px-3 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-bold">
            {selectedModels.length} selected
          </span>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {WIZARD_MODELS.map((m) => {
          const selected = selectedModels.includes(m.id);
          const providerName = m.provider.split(' · ')[0];
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onToggleModel(m.id)}
              className={`relative p-5 rounded-2xl border-2 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2563EB] ${
                selected
                  ? 'border-[#2563EB] bg-[#EFF6FF]/65 shadow-sm'
                  : 'border-[#EEF0F6] bg-white hover:border-slate-300'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-4 right-4 w-5 h-5 rounded-full flex items-center justify-center text-white text-xs ${
                  selected ? 'bg-[#2563EB]' : 'bg-slate-200'
                }`}
              >
                {selected && <Check className="w-3 h-3" />}
              </span>

              <div className="text-sm font-bold text-slate-900 pr-7">{m.name}</div>
              <div className="text-xs text-slate-500 mt-0.5">{providerName}</div>

              <div className="flex flex-wrap gap-1.5 mt-3">
                {m.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-full bg-white border border-slate-200/80 text-[10px] font-semibold text-slate-600"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 text-xs font-semibold text-[#2563EB]">
                ~${m.cost.toFixed(4)}/run · ~{m.time}m
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          EvalHub runs your selected prompts against all chosen models in parallel to compare accuracy, latency, cost, and safety side by side.
        </span>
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
          Continue: Evaluation Metrics <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
