# Testing & Security Audit Report
## AI Newsroom – Intelligent News Content Verification Platform

**Audit Date:** 2026-12-05  
**Scope:** Automated unit/integration tests, PDF binary generation tests, production build check, security audit, and browser UI verification.

---

## 1. Executed Automated Test Suites

### 1.1 Backend Test Suite (`npm --prefix server test`)
**Result:** **9/9 Passed, 0 Failed** (`283.41ms`)

| Test File | Suite | Verified Behavior |
| :--- | :--- | :--- |
| [api.test.js](../server/tests/api.test.js) | Default unconfigured app security | `GET /api/health` returns `200`; unauthenticated `/api/articles` returns `401`; role-spoofing header `x-user-role: senior_editor` ignored and fails closed (`503 AUTH_SERVICE_NOT_CONFIGURED`). |
| [api.test.js](../server/tests/api.test.js) | Full API route lifecycle & guardrails | Covers `POST /api/articles` (paste & `.txt`), `.pdf` / >2 MB rejection (`400`), malformed/injection ID rejection (`400`), `GET`/`PATCH`/`DELETE /api/articles`, `POST /api/articles/:id/analyze` forcing tampered `"Verified"` AI output to `"Pending"`, `PATCH /api/claims/:id` (`403` for `reporter`), `POST /api/claims/:id/sources` (`javascript:` blocked, Tier 4 blocked from `Verified`), `PATCH /api/claims/:id/verify`, `PATCH /api/articles/:id/decision` (`409 APPROVAL_GATE_BLOCKED` while `Pending`), `GET /api/me`, and `GET /api/articles/:id/report`. |
| [editorialWorkflow.test.js](../server/tests/editorialWorkflow.test.js) | Source Quality Rubric guardrail | Verifies `assessSourceQuality()` returns `insufficient_info` when publisher/date/excerpt/notes are absent and computes 0–100 score across 5 criteria when complete. |
| [editorialWorkflow.test.js](../server/tests/editorialWorkflow.test.js) | Editorial workflow & locks | Tests `PATCH /api/claims/:id/sources/:sourceId`, `Unsupported` → `Needs Further Review` → `Verified` + `Not Applicable` transitions, `verifications` history preservation, `PATCH /api/date-inconsistencies/:id/resolve` (`confirmed_error` blocking approval with `409`), and finalized-decision lock (`403 DECISION_LOCKED` for regular `editor`, `200` for `administrator`). |
| [geminiService.test.js](../server/tests/geminiService.test.js) | Missing API key | Returns `503 AI_SERVICE_NOT_CONFIGURED` cleanly without credential leakage. |
| [geminiService.test.js](../server/tests/geminiService.test.js) | Quota & request deduplication | Concurrent and repeated identical extraction calls coalesce and hit SHA-256 TTL cache (3 calls → 1 upstream call). |
| [geminiService.test.js](../server/tests/geminiService.test.js) | Malformed JSON & 429 limits | Rejects malformed JSON (`502 AI_MALFORMED_JSON`), schema failures (`502 AI_SCHEMA_VALIDATION_FAILED`), parses markdown-fenced JSON, and retries transient `429` once before returning `429 AI_QUOTA_EXCEEDED`. |
| [geminiService.test.js](../server/tests/geminiService.test.js) | Scenarios 1–6 | Tests factual claims, opinions (`needs_source: false`), direct quotations (verbatim substring match + drift detection), dates/statistics + weekday/calendar mismatch flags, ambiguous statements + unanchored relative dates, and splitting multiple unrelated claims while stripping tampered `Verified`/`sources`. |
| [reportService.test.js](../server/tests/reportService.test.js) | Report Dossier completeness | Verifies all 14 required fields, multi-source assessments, `missing_evidence` flags, and preliminary AI disclaimer. |

### 1.2 Client PDF Generator Tests (`node --test client/tests/pdfReportGenerator.test.js`)
**Result:** **2/2 Passed, 0 Failed** (`98.83ms`)

