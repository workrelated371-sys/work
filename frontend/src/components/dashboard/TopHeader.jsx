import { useState } from 'react';
import {
  Search,
  Bell,
  Heart,
  Gift,
  ChevronDown,
  Menu,
  CheckCircle2,
} from 'lucide-react';

const TITLES = {
  dashboard: { title: 'Dashboard', sub: "Let's check your evaluation updates today" },
  experiments: { title: 'Experiments', sub: 'Compare prompt variants and A/B test runs' },
  datasets: { title: 'Datasets', sub: 'Manage golden benchmark suites & ground truth' },
  models: { title: 'Models', sub: 'Inspect foundation model quality, speed, and cost' },
  evaluations: { title: 'Evaluations', sub: 'Browse all historical & active LLM benchmark runs' },
  reports: { title: 'Reports', sub: 'Export executive summaries and safety audit logs' },
  settings: { title: 'Settings', sub: 'Configure API keys, judge defaults, and alerts' },
  support: { title: 'Support', sub: 'Documentation, SDK snippets, and CloudThat help' },
};

export default function TopHeader({
  activeTab,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  onNavigate,
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const meta = TITLES[activeTab] || TITLES.dashboard;

  return (
    <header className="sticky top-0 z-20 bg-[#F7F8FC]/90 backdrop-blur-md border-b border-[#EEF0F6] px-5 sm:px-8 h-[74px] flex items-center justify-between gap-4">
      {/* Left: Mobile Trigger + Title & Subtitle */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-xl bg-white border border-[#EEF0F6] text-slate-600 hover:text-slate-900 cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-[22px] font-bold text-slate-900 tracking-tight leading-tight truncate">
            {meta.title}
          </h1>
          <p className="text-[12px] text-slate-400 hidden sm:block truncate">
            {meta.sub}
          </p>
        </div>
      </div>

      {/* Center: Search Input with ⌘K */}
      <div className="hidden md:flex items-center relative w-full max-w-[340px]">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search runs, models, datasets..."
          className="w-full h-10 pl-10 pr-14 rounded-xl bg-white border border-[#EEF0F6] text-[13px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10 transition-all"
        />
        <span className="absolute right-3 px-1.5 py-0.5 rounded bg-[#F7F8FC] border border-slate-200 text-[10px] font-semibold text-slate-400">
          ⌘ K
        </span>
      </div>

      {/* Right: Icons + Profile Dropdown */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative">
          <button
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative w-10 h-10 rounded-full bg-white border border-[#EEF0F6] flex items-center justify-center text-slate-500 hover:text-[#2563EB] hover:border-blue-200 transition-colors cursor-pointer"
          >
            <Bell className="w-[18px] h-[18px]" />
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#F59E0B] text-white text-[10px] font-bold flex items-center justify-center">
              2
            </span>
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-72 sailido-card p-3 space-y-2 z-40">
              <div className="text-xs font-bold text-slate-800 px-1">
                Recent Notifications
              </div>
              <div className="p-2.5 rounded-xl bg-[#F7F8FC] text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-800">EVAL-9042 Completed</div>
                  <div className="text-slate-400 text-[11px]">
                    Claude Haiku 4.5 scored 95.2% on Enterprise RAG
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F7F8FC] text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-800">Cost Alert Healthy</div>
                  <div className="text-slate-400 text-[11px]">
                    Monthly spend is 14% below forecast
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <button
          onClick={() => onNavigate('models')}
          aria-label="Starred models"
          className="hidden sm:flex w-10 h-10 rounded-full bg-white border border-[#EEF0F6] items-center justify-center text-slate-500 hover:text-[#2563EB] transition-colors cursor-pointer"
        >
          <Heart className="w-[18px] h-[18px]" />
        </button>

        <button
          onClick={() => onNavigate('reports')}
          aria-label="Reports & releases"
          className="hidden sm:flex w-10 h-10 rounded-full bg-white border border-[#EEF0F6] items-center justify-center text-slate-500 hover:text-[#2563EB] transition-colors cursor-pointer"
        >
          <Gift className="w-[18px] h-[18px]" />
        </button>

        {/* User Profile Dropdown */}
        <div className="relative pl-1">
          <button
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 py-1 pl-1 pr-2 rounded-full hover:bg-white transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white font-bold text-xs flex items-center justify-center shadow-sm">
              CT
            </div>
            <div className="hidden xl:block text-left">
              <div className="text-[13px] font-bold text-slate-900 leading-tight">
                Alex Mercer
              </div>
              <div className="text-[11px] text-slate-400 leading-tight">
                alex@cloudthat.com
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-48 sailido-card p-1.5 z-40 text-xs">
              {['dashboard', 'evaluations', 'reports', 'settings'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => {
                    onNavigate(tab);
                    setProfileOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg capitalize font-medium text-slate-700 hover:bg-[#EFF6FF] hover:text-[#2563EB] cursor-pointer"
                >
                  {tab}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
