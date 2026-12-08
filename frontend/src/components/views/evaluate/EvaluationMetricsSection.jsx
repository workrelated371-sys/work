import { useState, useRef } from 'react';
import {
  Minus,
  Plus,
  UploadCloud,
  Check,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { EVALUATION_METRIC_GROUPS } from '../../../data/evaluationMetrics';
import { evalhubApi } from '../../../services/evalhubApi';

function parseCustomMetricsFile(fileName, text) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON syntax. Please upload a valid .json file.');
    }
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.metrics)
      ? parsed.metrics
      : null;

    if (!rawList || rawList.length === 0) {
      throw new Error('JSON must contain a non-empty array of metrics.');
    }

    const normalized = rawList
      .map((item, idx) => {
        if (typeof item === 'string' && item.trim()) {
          return {
            id: `custom-${Date.now()}-${idx}`,
            label: item.trim(),
            description: 'Custom evaluation metric.',
          };
        }
        if (item && typeof item === 'object') {
          const label = String(item.label || item.name || item.metric || '').trim();
          if (!label) return null;
          return {
            id: `custom-${Date.now()}-${idx}`,
            label,
            description:
              String(item.description || item.desc || '').trim() ||
              'Custom evaluation metric.',
          };
        }
        return null;
      })
      .filter(Boolean);

    if (normalized.length === 0) {
      throw new Error('No valid metrics found in JSON (expected "name" or "label").');
    }
    return normalized;
  }

  if (lower.endsWith('.csv')) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      throw new Error('CSV file is empty.');
    }

    const firstCols = lines[0].split(',').map((c) => c.trim().toLowerCase());
    const hasHeader =
      firstCols.includes('name') ||
      firstCols.includes('label') ||
      firstCols.includes('metric');
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const normalized = dataLines
      .map((line, idx) => {
        const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const label = cols[0];
        if (!label) return null;
        return {
          id: `custom-${Date.now()}-${idx}`,
          label,
          description: cols[1] || 'Custom evaluation metric.',
        };
      })
      .filter(Boolean);

    if (normalized.length === 0) {
      throw new Error('No valid metric rows found in CSV.');
    }
    return normalized;
  }

  throw new Error('Unsupported file format. Please upload a .json or .csv file.');
}

