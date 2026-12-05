# API Sentinel

API Sentinel is a browser-based developer tool for testing HTTP APIs, monitoring endpoint reliability, validating JSON response schemas, and detecting API contract regressions.

## Features

- **Overview Dashboard**: Live metrics computed from local request history (total requests, 2xx success count, failed count, mean latency, success rate), response-time trend chart, status-code distribution, recent test activity, and endpoint health summary. Includes a toggle to separate live runs from sample workspace data.
- **API Tester**: Execute real `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` requests via `fetch` with editable query parameters, headers, and JSON bodies. Supports request cancellation, configurable timeouts, latency and payload-size measurements, pretty-printed and raw response views, response headers inspection, copy-to-clipboard, and handoffs to Collections, Schema Validator, and Regression Testing.
- **Collections**: Create, rename, and delete reusable request collections. Add or edit saved requests, run individual endpoints, or run entire collections sequentially with inline pass/fail summaries.
- **Health Monitor**: Track endpoint availability, HTTP status codes, and response latency with manual checks or configurable periodic checks while the application tab is open.
- **Schema Validator**: Validate JSON payloads against JSON Schema rules (`type`, `required`, `properties`, `additionalProperties`, `items`, `enum`, `const`, length/numeric bounds, patterns, and common string formats) with exact JSON path error reporting and one-click schema inference.
- **Regression Testing**: Capture baseline responses, re-run live endpoints or compare custom candidate JSON payloads, ignore volatile JSON paths (such as timestamps or request IDs), and review structured added/removed/modified/type-changed diff reports.
- **Request History**: Locally persisted log of requests across all views with URL search, method/status/origin filters, one-click reopen in API Tester, and clear controls.
- **Settings & Data Portability**: Dark, Light, and System theme modes, configurable default request timeout and monitoring interval, full workspace JSON export/import, sample workspace restore, and local data reset.

## Tech Stack

- **React 19** + **TypeScript**
- **Vite**
- **Tailwind CSS v4**
- **Recharts** (latency trend & status distribution charts)
- **Lucide React** (icons)
- **Browser LocalStorage** (client-side persistence)

## Getting Started

### Prerequisites

- Node.js 18+ and npm

### Install & Run Locally

```bash
npm install
npm run dev
```

The development server starts on `http://localhost:3000`.

### Build & Type-Check

```bash
npm run lint   # Run TypeScript type check (tsc --noEmit)
npm run build  # Build production bundle into dist/
npm run preview
```

## Project Structure

```text
src/
├── components/
│   ├── layout/          # Responsive sidebar navigation
│   ├── shared/          # Reusable KeyValueEditor and syntax-highlighted JsonCodeView
│   └── views/           # Overview, API Tester, Collections, Health Monitor,
│                        # Schema Validator, Regression Testing, History, Settings
├── data/
│   └── sampleWorkspace.ts   # First-launch sample workspace (clearly flagged as Sample)
├── hooks/
│   └── useSentinelStore.ts  # LocalStorage persistence, theme sync, and monitor scheduler
├── types/
│   └── sentinel.ts          # Shared TypeScript interfaces
└── utils/
    ├── httpClient.ts        # Browser fetch runner, timeout/abort handling, error diagnostics
    ├── schemaValidator.ts   # JSON Schema validator and schema generator
    └── regressionDiff.ts    # Deep JSON structural diff engine with path-ignore support
```

## Important Notes

- **Browser CORS Policy**: Because API Sentinel sends real HTTP requests directly from your browser using `fetch`, target APIs must return valid CORS headers (e.g., `Access-Control-Allow-Origin`). Requests blocked by CORS or network issues are reported honestly as failures.
- **Client-Side Health Monitoring**: Periodic health checks run strictly while the API Sentinel browser tab remains open and stop automatically when the tab is closed.
- **Local Data Storage**: All collections, history, baselines, monitors, and settings are saved locally in your browser's `localStorage` under `api_sentinel_workspace_v1`. Use **Settings → Export Workspace JSON** to back up or transfer your workspace.
