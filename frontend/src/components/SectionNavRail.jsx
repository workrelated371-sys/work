import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

export const LANDING_SECTIONS = [
  { id: 'hero', label: 'Overview' },
  { id: 'how-it-works', label: 'Pipeline' },
  { id: 'featured-work', label: 'Evaluations' },
  { id: 'services', label: 'Capabilities' },
  { id: 'launch-cta', label: 'Get Started' },
];

export function useActiveSection(enabled = true) {
  const [activeId, setActiveId] = useState('hero');

  useEffect(() => {
    if (!enabled) return;

    const updateActive = () => {
      const scrollPos = window.scrollY + window.innerHeight * 0.35;
      let current = LANDING_SECTIONS[0].id;
      for (const sec of LANDING_SECTIONS) {
        const el = document.getElementById(sec.id);
        if (el && el.offsetTop <= scrollPos) {
          current = sec.id;
        }
      }
      setActiveId(current);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    return () => window.removeEventListener('scroll', updateActive);
  }, [enabled]);

  return activeId;
}

export function scrollToSectionId(id) {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export default function SectionNavRail({ activeId }) {
  return (
    <aside
      aria-label="Section navigation"
      className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-2.5"
    >
      {LANDING_SECTIONS.map((sec) => {
        const isActive = activeId === sec.id;
        return (
          <button
            key={sec.id}
            onClick={() => scrollToSectionId(sec.id)}
            className="group flex items-center gap-2.5 py-1 cursor-pointer"
          >
            <span
              className={`text-[11px] font-semibold tracking-wide px-2.5 py-1 rounded-full transition-all duration-200 ${
                isActive
                  ? 'opacity-100 translate-x-0 bg-[#0C1028] text-white shadow-sm'
                  : 'opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 bg-white/90 text-[#1A2B3C] border border-slate-200 shadow-sm'
              }`}
            >
              {sec.label}
            </span>
            <span className="relative flex items-center justify-center w-4 h-4">
              {isActive && (
                <motion.span
                  layoutId="rail-active-ring"
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="absolute inset-0 rounded-full border-2 border-[#E85555]"
                />
              )}
              <span
                className={`rounded-full transition-all duration-200 ${
                  isActive
                    ? 'w-2 h-2 bg-[#23649C]'
                    : 'w-1.5 h-1.5 bg-slate-300 group-hover:bg-[#23649C]'
                }`}
              />
            </span>
          </button>
        );
      })}
    </aside>
  );
}
