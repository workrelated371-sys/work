import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Play, BarChart3, Zap } from 'lucide-react';
import { SOFT_EASE } from './MotionPrimitives';

export default function Hero({ onStartEvaluation, onViewDashboard }) {
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const contentY = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0]);
  const contentScale = useTransform(scrollYProgress, [0, 1], [1, 0.96]);
  const orb1Y = useTransform(scrollYProgress, [0, 1], [0, -120]);
  const orb2Y = useTransform(scrollYProgress, [0, 1], [0, 90]);

  return (
    <section
      id="hero"
      ref={heroRef}
      className="relative min-h-[78vh] flex items-center justify-center py-16 sm:py-20 overflow-hidden bg-[radial-gradient(circle_at_50%_12%,rgba(30,64,175,0.42)_0%,transparent_60%),radial-gradient(circle_at_85%_20%,rgba(232,85,85,0.16)_0%,transparent_44%),linear-gradient(180deg,#0C1028_0%,#111D4A_52%,#0B132B_100%)]"
    >
      {/* Subtle Architectural Grid + Parallax Orbs */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <motion.div
          style={{ y: orb1Y }}
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-36 -right-24 w-[620px] h-[620px] rounded-full bg-white/[0.03] border border-white/[0.06]"
        />
        <motion.div
          style={{ y: orb2Y }}
          animate={{ scale: [1, 1.07, 1] }}
          transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
          className="absolute -bottom-24 -left-20 w-[420px] h-[420px] rounded-full bg-[#E85555]/[0.10] blur-2xl"
        />
        <motion.div
          style={{ y: orb1Y }}
          className="hidden md:block absolute top-[38%] right-[16%] w-52 h-52 rounded-full bg-[#06B6D4]/15 blur-2xl"
        />
      </div>

      {/* Main Editorial Hero Content */}
      <motion.div
        style={{ y: contentY, opacity: contentOpacity, scale: contentScale }}
        className="relative z-10 max-w-[920px] mx-auto px-6 text-center flex flex-col items-center"
      >
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: SOFT_EASE }}
          className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-white/[0.08] border border-white/[0.18] text-white/95 text-[13px] font-medium mb-8 backdrop-blur-md"
        >
          <Zap className="w-3.5 h-3.5 text-[#E85555]" />
          <span>Powered by Amazon Bedrock</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.78, delay: 0.08, ease: SOFT_EASE }}
          className="text-[clamp(2.5rem,5.8vw,4.5rem)] font-extrabold text-white leading-[1.08] tracking-[-0.03em] mb-6"
        >
          Evaluate{' '}
          <span className="bg-gradient-to-r from-[#E85555] via-[#FF8A65] to-[#E85555] bg-[length:200%_auto] bg-clip-text text-transparent">
            AI Models
          </span>
          <br />
          at Enterprise Scale
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.78, delay: 0.16, ease: SOFT_EASE }}
          className="text-[17px] sm:text-[19px] text-white/75 max-w-[580px] leading-[1.6] mb-10 font-normal"
        >
          Benchmark foundation models across 150+ prompts for accuracy, latency, cost, and safety.
        </motion.p>

        {/* CloudThat Demo Rotating-Border Primary CTA + Glass Secondary CTA */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.24, ease: SOFT_EASE }}
          className="flex flex-wrap items-center justify-center gap-4"
        >
          <motion.button
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onStartEvaluation}
            className="rot-gradient-btn p-[2px] rounded-xl shadow-[0_12px_32px_rgba(30,58,138,0.45)] cursor-pointer"
          >
            <span className="rot-gradient-btn-inner inline-flex items-center gap-2.5 px-7 py-3.5 rounded-[10px] bg-gradient-to-r from-[#1E3A8A] to-[#23649C] hover:from-[#1A4E7A] hover:to-[#1E40AF] text-white text-[15px] font-semibold transition-colors">
              <Play className="w-4 h-4 fill-current" />
              Start Evaluation
            </span>
          </motion.button>

          <motion.button
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onViewDashboard}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-white/10 hover:bg-white text-white hover:text-[#1E3A8A] border-2 border-white/80 text-[15px] font-semibold backdrop-blur-md transition-all cursor-pointer"
          >
            <BarChart3 className="w-4 h-4" />
            View Dashboard
          </motion.button>
        </motion.div>
      </motion.div>
    </section>
  );
}
