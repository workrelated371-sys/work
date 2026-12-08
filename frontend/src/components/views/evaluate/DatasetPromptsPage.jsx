import { useRef, useState } from 'react';
import {
  Database,
  Thermometer,
  UploadCloud,
  ArrowRight,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { DATASET_META } from '../../../data/evalhubData';

export default function DatasetPromptsPage({
  evalName,
  setEvalName,
  evalDesc,
  setEvalDesc,
  systemPrompt,
  setSystemPrompt,
  dataset,
  uploadedFile,
  customUploadedCount,
  onFileProcess,
  promptCount,
  onContinue,
  onOpenDatasets,
}) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <section
      aria-labelledby="page-dataset-heading"
      className="sailido-card p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F3F9]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
            <div>
            <h2 id="page-dataset-heading" className="text-lg font-bold text-slate-900">
              Dataset &amp; Prompts
            </h2>
            <p className="text-xs text-slate-500">
              Configure evaluation name, dataset, and system prompt.
            </p>
          </div>
        </div>
      </div>

      {/* Evaluation Name */}
      <div>
        <label
          htmlFor="eval-name-input"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Evaluation Name <span className="text-red-500">*</span>
        </label>
        <input
          id="eval-name-input"
          type="text"
          required
          value={evalName}
          onChange={(e) => setEvalName(e.target.value)}
          placeholder="e.g. Q4-2026 Bedrock Benchmark"
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] bg-white text-sm outline-none focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB]/25"
        />
      </div>

      {/* Dataset + Collapsible Dataset details */}
      <div className="p-4 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-700">
              Dataset <span className="text-red-500">*</span>{' '}
              <span className="font-bold text-slate-900 ml-1">
                {DATASET_META[dataset]?.title || dataset || 'None'}
              </span>
            </div>
            {DATASET_META[dataset] && (
              <p className="text-xs text-slate-500 mt-0.5">
                {DATASET_META[dataset].desc}
              </p>
            )}
          </div>
          {onOpenDatasets && (
            <button
              type="button"
              onClick={onOpenDatasets}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2563EB] shrink-0"
            >
              Choose Dataset <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {DATASET_META[dataset] && (
          <div className="pt-2 border-t border-[#E6EAF4]">
            <button
              type="button"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
            >
              {detailsOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              Dataset details
            </button>

            {detailsOpen && (
              <div className="flex flex-wrap gap-4 mt-2.5 text-[11px] text-slate-600 font-medium">
                <span className="font-mono text-slate-800">{DATASET_META[dataset].path}</span>
                <span className="text-[#2563EB] font-semibold">
                  {(DATASET_META[dataset].prompts || promptCount).toLocaleString()} Prompts Available
                </span>
                {DATASET_META[dataset].creativity && (
                  <span className="inline-flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5 text-[#2563EB]" />
                    {DATASET_META[dataset].creativity}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* System Prompt */}
      <div>
        <label
          htmlFor="system-prompt-input"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          System Prompt
        </label>
        <textarea
          id="system-prompt-input"
          rows={2}
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
          placeholder="Instructions sent to every candidate model before the user prompt..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#EEF0F6] bg-white text-xs sm:text-sm outline-none focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB]/25"
        />
      </div>

      {dataset === 'custom-upload' && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            onFileProcess(e.dataTransfer.files[0]);
          }}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
            dragActive
              ? 'border-[#2563EB] bg-[#EFF6FF]'
              : 'border-slate-200 hover:border-[#2563EB]'
          }`}
        >
          <UploadCloud className="w-8 h-8 mx-auto text-[#2563EB] mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            {uploadedFile
              ? `${uploadedFile.name} loaded (${customUploadedCount} prompt${
                  customUploadedCount > 1 ? 's' : ''
                })`
              : 'Drop your .json or .csv prompt file here, or click to browse'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Supports single prompt JSON or full JSON/CSV dataset (max 10MB)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.jsonl,.csv"
            className="hidden"
            onChange={(e) => onFileProcess(e.target.files[0])}
          />
        </div>
      )}

      <div className="pt-2 flex justify-end border-t border-[#F1F3F9]">
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2563EB]"
        >
          Continue: Candidate Models <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
