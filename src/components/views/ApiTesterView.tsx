import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Copy,
  FileCode2,
  GitCompareArrows,
  Loader2,
  Send,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import {
  ApiCollection,
  ApiRequestConfig,
  ApiResponseResult,
  HttpMethod,
} from '../../types/sentinel';
import {
  buildRequestUrl,
  createId,
  executeHttpRequest,
  formatBytes,
  formatDuration,
  formatTimestamp,
  getMethodColorClass,
  getStatusColorClass,
} from '../../utils/httpClient';
import { KeyValueEditor } from '../shared/KeyValueEditor';
import { JsonCodeView } from '../shared/JsonCodeView';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

interface ApiTesterViewProps {
  request: ApiRequestConfig;
  onChangeRequest: (next: ApiRequestConfig) => void;
  collections: ApiCollection[];
  timeoutMs: number;
  onRecordHistory: (request: ApiRequestConfig, response: ApiResponseResult) => void;
  onSaveToCollection: (collectionId: string, request: ApiRequestConfig) => void;
  onCreateCollection: (name: string, description?: string) => ApiCollection;
  onSendToSchemaValidator: (jsonBody: string) => void;
  onSaveAsBaseline: (request: ApiRequestConfig, response: ApiResponseResult) => void;
}

export const ApiTesterView: React.FC<ApiTesterViewProps> = ({
  request,
  onChangeRequest,
  collections,
  timeoutMs,
  onRecordHistory,
  onSaveToCollection,
  onCreateCollection,
  onSendToSchemaValidator,
  onSaveAsBaseline,
}) => {
  const [reqTab, setReqTab] = useState<'params' | 'headers' | 'body'>('params');
  const [resTab, setResTab] = useState<'pretty' | 'raw' | 'headers'>('pretty');
  const [isLoading, setIsLoading] = useState(false);
  const [response, setResponse] = useState<ApiResponseResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [baselineNotice, setBaselineNotice] = useState<string | null>(null);

  // Save to collection modal state
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState(request.name || 'Untitled Request');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    request.collectionId || collections[0]?.id || ''
  );
  const [newCollectionName, setNewCollectionName] = useState('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSaveName(request.name || 'Untitled Request');
    if (request.collectionId) {
      setSelectedCollectionId(request.collectionId);
    } else if (!selectedCollectionId && collections.length > 0) {
      setSelectedCollectionId(collections[0].id);
    }
  }, [request.id, request.name, request.collectionId, collections, selectedCollectionId]);

  const resolvedUrlPreview = useMemo(() => {
    const built = buildRequestUrl(request.url, request.params);
    return built.url;
  }, [request.url, request.params]);

  const bodyJsonState = useMemo(() => {
    const trimmed = request.body.trim();
    if (!trimmed) return { valid: true, message: null };
    try {
      JSON.parse(trimmed);
      return { valid: true, message: 'Valid JSON' };
    } catch (err) {
      return {
        valid: false,
        message: err instanceof Error ? err.message : 'Invalid JSON syntax',
      };
    }
  }, [request.body]);

  const handleSend = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setBaselineNotice(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const result = await executeHttpRequest(request, {
      timeoutMs,
      signal: controller.signal,
    });

    abortControllerRef.current = null;
    setIsLoading(false);
    setResponse(result);

    if (result.isJson) {
      setResTab('pretty');
    } else if (!result.isEmpty) {
      setResTab('raw');
    }

    onRecordHistory(request, result);
  };

  const handleCancel = () => {
    abortControllerRef.current?.abort();
  };

  const handleFormatBody = () => {
    const trimmed = request.body.trim();
    if (!trimmed) return;
    try {
      const parsed = JSON.parse(trimmed);
      onChangeRequest({ ...request, body: JSON.stringify(parsed, null, 2) });
    } catch {
      // Keep invalid JSON as-is; inline error already shown
    }
  };

  const handleCopyResponse = async () => {
    if (!response) return;
    const text =
      resTab === 'pretty' && response.isJson
        ? JSON.stringify(response.parsedJson, null, 2)
        : response.rawBody;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe fallback
    }
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = saveName.trim() || 'Untitled Request';
    let targetColId = selectedCollectionId;

    if (newCollectionName.trim()) {
      const created = onCreateCollection(newCollectionName.trim());
      targetColId = created.id;
      setSelectedCollectionId(created.id);
      setNewCollectionName('');
    }

    if (!targetColId) return;

    const reqToSave: ApiRequestConfig = {
      ...request,
      id: request.collectionId === targetColId ? request.id : createId('req'),
      name: trimmedName,
      collectionId: targetColId,
      isSample: false,
    };

    onSaveToCollection(targetColId, reqToSave);
    onChangeRequest(reqToSave);
    setShowSaveModal(false);
    setSaveNotice(`Saved "${trimmedName}" to collection.`);
    window.setTimeout(() => setSaveNotice(null), 2600);
  };

  const handleSaveBaselineClick = () => {
    if (!response || response.status === null) return;
    onSaveAsBaseline(request, response);
    setBaselineNotice('Saved as regression baseline.');
    window.setTimeout(() => setBaselineNotice(null), 2800);
  };

  const activeParamsCount = request.params.filter((p) => p.enabled && p.key.trim()).length;
  const activeHeadersCount = request.headers.filter((h) => h.enabled && h.key.trim()).length;
  const allowsBody = request.method !== 'GET' && request.method !== 'DELETE';
  const headerEntries = response ? Object.entries(response.headers) : [];

  return (
    <div className="space-y-5">
      {/* Top Request Bar */}
      <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <input
              type="text"
              value={request.name}
              onChange={(e) => onChangeRequest({ ...request, name: e.target.value })}
              placeholder="Request name"
              aria-label="Request name"
              className="text-sm font-semibold bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-1.5 py-0.5 -ml-1.5 min-w-[180px]"
            />
            {saveNotice && (
              <span className="text-xs text-emerald-600 dark:text-emerald-400">{saveNotice}</span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={() =>
                onChangeRequest({
                  id: createId('req'),
                  name: 'Get Single Post',
                  method: 'GET',
                  url: 'https://jsonplaceholder.typicode.com/posts/1',
                  params: [],
                  headers: [{ id: createId('h'), key: 'Accept', value: 'application/json', enabled: true }],
                  body: '',
                })
              }
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap"
            >
              Demo GET
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                onChangeRequest({
                  id: createId('req'),
                  name: 'Create Post (JSON)',
                  method: 'POST',
                  url: 'https://jsonplaceholder.typicode.com/posts',
                  params: [],
                  headers: [
                    { id: createId('h'), key: 'Content-Type', value: 'application/json', enabled: true },
                  ],
                  body: JSON.stringify(
                    {
                      title: 'API Sentinel Verification',
                      body: 'Testing JSON POST execution and latency tracking.',
                      userId: 1,
                    },
                    null,
                    2
                  ),
                });
                setReqTab('body');
              }}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap"
            >
              Demo POST
            </button>
          </div>
        </div>

        {/* Method + URL + Send/Cancel + Save */}
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex flex-1 min-w-0 border border-zinc-300 dark:border-[#2A2F3D] rounded-md overflow-hidden bg-zinc-50 dark:bg-[#0C0D10] focus-within:ring-2 focus-within:ring-blue-500/40 focus-within:border-blue-500">
            <select
              value={request.method}
              onChange={(e) =>
                onChangeRequest({ ...request, method: e.target.value as HttpMethod })
              }
              aria-label="HTTP Method"
              className={`px-3 py-2.5 text-xs font-mono font-semibold bg-zinc-100 dark:bg-[#161922] border-r border-zinc-300 dark:border-[#2A2F3D] focus:outline-none cursor-pointer ${getMethodColorClass(
                request.method
              )}`}
            >
              {HTTP_METHODS.map((m) => (
                <option key={m} value={m} className="text-zinc-900 dark:text-zinc-100 bg-white dark:bg-[#161922]">
                  {m}
                </option>
              ))}
            </select>

            <input
              type="url"
              value={request.url}
              onChange={(e) => onChangeRequest({ ...request, url: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="https://api.example.com/v1/resource"
              aria-label="Request URL"
              className="flex-1 min-w-0 px-3 py-2.5 text-xs font-mono bg-transparent text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isLoading ? (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-red-600 hover:bg-red-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSend}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send Request
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSaveModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border border-zinc-300 dark:border-[#2A2F3D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#191D27] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save
            </button>
          </div>
        </div>

        {resolvedUrlPreview && activeParamsCount > 0 && (
          <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
            Resolved URL: <span className="text-zinc-700 dark:text-zinc-300">{resolvedUrlPreview}</span>
          </div>
        )}

        {/* Request Config Tabs */}
        <div className="pt-1">
          <div className="flex items-center gap-5 border-b border-zinc-200 dark:border-[#222630] mb-3">
            <button
              type="button"
              onClick={() => setReqTab('params')}
              className={`pb-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                reqTab === 'params'
                  ? 'border-blue-500 text-zinc-900 dark:text-zinc-100'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Query Params {activeParamsCount > 0 ? `(${activeParamsCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setReqTab('headers')}
              className={`pb-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                reqTab === 'headers'
                  ? 'border-blue-500 text-zinc-900 dark:text-zinc-100'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Headers {activeHeadersCount > 0 ? `(${activeHeadersCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setReqTab('body')}
              className={`pb-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                reqTab === 'body'
                  ? 'border-blue-500 text-zinc-900 dark:text-zinc-100'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              JSON Body {request.body.trim() && allowsBody ? '· Set' : ''}
            </button>
          </div>

          {reqTab === 'params' && (
            <KeyValueEditor
              items={request.params}
              onChange={(params) => onChangeRequest({ ...request, params })}
              keyPlaceholder="postId"
              valuePlaceholder="1"
              addLabel="Add Parameter"
              emptyHint="No query parameters configured. Enabled parameters are appended to the request URL."
            />
          )}

          {reqTab === 'headers' && (
            <div className="space-y-2">
              <KeyValueEditor
                items={request.headers}
                onChange={(headers) => onChangeRequest({ ...request, headers })}
                keyPlaceholder="Authorization"
                valuePlaceholder="Bearer ..."
                addLabel="Add Header"
                emptyHint="No custom request headers configured. Content-Type: application/json is added automatically for JSON bodies."
              />
            </div>
          )}

          {reqTab === 'body' && (
            <div className="space-y-2">
              {!allowsBody && (
                <div className="px-3 py-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-md">
                  HTTP {request.method} requests do not send a request body in browser fetch. Switch to POST, PUT, or PATCH to transmit a JSON payload.
                </div>
              )}

              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Request payload (JSON)</span>
                  {request.body.trim() && (
                    <span
                      className={
                        bodyJsonState.valid
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      · {bodyJsonState.message}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleFormatBody}
                  disabled={!request.body.trim() || !bodyJsonState.valid}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 disabled:opacity-40 hover:underline whitespace-nowrap"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  Format JSON
                </button>
              </div>

              <textarea
                value={request.body}
                onChange={(e) => onChangeRequest({ ...request, body: e.target.value })}
                rows={7}
                spellCheck={false}
                placeholder={'{\n  "title": "Sample payload",\n  "userId": 1\n}'}
                className="w-full p-3 font-mono text-xs leading-relaxed bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-200 dark:border-[#222630] rounded-md text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 resize-y"
              />
            </div>
          )}
        </div>
      </div>

      {/* Response Inspector */}
      <div className="border border-zinc-200 dark:border-[#222630] rounded-lg bg-white dark:bg-[#111318] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-zinc-200 dark:border-[#222630]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">Response</span>
            {response && (
              <>
                <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
                  ·
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${getStatusColorClass(
                    response.status
                  )}`}
                >
                  {response.status !== null
                    ? `${response.status} ${response.statusText}`
                    : response.statusText}
                </span>
                <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
                  ·
                </span>
                <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                  {formatDuration(response.durationMs)}
                </span>
                <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
                  ·
                </span>
                <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                  {formatBytes(response.sizeBytes)}
                </span>
                <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
                  ·
                </span>
                <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {formatTimestamp(response.timestamp)}
                </span>
              </>
            )}
          </div>

          {response && (
            <div className="flex flex-wrap items-center gap-2">
              {baselineNotice && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  {baselineNotice}
                </span>
              )}
              {response.isJson && (
                <button
                  type="button"
                  onClick={() =>
                    onSendToSchemaValidator(JSON.stringify(response.parsedJson, null, 2))
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1B1F2A] border border-zinc-200 dark:border-[#262B38] rounded transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Validate Schema
                </button>
              )}
              {response.status !== null && (
                <button
                  type="button"
                  onClick={handleSaveBaselineClick}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1B1F2A] border border-zinc-200 dark:border-[#262B38] rounded transition-colors whitespace-nowrap"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  Save Baseline
                </button>
              )}
              {!response.isEmpty && (
                <button
                  type="button"
                  onClick={handleCopyResponse}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1B1F2A] border border-zinc-200 dark:border-[#262B38] rounded transition-colors whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-500 dark:text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
            <div className="text-xs font-mono">
              Executing {request.method} {resolvedUrlPreview || request.url}...
            </div>
          </div>
        )}

        {/* Empty initial state */}
        {!isLoading && !response && (
          <div className="py-14 px-6 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Ready to send an HTTP request
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              Requests execute directly from your browser using fetch. Targets must allow browser CORS
              requests (such as JSONPlaceholder, GitHub REST API, or your CORS-enabled local/staging APIs).
            </p>
          </div>
        )}

        {/* Response Output */}
        {!isLoading && response && (
          <div>
            {/* Error Diagnostic Callout */}
            {response.errorMessage && (
              <div className="m-4 p-3.5 rounded-md border border-red-500/30 bg-red-500/8 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-red-600 dark:text-red-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {response.errorType === 'cors_or_network'
                      ? 'Network or Browser CORS Failure'
                      : response.errorType === 'timeout'
                      ? 'Request Timed Out'
                      : response.errorType === 'invalid_url'
                      ? 'Invalid Request Configuration'
                      : response.errorType === 'aborted'
                      ? 'Request Cancelled'
                      : `HTTP Error ${response.status}`}
                  </span>
                </div>
                <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {response.errorMessage}
                </p>
                {response.errorType === 'cors_or_network' && (
                  <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed pt-0.5">
                    Browser security prevents client-side apps from reading cross-origin responses unless the server responds with{' '}
                    <code className="font-mono text-zinc-800 dark:text-zinc-200">
                      Access-Control-Allow-Origin
                    </code>
                    . If you control the API, enable CORS for this origin or verify network reachability.
                  </p>
                )}
              </div>
            )}

            {/* Response Tabs */}
            {response.status !== null && (
              <>
                <div className="flex items-center gap-5 px-4 border-b border-zinc-200 dark:border-[#222630]">
                  <button
                    type="button"
                    onClick={() => setResTab('pretty')}
                    className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      resTab === 'pretty'
                        ? 'border-blue-500 text-zinc-900 dark:text-zinc-100'
                        : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Pretty
                  </button>
                  <button
                    type="button"
                    onClick={() => setResTab('raw')}
                    className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      resTab === 'raw'
                        ? 'border-blue-500 text-zinc-900 dark:text-zinc-100'
                        : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Raw
                  </button>
                  <button
                    type="button"
                    onClick={() => setResTab('headers')}
                    className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      resTab === 'headers'
                        ? 'border-blue-500 text-zinc-900 dark:text-zinc-100'
                        : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Headers ({headerEntries.length})
                  </button>
                </div>

                <div className="bg-zinc-50/70 dark:bg-[#0C0D10]">
                  {resTab === 'pretty' && (
                    <>
                      {response.isEmpty ? (
                        <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                          Empty response body (0 bytes).
                        </div>
                      ) : response.isJson ? (
                        <JsonCodeView data={response.parsedJson} />
                      ) : (
                        <div className="p-4 space-y-2">
                          <div className="text-xs text-amber-600 dark:text-amber-400">
                            Response is not valid JSON (Content-Type:{' '}
                            {response.headers['content-type'] || 'unspecified'}). Showing raw text.
                          </div>
                          <pre className="font-mono text-xs whitespace-pre-wrap break-all text-zinc-800 dark:text-zinc-200 max-h-[380px] overflow-auto">
                            {response.rawBody}
                          </pre>
                        </div>
                      )}
                    </>
                  )}

                  {resTab === 'raw' && (
                    <pre className="p-4 font-mono text-xs whitespace-pre-wrap break-all text-zinc-800 dark:text-zinc-200 max-h-[420px] overflow-auto">
                      {response.isEmpty ? '(Empty response body)' : response.rawBody}
                    </pre>
                  )}

                  {resTab === 'headers' && (
                    <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                      {headerEntries.length === 0 ? (
                        <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">
                          No readable response headers exposed by browser CORS policy.
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-zinc-200 dark:border-[#222630] text-[11px] text-zinc-500 dark:text-zinc-400">
                              <th className="py-2 px-4 w-1/3">Header</th>
                              <th className="py-2 px-4">Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-200 dark:divide-[#222630] font-mono">
                            {headerEntries.map(([k, v]) => (
                              <tr key={k}>
                                <td className="py-2 px-4 text-sky-700 dark:text-sky-300 break-all">
                                  {k}
                                </td>
                                <td className="py-2 px-4 text-zinc-800 dark:text-zinc-200 break-all">
                                  {v}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Save to Collection Modal */}
      {showSaveModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-request-title"
        >
          <form
            onSubmit={handleConfirmSave}
            className="w-full max-w-md border border-zinc-200 dark:border-[#2A2F3D] rounded-lg bg-white dark:bg-[#111318] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="save-request-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Save Request to Collection
              </h2>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                aria-label="Close dialog"
                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Request Name
                </label>
                <input
                  type="text"
                  required
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              {collections.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Existing Collection
                  </label>
                  <select
                    value={selectedCollectionId}
                    onChange={(e) => setSelectedCollectionId(e.target.value)}
                    disabled={Boolean(newCollectionName.trim())}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                  >
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.requests.length})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  {collections.length > 0 ? 'Or Create New Collection' : 'New Collection Name'}
                </label>
                <input
                  type="text"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="e.g. Payments API v2"
                  className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-[#0C0D10] border border-zinc-300 dark:border-[#2A2F3D] rounded-md text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedCollectionId && !newCollectionName.trim()}
                className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-md transition-colors"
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