- Verified `formatPdfUrl()` wraps long URLs cleanly without exceeding column width.
- Verified `buildVerificationPdfDocument()` produces a multi-page (`>= 2` pages) valid `%PDF-` binary for a 16-claim, multi-source, multi-section dossier with missing-evidence highlights and `Page X of Y` footers.

### 1.3 Production Build Verification (`npm --prefix client run build`)
**Result:** **Passed** (`1992` modules transformed in `1.65s`).

---

## 2. Live HTTP & Browser Verification

- **Live Dev Servers Verified via HTTP (`curl`):**
  - `GET http://localhost:4000/api/health` with `Origin: http://localhost:5173` and `X-Forwarded-For` proxy header → `HTTP 200` with `helmet` security headers, `Access-Control-Allow-Origin: http://localhost:5173`, `RateLimit` headers, and JSON health envelope.
  - `GET http://localhost:4000/api/articles` (unauthenticated) → `HTTP 401 UNAUTHORIZED`.
  - `GET http://localhost:5173/` and `/reports` → `HTTP 200`.
- **Browser Testing (Chrome via `browser` subagent):**
  - Verified all 10 frontend pages (`/`, `/articles`, `/submit`, `/articles/art-168-metro`, `/ai-analysis`, `/claim-verification`, `/evidence`, `/reports`, `/settings`, `/login`) + `/editorial-rules` across Light Mode, Dark Mode, and `390x844` mobile viewport during the frontend and editorial-workflow verification passes (`0` console errors after adding `favicon.svg`).
  - *Note:* A subsequent automated browser subagent check on the final `/reports` PDF button encountered a system `429 RESOURCE_EXHAUSTED` quota limit during startup; PDF binary generation was verified directly via Node unit tests (`pdfReportGenerator.test.js`) and HTTP `200` verification on `/reports`.

---

## 3. Security Audit & Bugs Fixed

| Finding | Severity | Resolution Applied |
| :--- | :--- | :--- |
| PostgREST `.or()` / `.ilike()` filter interpolation risk on route IDs & search | Medium | Restricted `idParamSchema` and `sourceParamsSchema` to `/^[a-zA-Z0-9_-]+$/` in [validationSchemas.js](../server/src/utils/validationSchemas.js) (verified `400` in `api.test.js`) and stripped wildcard/filter delimiters in `persistenceGateway.js`. |
| Express `trust proxy` missing for Render reverse proxy + `express-rate-limit` | Medium | Added `app.set('trust proxy', 1)` in [app.js](../server/src/app.js) and verified `X-Forwarded-For` handling on `/api/health`. |
| Axios 15s timeout too short for Render Free Tier cold starts (~50s) | Low | Increased `timeout` to `65000` ms in [apiClient.js](../client/src/services/apiClient.js). |
| Missing async error & loading feedback on AI extraction buttons | Low | Added `extracting` spinner and `ErrorState` feedback to [AiAnalysisPage.jsx](../client/src/pages/AiAnalysisPage.jsx) and [ArticleDetailsPage.jsx](../client/src/pages/ArticleDetailsPage.jsx). |
| Hardcoded secrets / `.env` audit | Verified Clean | Confirmed `server/.env` and `client/.env` do not exist in repository; confirmed zero `SERVICE_ROLE` or `GEMINI` references in `client/src/`. |

---

## 4. Known Limitations (Honest Scope)

1. **Live External Services Pending Credentials:** Neither `server/.env` nor `client/.env` is populated with live Supabase or Google AI Studio keys in this workspace. Consequently, tests against live Supabase PostgreSQL, live Supabase Auth email flows, and live Google Gemini API responses have **not** been executed against external cloud endpoints yet.
2. **Client Bundle Chunk Size Notice:** `vite build` reports a standard bundle-size notice (`1,181.62 kB` minified due to `jsPDF` + `html2canvas`); functionality is unaffected and can be code-split with dynamic `import('jspdf')` in a future optimization pass.
