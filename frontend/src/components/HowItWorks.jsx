import { Database, Cpu, BarChart3 } from 'lucide-react';
import { Reveal } from './MotionPrimitives';

const STEPS = [
  {
    num: '01',
    title: 'Choose a dataset.',
    desc: 'Pick a built-in benchmark or upload your own CSV or JSON prompts.',
    icon: Database,
  },
  {
    num: '02',
    title: 'Select the models you want to compare.',
    desc: 'Run the same prompts side by side across your chosen models.',
    icon: Cpu,
  },
  {
    num: '03',
    title: 'Review the results.',
    desc: 'Inspect answer quality, response speed, safety checks, and cost.',
    icon: BarChart3,
  },
];

export default function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="py-16 sm:py-20 bg-white scroll-mt-24"
    >
      <div className="max-w-[1100px] mx-auto px-6">
        <Reveal className="text-center max-w-[580px] mx-auto mb-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1A2B3C] tracking-tight">
            From prompts to results
          </h2>
          <p className="text-sm sm:text-base text-slate-500 mt-2">
            Choose a dataset, run your models, and review the results.
          </p>
        </Reveal>

        <div className="grid sm:grid-cols-3 gap-5">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="saas-box p-6 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#EBF3FA] text-[#1E3A8A] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-extrabold text-[#E85555]">
                    {step.num}
                  </span>
                </div>
                <h3 className="text-[15px] font-bold text-[#1A2B3C]">
                  {step.title}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
