import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppSettings, ThemePreference } from '../../types/sentinel';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onExportWorkspace: () => string;
  onImportWorkspace: (rawJson: string) => { ok: boolean; message: string };
  onResetSampleWorkspace: () => void;
  onClearAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onExportWorkspace,
  onImportWorkspace,
  onResetSampleWorkspace,
  onClearAllData,
}) => {
  const [timeoutInput, setTimeoutInput] = useState(String(settings.defaultTimeoutMs));
  const [intervalInput, setIntervalInput] = useState(String(settings.monitorIntervalSec));
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clear' | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveDefaults = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTimeout = Number.parseInt(timeoutInput, 10);
    const parsedInterval = Number.parseInt(intervalInput, 10);

    const safeTimeout = Number.isNaN(parsedTimeout)
      ? 10000
      : Math.min(120000, Math.max(1000, parsedTimeout));
    const safeInterval = Number.isNaN(parsedInterval)
      ? 30
      : Math.min(3600, Math.max(5, parsedInterval));

    setTimeoutInput(String(safeTimeout));
    setIntervalInput(String(safeInterval));
    onUpdateSettings({
      defaultTimeoutMs: safeTimeout,
      monitorIntervalSec: safeInterval,
    });
    setSaveFeedback('Request & monitoring defaults updated.');
    window.setTimeout(() => setSaveFeedback(null), 2500);
  };

  const handleDownloadExport = () => {
    const json = onExportWorkspace();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `api-sentinel-workspace-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = onImportWorkspace(text);
      setImportFeedback(res);
    } catch {
      setImportFeedback({ ok: false, message: 'Unable to read the selected file.' });
    } finally {
      e.target.value = '';
    }
  };

  const themeOptions: { value: ThemePreference; label: string; desc: string }[] = [
    { value: 'dark', label: 'Dark', desc: 'Deep charcoal workspace (default)' },
    { value: 'light', label: 'Light', desc: 'High-contrast light surface' },
    { value: 'system', label: 'System', desc: 'Follow OS appearance setting' },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Settings
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Configure appearance, network timeouts, monitoring cadence, and local workspace persistence.
        </p>
      </div>

      {/* Appearance */}
      <section className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Appearance</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Choose your preferred interface theme.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {themeOptions.map((opt) => {
            const active = settings.theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateSettings({ theme: opt.value })}
                className={`text-left p-3.5 rounded-md border transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-500/8 dark:bg-blue-500/12'
                    : 'border-zinc-200 dark:border-[#262B38] hover:border-zinc-300 dark:hover:border-[#343B4D]'
                }`}
              >
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {opt.label}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Network & Monitoring Defaults */}
      <form
        onSubmit={handleSaveDefaults}
        className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-4"
      >
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Execution & Monitoring Defaults
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Applies to API Tester, Collection runs, Regression checks, and Health Monitor intervals.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="default-timeout"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
            >
              Default Request Timeout (ms)
            </label>
            <input
              id="default-timeout"
              type="number"
              min={1000}
              max={120000}
              step={500}
              value={timeoutInput}
              onChange={(e) => setTimeoutInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
            />
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              Between 1,000 ms (1s) and 120,000 ms (2m).
            </p>
          </div>

          <div>
            <label
              htmlFor="monitor-interval"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
            >
              Health Monitor Interval (seconds)
            </label>
            <input
              id="monitor-interval"
              type="number"
              min={5}
              max={3600}
              step={5}
              value={intervalInput}
              onChange={(e) => setIntervalInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
            />
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              Periodic browser polling interval while tab is open (5s–3600s).
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            {saveFeedback && (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{saveFeedback}</span>
              </>
            )}
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap"
          >
            Save Defaults
          </button>
        </div>
      </form>

      {/* Workspace Data Portability */}
      <section className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Workspace Backup & Local Data
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            All collections, monitors, baselines, and history are stored locally in your browser&apos;s LocalStorage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Workspace JSON
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Workspace JSON
          </button>
        </div>

        {importFeedback && (
          <div
            className={`px-3 py-2 text-xs rounded border ${
              importFeedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                : 'bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-400'
            }`}
          >
            {importFeedback.message}
          </div>
        )}

        <div className="pt-4 border-t border-zinc-200 dark:border-[#222630] space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmAction(confirmAction === 'reset' ? null : 'reset')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Sample Workspace
            </button>

            <button
              type="button"
              onClick={() => setConfirmAction(confirmAction === 'clear' ? null : 'clear')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-md transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All Local Data
            </button>
          </div>

          {confirmAction && (
            <div className="p-3 rounded-md border border-red-500/30 bg-red-500/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="text-zinc-800 dark:text-zinc-200">
                {confirmAction === 'reset'
                  ? 'Replace current collections, history, monitors, and baselines with the default sample workspace?'
                  : 'Permanently delete all saved collections, monitors, baselines, and history from LocalStorage?'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (confirmAction === 'reset') onResetSampleWorkspace();
                    else onClearAllData();
                    setConfirmAction(null);
                    setImportFeedback({
                      ok: true,
                      message:
                        confirmAction === 'reset'
                          ? 'Restored default sample workspace.'
                          : 'Cleared all local workspace data.',
                    });
                  }}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-medium rounded"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
