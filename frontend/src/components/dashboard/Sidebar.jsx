import { useState } from 'react';
import {
  LayoutDashboard,
  FlaskConical,
  Database,
  Cpu,
  CheckSquare,
  FileBarChart2,
  Settings,
  LifeBuoy,
  ChevronLeft,
  LogOut,
  X,
  Sparkles,
  Wand2,
} from 'lucide-react';

const MENU_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'experiments', label: 'Experiments', icon: FlaskConical },
  { id: 'prompt-workbench', label: 'Prompt Studio', icon: Wand2 },
  { id: 'datasets', label: 'Datasets', icon: Database },
  { id: 'models', label: 'Models', icon: Cpu },
  { id: 'evaluations', label: 'Evaluations', icon: CheckSquare },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
];

const HELP_ITEMS = [
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'support', label: 'Support', icon: LifeBuoy },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  onNewEval,
}) {
  const [showPromo, setShowPromo] = useState(true);

  const handleSelect = (id) => {
    onSelectTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  const renderNavItem = (item) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        onClick={() => handleSelect(item.id)}
        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium transition-all cursor-pointer ${
          isActive
            ? 'bg-[#2563EB] text-white font-semibold shadow-[0_6px_16px_rgba(37,99,235,0.28)]'
            : 'text-slate-600 hover:bg-[#F3F5FA] hover:text-slate-900'
        }`}
      >
        <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
        <span>{item.label}</span>
      </button>
    );
  };

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-[#EEF0F6] w-[248px] select-none">
      {/* Logo Header */}
      <div className="h-[74px] px-5 flex items-center justify-between border-b border-[#F1F3F9]">
        <button
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <img
            src="/assets/cloudthat-logo-blue.png"
            alt="CloudThat"
            className="h-7 w-auto object-contain"
          />
          <span className="h-4 w-px bg-slate-200" />
          <span className="text-[17px] font-extrabold tracking-tight text-slate-900">
            EvalHub<span className="text-[#2563EB]">.</span>
          </span>
        </button>

        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          aria-label="Close sidebar"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Lists */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Menu
          </div>
          <nav className="space-y-1">{MENU_ITEMS.map(renderNavItem)}</nav>
        </div>

        <div>
          <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Help
          </div>
          <nav className="space-y-1">{HELP_ITEMS.map(renderNavItem)}</nav>
        </div>

        {/* Subtle Feature Banner matching Sailido Sidebar Card */}
        {showPromo && (
          <div className="rounded-2xl bg-[#F7F8FC] border border-[#EEF0F6] p-4 relative">
            <button
              onClick={() => setShowPromo(false)}
              aria-label="Dismiss notice"
              className="absolute top-2.5 right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mb-2.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="text-xs font-bold text-slate-800">
              Judge v4.5 Active
            </div>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
              Automated hallucination &amp; RAG retrieval scoring across all model runs.
            </p>
            <div className="flex items-center gap-2 mt-3">
              <button
                onClick={onNewEval}
                className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold cursor-pointer transition-colors"
              >
                New Eval
              </button>
              <button
                onClick={() => setShowPromo(false)}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom User Profile */}
      <div className="p-4 border-t border-[#F1F3F9]">
        <div className="flex items-center justify-between gap-2.5 px-2 py-1.5 rounded-xl hover:bg-[#F7F8FC] transition-colors">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white font-bold text-xs flex items-center justify-center shrink-0">
              CT
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-slate-900 truncate">
                Alex Mercer
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                alex@cloudthat.com
              </div>
            </div>
          </div>
          <button
            onClick={() => handleSelect('settings')}
            title="Account settings"
            className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0 z-30">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
