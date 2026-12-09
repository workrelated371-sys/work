import { useState } from 'react';
import {
  LayoutGrid,
  PieChart,
  BarChart3,
  FileText,
  FlaskConical,
  Database,
  Cpu,
  ChevronDown,
  Wand2,
} from 'lucide-react';

const SHOW_PROMPT_STUDIO = false;

export default function InnerSidebar({ activePage, onNavigate }) {
  const [dashOpen, setDashOpen] = useState(true);

  const primaryItems = [
    { id: 'home', label: 'Overview', icon: LayoutGrid },
    { id: 'dashboard', label: 'Dashboard', icon: PieChart },
    { id: 'results', label: 'Analytics', icon: BarChart3 },
    { id: 'evaluate', label: 'New Evaluation', icon: FlaskConical },
    ...(SHOW_PROMPT_STUDIO
      ? [{ id: 'prompt-workbench', label: 'Prompt Studio', icon: Wand2 }]
      : []),
    { id: 'history', label: 'History', icon: FileText },
    { id: 'datasets', label: 'Datasets', icon: Database },
    { id: 'models', label: 'Models', icon: Cpu },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
  ];

  const renderBtn = (item) => {
    const Icon = item.icon;
    const isActive = activePage === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium transition-all cursor-pointer ${
          isActive
            ? 'bg-[#2563EB] text-white font-semibold shadow-[0_6px_16px_rgba(37,99,235,0.28)]'
            : 'text-slate-600 hover:bg-[#F3F5FA] hover:text-slate-900'
        }`}
      >
        <Icon
          className={`w-[17px] h-[17px] shrink-0 ${
            isActive ? 'text-white' : 'text-slate-400'
          }`}
        />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  return (
    <aside className="hidden lg:flex flex-col w-[240px] shrink-0 bg-white border-r border-[#EEF0F6] p-4 select-none sticky top-[74px] self-start max-h-[calc(100vh-90px)] overflow-y-auto rounded-l-[30px]">
      <div className="space-y-5">
        {/* Dashboards Group */}
        <div>
          <button
            type="button"
            onClick={() => setDashOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 text-[13px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid className="w-4 h-4 text-slate-400" />
              Dashboards
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                dashOpen ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>

          {dashOpen && (
            <nav className="mt-1 space-y-1">{primaryItems.map(renderBtn)}</nav>
          )}
        </div>
      </div>
    </aside>
  );
}
