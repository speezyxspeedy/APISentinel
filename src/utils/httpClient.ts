import { ApiRequestConfig, ApiResponseResult, HttpMethod, KeyValuePair } from '../types/sentinel';

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function buildRequestUrl(rawUrl: string, params: KeyValuePair[]): { url: string | null; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { url: null, error: 'Request URL is required. Enter a full http:// or https:// endpoint.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      url: null,
      error: `Invalid URL "${trimmed}". Include the protocol (e.g., https://jsonplaceholder.typicode.com/posts/1).`,
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      url: null,
      error: `Unsupported protocol "${parsed.protocol}". Only http:// and https:// URLs are supported.`,
    };
  }

  const enabledParams = params.filter((p) => p.enabled && p.key.trim().length > 0);
  if (enabledParams.length > 0) {
    // Append enabled query parameters without duplicating identical ones already on the base URL
    enabledParams.forEach((p) => {
      parsed.searchParams.set(p.key.trim(), p.value);
    });
  }

  return { url: parsed.toString() };
}

export function extractQueryParamsFromUrl(rawUrl: string): KeyValuePair[] {
  try {
    const parsed = new URL(rawUrl.trim());
    const pairs: KeyValuePair[] = [];
    parsed.searchParams.forEach((value, key) => {
      pairs.push({
        id: createId('param'),
        key,
        value,
        enabled: true,
      });
    });
    return pairs;
  } catch {
    return [];
  }
}

export function stripQueryString(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    return `${parsed.origin}${parsed.pathname}${parsed.hash}`;
  } catch {
    return rawUrl.split('?')[0] ?? rawUrl;
  }
}

export interface ExecuteRequestOptions {
  timeoutMs: number;
  signal?: AbortSignal;
}

