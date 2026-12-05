import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiCollection,
  ApiRequestConfig,
  ApiResponseResult,
  AppSettings,
  MonitorCheckRecord,
  MonitorEndpoint,
  RegressionBaseline,
  RegressionDiffReport,
  RequestHistoryEntry,
  WorkspaceData,
} from '../types/sentinel';
import { createSampleWorkspace } from '../data/sampleWorkspace';
import { createId, executeHttpRequest } from '../utils/httpClient';

const STORAGE_KEY = 'api_sentinel_workspace_v1';
const MAX_HISTORY_ENTRIES = 250;
const MAX_MONITOR_HISTORY = 30;

function loadWorkspaceFromStorage(): WorkspaceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSampleWorkspace();
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    if (!parsed || typeof parsed !== 'object') {
      return createSampleWorkspace();
    }
    const fallback = createSampleWorkspace();
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      collections: Array.isArray(parsed.collections) ? parsed.collections : fallback.collections,
      monitors: Array.isArray(parsed.monitors) ? parsed.monitors : fallback.monitors,
      history: Array.isArray(parsed.history) ? parsed.history : fallback.history,
      baselines: Array.isArray(parsed.baselines) ? parsed.baselines : fallback.baselines,
      schemaPresets: Array.isArray(parsed.schemaPresets) ? parsed.schemaPresets : fallback.schemaPresets,
      settings: {
        theme: parsed.settings?.theme ?? fallback.settings.theme,
        defaultTimeoutMs:
          typeof parsed.settings?.defaultTimeoutMs === 'number'
            ? parsed.settings.defaultTimeoutMs
            : fallback.settings.defaultTimeoutMs,
        monitorIntervalSec:
          typeof parsed.settings?.monitorIntervalSec === 'number'
            ? parsed.settings.monitorIntervalSec
            : fallback.settings.monitorIntervalSec,
      },
    };
  } catch {
    return createSampleWorkspace();
  }
}

