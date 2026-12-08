import { motion, useScroll, useSpring, useTransform, useInView } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

export const SOFT_EASE = [0.16, 1, 0.3, 1];

/** Thin, smooth scroll progress indicator pinned to the top of the viewport. */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <motion.div
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[3px] origin-left bg-gradient-to-r from-[#1E3A8A] via-[#23649C] to-[#E85555] z-[100] pointer-events-none"
    />
  );
}

/** Scroll-triggered fade + slide up reveal (once: true). */
export function Reveal({ children, delay = 0, y = 28, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.68, delay, ease: SOFT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Directional horizontal intro (matches CloudThat demo .intro-x). */
export function IntroX({ children, delay = 0, x = 36, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, x }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55, delay, ease: SOFT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Directional vertical intro (matches CloudThat demo .intro-y). */
export function IntroY({ children, delay = 0, y = 32, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55, delay, ease: SOFT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Soft scale + fade reveal tailored for case study cards and product mockups. */
export function ScaleReveal({ children, delay = 0, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.72, delay, ease: SOFT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Staggered container for grids and card groups. */
export function StaggerGroup({ children, className = '', staggerDelay = 0.08 }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '' }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 26 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.64, ease: SOFT_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** CloudThat Demo .report-box stacked KPI card with hover lift & trend pill. */
export function ReportBoxCard({
  icon: Icon,
  iconColor = 'text-[#23649C]',
  indicator,
  indicatorTone = 'teal',
  value,
  label,
}) {
  const pillMap = {
    teal: 'bg-[#0D9488] text-white',
    coral: 'bg-[#E85555] text-white',
    amber: 'bg-[#F59E0B] text-white',
    blue: 'bg-[#23649C] text-white',
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.25, ease: SOFT_EASE }}
      className="report-box mb-3"
    >
      <div className="report-box-inner saas-box p-5">
        <div className="flex items-center justify-between">
          {Icon && <Icon className={`w-7 h-7 ${iconColor}`} strokeWidth={1.75} />}
          {indicator && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                pillMap[indicatorTone] || pillMap.teal
              }`}
            >
              {indicator}
            </span>
          )}
        </div>
        <div className="text-[28px] font-extrabold text-[#1A2B3C] leading-none mt-5 tracking-tight">
          {value}
        </div>
        <div className="text-[13px] font-medium text-slate-500 mt-1.5">{label}</div>
      </div>
    </motion.div>
  );
}

/** Subtle parallax wrapper driven by scroll progress within the element's ref. */
export function ParallaxLayer({ children, offset = 36, className = '' }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
}

/** Scroll-scrubbed section divider line that expands gracefully as it enters view. */
export function ScrollDivider({ className = '' }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 92%', 'end 55%'],
  });
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 24 });

  return (
    <div ref={ref} className={`max-w-[1200px] mx-auto px-6 ${className}`}>
      <motion.div
        style={{ scaleX }}
        className="h-px origin-left bg-gradient-to-r from-[#1E3A8A]/40 via-[#23649C]/40 to-transparent"
      />
    </div>
  );
}

/** Smooth number count-up triggered once when scrolled into view. */
export function AnimatedNumber({ value, prefix = '', suffix = '', decimals = 0, duration = 1100 }) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 0.4 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!isInView) return;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(value * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isInView, value, duration]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();
  return (
    <span ref={ref}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/** Interactive spotlight card with cursor-reactive radial sheen on desktop. */
export function SpotlightCard({ children, className = '' }) {
  const cardRef = useRef(null);

  const handleMouseMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`group relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{
          background:
            'radial-gradient(320px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(30, 58, 138, 0.08), transparent 65%)',
        }}
      />
      <div className="relative z-10 h-full flex flex-col justify-between">{children}</div>
    </div>
  );
}
