import { useCallback, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import {
  ApiRequestConfig,
  ApiResponseResult,
  NavSection,
} from './types/sentinel';
import { useSentinelStore } from './hooks/useSentinelStore';
import { createId } from './utils/httpClient';
import { NAV_ITEMS, Sidebar } from './components/layout/Sidebar';
import { OverviewView } from './components/views/OverviewView';
import { ApiTesterView } from './components/views/ApiTesterView';
import { CollectionsView } from './components/views/CollectionsView';
import { HealthMonitorView } from './components/views/HealthMonitorView';
import { SchemaValidatorView } from './components/views/SchemaValidatorView';
import { RegressionTestingView } from './components/views/RegressionTestingView';
import { HistoryView } from './components/views/HistoryView';
import { SettingsView } from './components/views/SettingsView';

function createDefaultRequest(): ApiRequestConfig {
  return {
    id: createId('req'),
    name: 'Get Single Post',
    method: 'GET',
    url: 'https://jsonplaceholder.typicode.com/posts/1',
    params: [],
    headers: [{ id: createId('h'), key: 'Accept', value: 'application/json', enabled: true }],
    body: '',
  };
}

export default function App() {
  const store = useSentinelStore();
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeRequest, setActiveRequest] = useState<ApiRequestConfig>(() =>
    createDefaultRequest()
  );
  const [incomingSchemaJson, setIncomingSchemaJson] = useState<string | null>(null);

  const handleOpenInTester = useCallback((req: ApiRequestConfig) => {
    setActiveRequest({
      ...req,
      params: req.params.map((p) => ({ ...p })),
      headers: req.headers.map((h) => ({ ...h })),
    });
    setActiveSection('tester');
  }, []);

  const handleNewBlankRequest = useCallback(() => {
    setActiveRequest({
      id: createId('req'),
      name: 'New Request',
      method: 'GET',
      url: '',
      params: [],
      headers: [{ id: createId('h'), key: 'Accept', value: 'application/json', enabled: true }],
      body: '',
    });
    setActiveSection('tester');
  }, []);

  const handleSendToSchemaValidator = useCallback((jsonBody: string) => {
    setIncomingSchemaJson(jsonBody);
    setActiveSection('schema');
  }, []);

  const handleSaveAsBaseline = useCallback(
    (req: ApiRequestConfig, res: ApiResponseResult) => {
      if (res.status === null) return;
      store.saveBaseline({
        name: req.name?.trim() || `${req.method} ${req.url}`,
        request: {
          ...req,
          params: req.params.map((p) => ({ ...p })),
          headers: req.headers.map((h) => ({ ...h })),
        },
        baselineStatus: res.status,
        baselineBodyRaw: res.isJson ? JSON.stringify(res.parsedJson, null, 2) : res.rawBody,
        baselineJson: res.parsedJson,
        ignoredPaths: [],
      });
    },
    [store]
  );

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeSection);

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] dark:bg-[#0C0D10] text-zinc-900 dark:text-zinc-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        isMonitoringActive={store.isMonitoringActive}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Clean Contextual Top Bar */}
        <header className="h-14 px-4 sm:px-6 border-b border-zinc-200 dark:border-[#222630] bg-white/95 dark:bg-[#111318]/95 backdrop-blur-xs sticky top-0 z-30 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-semibold text-zinc-500 dark:text-zinc-400 hidden sm:inline whitespace-nowrap">
                API Sentinel
              </span>
              <span
                aria-hidden="true"
                className="text-zinc-400 dark:text-zinc-600 hidden sm:inline"
              >
                /
              </span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {activeNavMeta?.label ?? 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewBlankRequest}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Request
            </button>
          </div>
        </header>

        {/* Storage Quota Warning Banner if triggered */}
        {store.storageWarning && (
          <div className="px-4 sm:px-6 py-2 bg-amber-500/15 border-b border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            {store.storageWarning}
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              history={store.workspace.history}
              monitors={store.workspace.monitors}
              onNavigate={setActiveSection}
              onOpenRequest={handleOpenInTester}
            />
          )}

          {activeSection === 'tester' && (
            <ApiTesterView
              request={activeRequest}
              onChangeRequest={setActiveRequest}
              collections={store.workspace.collections}
              timeoutMs={store.workspace.settings.defaultTimeoutMs}
              onRecordHistory={(req, res) => store.recordHistory(req, res, 'tester')}
              onSaveToCollection={store.saveRequestToCollection}
              onCreateCollection={store.createCollection}
              onSendToSchemaValidator={handleSendToSchemaValidator}
              onSaveAsBaseline={handleSaveAsBaseline}
            />
          )}

          {activeSection === 'collections' && (
            <CollectionsView
              collections={store.workspace.collections}
              timeoutMs={store.workspace.settings.defaultTimeoutMs}
              onCreateCollection={store.createCollection}
              onRenameCollection={store.renameCollection}
              onDeleteCollection={store.deleteCollection}
              onSaveRequest={store.saveRequestToCollection}
              onDeleteRequest={store.deleteRequestFromCollection}
              onOpenInTester={handleOpenInTester}
              onRecordHistory={(req, res) => store.recordHistory(req, res, 'collection')}
            />
          )}

          {activeSection === 'monitor' && (
            <HealthMonitorView
              monitors={store.workspace.monitors}
              isMonitoringActive={store.isMonitoringActive}
              onToggleMonitoring={store.setIsMonitoringActive}
              intervalSec={store.workspace.settings.monitorIntervalSec}
              onChangeInterval={(sec) => store.updateSettings({ monitorIntervalSec: sec })}
              checkingMonitorIds={store.checkingMonitorIds}
              nextCheckAt={store.nextMonitorCheckAt}
              onAddMonitor={store.addMonitor}
              onDeleteMonitor={store.deleteMonitor}
              onCheckSingle={store.checkSingleMonitor}
              onCheckAll={store.checkAllMonitors}
            />
          )}

          {activeSection === 'schema' && (
            <SchemaValidatorView
              presets={store.workspace.schemaPresets}
              incomingJson={incomingSchemaJson}
              onConsumeIncomingJson={() => setIncomingSchemaJson(null)}
            />
          )}

          {activeSection === 'regression' && (
            <RegressionTestingView
              baselines={store.workspace.baselines}
              timeoutMs={store.workspace.settings.defaultTimeoutMs}
              onSaveBaseline={store.saveBaseline}
              onUpdateIgnoredPaths={store.updateBaselineIgnoredPaths}
              onRecordComparison={store.recordBaselineComparison}
              onDeleteBaseline={store.deleteBaseline}
              onRecordHistory={(req, res) => store.recordHistory(req, res, 'regression')}
            />
          )}

          {activeSection === 'history' && (
            <HistoryView
              history={store.workspace.history}
              onReopenRequest={handleOpenInTester}
              onDeleteEntry={store.deleteHistoryEntry}
              onClearHistory={store.clearHistory}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={store.workspace.settings}
              onUpdateSettings={store.updateSettings}
              onExportWorkspace={store.exportWorkspaceJson}
              onImportWorkspace={store.importWorkspaceJson}
              onResetSampleWorkspace={store.resetToSampleWorkspace}
              onClearAllData={store.clearAllLocalData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
