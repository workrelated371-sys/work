import { useState } from 'react';
import { motion } from 'framer-motion';
import { Database, Play } from 'lucide-react';
import { CASE_STUDIES } from '../data/evalhubData';
import { Reveal, ScaleReveal, SOFT_EASE } from './MotionPrimitives';

export default function FeaturedWork({ onLaunchCaseStudy }) {
  const [selectedId, setSelectedId] = useState(CASE_STUDIES[0].id);

  const activeStudy =
    CASE_STUDIES.find((s) => s.id === selectedId) || CASE_STUDIES[0];

  return (
    <section
      id="featured-work"
      className="py-20 sm:py-24 bg-[#F8FAFC] border-y border-slate-200/70 scroll-mt-24"
    >
      <div className="max-w-[1200px] mx-auto px-6">
        <Reveal className="mb-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E3A8A] tracking-tight">
            Featured Evaluations
          </h2>
        </Reveal>

        <div className="grid lg:grid-cols-12 gap-7 items-start">
          {/* Left Column: 4 Benchmark Suite Cards */}
          <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-1 gap-3">
            {CASE_STUDIES.map((study) => {
              const isSelected = study.id === activeStudy.id;
              return (
                <button
                  key={study.id}
                  type="button"
                  onClick={() => setSelectedId(study.id)}
                  className={`w-full text-left p-4 rounded-xl bg-white flex items-center gap-3 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-2 border-[#2563EB] shadow-[0_8px_24px_rgba(37,99,235,0.12)]'
                      : 'border border-slate-200 hover:border-[#2563EB]/60 shadow-sm'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-[#EBF3FA] text-[#1E3A8A]'
                        : 'bg-[#F1F5F9] text-slate-500'
                    }`}
                  >
                    <Database className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1E3A8A] truncate">
                      {study.id}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      150 Prompts
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Center Column: Selected Suite Preview */}
          <ScaleReveal className="lg:col-span-5">
            <motion.div
              key={activeStudy.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: SOFT_EASE }}
              className="saas-box p-6 sm:p-7 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E3A8A] bg-[#EBF3FA] px-3 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
                    {activeStudy.id}
                  </span>
                  <span className="text-sm font-extrabold text-[#0D9488]">
                    {activeStudy.metric}
                  </span>
                </div>

                <h3 className="text-lg font-extrabold text-[#1A2B3C] mb-5">
                  {activeStudy.title}
                </h3>

                <div className="space-y-2.5 mb-6">
                  {activeStudy.mockup.rows.map((row) => (
                    <div
                      key={row.model}
                      className="bg-[#F8FAFC] rounded-xl px-4 py-3 border border-slate-200/70 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="font-semibold text-[#1A2B3C] truncate">
                        {row.model}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="w-20 h-1.5 rounded-full bg-slate-200 overflow-hidden hidden sm:block">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${row.score}%`,
                              backgroundColor: activeStudy.accent,
                            }}
                          />
                        </div>
                        <span className="font-bold text-[#1E3A8A]">{row.score}%</span>
                        <span className="text-slate-400 font-medium">{row.latency}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-center">
                <button
                  onClick={() => onLaunchCaseStudy(activeStudy.id)}
                  className="px-5 py-2.5 rounded-lg border border-[#2563EB] text-[#1E3A8A] hover:bg-[#EBF3FA] text-xs font-bold transition-colors cursor-pointer"
                >
                  Open in Evaluation Wizard
                </button>
              </div>
            </motion.div>
          </ScaleReveal>

          {/* Right Column: Clean Action Card */}
          <div className="lg:col-span-4">
            <div className="saas-box p-6 flex items-center justify-between gap-4">
              <div>
                <div className="text-base font-bold text-[#1E3A8A]">Evaluation</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {activeStudy.metric} · {activeStudy.metricLabel}
                </div>
              </div>
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onLaunchCaseStudy(activeStudy.id)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#1E40AF] text-white text-xs font-bold shadow-sm cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Run Benchmark
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
