import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Play, Plus } from 'lucide-react';
import {
  ApiRequestConfig,
  MonitorEndpoint,
  NavSection,
  RequestHistoryEntry,
} from '../../types/sentinel';
import {
  formatDuration,
  formatTimestamp,
  getMethodColorClass,
  getStatusColorClass,
} from '../../utils/httpClient';

interface OverviewViewProps {
  history: RequestHistoryEntry[];
  monitors: MonitorEndpoint[];
  onNavigate: (section: NavSection) => void;
  onOpenRequest: (request: ApiRequestConfig) => void;
}

type DataScope = 'all' | 'live';

export const OverviewView: React.FC<OverviewViewProps> = ({
  history,
  monitors,
  onNavigate,
  onOpenRequest,
}) => {
  const [scope, setScope] = useState<DataScope>('all');

  const filteredHistory = useMemo(() => {
    if (scope === 'live') {
      return history.filter((entry) => !entry.isSample);
    }
    return history;
  }, [history, scope]);

  const sampleCount = useMemo(
    () => history.filter((entry) => entry.isSample).length,
    [history]
  );
  const liveCount = history.length - sampleCount;

  const stats = useMemo(() => {
    const total = filteredHistory.length;
    const successful = filteredHistory.filter((h) => h.response.ok).length;
    const failed = total - successful;
    const latencies = filteredHistory
      .map((h) => h.response.durationMs)
      .filter((ms) => typeof ms === 'number' && ms > 0);
    const avgLatency =
      latencies.length > 0
        ? Math.round(latencies.reduce((sum, n) => sum + n, 0) / latencies.length)
        : null;
    const uptimePct = total > 0 ? (successful / total) * 100 : null;

    return { total, successful, failed, avgLatency, uptimePct };
  }, [filteredHistory]);

  const latencyTrend = useMemo(() => {
    const chronological = [...filteredHistory].slice(0, 20).reverse();
    return chronological.map((entry, index) => {
      let shortPath = entry.request.url;
      try {
        const parsed = new URL(entry.request.url);
        shortPath = `${parsed.pathname}${parsed.search}`.slice(0, 28) || parsed.hostname;
      } catch {
        shortPath = entry.request.url.slice(0, 28);
      }
      return {
        index: index + 1,
        time: formatTimestamp(entry.response.timestamp),
        durationMs: entry.response.durationMs,
        status: entry.response.status ?? 'ERR',
        endpoint: shortPath,
        method: entry.request.method,
        origin: entry.isSample ? 'Sample' : 'Live',
      };
    });
  }, [filteredHistory]);

  const statusDistribution = useMemo(() => {
    const buckets = [
      { label: '2xx', count: 0, color: '#16A34A' },
      { label: '3xx', count: 0, color: '#D97706' },
      { label: '4xx', count: 0, color: '#EA580C' },
      { label: '5xx', count: 0, color: '#DC2626' },
      { label: 'Err', count: 0, color: '#71717A' },
    ];

    for (const item of filteredHistory) {
      const code = item.response.status;
      if (code === null) {
        buckets[4].count += 1;
      } else if (code >= 200 && code < 300) {
        buckets[0].count += 1;
      } else if (code >= 300 && code < 400) {
        buckets[1].count += 1;
      } else if (code >= 400 && code < 500) {
        buckets[2].count += 1;
      } else {
        buckets[3].count += 1;
      }
    }
    return buckets;
  }, [filteredHistory]);

  const recentEndpoints = useMemo(() => {
    const seen = new Map<string, RequestHistoryEntry>();
    for (const entry of filteredHistory) {
      const key = `${entry.request.method} ${entry.request.url}`;
      if (!seen.has(key)) {
        seen.set(key, entry);
      }
      if (seen.size >= 8) break;
    }
    return Array.from(seen.values());
  }, [filteredHistory]);

  return (
    <div className="space-y-6">
      {/* Header row with scope filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Workspace Overview
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {scope === 'all' && sampleCount > 0 ? (
              <>
                Showing {liveCount} live {liveCount === 1 ? 'run' : 'runs'} and {sampleCount} sample{' '}
                {sampleCount === 1 ? 'record' : 'records'} from local history.
              </>
            ) : (
              <>
                Computed directly from {filteredHistory.length} live{' '}
                {filteredHistory.length === 1 ? 'request' : 'requests'} executed in this browser.
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div
            role="group"
            aria-label="Data scope filter"
            className="inline-flex items-center p-0.5 rounded-md bg-zinc-200/80 dark:bg-[#161922] border border-zinc-200 dark:border-[#222630]"
          >
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                scope === 'all'
                  ? 'bg-white dark:bg-[#232836] text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              All Data ({history.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('live')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                scope === 'live'
                  ? 'bg-white dark:bg-[#232836] text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Live Runs ({liveCount})
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip — single flat bordered grid with vertical dividers */}
      <div className="grid grid-cols-2 md:grid-cols-5 border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] divide-y md:divide-y-0 md:divide-x divide-zinc-200 dark:divide-[#222630]">
        <div className="p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Requests</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {stats.total}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
            {scope === 'live' ? 'Live executions' : 'All recorded runs'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Successful (2xx)</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.successful}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
            HTTP 200–299 responses
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Failed</div>
          <div
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              stats.failed > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-zinc-900 dark:text-zinc-100'
            }`}
          >
            {stats.failed}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
            4xx, 5xx & network errors
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Avg Response Time</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {formatDuration(stats.avgLatency)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
            Mean round-trip latency
          </div>
        </div>

        <div className="p-4 col-span-2 md:col-span-1">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Success Rate</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {stats.uptimePct !== null ? `${stats.uptimePct.toFixed(1)}%` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-500">
            Across filtered requests
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Response Time Trend */}
        <section className="lg:col-span-2 border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Response-Time Trend
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Latency in milliseconds for the last {latencyTrend.length} requests
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tester')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Run Request
            </button>
          </div>

          {latencyTrend.length === 0 ? (
            <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-zinc-200 dark:border-[#222630] rounded-md px-4">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                No {scope === 'live' ? 'live ' : ''}request latency recorded yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
                Send an HTTP request in API Tester or run a collection to plot real latency measurements.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tester')}
                className="mt-3 px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors"
              >
                Open API Tester
              </button>
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={latencyTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(113,113,122,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 11, fill: '#71717A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#71717A' }}
                    axisLine={false}
                    tickLine={false}
                    unit="ms"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111318',
                      borderColor: '#2A2F3D',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#F4F4F5',
                    }}
                    formatter={(value: unknown) => [`${value} ms`, 'Latency']}
                    labelFormatter={(_, payload) => {
                      const row = payload?.[0]?.payload as
                        | { method: string; endpoint: string; status: string | number; origin: string }
                        | undefined;
                      if (!row) return '';
                      return `${row.method} ${row.endpoint} · HTTP ${row.status} · ${row.origin}`;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="durationMs"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fill="url(#latencyFill)"
                    activeDot={{ r: 4, fill: '#3B82F6' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Status Code Distribution */}
        <section className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Status-Code Distribution
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Breakdown by HTTP class and network errors
            </p>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-200 dark:border-[#222630] rounded-md">
              No status codes recorded yet.
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statusDistribution}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(113,113,122,0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#71717A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#71717A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(113,113,122,0.08)' }}
                    contentStyle={{
                      backgroundColor: '#111318',
                      borderColor: '#2A2F3D',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#F4F4F5',
                    }}
                    formatter={(value: unknown) => [String(value), 'Requests']}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {statusDistribution.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Split: Recently Tested Endpoints + Endpoint Health Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recently Tested Endpoints */}
        <section className="lg:col-span-2 border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-[#222630]">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Recent Test Activity
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Click any endpoint to reopen it in API Tester
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              Full History
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentEndpoints.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                No {scope === 'live' ? 'live ' : ''}requests executed yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-[#222630] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <th className="py-2.5 pl-5 pr-3">Method</th>
                    <th className="py-2.5 px-3">Endpoint</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Latency</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Origin · Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-[#222630] text-xs">
                  {recentEndpoints.map((entry) => (
                    <tr
                      key={entry.id}
                      onClick={() => onOpenRequest(entry.request)}
                      className="hover:bg-zinc-50 dark:hover:bg-white/[0.02] cursor-pointer transition-colors"
                    >
                      <td
                        className={`py-2.5 pl-5 pr-3 font-mono font-semibold whitespace-nowrap ${getMethodColorClass(
                          entry.request.method
                        )}`}
                      >
                        {entry.request.method}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-zinc-800 dark:text-zinc-200 max-w-[300px] truncate">
                        {entry.request.url}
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
                      <td className="py-2.5 pl-3 pr-5 text-right text-zinc-500 dark:text-zinc-400 whitespace-nowrap tabular-nums">
                        <span
                          className={
                            entry.isSample
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-zinc-700 dark:text-zinc-300'
                          }
                        >
                          {entry.isSample ? 'Sample' : 'Live'}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{formatTimestamp(entry.response.timestamp)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Endpoint Health Summary */}
        <section className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-[#222630]">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Endpoint Health
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {monitors.length} configured {monitors.length === 1 ? 'target' : 'targets'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('monitor')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              Manage
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {monitors.length === 0 ? (
            <div className="p-6 flex-1 flex flex-col items-center justify-center text-center">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No endpoints monitored yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('monitor')}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Endpoint
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-[#222630]">
              {monitors.map((mon) => {
                const healthyCount = mon.history.filter((c) => c.ok).length;
                const availPct =
                  mon.history.length > 0
                    ? Math.round((healthyCount / mon.history.length) * 100)
                    : null;

                return (
                  <button
                    key={mon.id}
                    type="button"
                    onClick={() => onNavigate('monitor')}
                    className="w-full text-left px-5 py-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {mon.name}
                      </span>
                      <span
                        className={`text-xs font-mono font-medium shrink-0 ${
                          mon.isHealthy === null
                            ? 'text-zinc-500 dark:text-zinc-400'
                            : mon.isHealthy
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {mon.isHealthy === null
                          ? 'Unchecked'
                          : mon.isHealthy
                          ? `Healthy (${mon.latestStatus})`
                          : `Failing (${mon.latestStatus ?? 'Err'})`}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      <span className="truncate">{mon.url}</span>
                      <span className="shrink-0">
                        {formatDuration(mon.latestDurationMs)}
                        {availPct !== null ? ` · ${availPct}%` : ''}
                        {mon.isSample ? ' · Sample' : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
