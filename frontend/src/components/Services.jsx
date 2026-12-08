import { Layers, Gauge, DollarSign, ShieldAlert, Sparkles, FileDown } from 'lucide-react';
import { SERVICES } from '../data/evalhubData';
import { Reveal, SpotlightCard, StaggerGroup, StaggerItem } from './MotionPrimitives';

const SERVICE_ICONS = {
  Layers,
  Gauge,
  DollarSign,
  ShieldAlert,
  Sparkles,
  FileDown,
};

export default function Services() {
  return (
    <section
      id="services"
      className="py-24 sm:py-32 bg-white scroll-mt-28"
    >
      <div className="max-w-[1200px] mx-auto px-6">
        <Reveal className="text-center max-w-[680px] mx-auto mb-14">
          <span className="inline-block px-3.5 py-1 rounded-full bg-[#EBF3FA] text-[#1E3A8A] text-[11px] font-bold uppercase tracking-[0.14em] mb-4">
            Features
          </span>
          <h2 className="text-3xl sm:text-[44px] font-extrabold text-[#1A2B3C] leading-[1.14] tracking-[-0.025em]">
            Everything You Need to Evaluate AI
          </h2>
        </Reveal>

        <StaggerGroup staggerDelay={0.07} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {SERVICES.map((svc) => {
            const Icon = SERVICE_ICONS[svc.icon] || Layers;
            return (
              <StaggerItem key={svc.title}>
                <div className="report-box h-full">
                  <SpotlightCard className="report-box-inner saas-box h-full p-8 !rounded-2xl hover:shadow-[0_18px_46px_rgba(30,58,138,0.12)] hover:border-[#23649C]/40 hover:-translate-y-1 transition-all duration-300">
                    <div>
                      <div className="flex items-center justify-between mb-6">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-[#23649C] text-white flex items-center justify-center shadow-[0_8px_20px_rgba(30,58,138,0.22)] transition-transform duration-300 group-hover:scale-105">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#0D9488] bg-[#0D9488]/10 px-3 py-1 rounded-full">
                          {svc.tag}
                        </span>
                      </div>
                      <h3 className="text-[18px] font-bold text-[#1A2B3C]">
                        {svc.title}
                      </h3>
                      <p className="text-sm text-slate-500 leading-relaxed mt-2.5">
                        {svc.desc}
                      </p>
                    </div>
                  </SpotlightCard>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </div>
    </section>
  );
}
