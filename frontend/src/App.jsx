import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { ToastProvider } from './components/Toast';
import { ScrollProgressBar, SOFT_EASE } from './components/MotionPrimitives';
import Navbar from './components/Navbar';
import InnerSidebar from './components/InnerSidebar';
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
import PromptWorkbenchView from './components/views/PromptWorkbenchView';
import {
  ExperimentsView,
  DatasetsView,
  ModelsView,
  ReportsView,
  SettingsView,
  SupportView,
} from './components/dashboard/SubViews';

const PAGE_TITLES = {
  evaluate: 'New Evaluation',
  'prompt-workbench': 'Prompt Evaluator & Optimizer',
  results: 'Evaluation Results',
  dashboard: 'Dashboard',
  history: 'Evaluation History',
  datasets: 'Datasets',
  models: 'Models',
  experiments: 'Experiments',
  reports: 'Reports',
  settings: 'Settings',
  support: 'Support',
  faq: 'FAQ',
};

export default function App() {
  const [activePage, setActivePage] = useState('home');
  const [selectedDataset, setSelectedDataset] = useState('truthfulqa-golden');
  const [customDatasetMeta, setCustomDatasetMeta] = useState(null);
  const [evaluateStartPage, setEvaluateStartPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');

  const navigate = (page) => {
    if (page === 'evaluate') {
      setEvaluateStartPage(1);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEvaluation = (datasetId = 'truthfulqa-golden', startPage = 1, customMeta = null) => {
    setSelectedDataset(datasetId);
    setCustomDatasetMeta(datasetId === 'custom-upload' ? customMeta : null);
    setEvaluateStartPage(startPage);
    setActivePage('evaluate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchSubmit = (q) => {
    setSearchQuery(q || '');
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
          searchQuery={searchQuery}
          onSearchSubmit={handleSearchSubmit}
        />

        {/* CloudThat Outer Shell + Floating Rounded White Workspace Sheet */}
        <div className="flex-1 pt-[74px] pb-8 px-3 sm:px-6">
          <div className="max-w-[1420px] mx-auto relative">
            <div
              aria-hidden="true"
              className="hidden sm:block mx-auto w-[95%] h-4 bg-white/15 rounded-t-[24px] -mb-1"
            />

            <main className="bg-white rounded-[24px] sm:rounded-[30px] shadow-[0_24px_64px_rgba(6,14,40,0.35)] overflow-x-clip min-h-[calc(100vh-140px)] flex">
              {/* Left Sailido-Inspired Inner Sidebar */}
              <InnerSidebar activePage={activePage} onNavigate={navigate} />

              {/* Right Content Canvas */}
              <div className="flex-1 min-w-0 rounded-[24px] sm:rounded-[30px] lg:rounded-l-none overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activePage}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25, ease: SOFT_EASE }}
                  >
                    {activePage !== 'home' && (
                      <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-slate-100 flex items-center gap-3.5 bg-white">
                        <button
                          onClick={() => navigate('home')}
                          aria-label="Back to Home"
                          className="w-9 h-9 rounded-full border-2 border-[#1A2B3C] text-[#1A2B3C] hover:bg-[#1E3A8A] hover:border-[#1E3A8A] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <h1 className="text-2xl font-bold text-[#1E3A8A] tracking-tight">
                          {PAGE_TITLES[activePage] || 'EvalHub'}
                        </h1>
                      </div>
                    )}

                    {activePage === 'home' && (
                      <>
                        <Hero
                          onStartEvaluation={() => openEvaluation('truthfulqa-golden')}
                          onViewDashboard={() => navigate('dashboard')}
                        />
                        <HowItWorks />
                        <FeaturedWork onLaunchCaseStudy={(id) => openEvaluation(id)} />
                        <Services />
                        <CTASection onLaunch={() => openEvaluation('truthfulqa-golden')} />
                      </>
                    )}

                    {activePage === 'evaluate' && (
                      <EvaluateView
                        initialDataset={selectedDataset}
                        customDatasetMeta={customDatasetMeta}
                        initialPage={evaluateStartPage}
                        onViewResults={() => navigate('results')}
                        onOpenDatasets={() => navigate('datasets')}
                      />
                    )}

                    {activePage === 'results' && <ResultsView />}

                    {activePage === 'dashboard' && (
                      <DashboardView
                        searchQuery={searchQuery}
                        onNewEval={() => openEvaluation('truthfulqa-golden')}
                        onFullResults={() => navigate('results')}
                        onViewHistory={() => navigate('history')}
                      />
                    )}

                    {activePage === 'history' && (
                      <HistoryView
                        onOpenResults={() => navigate('results')}
                        onNewEval={() => openEvaluation('truthfulqa-golden')}
                      />
                    )}

                    {activePage === 'datasets' && (
                      <div className="p-6 sm:p-8 bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
                        <DatasetsView
                          selectedDataset={selectedDataset}
                          customDatasetMeta={customDatasetMeta}
                          onSelectForPrompts={(dsId, meta) =>
                            openEvaluation(dsId || 'truthfulqa-golden', 1, meta)
                          }
                          onContinueToModels={(dsId, meta) =>
                            openEvaluation(dsId || 'truthfulqa-golden', 1, meta)
                          }
                          onNewEval={(dsId, meta) =>
                            openEvaluation(dsId || 'truthfulqa-golden', 1, meta)
                          }
                        />
                      </div>
                    )}

                    {activePage === 'models' && (
                      <div className="p-6 sm:p-8 bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
                        <ModelsView />
                      </div>
                    )}

                    {activePage === 'experiments' && (
                      <div className="p-6 sm:p-8 bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
                        <ExperimentsView onNewEval={() => openEvaluation('truthfulqa-golden')} />
                      </div>
                    )}

                    {activePage === 'reports' && (
                      <div className="p-6 sm:p-8 bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
                        <ReportsView />
                      </div>
                    )}

                    {activePage === 'prompt-workbench' && <PromptWorkbenchView />}

                    {activePage === 'settings' && (
                      <div className="p-6 sm:p-8 bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
                        <SettingsView />
                      </div>
                    )}

                    {(activePage === 'support' || activePage === 'faq') && (
                      <div className="p-6 sm:p-8 bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
                        <SupportView />
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </main>
          </div>
        </div>

        <Footer onNavigate={navigate} />
      </div>
    </ToastProvider>
  );
}
