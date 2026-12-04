import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { ToastProvider } from './components/Toast';
import { ScrollProgressBar, SOFT_EASE } from './components/MotionPrimitives';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import HowItWorks from './components/HowItWorks';
import FeaturedWork from './components/FeaturedWork';
import Services from './components/Services';
import CTASection from './components/CTASection';
import Footer from './components/Footer';
import EvaluateView from './components/views/EvaluateView';
import ResultsView from './components/views/ResultsView';
import DashboardView from './components/views/DashboardView';
import HistoryView from './components/views/HistoryView';

const PAGE_TITLES = {
  evaluate: 'New Evaluation',
  results: 'Evaluation Results',
  dashboard: 'Analytics Dashboard',
  history: 'Evaluation History',
};

export default function App() {
  const [activePage, setActivePage] = useState('home');
  const [selectedDataset, setSelectedDataset] = useState('enterprise-qa');

  const navigate = (page) => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEvaluation = (datasetId = 'enterprise-qa') => {
    setSelectedDataset(datasetId);
    navigate('evaluate');
  };

  const handleSearchSubmit = (q) => {
    const query = (q || '').trim().toLowerCase();
    if (!query) return;
    if (query.includes('eval') || query.includes('new')) navigate('evaluate');
    else if (query.includes('result') || query.includes('leader')) navigate('results');
    else if (query.includes('dash') || query.includes('chart')) navigate('dashboard');
    else navigate('history');
  };

  return (
    <ToastProvider>
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#1E3F8A] via-[#1B387C] to-[#152C65] text-[#1A2B3C]">
        <ScrollProgressBar />
        <Navbar
          activePage={activePage}
          onNavigate={navigate}
          onSearchSubmit={handleSearchSubmit}
        />

        {/* CloudThat Floating Rounded White Workspace Sheet */}
        <div className="flex-1 pt-[74px] pb-8 px-3 sm:px-6">
          <div className="max-w-[1380px] mx-auto relative">
            {/* Subtle stacked rim layer matching CloudThat .wrapper::before */}
            <div
              aria-hidden="true"
              className="hidden sm:block mx-auto w-[95%] h-4 bg-white/15 rounded-t-[24px] -mb-1"
            />

            <main className="bg-white rounded-[24px] sm:rounded-[30px] shadow-[0_24px_64px_rgba(6,14,40,0.35)] overflow-hidden min-h-[calc(100vh-140px)]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePage}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: SOFT_EASE }}
                >
                  {activePage !== 'home' && (
                    <div className="px-6 sm:px-10 pt-7 pb-4 border-b border-slate-100 flex items-center gap-3.5 bg-white">
                      <button
                        onClick={() => navigate('home')}
                        aria-label="Back to Home"
                        className="w-9 h-9 rounded-full border-2 border-[#1A2B3C] text-[#1A2B3C] hover:bg-[#1E3F8A] hover:border-[#1E3F8A] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <h1 className="text-2xl font-bold text-[#1E3F8A] tracking-tight">
                        {PAGE_TITLES[activePage] || 'EvalHub'}
                      </h1>
                    </div>
                  )}

                  {activePage === 'home' && (
                    <>
                      <Hero
                        onStartEvaluation={() => openEvaluation('enterprise-qa')}
                        onViewDashboard={() => navigate('dashboard')}
                      />
                      <HowItWorks />
                      <FeaturedWork onLaunchCaseStudy={(id) => openEvaluation(id)} />
                      <Services />
                      <CTASection onLaunch={() => openEvaluation('enterprise-qa')} />
                    </>
                  )}

                  {activePage === 'evaluate' && (
                    <EvaluateView
                      initialDataset={selectedDataset}
                      onViewResults={() => navigate('results')}
                    />
                  )}

                  {activePage === 'results' && <ResultsView />}

                  {activePage === 'dashboard' && (
                    <DashboardView
                      onNewEval={() => openEvaluation('enterprise-qa')}
                      onFullResults={() => navigate('results')}
                    />
                  )}

                  {activePage === 'history' && (
                    <HistoryView
                      onOpenResults={() => navigate('results')}
                      onNewEval={() => openEvaluation('enterprise-qa')}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>

        <Footer onNavigate={navigate} />
      </div>
    </ToastProvider>
  );
}
