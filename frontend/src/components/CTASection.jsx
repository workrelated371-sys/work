import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Rocket, Cloud, Lock, TrendingUp } from 'lucide-react';
import { ScaleReveal } from './MotionPrimitives';

export default function CTASection({ onLaunch }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const glowY = useTransform(scrollYProgress, [0, 1], [-40, 40]);

  return (
    <section id="launch-cta" ref={ref} className="py-20 sm:py-28 bg-white scroll-mt-28">
      <div className="max-w-[1200px] mx-auto px-6">
        <ScaleReveal>
          <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1A4E7A] via-[#23649C] to-[#0C1028] p-10 sm:p-14 lg:p-16 shadow-[0_24px_64px_rgba(35,100,156,0.22)] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-10">
            <motion.div
              style={{ y: glowY }}
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 w-80 h-80 rounded-full bg-[#E85555]/20 blur-3xl"
            />

            <div className="relative z-10 max-w-[560px]">
              <h2 className="text-3xl sm:text-[38px] font-extrabold text-white leading-[1.15] tracking-tight mb-4">
                Ready to Evaluate Your AI Models?
              </h2>
              <p className="text-white/75 text-[16px] leading-relaxed mb-8">
                Start your first evaluation run in minutes.
              </p>
              <motion.button
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onLaunch}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-white text-[#23649C] hover:bg-[#EBF3FA] text-[15px] font-bold shadow-lg transition-colors cursor-pointer"
              >
                <Rocket className="w-4 h-4 text-[#E85555]" />
                Launch Evaluation
              </motion.button>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row lg:flex-col gap-3 w-full lg:w-auto shrink-0">
              {[
                { icon: Cloud, label: 'Amazon Bedrock Inference' },
                { icon: Lock, label: 'AWS Bedrock Guardrails' },
                { icon: TrendingUp, label: 'DynamoDB Run Telemetry' },
              ].map((badge) => {
                const Icon = badge.icon;
                return (
                  <motion.div
                    key={badge.label}
                    whileHover={{ x: 4 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center gap-3 px-5 py-3.5 rounded-xl bg-white/10 border border-white/20 text-white text-sm font-medium backdrop-blur-md"
                  >
                    <Icon className="w-4 h-4 text-[#E85555] shrink-0" />
                    <span>{badge.label}</span>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </ScaleReveal>
      </div>
    </section>
  );
}
