import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, Trash2 } from 'lucide-react';
import {
  ApiRequestConfig,
  HttpMethod,
  RequestHistoryEntry,
} from '../../types/sentinel';
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  getMethodColorClass,
  getStatusColorClass,
} from '../../utils/httpClient';

interface HistoryViewProps {
  history: RequestHistoryEntry[];
  onReopenRequest: (request: ApiRequestConfig) => void;
  onDeleteEntry: (id: string) => void;
  onClearHistory: (onlySample?: boolean) => void;
}

type MethodFilter = 'ALL' | HttpMethod;
type StatusFilter = 'all' | '2xx' | '4xx_5xx' | 'network';
type OriginFilter = 'all' | 'live' | 'sample';

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onReopenRequest,
  onDeleteEntry,
  onClearHistory,
}) => {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const sampleCount = useMemo(
    () => history.filter((entry) => entry.isSample).length,
    [history]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return history.filter((entry) => {
      if (methodFilter !== 'ALL' && entry.request.method !== methodFilter) {
        return false;
      }
      if (originFilter === 'live' && entry.isSample) return false;
      if (originFilter === 'sample' && !entry.isSample) return false;

      if (statusFilter === '2xx') {
        if (entry.response.status === null || entry.response.status < 200 || entry.response.status >= 300) {
          return false;
        }
      } else if (statusFilter === '4xx_5xx') {
        if (entry.response.status === null || entry.response.status < 400) {
          return false;
        }
      } else if (statusFilter === 'network') {
        if (entry.response.status !== null) {
          return false;
        }
      }

      if (query) {
        const hay = `${entry.request.url} ${entry.request.name} ${entry.request.method}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }

      return true;
    });
  }, [history, search, methodFilter, statusFilter, originFilter]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Request History
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Locally stored HTTP executions across API Tester, Collections, Health Monitor, and Regression runs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {sampleCount > 0 && (
            <button
              type="button"
              onClick={() => onClearHistory(true)}
              className="px-3 py-1.5 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
            >
              Remove Sample Rows ({sampleCount})
            </button>
          )}

          {history.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-md transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}

          {confirmClear && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-red-600 dark:text-red-400 font-medium">
                Clear {history.length} entries?
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearHistory(false);
                  setConfirmClear(false);
                }}
                className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white rounded font-medium"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-3.5 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by URL or request name..."
            aria-label="Filter history by URL"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as MethodFilter)}
            aria-label="Filter by HTTP method"
            className="px-2.5 py-1.5 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-800 dark:text-zinc-200"
          >
            <option value="ALL">All Methods</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by status"
            className="px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-800 dark:text-zinc-200"
          >
            <option value="all">All Statuses</option>
            <option value="2xx">2xx Success</option>
            <option value="4xx_5xx">4xx / 5xx Errors</option>
            <option value="network">Network / Timeout</option>
          </select>

          <select
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as OriginFilter)}
            aria-label="Filter by data origin"
            className="px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-800 dark:text-zinc-200"
          >
            <option value="all">Live & Sample</option>
            <option value="live">Live Only</option>
            <option value="sample">Sample Only</option>
          </select>
        </div>
      </div>

      {/* History Table */}
      <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-1.5">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {history.length === 0
                ? 'Request history is empty'
                : 'No history entries match your active filters'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {history.length === 0
                ? 'Send a request from API Tester or run a collection to log activity here.'
                : 'Adjust your search query, method, or status filters.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-[#222630] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  <th className="py-2.5 pl-5 pr-3">Method</th>
                  <th className="py-2.5 px-3">URL</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Duration</th>
                  <th className="py-2.5 px-3 text-right">Size</th>
                  <th className="py-2.5 px-3">Origin</th>
                  <th className="py-2.5 px-3 text-right">Timestamp</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-[#222630]">
                {filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td
                      className={`py-2.5 pl-5 pr-3 font-mono font-semibold whitespace-nowrap ${getMethodColorClass(
                        entry.request.method
                      )}`}
                    >
                      {entry.request.method}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-zinc-800 dark:text-zinc-200 max-w-[320px] truncate">
                      <button
                        type="button"
                        onClick={() => onReopenRequest(entry.request)}
                        className="hover:underline text-left truncate block w-full"
                        title={entry.request.url}
                      >
                        {entry.request.url}
                      </button>
                    </td>
                    <td
                      className={`py-2.5 px-3 font-mono tabular-nums whitespace-nowrap ${getStatusColorClass(
                        entry.response.status
                      )}`}
                    >
                      {entry.response.status !== null
                        ? `${entry.response.status} ${entry.response.statusText}`
                        : entry.response.statusText}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                      {formatDuration(entry.response.durationMs)}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {formatBytes(entry.response.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                      <span
                        className={
                          entry.isSample
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-zinc-700 dark:text-zinc-300'
                        }
                      >
                        {entry.isSample ? 'Sample' : 'Live'}
                      </span>
                      <span className="mx-1" aria-hidden="true">
                        ·
                      </span>
                      <span className="capitalize">{entry.source}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      {formatDateTime(entry.response.timestamp)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onReopenRequest(entry.request)}
                          aria-label="Open in API Tester"
                          title="Open in API Tester"
                          className="p-1.5 text-zinc-500 hover:text-blue-500 rounded"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label="Delete history entry"
                          title="Delete entry"
                          className="p-1.5 text-zinc-400 hover:text-red-500 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