export default function EvaluationMetricsSection({
  selectedMetrics,
  onToggleMetric,
  customMetrics = [],
  onAddCustomMetrics,
  onRemoveCustomMetric,
}) {
  const fileInputRef = useRef(null);
  const [openGroups, setOpenGroups] = useState({
    quality: true,
    'responsible-ai': true,
    custom: true,
  });

  const [pendingFileName, setPendingFileName] = useState('');
  const [pendingMetrics, setPendingMetrics] = useState([]);
  const [uploadError, setUploadError] = useState('');

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleFileChange = async (file) => {
    setUploadError('');
    setPendingFileName('');
    setPendingMetrics([]);
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.json') && !lower.endsWith('.csv')) {
      setUploadError('Unsupported file format. Please select a .json or .csv file.');
      return;
    }
    if (file.size === 0) {
      setUploadError('The selected file is empty.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('File exceeds 5 MB limit.');
      return;
    }

    try {
      const apiRes = await evalhubApi.uploadCustomMetricsFile(file);
      const normalized = (apiRes.metrics || []).map((m) => ({
        id: m.metric_id,
        label: m.name,
        description: m.description || m.criteria || 'Custom evaluation metric.',
        criteria: m.criteria,
      }));
      if (normalized.length > 0) {
        setPendingFileName(file.name);
        setPendingMetrics(normalized);
        return;
      }
    } catch {
      // Fall back to local parser if backend rejects or is offline
    }

    try {
      const text = await file.text();
      const parsed = parseCustomMetricsFile(file.name, text);
      setPendingFileName(file.name);
      setPendingMetrics(parsed);
    } catch (err) {
      setUploadError(err.message || 'Failed to parse metrics file.');
    }
  };

  const handleConfirmAdd = () => {
    if (pendingMetrics.length === 0) return;
    onAddCustomMetrics?.(pendingMetrics);
    setPendingFileName('');
    setPendingMetrics([]);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCancelPending = () => {
    setPendingFileName('');
    setPendingMetrics([]);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-5">
      {EVALUATION_METRIC_GROUPS.map((group) => {
        const isOpen = openGroups[group.id] !== false;
        const groupSelectedCount = group.metrics.filter((m) =>
          selectedMetrics.includes(m.id)
        ).length;

        return (
          <div
            key={group.id}
            className="p-4 sm:p-5 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] space-y-4"
          >
            <div>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
                className="inline-flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
              >
                <span className="w-5 h-5 rounded bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                  {isOpen ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                </span>
                <span className="text-sm font-bold text-slate-900">
                  {group.title} ({groupSelectedCount}/{group.metrics.length})
                </span>
              </button>
              <p className="text-xs text-slate-500 mt-1.5 pl-7">{group.description}</p>
            </div>

            {isOpen && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 pl-1 sm:pl-7">
                {group.metrics.map((metric) => {
                  const checked = selectedMetrics.includes(metric.id);
                  const inputId = `metric-checkbox-${metric.id}`;
                  return (
                    <label
                      key={metric.id}
                      htmlFor={inputId}
                      className="flex items-start gap-2.5 cursor-pointer group"
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleMetric(metric.id)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] accent-[#2563EB] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] shrink-0"
                      />
                      <div>
                        <span className="block text-xs font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors">
                          {metric.label}
                        </span>
                        <span className="block text-[11px] leading-relaxed text-slate-500 mt-0.5">
                          {metric.description}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Added Custom Metrics Group */}
      {customMetrics.length > 0 && (
        <div className="p-4 sm:p-5 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-expanded={openGroups.custom !== false}
              onClick={() => toggleGroup('custom')}
              className="inline-flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
            >
              <span className="w-5 h-5 rounded bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                {openGroups.custom !== false ? (
                  <Minus className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
              </span>
              <span className="text-sm font-bold text-slate-900">
                Custom metrics ({customMetrics.filter((m) => selectedMetrics.includes(m.id)).length}/
                {customMetrics.length})
              </span>
            </button>
          </div>

          {openGroups.custom !== false && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 pl-1 sm:pl-7">
              {customMetrics.map((metric) => {
                const checked = selectedMetrics.includes(metric.id);
                const inputId = `metric-checkbox-${metric.id}`;
                return (
                  <div key={metric.id} className="flex items-start justify-between gap-2">
                    <label
                      htmlFor={inputId}
                      className="flex items-start gap-2.5 cursor-pointer group flex-1"
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleMetric(metric.id)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] accent-[#2563EB] cursor-pointer shrink-0"
                      />
                      <div>
                        <span className="block text-xs font-bold text-slate-900 group-hover:text-[#2563EB]">
                          {metric.label}
                        </span>
                        <span className="block text-[11px] leading-relaxed text-slate-500 mt-0.5">
                          {metric.description}
                        </span>
                      </div>
                    </label>
                    {onRemoveCustomMetric && (
                      <button
                        type="button"
                        aria-label={`Remove ${metric.label}`}
                        onClick={() => onRemoveCustomMetric(metric.id)}
                        className="p-1 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Upload Custom Metrics */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-dashed border-slate-300 space-y-3">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.csv"
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <UploadCloud className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div>
              <div className="text-xs font-bold text-slate-900">Upload custom metrics</div>
              <div className="text-[11px] text-slate-500">
                Upload a <span className="font-mono">.json</span> or{' '}
                <span className="font-mono">.csv</span> file to add custom scoring dimensions.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-bold cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" /> Choose JSON or CSV
          </button>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-600"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {pendingFileName && pendingMetrics.length > 0 && (
          <div className="p-3.5 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-bold text-slate-900">{pendingFileName}</span>
                <span className="text-slate-500 ml-2">
                  ({pendingMetrics.length} metric{pendingMetrics.length === 1 ? '' : 's'} detected)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelPending}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAdd}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> Add metrics
                </button>
              </div>
            </div>

            <ul className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {pendingMetrics.map((m) => (
                <li
                  key={m.id}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#EEF0F6] flex items-center justify-between gap-2"
                >
                  <span className="font-semibold text-slate-900">{m.label}</span>
                  <span className="text-[11px] text-slate-500 truncate max-w-[60%]">
                    {m.description}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
