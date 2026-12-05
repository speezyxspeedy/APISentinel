export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type NavSection =
  | 'overview'
  | 'tester'
  | 'collections'
  | 'monitor'
  | 'schema'
  | 'regression'
  | 'history'
  | 'settings';

export type ThemePreference = 'dark' | 'light' | 'system';

export interface KeyValuePair {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export interface ApiRequestConfig {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  body: string;
  description?: string;
  collectionId?: string;
  isSample?: boolean;
}

export type ResponseErrorType =
  | 'invalid_url'
  | 'timeout'
  | 'aborted'
  | 'cors_or_network'
  | 'http_error';

export interface ApiResponseResult {
  ok: boolean;
  status: number | null;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  headers: Record<string, string>;
  rawBody: string;
  parsedJson: unknown | null;
  isJson: boolean;
  isEmpty: boolean;
  errorType?: ResponseErrorType;
  errorMessage?: string;
  timestamp: string;
  isSample?: boolean;
}

export interface RequestHistoryEntry {
  id: string;
  request: ApiRequestConfig;
  response: ApiResponseResult;
  source: 'tester' | 'collection' | 'monitor' | 'regression';
  isSample?: boolean;
}

export interface ApiCollection {
  id: string;
  name: string;
  description: string;
  requests: ApiRequestConfig[];
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface CollectionRunItemResult {
  requestId: string;
  requestName: string;
  method: HttpMethod;
  url: string;
  response: ApiResponseResult;
  passed: boolean;
}

export interface MonitorCheckRecord {
  id: string;
  timestamp: string;
  status: number | null;
  durationMs: number;
  ok: boolean;
  errorMessage?: string;
  isSample?: boolean;
}

export interface MonitorEndpoint {
  id: string;
  name: string;
  url: string;
  method: HttpMethod;
  expectedStatus: number;
  lastCheckedAt: string | null;
  latestStatus: number | null;
  latestDurationMs: number | null;
  isHealthy: boolean | null;
  lastError: string | null;
  history: MonitorCheckRecord[];
  isSample?: boolean;
}

export interface SchemaValidationError {
  path: string;
  keyword: string;
  message: string;
  expected?: string;
  actual?: string;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: SchemaValidationError[];
  checkedNodes: number;
  parseError?: string;
  schemaError?: string;
}

export interface SchemaPreset {
  id: string;
  name: string;
  description: string;
  jsonInput: string;
  schemaInput: string;
  isSample?: boolean;
}

export type RegressionDiffKind = 'added' | 'removed' | 'changed' | 'type_changed';

export interface RegressionDiffItem {
  path: string;
  kind: RegressionDiffKind;
  before: unknown;
  after: unknown;
  ignored: boolean;
}

export interface RegressionDiffReport {
  timestamp: string;
  statusChanged: boolean;
  baselineStatus: number | null;
  currentStatus: number | null;
  durationMs: number;
  diffs: RegressionDiffItem[];
  meaningfulChangeCount: number;
  ignoredCount: number;
  errorMessage?: string;
  passed: boolean;
  mode: 'live' | 'manual';
}

export interface RegressionBaseline {
  id: string;
  name: string;
  request: ApiRequestConfig;
  baselineStatus: number;
  baselineBodyRaw: string;
  baselineJson: unknown | null;
  ignoredPaths: string[];
  createdAt: string;
  lastComparedAt: string | null;
  lastComparison: RegressionDiffReport | null;
  isSample?: boolean;
}

export interface AppSettings {
  theme: ThemePreference;
  defaultTimeoutMs: number;
  monitorIntervalSec: number;
}

export interface WorkspaceData {
  version: number;
  collections: ApiCollection[];
  monitors: MonitorEndpoint[];
  history: RequestHistoryEntry[];
  baselines: RegressionBaseline[];
  schemaPresets: SchemaPreset[];
  settings: AppSettings;
}
