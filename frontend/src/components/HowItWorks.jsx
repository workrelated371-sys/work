import { useRef } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { KeyRound, Database, Cpu, ShieldCheck, Sparkles, BarChart3 } from 'lucide-react';
import { PIPELINE_STEPS } from '../data/evalhubData';
import { Reveal, SpotlightCard, StaggerGroup, StaggerItem } from './MotionPrimitives';

const ICONS = { KeyRound, Database, Cpu, ShieldCheck, Sparkles, BarChart3 };

export default function HowItWorks() {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 70%', 'end 60%'],
  });
  const pipelineFill = useSpring(scrollYProgress, { stiffness: 130, damping: 24 });

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      className="py-24 sm:py-32 bg-white scroll-mt-28"
    >
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Sticky Left Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-32">
            <Reveal>
              <span className="inline-block px-3.5 py-1 rounded-full bg-[#EBF3FA] text-[#1E3A8A] text-[11px] font-bold uppercase tracking-[0.14em] mb-4">
                Evaluation Pipeline
              </span>
              <h2 className="text-3xl sm:text-[42px] font-extrabold text-[#1A2B3C] leading-[1.14] tracking-[-0.025em] mb-5">
                How EvalHub Works
              </h2>
              <p className="text-[16px] text-slate-500 leading-[1.7] mb-8">
                An automated AWS pipeline from S3 datasets to Bedrock inference and Claude Haiku 4.5 scoring.
              </p>

              {/* Scroll-linked pipeline progress bar */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 mb-2">
                  <span>Pipeline Flow</span>
                  <span className="text-[#1E3A8A]">6 Stages</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <motion.div
                    style={{ scaleX: pipelineFill }}
                    className="h-full origin-left rounded-full bg-gradient-to-r from-[#1E3A8A] via-[#23649C] to-[#0D9488]"
                  />
                </div>
              </div>
            </Reveal>
          </div>

          {/* Staggered Right Cards with CloudThat .saas-box */}
          <StaggerGroup
            staggerDelay={0.07}
            className="lg:col-span-7 grid sm:grid-cols-2 gap-5"
          >
            {PIPELINE_STEPS.map((step) => {
              const Icon = ICONS[step.icon] || Sparkles;
              return (
                <StaggerItem key={step.num}>
                  <SpotlightCard className="saas-box h-full p-7 hover:shadow-[0_14px_38px_rgba(30,58,138,0.12)] hover:border-[#23649C]/40 hover:-translate-y-1 transition-all duration-300">
                    <div>
                      <div className="flex items-center justify-between mb-5">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#EBF3FA] to-[#D6E8F7] text-[#1E3A8A] flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-extrabold tracking-[0.14em] text-[#E85555]">
                          {step.num}
                        </span>
                      </div>
                      <h3 className="text-[16px] font-bold text-[#1A2B3C]">
                        {step.title}
                      </h3>
                    </div>
                  </SpotlightCard>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        </div>
      </div>
    </section>
  );
}
