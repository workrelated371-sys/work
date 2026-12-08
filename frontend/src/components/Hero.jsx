import { motion } from 'framer-motion';
import { Play, ArrowDown, CheckCircle2, Gauge, ShieldCheck } from 'lucide-react';
import { SOFT_EASE } from './MotionPrimitives';

const HERO_HIGHLIGHTS = [
  {
    icon: CheckCircle2,
    title: 'Quality & Accuracy',
    desc: 'Score responses against your selected criteria and metrics.',
  },
  {
    icon: Gauge,
    title: 'Speed & Cost',
    desc: 'Compare response latency and estimated cost per run.',
  },
  {
    icon: ShieldCheck,
    title: 'Safety & Guardrails',
    desc: 'Review outputs against your active safety and PII policies.',
  },
];

export default function Hero({ onStartEvaluation }) {
  const scrollToSteps = (e) => {
    e.preventDefault();
    const el = document.getElementById('how-it-works');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      id="hero"
      className="relative py-20 sm:py-24 overflow-hidden bg-[radial-gradient(circle_at_50%_12%,rgba(30,64,175,0.42)_0%,transparent_60%),linear-gradient(180deg,#0C1028_0%,#111D4A_60%,#0B132B_100%)]"
    >
      <div className="relative z-10 max-w-[1040px] mx-auto px-6 text-center flex flex-col items-center">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: SOFT_EASE }}
          className="text-[clamp(2.3rem,5.2vw,4rem)] font-extrabold text-white leading-[1.1] tracking-[-0.03em] mb-5"
        >
          Find the{' '}
          <span className="bg-gradient-to-r from-[#E85555] via-[#FF8A65] to-[#E85555] bg-clip-text text-transparent">
            right model
          </span>{' '}
          for the job.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.08, ease: SOFT_EASE }}
          className="text-base sm:text-lg text-white/80 max-w-[580px] leading-relaxed mb-8"
        >
          Compare AI models on the same prompts to see how they perform on quality, speed, safety, and cost.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.16, ease: SOFT_EASE }}
          className="flex flex-wrap items-center justify-center gap-5 mb-12"
        >
          <button
            type="button"
            onClick={onStartEvaluation}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[15px] font-semibold shadow-[0_12px_30px_rgba(37,99,235,0.35)] transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Start an evaluation
          </button>

          <a
            href="#how-it-works"
            onClick={scrollToSteps}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/80 hover:text-white transition-colors"
          >
            How it works <ArrowDown className="w-4 h-4" />
          </a>
        </motion.div>

        {/* Three Core Evaluation Dimensions */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.22, ease: SOFT_EASE }}
          className="w-full max-w-[820px] grid sm:grid-cols-3 gap-3.5 text-left"
        >
          {HERO_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl bg-white/[0.06] border border-white/[0.12] p-4 backdrop-blur-sm"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <Icon className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="text-xs font-bold text-white">{item.title}</span>
                </div>
                <p className="text-[11px] text-white/70 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
