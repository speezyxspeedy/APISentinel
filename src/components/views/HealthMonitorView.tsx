import React, { useEffect, useState } from 'react';
import {
  Info,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import { HttpMethod, MonitorEndpoint } from '../../types/sentinel';
import {
  formatDateTime,
  formatDuration,
  formatTimestamp,
  getStatusColorClass,
} from '../../utils/httpClient';

interface HealthMonitorViewProps {
  monitors: MonitorEndpoint[];
  isMonitoringActive: boolean;
  onToggleMonitoring: (active: boolean) => void;
  intervalSec: number;
  onChangeInterval: (seconds: number) => void;
  checkingMonitorIds: Record<string, boolean>;
  nextCheckAt: number | null;
  onAddMonitor: (input: {
    name: string;
    url: string;
    method: HttpMethod;
    expectedStatus: number;
  }) => void;
  onDeleteMonitor: (id: string) => void;
  onCheckSingle: (id: string) => void;
  onCheckAll: () => void;
}

const INTERVAL_OPTIONS = [
  { value: 10, label: 'Every 10s' },
  { value: 30, label: 'Every 30s' },
  { value: 60, label: 'Every 60s' },
  { value: 120, label: 'Every 2m' },
  { value: 300, label: 'Every 5m' },
];

export const HealthMonitorView: React.FC<HealthMonitorViewProps> = ({
  monitors,
  isMonitoringActive,
  onToggleMonitoring,
  intervalSec,
  onChangeInterval,
  checkingMonitorIds,
  nextCheckAt,
  onAddMonitor,
  onDeleteMonitor,
  onCheckSingle,
  onCheckAll,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [expectedStatus, setExpectedStatus] = useState('200');
  const [formError, setFormError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);

  useEffect(() => {
    if (!isMonitoringActive || !nextCheckAt) {
      setCountdownSec(null);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((nextCheckAt - Date.now()) / 1000));
      setCountdownSec(remaining);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [isMonitoringActive, nextCheckAt]);

  const anyChecking = Object.keys(checkingMonitorIds).length > 0;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Endpoint name is required.');
      return;
    }

    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setFormError('URL must use http:// or https://.');
        return;
      }
    } catch {
      setFormError('Enter a valid URL (e.g., https://jsonplaceholder.typicode.com/posts/1).');
      return;
    }

    const code = Number.parseInt(expectedStatus, 10);
    if (Number.isNaN(code) || code < 100 || code > 599) {
      setFormError('Expected HTTP status must be between 100 and 599.');
      return;
    }

    onAddMonitor({
      name: name.trim(),
      url: url.trim(),
      method,
      expectedStatus: code,
    });

    setName('');
    setUrl('');
    setExpectedStatus('200');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            API Health Monitor
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Probe endpoint availability, response latency, and status codes directly from your browser session.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={intervalSec}
            onChange={(e) => onChangeInterval(Number(e.target.value))}
            aria-label="Monitoring interval"
            className="px-3 py-2 text-xs bg-white dark:bg-[#111318] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-blue-500"
          >
            {INTERVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {isMonitoringActive ? (
            <button
              type="button"
              onClick={() => onToggleMonitoring(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-red-600 hover:bg-red-500 text-white rounded-md transition-colors whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop Monitoring
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onToggleMonitoring(true)}
              disabled={monitors.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-md transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Start Monitoring
            </button>
          )}

          <button
            type="button"
            onClick={onCheckAll}
            disabled={monitors.length === 0 || anyChecking}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${anyChecking ? 'animate-spin' : ''}`} />
            Check All
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Endpoint
          </button>
        </div>
      </div>

      {/* Transparent Client-Side Execution Scope Banner */}
      <div className="px-4 py-3 border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-start gap-2.5 text-zinc-600 dark:text-zinc-400">
          <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <span>
            Browser-session monitoring: Periodic checks run only while this API Sentinel tab remains open and stop automatically when closed. Target servers must allow browser CORS.
          </span>
        </div>

        <div className="font-mono tabular-nums shrink-0 text-xs flex items-center gap-2">
          {isMonitoringActive ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" aria-hidden="true" />
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                Active{countdownSec !== null ? ` · next in ${countdownSec}s` : ' · probing'}
              </span>
            </>
          ) : (
            <span className="text-zinc-500 dark:text-zinc-400">Stopped (manual checks only)</span>
          )}
        </div>
      </div>

      {/* Add Endpoint Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-4 space-y-3"
        >
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Add Monitored Endpoint
          </div>

          {formError && (
            <div className="px-3 py-2 text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Production Health"
                className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">URL</label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://api.example.com/health"
                className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as HttpMethod)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                Expected Status
              </label>
              <input
                type="number"
                min={100}
                max={599}
                value={expectedStatus}
                onChange={(e) => setExpectedStatus(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md"
            >
              Save Endpoint
            </button>
          </div>
        </form>
      )}

      {/* Endpoints Table */}
      <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
        {monitors.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              No monitored endpoints configured
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Add an endpoint URL to check its availability and track latency history.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-[#222630]">
            {monitors.map((mon) => {
              const isChecking = Boolean(checkingMonitorIds[mon.id]);
              const isExpanded = expandedId === mon.id;
              const passCount = mon.history.filter((h) => h.ok).length;
              const availPct =
                mon.history.length > 0 ? Math.round((passCount / mon.history.length) * 100) : null;

              return (
                <div key={mon.id} className="p-4 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {mon.name}
                        </span>
                        <span
                          className={`text-xs font-mono font-medium ${
                            mon.isHealthy === null
                              ? 'text-zinc-500 dark:text-zinc-400'
                              : mon.isHealthy
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {mon.isHealthy === null
                            ? 'Not Checked'
                            : mon.isHealthy
                            ? 'Healthy'
                            : 'Failing'}
                        </span>
                        {mon.isSample && (
                          <span className="text-[11px] text-amber-600 dark:text-amber-400">
                            · Sample history
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                        {mon.method} {mon.url}
                      </div>
                      {mon.lastError && (
                        <div className="mt-1 text-xs text-red-600 dark:text-red-400">
                          {mon.lastError}
                        </div>
                      )}
                    </div>

                    {/* Metrics & Actions */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono tabular-nums shrink-0">
                      <div>
                        <div className="text-[10px] font-sans text-zinc-500 dark:text-zinc-400">
                          Status
                        </div>
                        <div className={getStatusColorClass(mon.latestStatus)}>
                          {mon.latestStatus !== null
                            ? `HTTP ${mon.latestStatus}`
                            : mon.lastCheckedAt
                            ? 'Error'
                            : '—'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-sans text-zinc-500 dark:text-zinc-400">
                          Latency
                        </div>
                        <div className="text-zinc-800 dark:text-zinc-200">
                          {formatDuration(mon.latestDurationMs)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-sans text-zinc-500 dark:text-zinc-400">
                          Availability
                        </div>
                        <div className="text-zinc-800 dark:text-zinc-200">
                          {availPct !== null ? `${availPct}%` : '—'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-sans text-zinc-500 dark:text-zinc-400">
                          Last Checked
                        </div>
                        <div className="text-zinc-600 dark:text-zinc-400">
                          {formatTimestamp(mon.lastCheckedAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 font-sans">
                        <button
                          type="button"
                          onClick={() => onCheckSingle(mon.id)}
                          disabled={isChecking}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-zinc-100 dark:bg-[#1A1E29] hover:bg-zinc-200 dark:hover:bg-[#252A38] text-zinc-800 dark:text-zinc-100 rounded transition-colors whitespace-nowrap"
                        >
                          {isChecking ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          Check
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : mon.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 rounded whitespace-nowrap"
                        >
                          {isExpanded ? 'Hide Log' : `History (${mon.history.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMonitor(mon.id)}
                          aria-label={`Delete monitor ${mon.name}`}
                          className="p-1.5 text-zinc-400 hover:text-red-500 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Compact availability tick bar */}
                  {mon.history.length > 0 && (
                    <div className="flex items-center gap-1 pt-1" aria-label="Recent check ticks">
                      {mon.history.slice(-24).map((chk) => (
                        <div
                          key={chk.id}
                          title={`${formatDateTime(chk.timestamp)} · ${
                            chk.ok ? `HTTP ${chk.status}` : chk.errorMessage || 'Failed'
                          } · ${formatDuration(chk.durationMs)}${chk.isSample ? ' (Sample)' : ''}`}
                          className={`h-3 flex-1 max-w-[16px] rounded-[2px] ${
                            chk.ok
                              ? 'bg-emerald-500/80 dark:bg-emerald-500/75'
                              : 'bg-red-500/85 dark:bg-red-500/80'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Expandable Check History Log */}
                  {isExpanded && (
                    <div className="border-t border-zinc-200 dark:border-[#222630] pt-3 overflow-x-auto">
                      {mon.history.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          No check records yet. Click &ldquo;Check&rdquo; to execute the first live probe.
                        </p>
                      ) : (
                        <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                          <thead>
                            <tr className="text-[11px] font-sans text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-[#222630]">
                              <th className="py-1.5 pr-3">Timestamp</th>
                              <th className="py-1.5 px-3">Result</th>
                              <th className="py-1.5 px-3">Status</th>
                              <th className="py-1.5 px-3 text-right">Latency</th>
                              <th className="py-1.5 pl-3">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-200 dark:divide-[#222630]">
                            {[...mon.history].reverse().slice(0, 12).map((chk) => (
                              <tr key={chk.id}>
                                <td className="py-1.5 pr-3 text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                                  {formatDateTime(chk.timestamp)}
                                </td>
                                <td
                                  className={`py-1.5 px-3 font-semibold whitespace-nowrap ${
                                    chk.ok
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  {chk.ok ? 'PASS' : 'FAIL'}
                                  {chk.isSample ? ' (Sample)' : ''}
                                </td>
                                <td className="py-1.5 px-3 text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                                  {chk.status !== null ? `HTTP ${chk.status}` : 'No response'}
                                </td>
                                <td className="py-1.5 px-3 text-right text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                  {formatDuration(chk.durationMs)}
                                </td>
                                <td className="py-1.5 pl-3 font-sans text-zinc-500 dark:text-zinc-400 truncate max-w-[320px]">
                                  {chk.errorMessage || 'Matched expected status'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