export async function executeHttpRequest(
  config: ApiRequestConfig,
  options: ExecuteRequestOptions
): Promise<ApiResponseResult> {
  const timestamp = new Date().toISOString();
  const { url, error: urlError } = buildRequestUrl(config.url, config.params);

  if (!url || urlError) {
    return {
      ok: false,
      status: null,
      statusText: 'Invalid URL',
      durationMs: 0,
      sizeBytes: 0,
      headers: {},
      rawBody: '',
      parsedJson: null,
      isJson: false,
      isEmpty: true,
      errorType: 'invalid_url',
      errorMessage: urlError ?? 'Invalid request URL.',
      timestamp,
      isSample: false,
    };
  }

  const headers = new Headers();
  let hasContentType = false;

  for (const h of config.headers) {
    if (h.enabled && h.key.trim()) {
      const key = h.key.trim();
      try {
        headers.set(key, h.value);
        if (key.toLowerCase() === 'content-type') {
          hasContentType = true;
        }
      } catch {
        return {
          ok: false,
          status: null,
          statusText: 'Invalid Header',
          durationMs: 0,
          sizeBytes: 0,
          headers: {},
          rawBody: '',
          parsedJson: null,
          isJson: false,
          isEmpty: true,
          errorType: 'invalid_url',
          errorMessage: `Invalid HTTP header name or value: "${key}". Header names must contain valid ASCII token characters.`,
          timestamp,
          isSample: false,
        };
      }
    }
  }

  const allowsBody = config.method !== 'GET' && config.method !== 'DELETE';
  const trimmedBody = config.body.trim();
  const shouldSendBody = allowsBody && trimmedBody.length > 0;

  if (shouldSendBody && !hasContentType) {
    headers.set('Content-Type', 'application/json');
  }

  const internalController = new AbortController();
  let timedOut = false;
  let userAborted = false;

  const onExternalAbort = () => {
    userAborted = true;
    internalController.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      userAborted = true;
      internalController.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutHandle = window.setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, Math.max(500, options.timeoutMs));

  const start = performance.now();

  try {
    const response = await fetch(url, {
      method: config.method,
      headers,
      body: shouldSendBody ? config.body : undefined,
      signal: internalController.signal,
      mode: 'cors',
      credentials: 'omit',
    });

    const rawBody = await response.text();
    const durationMs = Math.max(1, Math.round(performance.now() - start));
    const sizeBytes = new TextEncoder().encode(rawBody).length;

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const isEmpty = rawBody.trim().length === 0;
    let parsedJson: unknown | null = null;
    let isJson = false;

    if (!isEmpty) {
      try {
        parsedJson = JSON.parse(rawBody);
        isJson = true;
      } catch {
        parsedJson = null;
        isJson = false;
      }
    }

    const ok = response.status >= 200 && response.status < 300;

    return {
      ok,
      status: response.status,
      statusText: response.statusText || getDefaultStatusText(response.status),
      durationMs,
      sizeBytes,
      headers: responseHeaders,
      rawBody,
      parsedJson,
      isJson,
      isEmpty,
      errorType: ok ? undefined : 'http_error',
      errorMessage: ok
        ? undefined
        : `Server returned HTTP ${response.status} ${response.statusText || getDefaultStatusText(response.status)}.`,
      timestamp,
      isSample: false,
    };
  } catch (err) {
    const durationMs = Math.max(1, Math.round(performance.now() - start));

    if (userAborted) {
      return {
        ok: false,
        status: null,
        statusText: 'Cancelled',
        durationMs,
        sizeBytes: 0,
        headers: {},
        rawBody: '',
        parsedJson: null,
        isJson: false,
        isEmpty: true,
        errorType: 'aborted',
        errorMessage: 'Request was cancelled before completing.',
        timestamp,
        isSample: false,
      };
    }

    if (timedOut || (err instanceof DOMException && err.name === 'AbortError')) {
      return {
        ok: false,
        status: null,
        statusText: 'Timeout',
        durationMs,
        sizeBytes: 0,
        headers: {},
        rawBody: '',
        parsedJson: null,
        isJson: false,
        isEmpty: true,
        errorType: 'timeout',
        errorMessage: `Request timed out after ${options.timeoutMs} ms. You can adjust the default timeout in Settings.`,
        timestamp,
        isSample: false,
      };
    }

    const rawDetail = err instanceof Error ? err.message : String(err);
    const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const isHttpTarget = url.startsWith('http://');
    const mixedContentHint =
      isHttpsPage && isHttpTarget
        ? ' Note: Calling an http:// endpoint from an https:// page is blocked by browser Mixed Content policy.'
        : '';

    return {
      ok: false,
      status: null,
      statusText: 'Network / CORS Error',
      durationMs,
      sizeBytes: 0,
      headers: {},
      rawBody: '',
      parsedJson: null,
      isJson: false,
      isEmpty: true,
      errorType: 'cors_or_network',
      errorMessage:
        `Browser fetch failed (${rawDetail}). Because API Sentinel executes real HTTP requests directly from your browser, ` +
        `the target server must send valid CORS headers (Access-Control-Allow-Origin) and be reachable over the network.${mixedContentHint}`,
      timestamp,
      isSample: false,
    };
  } finally {
    window.clearTimeout(timeoutHandle);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function getDefaultStatusText(status: number): string {
  const map: Record<number, string> = {
    200: 'OK',
    201: 'Created',
    202: 'Accepted',
    204: 'No Content',
    301: 'Moved Permanently',
    302: 'Found',
    304: 'Not Modified',
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    405: 'Method Not Allowed',
    408: 'Request Timeout',
    409: 'Conflict',
    422: 'Unprocessable Entity',
    429: 'Too Many Requests',
    500: 'Internal Server Error',
    502: 'Bad Gateway',
    503: 'Service Unavailable',
    504: 'Gateway Timeout',
  };
  return map[status] ?? '';
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })}`;
}

export function getMethodColorClass(method: HttpMethod): string {
  switch (method) {
    case 'GET':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'POST':
      return 'text-blue-600 dark:text-blue-400';
    case 'PUT':
      return 'text-amber-600 dark:text-amber-400';
    case 'PATCH':
      return 'text-violet-600 dark:text-violet-400';
    case 'DELETE':
      return 'text-red-600 dark:text-red-400';
  }
}

export function getStatusColorClass(status: number | null): string {
  if (status === null) return 'text-red-600 dark:text-red-400';
  if (status >= 200 && status < 300) return 'text-emerald-600 dark:text-emerald-400';
  if (status >= 300 && status < 400) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}
