import { useState } from 'react';
import { X, Play } from 'lucide-react';
import { DATASET_CATALOG, MODEL_PERFORMANCE_LIST } from '../../data/sailidoDashboardData';
import { useToast } from '../Toast';

export default function QuickEvalModal({ open, onClose, onCreated }) {
  const showToast = useToast();
  const [name, setName] = useState('RAG Accuracy Check');
  const [dataset, setDataset] = useState(DATASET_CATALOG[0].id);
  const [model, setModel] = useState(MODEL_PERFORMANCE_LIST[0].name);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    showToast(`Evaluation "${name}" launched on ${model}`, 'success');
    if (onCreated) onCreated();
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sailido-card w-full max-w-md p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Launch Evaluation</h3>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Run Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] text-sm outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Dataset Suite
            </label>
            <select
              value={dataset}
              onChange={(e) => setDataset(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] bg-white text-sm outline-none focus:border-[#2563EB]"
            >
              {DATASET_CATALOG.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.prompts} prompts)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Target Model
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] bg-white text-sm outline-none focus:border-[#2563EB]"
            >
              {MODEL_PERFORMANCE_LIST.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name} ({m.provider})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#EEF0F6] text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Run Evaluation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
