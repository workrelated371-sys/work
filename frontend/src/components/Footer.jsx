export default function Footer({ onNavigate }) {
  const navLinks = [
    { id: 'home', label: 'Home' },
    { id: 'evaluate', label: 'New Evaluation' },
    { id: 'prompt-workbench', label: 'Prompt Studio' },
    { id: 'results', label: 'Results' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'history', label: 'History' },
  ];

  return (
    <footer className="bg-transparent text-white/80 pt-2 pb-10">
      <div className="max-w-[1380px] mx-auto px-6 sm:px-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6 pb-7 border-b border-white/10">
          <div className="flex items-center gap-3">
            <img
              src="/assets/cloudthat-logo-white.svg"
              alt="CloudThat"
              className="h-7 w-auto object-contain"
            />
            <span className="text-white/30 text-xl font-light">|</span>
            <span className="text-lg font-extrabold text-white tracking-tight">
              EvalHub
            </span>
          </div>

          <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13.5px]">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => {
                  onNavigate(link.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                {link.label}
              </button>
            ))}
            <a
              href="https://www.cloudthat.com/"
              target="_blank"
              rel="noreferrer"
              className="text-white/70 hover:text-white transition-colors"
            >
              CloudThat
            </a>
          </nav>
        </div>

        <div className="pt-6 text-center md:text-left text-xs text-white/45">
          &copy; 2026 CloudThat Technologies. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
