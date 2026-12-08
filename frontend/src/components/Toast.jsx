import { createContext, useContext, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, XCircle, AlertTriangle, Info } from 'lucide-react';

const ToastContext = createContext(null);

const ICONS = {
  success: { Icon: CheckCircle2, border: 'border-l-emerald-500', color: 'text-emerald-500' },
  error: { Icon: XCircle, border: 'border-l-[#E85555]', color: 'text-[#E85555]' },
  warning: { Icon: AlertTriangle, border: 'border-l-amber-500', color: 'text-amber-500' },
  info: { Icon: Info, border: 'border-l-[#23649C]', color: 'text-[#23649C]' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info', duration = 3500) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="fixed bottom-6 right-6 z-[200] flex flex-col gap-2.5 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => {
            const cfg = ICONS[t.type] || ICONS.info;
            const Icon = cfg.Icon;
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, x: 48, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 48, scale: 0.96 }}
                transition={{ duration: 0.25 }}
                className={`pointer-events-auto flex items-center gap-3 px-4 py-3.5 rounded-xl bg-white shadow-[0_12px_32px_rgba(12,16,40,0.14)] border border-slate-100 border-l-4 ${cfg.border} min-w-[290px] max-w-[400px]`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${cfg.color}`} />
                <span className="text-[13.5px] font-medium text-[#1A2B3C]">{t.message}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext) || (() => {});
}
