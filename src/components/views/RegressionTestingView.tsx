import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  GitCompareArrows,
  Loader2,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiRequestConfig,
  ApiResponseResult,
  HttpMethod,
  RegressionBaseline,
  RegressionDiffItem,
  RegressionDiffReport,
} from '../../types/sentinel';
import {
  createId,
  executeHttpRequest,
  formatDateTime,
  formatDuration,
  getMethodColorClass,
} from '../../utils/httpClient';
import { compareResponses, formatDiffValue } from '../../utils/regressionDiff';
import { JsonCodeView } from '../shared/JsonCodeView';

interface RegressionTestingViewProps {
  baselines: RegressionBaseline[];
  timeoutMs: number;
  onSaveBaseline: (
    baseline: Omit<RegressionBaseline, 'id' | 'createdAt' | 'lastComparedAt' | 'lastComparison'>
  ) => RegressionBaseline;
  onUpdateIgnoredPaths: (baselineId: string, ignoredPaths: string[]) => void;
  onRecordComparison: (baselineId: string, report: RegressionDiffReport) => void;
  onDeleteBaseline: (baselineId: string) => void;
  onRecordHistory: (request: ApiRequestConfig, response: ApiResponseResult) => void;
}

export const RegressionTestingView: React.FC<RegressionTestingViewProps> = ({
  baselines,
  timeoutMs,
  onSaveBaseline,
  onUpdateIgnoredPaths,
  onRecordComparison,
  onDeleteBaseline,
  onRecordHistory,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(baselines[0]?.id ?? null);
  const [isComparing, setIsComparing] = useState(false);
  const [newIgnorePath, setNewIgnorePath] = useState('');
  const [showBaselineBody, setShowBaselineBody] = useState(false);

  // Manual JSON comparison state (allows testing diff detection even offline)
  const [showManualCompare, setShowManualCompare] = useState(false);
  const [manualStatus, setManualStatus] = useState('200');
  const [manualJson, setManualJson] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  // New Baseline modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createMethod, setCreateMethod] = useState<HttpMethod>('GET');
  const [createUrl, setCreateUrl] = useState('https://jsonplaceholder.typicode.com/posts/1');
  const [createReqBody, setCreateReqBody] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  // Store the latest raw current response for instant re-diff when toggling ignored paths
  const [latestCurrentPayload, setLatestCurrentPayload] = useState<{
    baselineId: string;
    status: number | null;
    raw: string;
    json: unknown | null;
    durationMs: number;
    mode: 'live' | 'manual';
  } | null>(null);

  const selected = baselines.find((b) => b.id === selectedId) ?? baselines[0] ?? null;

  const recomputeIfAvailable = (baseline: RegressionBaseline, nextIgnored: string[]) => {
    if (latestCurrentPayload && latestCurrentPayload.baselineId === baseline.id) {
      const updatedReport = compareResponses({
        baselineStatus: baseline.baselineStatus,
        currentStatus: latestCurrentPayload.status,
        baselineJson: baseline.baselineJson,
        currentJson: latestCurrentPayload.json,
        baselineRaw: baseline.baselineBodyRaw,
        currentRaw: latestCurrentPayload.raw,
        ignoredPaths: nextIgnored,
        durationMs: latestCurrentPayload.durationMs,
        mode: latestCurrentPayload.mode,
      });
      onRecordComparison(baseline.id, updatedReport);
    }
  };

  const handleRunLiveComparison = async () => {
    if (!selected || isComparing) return;
    setIsComparing(true);
    const res = await executeHttpRequest(selected.request, { timeoutMs });
    onRecordHistory(selected.request, res);

    const report = compareResponses({
      baselineStatus: selected.baselineStatus,
      currentStatus: res.status,
      baselineJson: selected.baselineJson,
      currentJson: res.parsedJson,
      baselineRaw: selected.baselineBodyRaw,
      currentRaw: res.rawBody,
      ignoredPaths: selected.ignoredPaths,
      durationMs: res.durationMs,
      errorMessage: res.status === null ? res.errorMessage : undefined,
      mode: 'live',
    });

    setLatestCurrentPayload({
      baselineId: selected.id,
      status: res.status,
      raw: res.rawBody,
      json: res.parsedJson,
      durationMs: res.durationMs,
      mode: 'live',
    });

    onRecordComparison(selected.id, report);
    setIsComparing(false);
  };

  const handleOpenManualCompare = () => {
    if (!selected) return;
    setManualStatus(String(selected.baselineStatus));
    setManualJson(selected.baselineBodyRaw);
    setManualError(null);
    setShowManualCompare(true);
  };

  const handleRunManualComparison = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setManualError(null);

    const statusNum = Number.parseInt(manualStatus, 10);
    if (Number.isNaN(statusNum) || statusNum < 100 || statusNum > 599) {
      setManualError('Enter a valid HTTP status code between 100 and 599.');
      return;
    }

    let parsedCurrent: unknown | null = null;
    if (manualJson.trim()) {
      try {
        parsedCurrent = JSON.parse(manualJson);
      } catch (err) {
        setManualError(
          `Candidate JSON syntax error: ${err instanceof Error ? err.message : 'Invalid JSON'}`
        );
        return;
      }
    }

    const report = compareResponses({
      baselineStatus: selected.baselineStatus,
      currentStatus: statusNum,
      baselineJson: selected.baselineJson,
      currentJson: parsedCurrent,
      baselineRaw: selected.baselineBodyRaw,
      currentRaw: manualJson,
      ignoredPaths: selected.ignoredPaths,
      durationMs: 0,
      mode: 'manual',
    });

    setLatestCurrentPayload({
      baselineId: selected.id,
      status: statusNum,
      raw: manualJson,
      json: parsedCurrent,
      durationMs: 0,
      mode: 'manual',
    });

    onRecordComparison(selected.id, report);
    setShowManualCompare(false);
  };

  const handleAddIgnorePath = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const cleaned = newIgnorePath.trim();
    if (!cleaned) return;
    if (!selected.ignoredPaths.includes(cleaned)) {
      const next = [...selected.ignoredPaths, cleaned];
      onUpdateIgnoredPaths(selected.id, next);
      recomputeIfAvailable(selected, next);
    }
    setNewIgnorePath('');
  };

  const handleRemoveIgnorePath = (pathToRemove: string) => {
    if (!selected) return;
    const next = selected.ignoredPaths.filter((p) => p !== pathToRemove);
    onUpdateIgnoredPaths(selected.id, next);
    recomputeIfAvailable(selected, next);
  };

  const handleToggleDiffIgnore = (diff: RegressionDiffItem) => {
    if (!selected) return;
    const next = diff.ignored
      ? selected.ignoredPaths.filter((p) => p !== diff.path)
      : Array.from(new Set([...selected.ignoredPaths, diff.path]));
    onUpdateIgnoredPaths(selected.id, next);
    recomputeIfAvailable(selected, next);
  };

  const handleCaptureNewBaseline = async (e: React.FormEvent) => {
    e.preventDefault();
    setCaptureError(null);
    setIsCapturing(true);

    const reqConfig: ApiRequestConfig = {
      id: createId('req'),
      name: createName.trim() || 'Captured Baseline',
      method: createMethod,
      url: createUrl.trim(),
      params: [],
      headers: [{ id: createId('h'), key: 'Accept', value: 'application/json', enabled: true }],
      body: createReqBody,
    };

    const res = await executeHttpRequest(reqConfig, { timeoutMs });
    setIsCapturing(false);

    if (res.status === null) {
      setCaptureError(res.errorMessage || 'Failed to capture baseline from endpoint.');
      return;
    }

    onRecordHistory(reqConfig, res);
    const created = onSaveBaseline({
      name: createName.trim() || `${createMethod} ${createUrl.trim()}`,
      request: reqConfig,
      baselineStatus: res.status,
      baselineBodyRaw: res.isJson ? JSON.stringify(res.parsedJson, null, 2) : res.rawBody,
      baselineJson: res.parsedJson,
      ignoredPaths: [],
    });

    setSelectedId(created.id);
    setCreateName('');
    setCreateReqBody('');
    setShowCreateModal(false);
  };

  const getDiffKindLabel = (kind: RegressionDiffItem['kind']) => {
    switch (kind) {
      case 'added':
        return { label: 'Added', cls: 'text-emerald-600 dark:text-emerald-400' };
      case 'removed':
        return { label: 'Removed', cls: 'text-red-600 dark:text-red-400' };
      case 'type_changed':
        return { label: 'Type Changed', cls: 'text-violet-600 dark:text-violet-400' };
      case 'changed':
        return { label: 'Modified', cls: 'text-amber-600 dark:text-amber-400' };
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Contract Regression Testing
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Capture baseline responses, re-run endpoints, ignore volatile JSON paths, and inspect structural differences.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCaptureError(null);
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Capture Baseline
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Saved Baselines List */}
        <aside className="lg:col-span-4 border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-[#222630] text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Saved Baselines ({baselines.length})
          </div>

          {baselines.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No regression baselines saved yet. Capture a baseline here or save one from API Tester.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-[#222630]">
              {baselines.map((b) => {
                const isSelected = selected?.id === b.id;
                const cmp = b.lastComparison;

                return (
                  <div
                    key={b.id}
                    className={`px-4 py-3 flex items-start justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-blue-500/8 dark:bg-blue-500/12'
                        : 'hover:bg-zinc-50 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(b.id);
                        setShowManualCompare(false);
                      }}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {b.name}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                        <span className={getMethodColorClass(b.request.method)}>
                          {b.request.method}
                        </span>
                        <span className="truncate">{b.request.url}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                        HTTP {b.baselineStatus}
                        {b.isSample ? ' · Sample' : ''}
                        {cmp ? (
                          <span
                            className={`ml-1.5 font-semibold ${
                              cmp.passed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            · {cmp.passed ? 'Matched' : `${cmp.meaningfulChangeCount} diffs`}
                          </span>
                        ) : (
                          ' · Not compared'
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteBaseline(b.id)}
                      aria-label={`Delete baseline ${b.name}`}
                      className="p-1 text-zinc-400 hover:text-red-500 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Baseline Comparison Workspace */}
        <section className="lg:col-span-8 space-y-4">
          {!selected ? (
            <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Select or capture a baseline to run contract regression checks.
            </div>
          ) : (
            <>
              {/* Selected Baseline Overview & Actions */}
              <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {selected.name}
                    </h2>
                    <div className="mt-1 text-xs font-mono text-zinc-500 dark:text-zinc-400 break-all">
                      <span className={`font-semibold mr-2 ${getMethodColorClass(selected.request.method)}`}>
                        {selected.request.method}
                      </span>
                      {selected.request.url}
                    </div>
                    <div className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      Baseline HTTP {selected.baselineStatus} · Captured {formatDateTime(selected.createdAt)}
                      {selected.isSample ? ' · Sample' : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleOpenManualCompare}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
                    >
                      <GitCompareArrows className="w-3.5 h-3.5" />
                      Compare Custom JSON
                    </button>
                    <button
                      type="button"
                      onClick={handleRunLiveComparison}
                      disabled={isComparing}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap"
                    >
                      {isComparing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      Run & Compare
                    </button>
                  </div>
                </div>

                {/* Ignored JSON Paths Manager */}
                <div className="pt-3 border-t border-zinc-200 dark:border-[#222630] space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Ignored JSON Paths
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBaselineBody((v) => !v)}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline self-start sm:self-auto"
                    >
                      {showBaselineBody ? 'Hide Baseline Snapshot' : 'View Baseline Snapshot'}
                    </button>
                  </div>

                  <form onSubmit={handleAddIgnorePath} className="flex gap-2">
                    <input
                      type="text"
                      value={newIgnorePath}
                      onChange={(e) => setNewIgnorePath(e.target.value)}
                      placeholder="e.g. $.timestamp, $.items[*].updatedAt, requestId"
                      className="flex-1 px-3 py-1.5 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md whitespace-nowrap"
                    >
                      Ignore Path
                    </button>
                  </form>

                  {selected.ignoredPaths.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-mono">
                      {selected.ignoredPaths.map((path) => (
                        <span
                          key={path}
                          className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300"
                        >
                          <span>{path}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveIgnorePath(path)}
                            aria-label={`Stop ignoring ${path}`}
                            className="text-zinc-400 hover:text-red-500"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {showBaselineBody && (
                  <div className="border border-zinc-200 dark:border-[#222630] rounded-md bg-zinc-50 dark:bg-[#0C0D10] overflow-hidden">
                    {selected.baselineJson !== null ? (
                      <JsonCodeView data={selected.baselineJson} maxHeightClass="max-h-[260px]" />
                    ) : (
                      <pre className="p-3 text-xs font-mono whitespace-pre-wrap text-zinc-800 dark:text-zinc-200 max-h-[260px] overflow-auto">
                        {selected.baselineBodyRaw}
                      </pre>
                    )}
                  </div>
                )}
              </div>

              {/* Manual Custom JSON Comparison Panel */}
              {showManualCompare && (
                <form
                  onSubmit={handleRunManualComparison}
                  className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Compare Candidate Response Against Baseline
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowManualCompare(false)}
                      className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {manualError && (
                    <div className="px-3 py-2 text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded">
                      {manualError}
                    </div>
                  )}

                  <div className="flex items-center gap-3">
                    <label className="text-xs text-zinc-600 dark:text-zinc-400">
                      Candidate HTTP Status
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={599}
                      value={manualStatus}
                      onChange={(e) => setManualStatus(e.target.value)}
                      className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  <textarea
                    rows={8}
                    value={manualJson}
                    onChange={(e) => setManualJson(e.target.value)}
                    spellCheck={false}
                    className="w-full p-3 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                  />

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowManualCompare(false)}
                      className="px-3 py-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md"
                    >
                      Compute Difference Report
                    </button>
                  </div>
                </form>
              )}

              {/* Structured Difference Report */}
              {selected.lastComparison && (
                <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-[#222630] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {selected.lastComparison.passed ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            No Regressions Detected
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                          <span className="text-sm font-semibold text-red-700 dark:text-red-400">
                            Regression Detected
                          </span>
                        </>
                      )}
                    </div>

                    <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {selected.lastComparison.mode === 'live'
                        ? `Live · ${formatDuration(selected.lastComparison.durationMs)}`
                        : 'Manual Candidate'}{' '}
                      · Meaningful diffs: {selected.lastComparison.meaningfulChangeCount} · Ignored:{' '}
                      {selected.lastComparison.ignoredCount}
                    </div>
                  </div>

                  {selected.lastComparison.errorMessage && (
                    <div className="p-4 text-xs text-red-600 dark:text-red-400 bg-red-500/8">
                      {selected.lastComparison.errorMessage}
                    </div>
                  )}

                  {selected.lastComparison.statusChanged && !selected.lastComparison.errorMessage && (
                    <div className="px-5 py-3 bg-red-500/8 border-b border-zinc-200 dark:border-[#222630] text-xs font-mono">
                      <span className="font-semibold text-red-600 dark:text-red-400">
                        Status Code Changed:
                      </span>{' '}
                      Baseline HTTP {selected.lastComparison.baselineStatus} → Current HTTP{' '}
                      {selected.lastComparison.currentStatus}
                    </div>
                  )}

                  {!selected.lastComparison.errorMessage &&
                    selected.lastComparison.diffs.length === 0 && (
                      <div className="p-5 text-xs text-zinc-600 dark:text-zinc-400">
                        Current response matches the saved baseline identically.
                      </div>
                    )}

                  {selected.lastComparison.diffs.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-zinc-200 dark:border-[#222630] text-[11px] text-zinc-500 dark:text-zinc-400">
                            <th className="py-2.5 pl-5 pr-3">JSON Path</th>
                            <th className="py-2.5 px-3">Change</th>
                            <th className="py-2.5 px-3">Baseline</th>
                            <th className="py-2.5 px-3">Current</th>
                            <th className="py-2.5 pl-3 pr-5 text-right">Filter</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 dark:divide-[#222630] font-mono">
                          {selected.lastComparison.diffs.map((diff) => {
                            const meta = getDiffKindLabel(diff.kind);
                            return (
                              <tr
                                key={`${diff.path}-${diff.kind}`}
                                className={diff.ignored ? 'opacity-45' : ''}
                              >
                                <td className="py-2.5 pl-5 pr-3 text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                  {diff.path}
                                </td>
                                <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${meta.cls}`}>
                                  {meta.label}
                                  {diff.ignored ? ' (Ignored)' : ''}
                                </td>
                                <td className="py-2.5 px-3 text-zinc-600 dark:text-zinc-400 max-w-[200px] truncate">
                                  {diff.kind === 'added' ? '—' : formatDiffValue(diff.before)}
                                </td>
                                <td className="py-2.5 px-3 text-zinc-900 dark:text-zinc-100 max-w-[200px] truncate">
                                  {diff.kind === 'removed' ? '—' : formatDiffValue(diff.after)}
                                </td>
                                <td className="py-2.5 pl-3 pr-5 text-right font-sans">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleDiffIgnore(diff)}
                                    className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                    {diff.ignored ? 'Unignore' : 'Ignore'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Capture New Baseline Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCaptureNewBaseline}
            className="w-full max-w-lg border border-zinc-200 dark:border-[#2A2F3D] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Capture Live Regression Baseline
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close dialog"
                className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {captureError && (
              <div className="px-3 py-2 text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded">
                {captureError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                  Baseline Name
                </label>
                <input
                  type="text"
                  required
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="e.g. Users API v1 Baseline"
                  className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-[110px_1fr] gap-2">
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                    Method
                  </label>
                  <select
                    value={createMethod}
                    onChange={(e) => setCreateMethod(e.target.value as HttpMethod)}
                    className="w-full px-2.5 py-2 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                    Endpoint URL
                  </label>
                  <input
                    type="url"
                    required
                    value={createUrl}
                    onChange={(e) => setCreateUrl(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              {createMethod !== 'GET' && createMethod !== 'DELETE' && (
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                    JSON Request Body (optional)
                  </label>
                  <textarea
                    rows={4}
                    value={createReqBody}
                    onChange={(e) => setCreateReqBody(e.target.value)}
                    spellCheck={false}
                    className="w-full p-2.5 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-3.5 py-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCapturing}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md"
              >
                {isCapturing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Fetch & Save Baseline
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