export function useSentinelStore() {
  const [workspace, setWorkspace] = useState<WorkspaceData>(() => loadWorkspaceFromStorage());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [isMonitoringActive, setIsMonitoringActive] = useState(false);
  const [checkingMonitorIds, setCheckingMonitorIds] = useState<Record<string, boolean>>({});
  const [nextMonitorCheckAt, setNextMonitorCheckAt] = useState<number | null>(null);

  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  // Persist to LocalStorage whenever workspace changes
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
      setStorageWarning(null);
    } catch {
      setStorageWarning(
        'LocalStorage quota exceeded. Consider clearing request history or exporting your workspace.'
      );
    }
  }, [workspace]);

  // Apply theme class to documentElement cleanly
  useEffect(() => {
    const applyTheme = () => {
      const pref = workspace.settings.theme;
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const useDark = pref === 'dark' || (pref === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', useDark);
    };

    applyTheme();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (workspaceRef.current.settings.theme === 'system') {
        applyTheme();
      }
    };
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [workspace.settings.theme]);

  // History
  const recordHistory = useCallback(
    (
      request: ApiRequestConfig,
      response: ApiResponseResult,
      source: RequestHistoryEntry['source']
    ) => {
      const entry: RequestHistoryEntry = {
        id: createId('hist'),
        request: { ...request, isSample: false },
        response: { ...response, isSample: false },
        source,
        isSample: false,
      };
      setWorkspace((prev) => ({
        ...prev,
        history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
      }));
    },
    []
  );

  const deleteHistoryEntry = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      history: prev.history.filter((h) => h.id !== id),
    }));
  }, []);

  const clearHistory = useCallback((onlySample = false) => {
    setWorkspace((prev) => ({
      ...prev,
      history: onlySample ? prev.history.filter((h) => !h.isSample) : [],
    }));
  }, []);

  // Collections
  const createCollection = useCallback((name: string, description = ''): ApiCollection => {
    const now = new Date().toISOString();
    const created: ApiCollection = {
      id: createId('col'),
      name: name.trim(),
      description: description.trim(),
      requests: [],
      createdAt: now,
      updatedAt: now,
      isSample: false,
    };
    setWorkspace((prev) => ({
      ...prev,
      collections: [...prev.collections, created],
    }));
    return created;
  }, []);

  const renameCollection = useCallback((collectionId: string, name: string, description?: string) => {
    setWorkspace((prev) => ({
      ...prev,
      collections: prev.collections.map((c) =>
        c.id === collectionId
          ? {
              ...c,
              name: name.trim(),
              description: description !== undefined ? description.trim() : c.description,
              updatedAt: new Date().toISOString(),
              isSample: false,
            }
          : c
      ),
    }));
  }, []);

  const deleteCollection = useCallback((collectionId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      collections: prev.collections.filter((c) => c.id !== collectionId),
    }));
  }, []);

  const saveRequestToCollection = useCallback(
    (collectionId: string, request: ApiRequestConfig) => {
      setWorkspace((prev) => ({
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== collectionId) return c;
          const exists = c.requests.some((r) => r.id === request.id);
          const cleanReq: ApiRequestConfig = {
            ...request,
            collectionId,
            isSample: false,
          };
          return {
            ...c,
            updatedAt: new Date().toISOString(),
            requests: exists
              ? c.requests.map((r) => (r.id === request.id ? cleanReq : r))
              : [...c.requests, cleanReq],
          };
        }),
      }));
    },
    []
  );

  const deleteRequestFromCollection = useCallback((collectionId: string, requestId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      collections: prev.collections.map((c) =>
        c.id === collectionId
          ? {
              ...c,
              updatedAt: new Date().toISOString(),
              requests: c.requests.filter((r) => r.id !== requestId),
            }
          : c
      ),
    }));
  }, []);

  // Health Monitors
  const addMonitor = useCallback(
    (input: { name: string; url: string; method: MonitorEndpoint['method']; expectedStatus: number }) => {
      const endpoint: MonitorEndpoint = {
        id: createId('mon'),
        name: input.name.trim(),
        url: input.url.trim(),
        method: input.method,
        expectedStatus: input.expectedStatus,
        lastCheckedAt: null,
        latestStatus: null,
        latestDurationMs: null,
        isHealthy: null,
        lastError: null,
        history: [],
        isSample: false,
      };
      setWorkspace((prev) => ({
        ...prev,
        monitors: [...prev.monitors, endpoint],
      }));
      return endpoint;
    },
    []
  );

  const deleteMonitor = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      monitors: prev.monitors.filter((m) => m.id !== id),
    }));
  }, []);

  const checkSingleMonitor = useCallback(
    async (monitorId: string) => {
      const target = workspaceRef.current.monitors.find((m) => m.id === monitorId);
      if (!target) return;

      setCheckingMonitorIds((prev) => ({ ...prev, [monitorId]: true }));

      const reqConfig: ApiRequestConfig = {
        id: `mon_req_${target.id}`,
        name: target.name,
        method: target.method,
        url: target.url,
        params: [],
        headers: [],
        body: '',
      };

      const res = await executeHttpRequest(reqConfig, {
        timeoutMs: workspaceRef.current.settings.defaultTimeoutMs,
      });

      const matchesExpected =
        res.status !== null &&
        (target.expectedStatus > 0 ? res.status === target.expectedStatus : res.ok);

      const errorMessage = !matchesExpected
        ? res.errorMessage && res.status === null
          ? res.errorMessage
          : `Expected HTTP ${target.expectedStatus}, received ${res.status ?? 'no response'}.`
        : undefined;

      const checkRecord: MonitorCheckRecord = {
        id: createId('chk'),
        timestamp: res.timestamp,
        status: res.status,
        durationMs: res.durationMs,
        ok: matchesExpected,
        errorMessage,
        isSample: false,
      };

      setWorkspace((prev) => ({
        ...prev,
        monitors: prev.monitors.map((m) =>
          m.id === monitorId
            ? {
                ...m,
                lastCheckedAt: res.timestamp,
                latestStatus: res.status,
                latestDurationMs: res.durationMs,
                isHealthy: matchesExpected,
                lastError: errorMessage ?? null,
                isSample: false,
                history: [...m.history, checkRecord].slice(-MAX_MONITOR_HISTORY),
              }
            : m
        ),
      }));

      recordHistory(reqConfig, res, 'monitor');
      setCheckingMonitorIds((prev) => {
        const next = { ...prev };
        delete next[monitorId];
        return next;
      });
    },
    [recordHistory]
  );

  const checkAllMonitors = useCallback(async () => {
    const ids = workspaceRef.current.monitors.map((m) => m.id);
    for (const id of ids) {
      await checkSingleMonitor(id);
    }
  }, [checkSingleMonitor]);

  // Periodic health monitoring ONLY while browser tab is open and user started it
  useEffect(() => {
    if (!isMonitoringActive) {
      setNextMonitorCheckAt(null);
      return;
    }

    const intervalMs = Math.max(5, workspace.settings.monitorIntervalSec) * 1000;
    let cancelled = false;
    let timerId: number | null = null;

    const runCycle = async () => {
      if (cancelled) return;
      await checkAllMonitors();
      if (cancelled) return;
      setNextMonitorCheckAt(Date.now() + intervalMs);
      timerId = window.setTimeout(runCycle, intervalMs);
    };

    runCycle();

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      setNextMonitorCheckAt(null);
    };
  }, [isMonitoringActive, workspace.settings.monitorIntervalSec, checkAllMonitors]);

  // Regression Baselines
  const saveBaseline = useCallback((baseline: Omit<RegressionBaseline, 'id' | 'createdAt' | 'lastComparedAt' | 'lastComparison'>) => {
    const created: RegressionBaseline = {
      ...baseline,
      id: createId('base'),
      createdAt: new Date().toISOString(),
      lastComparedAt: null,
      lastComparison: null,
      isSample: false,
    };
    setWorkspace((prev) => ({
      ...prev,
      baselines: [created, ...prev.baselines],
    }));
    return created;
  }, []);

  const updateBaselineIgnoredPaths = useCallback((baselineId: string, ignoredPaths: string[]) => {
    setWorkspace((prev) => ({
      ...prev,
      baselines: prev.baselines.map((b) =>
        b.id === baselineId ? { ...b, ignoredPaths } : b
      ),
    }));
  }, []);

  const recordBaselineComparison = useCallback(
    (baselineId: string, report: RegressionDiffReport) => {
      setWorkspace((prev) => ({
        ...prev,
        baselines: prev.baselines.map((b) =>
          b.id === baselineId
            ? {
                ...b,
                lastComparedAt: report.timestamp,
                lastComparison: report,
              }
            : b
        ),
      }));
    },
    []
  );

  const deleteBaseline = useCallback((baselineId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      baselines: prev.baselines.filter((b) => b.id !== baselineId),
    }));
  }, []);

  // Settings & Data Management
  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setWorkspace((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const exportWorkspaceJson = useCallback((): string => {
    return JSON.stringify(workspaceRef.current, null, 2);
  }, []);

  const importWorkspaceJson = useCallback((rawText: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(rawText) as Partial<WorkspaceData>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, message: 'Imported file is not a valid JSON object.' };
      }
      if (!Array.isArray(parsed.collections) || !Array.isArray(parsed.history)) {
        return {
          ok: false,
          message: 'Invalid API Sentinel export file: missing required collections or history arrays.',
        };
      }
      const fallback = createSampleWorkspace();
      setIsMonitoringActive(false);
      setWorkspace({
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        collections: parsed.collections,
        monitors: Array.isArray(parsed.monitors) ? parsed.monitors : [],
        history: parsed.history.slice(0, MAX_HISTORY_ENTRIES),
        baselines: Array.isArray(parsed.baselines) ? parsed.baselines : [],
        schemaPresets: Array.isArray(parsed.schemaPresets) ? parsed.schemaPresets : fallback.schemaPresets,
        settings: {
          theme: parsed.settings?.theme ?? workspaceRef.current.settings.theme,
          defaultTimeoutMs:
            typeof parsed.settings?.defaultTimeoutMs === 'number'
              ? parsed.settings.defaultTimeoutMs
              : 10000,
          monitorIntervalSec:
            typeof parsed.settings?.monitorIntervalSec === 'number'
              ? parsed.settings.monitorIntervalSec
              : 30,
        },
      });
      return {
        ok: true,
        message: `Imported ${parsed.collections.length} collections, ${
          Array.isArray(parsed.monitors) ? parsed.monitors.length : 0
        } monitors, and ${parsed.history.length} history entries.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `Failed to parse JSON file: ${err instanceof Error ? err.message : 'Syntax error'}`,
      };
    }
  }, []);

  const resetToSampleWorkspace = useCallback(() => {
    setIsMonitoringActive(false);
    setWorkspace(createSampleWorkspace());
  }, []);

  const clearAllLocalData = useCallback(() => {
    setIsMonitoringActive(false);
    const currentSettings = workspaceRef.current.settings;
    setWorkspace({
      version: 1,
      collections: [],
      monitors: [],
      history: [],
      baselines: [],
      schemaPresets: [],
      settings: currentSettings,
    });
  }, []);

  return {
    workspace,
    storageWarning,
    isMonitoringActive,
    setIsMonitoringActive,
    checkingMonitorIds,
    nextMonitorCheckAt,
    recordHistory,
    deleteHistoryEntry,
    clearHistory,
    createCollection,
    renameCollection,
    deleteCollection,
    saveRequestToCollection,
    deleteRequestFromCollection,
    addMonitor,
    deleteMonitor,
    checkSingleMonitor,
    checkAllMonitors,
    saveBaseline,
    updateBaselineIgnoredPaths,
    recordBaselineComparison,
    deleteBaseline,
    updateSettings,
    exportWorkspaceJson,
    importWorkspaceJson,
    resetToSampleWorkspace,
    clearAllLocalData,
  };
}
