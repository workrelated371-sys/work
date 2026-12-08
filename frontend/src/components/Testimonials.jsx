import { Quote } from 'lucide-react';
import { TESTIMONIALS } from '../data/evalhubData';
import {
  Reveal,
  ScrollDivider,
  SpotlightCard,
  StaggerGroup,
  StaggerItem,
} from './MotionPrimitives';

export default function Testimonials() {
  return (
    <section id="impact" className="py-24 sm:py-32 bg-white scroll-mt-28">
      <div className="max-w-[1200px] mx-auto px-6">
        <Reveal className="max-w-[680px] mb-14">
          <span className="inline-block px-3.5 py-1 rounded-full bg-[#FDEAEA] text-[#E85555] text-[11px] font-bold uppercase tracking-[0.14em] mb-4">
            Enterprise Impact
          </span>
          <h2 className="text-3xl sm:text-[44px] font-extrabold text-[#1A2B3C] leading-[1.12] tracking-[-0.025em]">
            Trusted by Cloud &amp; AI Teams
          </h2>
        </Reveal>

        <StaggerGroup staggerDelay={0.1} className="grid md:grid-cols-3 gap-7">
          {TESTIMONIALS.map((item) => (
            <StaggerItem key={item.author}>
              <SpotlightCard className="h-full p-8 rounded-3xl bg-[#F5F8FC] border border-slate-200/70 hover:bg-white hover:border-[#23649C]/35 hover:shadow-[0_18px_46px_rgba(35,100,156,0.10)] hover:-translate-y-1 transition-all duration-300">
                <div>
                  <div className="flex items-center justify-between mb-6 pb-6 border-b border-slate-200/80">
                    <div>
                      <span className="block text-4xl font-extrabold text-[#23649C] tracking-tight leading-none">
                        {item.metric}
                      </span>
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400 mt-1.5">
                        {item.metricLabel}
                      </span>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#E85555] transition-transform duration-300 group-hover:scale-110">
                      <Quote className="w-4 h-4" />
                    </div>
                  </div>

                  <p className="text-[15px] text-[#1A2B3C]/90 leading-[1.75] mb-8 font-normal">
                    “{item.quote}”
                  </p>
                </div>

                <div>
                  <div className="text-sm font-bold text-[#1A2B3C]">{item.author}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{item.role}</div>
                </div>
              </SpotlightCard>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>

      <ScrollDivider className="mt-24" />
    </section>
  );
}
