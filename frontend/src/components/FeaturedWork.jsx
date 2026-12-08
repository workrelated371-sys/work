import { Database, UploadCloud, ArrowRight, Info } from 'lucide-react';
import { DATASET_CATALOG } from '../data/sailidoDashboardData';
import { Reveal } from './MotionPrimitives';

export default function FeaturedWork({ onLaunchCaseStudy }) {
  return (
    <section
      id="featured-work"
      className="py-16 sm:py-20 bg-[#F8FAFC] border-y border-slate-200/70 scroll-mt-24"
    >
      <div className="max-w-[1100px] mx-auto px-6 space-y-8">
        <Reveal className="max-w-[620px]">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E3A8A] tracking-tight">
            Choose a benchmark
          </h2>
          <p className="text-sm sm:text-base text-slate-500 mt-2 leading-relaxed">
            Start with a curated evaluation dataset or upload your own prompts.
          </p>
        </Reveal>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DATASET_CATALOG.map((ds) => (
            <div
              key={ds.id}
              className="saas-box p-5 flex flex-col justify-between gap-4 bg-white"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EBF3FA] text-[#1E3A8A] flex items-center justify-center shrink-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                    {ds.prompts.toLocaleString()} prompts
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#1A2B3C]">{ds.name}</h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {ds.domain}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onLaunchCaseStudy(ds.id)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline cursor-pointer w-fit"
              >
                Use this dataset <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {/* Custom Dataset Upload Card */}
          <div className="saas-box p-5 flex flex-col justify-between gap-4 bg-white border-dashed border-slate-300">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <UploadCloud className="w-4 h-4" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[11px] font-semibold text-[#2563EB]">
                  CSV / JSON
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#1A2B3C]">
                Upload custom dataset
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Bring your own CSV or JSON prompts to test models on your specific use case.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onLaunchCaseStudy('custom-upload')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline cursor-pointer w-fit"
            >
              Upload dataset <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Small Trust Note */}
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-white border border-slate-200/80 text-xs text-slate-500">
          <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          <span>
            Evaluation results depend on the dataset, models, and scoring settings you choose.
          </span>
        </div>
      </div>
    </section>
  );
}
