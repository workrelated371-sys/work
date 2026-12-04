import { useState } from 'react';
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from 'framer-motion';
import { Menu, X, Search, ChevronRight, Bell } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'evaluate', label: 'New Evaluation' },
  { id: 'results', label: 'Results' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'history', label: 'History' },
];

export default function Navbar({
  activePage,
  onNavigate,
  searchQuery = '',
  onSearchSubmit,
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setScrolled(latest > 16);
  });

  const handleNav = (id) => {
    onNavigate(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(localSearch);
    }
  };

  const activeLabel = NAV_ITEMS.find((i) => i.id === activePage)?.label || 'Home';

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-[#19377E]/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(6,14,40,0.3)]'
          : 'bg-[#1E3F8A]'
      }`}
    >
      <div className="max-w-[1380px] mx-auto px-4 sm:px-7 h-[66px] flex items-center justify-between gap-4">
        {/* Left: White CloudThat Logo | Breadcrumb */}
        <div className="flex items-center gap-4 min-w-0">
          <button
            onClick={() => handleNav('home')}
            className="flex items-center gap-3 group cursor-pointer shrink-0"
          >
            <img
              src="/assets/cloudthat-logo-white.svg"
              alt="CloudThat"
              className="h-7 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>

          <span className="hidden sm:inline-block h-5 w-px bg-white/20" />

          <nav
            aria-label="breadcrumb"
            className="hidden sm:flex items-center gap-1.5 text-[13px] text-white/75 truncate"
          >
            <button
              onClick={() => handleNav('home')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Application
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-white/50 shrink-0" />
            <span className="font-semibold text-white truncate">
              EvalHub{activePage !== 'home' ? ` · ${activeLabel}` : ''}
            </span>
          </nav>
        </div>

        {/* Center: Clean Search Bar (matching screenshot) */}
        <form
          onSubmit={handleSearch}
          className="hidden lg:flex items-center relative w-full max-w-[300px]"
        >
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search projects or runs"
            className="w-full h-9 pl-3.5 pr-9 rounded-lg bg-white text-[#1A2B3C] placeholder:text-slate-400 text-[13px] outline-none shadow-sm focus:ring-2 focus:ring-white/40"
          />
          <button
            type="submit"
            aria-label="Search"
            className="absolute right-2.5 text-slate-500 hover:text-[#1E3F8A] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>

        {/* Right: Navigation Pills + Notification Icon */}
        <div className="flex items-center gap-1.5">
          <nav className="hidden md:flex items-center gap-1 mr-2">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNav(item.id)}
                  className={`relative px-3.5 py-1.5 text-[13px] font-medium rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#1E3F8A] font-semibold'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 bg-white rounded-lg -z-10 shadow-sm"
                    />
                  )}
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => handleNav('results')}
            aria-label="Evaluation Notifications"
            className="relative w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#E85555] ring-2 ring-[#1E3F8A]" />
          </button>

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-white hover:bg-white/15 cursor-pointer"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="md:hidden bg-[#19377E] border-t border-white/10 px-5 py-4 flex flex-col gap-1 overflow-hidden shadow-lg"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`text-left px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  activePage === item.id
                    ? 'bg-white text-[#1E3F8A] font-semibold'
                    : 'text-white/80 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
