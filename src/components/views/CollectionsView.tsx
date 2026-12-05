import React, { useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  FolderPlus,
  Loader2,
  Pencil,
  Play,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiCollection,
  ApiRequestConfig,
  ApiResponseResult,
  CollectionRunItemResult,
  HttpMethod,
} from '../../types/sentinel';
import {
  createId,
  executeHttpRequest,
  formatBytes,
  formatDuration,
  getMethodColorClass,
  getStatusColorClass,
} from '../../utils/httpClient';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

interface CollectionsViewProps {
  collections: ApiCollection[];
  timeoutMs: number;
  onCreateCollection: (name: string, description?: string) => ApiCollection;
  onRenameCollection: (collectionId: string, name: string, description?: string) => void;
  onDeleteCollection: (collectionId: string) => void;
  onSaveRequest: (collectionId: string, request: ApiRequestConfig) => void;
  onDeleteRequest: (collectionId: string, requestId: string) => void;
  onOpenInTester: (request: ApiRequestConfig) => void;
  onRecordHistory: (request: ApiRequestConfig, response: ApiResponseResult) => void;
}

export const CollectionsView: React.FC<CollectionsViewProps> = ({
  collections,
  timeoutMs,
  onCreateCollection,
  onRenameCollection,
  onDeleteCollection,
  onSaveRequest,
  onDeleteRequest,
  onOpenInTester,
  onRecordHistory,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(collections[0]?.id ?? null);
  const [showNewColForm, setShowNewColForm] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');

  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColName, setEditColName] = useState('');
  const [editColDesc, setEditColDesc] = useState('');
  const [confirmDeleteColId, setConfirmDeleteColId] = useState<string | null>(null);

  // Add/Edit request modal
  const [editingReq, setEditingReq] = useState<ApiRequestConfig | null>(null);
  const [reqFormError, setReqFormError] = useState<string | null>(null);

  // Execution state
  const [runningReqId, setRunningReqId] = useState<string | null>(null);
  const [isRunningSuite, setIsRunningSuite] = useState(false);
  const [runResults, setRunResults] = useState<Record<string, CollectionRunItemResult>>({});
  const suiteAbortRef = useRef<AbortController | null>(null);
  const stopSuiteFlagRef = useRef(false);

  const selectedCollection =
    collections.find((c) => c.id === selectedId) ?? collections[0] ?? null;

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    const created = onCreateCollection(newColName, newColDesc);
    setSelectedId(created.id);
    setNewColName('');
    setNewColDesc('');
    setShowNewColForm(false);
  };

  const handleStartEditCol = (col: ApiCollection) => {
    setEditingColId(col.id);
    setEditColName(col.name);
    setEditColDesc(col.description);
  };

  const handleSaveEditCol = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingColId || !editColName.trim()) return;
    onRenameCollection(editingColId, editColName, editColDesc);
    setEditingColId(null);
  };

  const handleConfirmDeleteCol = (colId: string) => {
    onDeleteCollection(colId);
    setConfirmDeleteColId(null);
    if (selectedId === colId) {
      const remaining = collections.filter((c) => c.id !== colId);
      setSelectedId(remaining[0]?.id ?? null);
    }
  };

  const handleRunSingle = async (req: ApiRequestConfig) => {
    if (runningReqId || isRunningSuite) return;
    setRunningReqId(req.id);
    const res = await executeHttpRequest(req, { timeoutMs });
    onRecordHistory(req, res);
    setRunResults((prev) => ({
      ...prev,
      [req.id]: {
        requestId: req.id,
        requestName: req.name,
        method: req.method,
        url: req.url,
        response: res,
        passed: res.ok,
      },
    }));
    setRunningReqId(null);
  };

  const handleRunCollectionSequentially = async (col: ApiCollection) => {
    if (isRunningSuite || col.requests.length === 0) return;
    setIsRunningSuite(true);
    stopSuiteFlagRef.current = false;

    for (const req of col.requests) {
      if (stopSuiteFlagRef.current) break;
      setRunningReqId(req.id);
      const controller = new AbortController();
      suiteAbortRef.current = controller;

      const res = await executeHttpRequest(req, {
        timeoutMs,
        signal: controller.signal,
      });

      onRecordHistory(req, res);
      setRunResults((prev) => ({
        ...prev,
        [req.id]: {
          requestId: req.id,
          requestName: req.name,
          method: req.method,
          url: req.url,
          response: res,
          passed: res.ok,
        },
      }));
    }

    suiteAbortRef.current = null;
    setRunningReqId(null);
    setIsRunningSuite(false);
  };

  const handleStopSuite = () => {
    stopSuiteFlagRef.current = true;
    suiteAbortRef.current?.abort();
  };

  const handleOpenNewReqModal = () => {
    if (!selectedCollection) return;
    setReqFormError(null);
    setEditingReq({
      id: createId('req'),
      name: '',
      method: 'GET',
      url: 'https://jsonplaceholder.typicode.com/posts/1',
      params: [],
      headers: [{ id: createId('h'), key: 'Accept', value: 'application/json', enabled: true }],
      body: '',
      collectionId: selectedCollection.id,
    });
  };

  const handleSaveReqModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReq || !selectedCollection) return;
    if (!editingReq.name.trim()) {
      setReqFormError('Please provide a request name.');
      return;
    }
    try {
      const parsed = new URL(editingReq.url.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setReqFormError('URL must start with http:// or https://.');
        return;
      }
    } catch {
      setReqFormError('Please enter a valid http:// or https:// URL.');
      return;
    }

    if (
      editingReq.body.trim() &&
      editingReq.method !== 'GET' &&
      editingReq.method !== 'DELETE'
    ) {
      try {
        JSON.parse(editingReq.body);
      } catch {
        setReqFormError('Request body must be valid JSON.');
        return;
      }
    }

    onSaveRequest(selectedCollection.id, {
      ...editingReq,
      name: editingReq.name.trim(),
      url: editingReq.url.trim(),
    });
    setEditingReq(null);
    setReqFormError(null);
  };

  const suiteSummary = selectedCollection
    ? selectedCollection.requests.reduce(
        (acc, req) => {
          const r = runResults[req.id];
          if (r) {
            acc.ran += 1;
            if (r.passed) acc.passed += 1;
            else acc.failed += 1;
          }
          return acc;
        },
        { ran: 0, passed: 0, failed: 0 }
      )
    : { ran: 0, passed: 0, failed: 0 };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Test Collections
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Organize reusable API requests and execute collections sequentially with pass/fail verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewColForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          New Collection
        </button>
      </div>

      {/* Create Collection inline form */}
      {showNewColForm && (
        <form
          onSubmit={handleCreateCollection}
          className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-4 flex flex-col md:flex-row gap-3 items-end"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Collection Name
            </label>
            <input
              type="text"
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="e.g. Auth & Sessions API"
              className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Description (optional)
            </label>
            <input
              type="text"
              value={newColDesc}
              onChange={(e) => setNewColDesc(e.target.value)}
              placeholder="Smoke tests for authentication endpoints"
              className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md whitespace-nowrap"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowNewColForm(false)}
              className="px-3 py-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Collections List */}
        <aside className="lg:col-span-4 border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-[#222630] text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Collections ({collections.length})
          </div>

          {collections.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No collections created yet. Click &ldquo;New Collection&rdquo; to organize your API tests.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-[#222630]">
              {collections.map((col) => {
                const isSelected = selectedCollection?.id === col.id;
                const isEditing = editingColId === col.id;
                const isConfirmDelete = confirmDeleteColId === col.id;

                if (isEditing) {
                  return (
                    <form
                      key={col.id}
                      onSubmit={handleSaveEditCol}
                      className="p-3 space-y-2 bg-zinc-50 dark:bg-[#151822]"
                    >
                      <input
                        type="text"
                        required
                        value={editColName}
                        onChange={(e) => setEditColName(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded text-zinc-900 dark:text-zinc-100"
                      />
                      <input
                        type="text"
                        value={editColDesc}
                        onChange={(e) => setEditColDesc(e.target.value)}
                        placeholder="Description"
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded text-zinc-900 dark:text-zinc-100"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 text-white rounded"
                        >
                          <Check className="w-3 h-3" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingColId(null)}
                          className="px-2 py-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={col.id}
                    className={`px-4 py-3 transition-colors ${
                      isSelected
                        ? 'bg-blue-500/8 dark:bg-blue-500/12'
                        : 'hover:bg-zinc-50 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(col.id)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {col.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {col.requests.length} {col.requests.length === 1 ? 'request' : 'requests'}
                          {col.isSample ? ' · Sample' : ''}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditCol(col)}
                          aria-label={`Rename ${col.name}`}
                          className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteColId(isConfirmDelete ? null : col.id)
                          }
                          aria-label={`Delete ${col.name}`}
                          className="p-1 text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isConfirmDelete && (
                      <div className="mt-2 pt-2 border-t border-zinc-200 dark:border-[#222630] flex items-center justify-between text-xs">
                        <span className="text-red-600 dark:text-red-400">Delete collection?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleConfirmDeleteCol(col.id)}
                            className="px-2 py-0.5 text-xs font-medium bg-red-600 text-white rounded"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteColId(null)}
                            className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Selected Collection Requests */}
        <section className="lg:col-span-8 border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
          {!selectedCollection ? (
            <div className="p-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Select or create a collection to inspect and run saved requests.
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-[#222630] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {selectedCollection.name}
                  </h2>
                  {selectedCollection.description && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {selectedCollection.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenNewReqModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded-md transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Request
                  </button>

                  {isRunningSuite ? (
                    <button
                      type="button"
                      onClick={handleStopSuite}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-500 text-white rounded-md transition-colors whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Stop Run
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRunCollectionSequentially(selectedCollection)}
                      disabled={selectedCollection.requests.length === 0 || Boolean(runningReqId)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-md transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Run All ({selectedCollection.requests.length})
                    </button>
                  )}
                </div>
              </div>

              {/* Suite summary bar */}
              {suiteSummary.ran > 0 && (
                <div className="px-5 py-2.5 bg-zinc-50 dark:bg-[#151822] border-b border-zinc-200 dark:border-[#222630] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                  <div className="flex items-center gap-3">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      Executed: {suiteSummary.ran}/{selectedCollection.requests.length}
                    </span>
                    <span aria-hidden="true" className="text-zinc-400">
                      ·
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Passed: {suiteSummary.passed}
                    </span>
                    <span aria-hidden="true" className="text-zinc-400">
                      ·
                    </span>
                    <span
                      className={
                        suiteSummary.failed > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }
                    >
                      Failed: {suiteSummary.failed}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRunResults({})}
                    className="text-xs font-sans text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    Clear Results
                  </button>
                </div>
              )}

              {selectedCollection.requests.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    This collection has no requests yet
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Add a request here or save one directly from API Tester.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-[#222630]">
                  {selectedCollection.requests.map((req) => {
                    const result = runResults[req.id];
                    const isThisRunning = runningReqId === req.id;

                    return (
                      <div key={req.id} className="px-5 py-3.5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`font-mono text-xs font-semibold w-12 shrink-0 ${getMethodColorClass(
                                  req.method
                                )}`}
                              >
                                {req.method}
                              </span>
                              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {req.name}
                              </span>
                            </div>
                            <div className="mt-1 pl-[58px] text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                              {req.url}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 pl-[58px] sm:pl-0 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRunSingle(req)}
                              disabled={Boolean(runningReqId) || isRunningSuite}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-zinc-100 dark:bg-[#1A1E29] hover:bg-zinc-200 dark:hover:bg-[#242938] text-zinc-800 dark:text-zinc-100 disabled:opacity-40 rounded transition-colors whitespace-nowrap"
                            >
                              {isThisRunning ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              Run
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenInTester(req)}
                              title="Open in API Tester"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1A1E29] rounded transition-colors whitespace-nowrap"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Tester
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReqFormError(null);
                                setEditingReq({ ...req });
                              }}
                              aria-label={`Edit ${req.name}`}
                              className="p-1.5 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 rounded"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRequest(selectedCollection.id, req.id)}
                              aria-label={`Delete ${req.name}`}
                              className="p-1.5 text-zinc-400 hover:text-red-500 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {result && (
                          <div className="ml-[58px] px-3 py-2 rounded bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-200 dark:border-[#222630] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={
                                  result.passed
                                    ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                    : 'font-semibold text-red-600 dark:text-red-400'
                                }
                              >
                                {result.passed ? 'PASS' : 'FAIL'}
                              </span>
                              <span aria-hidden="true" className="text-zinc-400">
                                ·
                              </span>
                              <span className={getStatusColorClass(result.response.status)}>
                                {result.response.status !== null
                                  ? `${result.response.status} ${result.response.statusText}`
                                  : result.response.statusText}
                              </span>
                              <span aria-hidden="true" className="text-zinc-400">
                                ·
                              </span>
                              <span className="text-zinc-600 dark:text-zinc-400">
                                {formatDuration(result.response.durationMs)}
                              </span>
                              <span aria-hidden="true" className="text-zinc-400">
                                ·
                              </span>
                              <span className="text-zinc-600 dark:text-zinc-400">
                                {formatBytes(result.response.sizeBytes)}
                              </span>
                            </div>
                            {result.response.errorMessage && (
                              <div className="w-full font-sans text-[11px] text-red-600 dark:text-red-400">
                                {result.response.errorMessage}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Add / Edit Request Modal */}
      {editingReq && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveReqModal}
            className="w-full max-w-lg border border-zinc-200 dark:border-[#2A2F3D] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {selectedCollection?.requests.some((r) => r.id === editingReq.id)
                  ? 'Edit Saved Request'
                  : 'Add Request to Collection'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingReq(null)}
                aria-label="Close dialog"
                className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reqFormError && (
              <div className="px-3 py-2 text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded">
                {reqFormError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Request Name
                </label>
                <input
                  type="text"
                  required
                  value={editingReq.name}
                  onChange={(e) => setEditingReq({ ...editingReq, name: e.target.value })}
                  placeholder="e.g. Fetch User Profile"
                  className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-[110px_1fr] gap-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Method
                  </label>
                  <select
                    value={editingReq.method}
                    onChange={(e) =>
                      setEditingReq({ ...editingReq, method: e.target.value as HttpMethod })
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                  >
                    {HTTP_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    URL
                  </label>
                  <input
                    type="url"
                    required
                    value={editingReq.url}
                    onChange={(e) => setEditingReq({ ...editingReq, url: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              {editingReq.method !== 'GET' && editingReq.method !== 'DELETE' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    JSON Body (optional)
                  </label>
                  <textarea
                    rows={5}
                    value={editingReq.body}
                    onChange={(e) => setEditingReq({ ...editingReq, body: e.target.value })}
                    spellCheck={false}
                    className="w-full p-2.5 text-xs font-mono bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingReq(null)}
                className="px-3.5 py-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md"
              >
                Save Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
