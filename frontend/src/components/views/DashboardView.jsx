import { useState, useEffect } from 'react';
import SummaryKpiCards from '../dashboard/SummaryKpiCards';
import EvaluationPerformanceChart from '../dashboard/EvaluationPerformanceChart';
import FailureAndModelsRow from '../dashboard/FailureAndModelsRow';
import RecentRunsTable from '../dashboard/RecentRunsTable';
import RightWidgetsRail from '../dashboard/RightWidgetsRail';
import { evalhubApi } from '../../services/evalhubApi';
import { downloadCSV } from '../../utils/downloads';
import { useToast } from '../Toast';

export default function DashboardView({
  searchQuery = '',
  onNewEval,
  onFullResults,
  onViewHistory,
}) {
  const showToast = useToast();
  const [metricsData, setMetricsData] = useState(null);
  const [trendsData, setTrendsData] = useState(null);
  const [liveRuns, setLiveRuns] = useState([]);
  const [comparisonRows, setComparisonRows] = useState([]);

  useEffect(() => {
    Promise.all([
      evalhubApi.getDashboardMetrics().catch(() => null),
      evalhubApi.getDashboardTrends().catch(() => null),
      evalhubApi.listRuns('', 20).catch(() => []),
      evalhubApi.getModelComparison().catch(() => ({ models: [] })),
    ]).then(([m, t, runs, cmp]) => {
      if (m) setMetricsData(m);
      if (t) setTrendsData({ ...t, timeline: t.timeline || t.score_timeline || [] });
      if (Array.isArray(runs) && runs.length > 0) setLiveRuns(runs);
      if (Array.isArray(cmp?.models) && cmp.models.length > 0) setComparisonRows(cmp.models);
    });
  }, []);

  const handleExport = () => {
    if (liveRuns.length === 0) {
      showToast('No evaluation runs to export yet.', 'info');
      return;
    }
    downloadCSV(liveRuns, 'evalhub-dashboard-report');
    showToast('Evaluation report exported as CSV', 'success');
  };

  return (
    <div className="bg-[#F7F8FC] min-h-[calc(100vh-210px)]">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-7">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-slate-500">
            Let&apos;s check your evaluation updates today
            {metricsData?.total_evaluations > 0 && (
              <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                Live Backend Synced ({metricsData.total_evaluations} evaluations)
              </span>
            )}
          </p>
        </div>

        {/* Sailido-Inspired Inner Layout inside CloudThat Sheet */}
        <div className="grid xl:grid-cols-12 gap-5 items-start">
          {/* Main Left/Center Analytics Column */}
          <div className="xl:col-span-9 space-y-5 min-w-0">
            <SummaryKpiCards metricsData={metricsData} />
            <EvaluationPerformanceChart trendsData={trendsData} />
            <FailureAndModelsRow
              comparisonRows={comparisonRows}
              onViewModels={onFullResults}
            />
            <RecentRunsTable
              searchQuery={searchQuery}
              liveRuns={liveRuns}
              onViewAll={onViewHistory || onFullResults}
              onSelectRun={onFullResults}
            />
          </div>

          {/* Right Action & Cost Breakdown Rail */}
          <div className="xl:col-span-3">
            <RightWidgetsRail
              comparisonRows={comparisonRows}
              metricsData={metricsData}
              onNewEvaluation={onNewEval}
              onCompareModels={onFullResults}
              onViewReports={handleExport}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
