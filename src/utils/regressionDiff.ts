import { RegressionDiffItem, RegressionDiffReport } from '../types/sentinel';

function getValueType(val: unknown): string {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  return typeof val;
}

function normalizePathPattern(pattern: string): string {
  const trimmed = pattern.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('$')) return trimmed;
  if (trimmed.startsWith('.')) return `$${trimmed}`;
  return trimmed;
}

export function isPathIgnored(path: string, ignoredPaths: string[]): boolean {
  for (const rawPattern of ignoredPaths) {
    const pattern = normalizePathPattern(rawPattern);
    if (!pattern) continue;

    // Exact match: "$.timestamp" === "$.timestamp"
    if (pattern === path) return true;

    // Prefix match for subtrees: ignoring "$.meta" ignores "$.meta.requestId"
    if (path.startsWith(`${pattern}.`) || path.startsWith(`${pattern}[`)) return true;

    // Wildcard index match: "$.items[*].updatedAt" matches "$.items[0].updatedAt"
    if (pattern.includes('[*]') || pattern.includes('*')) {
      const escaped = pattern
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\\\[\\\*\\\]/g, '\\[\\d+\\]')
        .replace(/\\\*/g, '[^.\\[\\]]+');
      const regex = new RegExp(`^${escaped}($|\\.|\\[)`);
      if (regex.test(path)) return true;
    }

    // Bare key name match: "updatedAt" matches "$.updatedAt" or "$.items[2].updatedAt"
    if (!pattern.startsWith('$')) {
      const segmentRegex = new RegExp(`(\\.|^)${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\.|\\[)`);
      if (segmentRegex.test(path)) return true;
    }
  }
  return false;
}

function walkDiff(
  before: unknown,
  after: unknown,
  path: string,
  ignoredPaths: string[],
  diffs: RegressionDiffItem[]
): void {
  if (Object.is(before, after)) return;

  const typeBefore = getValueType(before);
  const typeAfter = getValueType(after);

  if (typeBefore !== typeAfter) {
    diffs.push({
      path,
      kind: 'type_changed',
      before,
      after,
      ignored: isPathIgnored(path, ignoredPaths),
    });
    return;
  }

  if (Array.isArray(before) && Array.isArray(after)) {
    const maxLen = Math.max(before.length, after.length);
    for (let i = 0; i < maxLen; i += 1) {
      const itemPath = `${path}[${i}]`;
      if (i >= before.length) {
        diffs.push({
          path: itemPath,
          kind: 'added',
          before: undefined,
          after: after[i],
          ignored: isPathIgnored(itemPath, ignoredPaths),
        });
      } else if (i >= after.length) {
        diffs.push({
          path: itemPath,
          kind: 'removed',
          before: before[i],
          after: undefined,
          ignored: isPathIgnored(itemPath, ignoredPaths),
        });
      } else {
        walkDiff(before[i], after[i], itemPath, ignoredPaths, diffs);
      }
    }
    return;
  }

  if (typeBefore === 'object' && before !== null && after !== null) {
    const objBefore = before as Record<string, unknown>;
    const objAfter = after as Record<string, unknown>;
    const keys = new Set([...Object.keys(objBefore), ...Object.keys(objAfter)]);

    for (const key of keys) {
      const propPath = `${path}.${key}`;
      const inBefore = key in objBefore;
      const inAfter = key in objAfter;

      if (!inBefore && inAfter) {
        diffs.push({
          path: propPath,
          kind: 'added',
          before: undefined,
          after: objAfter[key],
          ignored: isPathIgnored(propPath, ignoredPaths),
        });
      } else if (inBefore && !inAfter) {
        diffs.push({
          path: propPath,
          kind: 'removed',
          before: objBefore[key],
          after: undefined,
          ignored: isPathIgnored(propPath, ignoredPaths),
        });
      } else {
        walkDiff(objBefore[key], objAfter[key], propPath, ignoredPaths, diffs);
      }
    }
    return;
  }

  // Primitive change
  diffs.push({
    path,
    kind: 'changed',
    before,
    after,
    ignored: isPathIgnored(path, ignoredPaths),
  });
}

export function compareResponses(params: {
  baselineStatus: number | null;
  currentStatus: number | null;
  baselineJson: unknown | null;
  currentJson: unknown | null;
  baselineRaw: string;
  currentRaw: string;
  ignoredPaths: string[];
  durationMs: number;
  errorMessage?: string;
  mode: 'live' | 'manual';
}): RegressionDiffReport {
  const timestamp = new Date().toISOString();
  const statusChanged = params.baselineStatus !== params.currentStatus;
  const diffs: RegressionDiffItem[] = [];

  if (params.errorMessage) {
    return {
      timestamp,
      statusChanged,
      baselineStatus: params.baselineStatus,
      currentStatus: params.currentStatus,
      durationMs: params.durationMs,
      diffs: [],
      meaningfulChangeCount: 0,
      ignoredCount: 0,
      errorMessage: params.errorMessage,
      passed: false,
      mode: params.mode,
    };
  }

  if (params.baselineJson !== null && params.currentJson !== null) {
    walkDiff(params.baselineJson, params.currentJson, '$', params.ignoredPaths, diffs);
  } else if (params.baselineRaw !== params.currentRaw) {
    diffs.push({
      path: '$',
      kind: 'changed',
      before: params.baselineRaw,
      after: params.currentRaw,
      ignored: isPathIgnored('$', params.ignoredPaths),
    });
  }

  const ignoredCount = diffs.filter((d) => d.ignored).length;
  const meaningfulChangeCount = diffs.length - ignoredCount;
  const passed = !statusChanged && meaningfulChangeCount === 0;

  return {
    timestamp,
    statusChanged,
    baselineStatus: params.baselineStatus,
    currentStatus: params.currentStatus,
    durationMs: params.durationMs,
    diffs,
    meaningfulChangeCount,
    ignoredCount,
    passed,
    mode: params.mode,
  };
}

export function formatDiffValue(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (typeof val === 'string') return `"${val}"`;
  try {
    const serialized = JSON.stringify(val);
    if (serialized.length > 120) {
      return `${serialized.slice(0, 117)}...`;
    }
    return serialized;
  } catch {
    return String(val);
  }
}
