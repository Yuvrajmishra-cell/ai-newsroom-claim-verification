# System Architecture Document
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168  
**Budget Target:** ₹0 (Free Tiers & Local Development Only)

---

## 1. Architectural Overview

AI Newsroom uses a **3-tier decoupled web architecture** designed for strict epistemic separation between **AI-assisted text structuring** and **human-authorized verification**:

1. **Presentation Tier (React + Vite + Tailwind CSS, JavaScript):**
   A responsive newsroom SaaS Single Page Application (SPA) with Light/Dark theme support, sidebar navigation, split-pane verification workbench, and client-side PDF dossier generation.
2. **Application & Guardrail Tier (Node.js + Express.js, JavaScript):**
   A stateless REST API server that authenticates requests via Supabase JWTs, sanitizes article submissions, orchestrates Google Gemini API calls for claim extraction, runs deterministic date/quote integrity validators, enforces editorial publication gates, and persists verification state.
3. **Data & Identity Tier (Supabase PostgreSQL + Supabase Auth):**
   Managed PostgreSQL database (Free Tier or local Supabase Docker stack) storing articles, extracted claims, dates/numbers, date inconsistencies, editor-provided sources, quality rubric assessments, and immutable editorial audit logs, protected by Row-Level Security (RLS).

> [!IMPORTANT]
> **Core Architectural Invariant:** The frontend never communicates directly with the Google Gemini API. All AI interactions flow through the Express.js guardrail layer, which strips/ignores any unauthorized status fields and forces initial claim statuses to `Pending`.

---

## 2. High-Level System Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React + Vite + Tailwind CSS - JS)"]
        UI["Newsroom SaaS UI (Light / Dark Mode)"]
        Sidebar["Sidebar Navigation & Theme Manager"]
        Ingest["Article Submission (Paste / .txt Upload)"]
        Workbench["Split-Pane Verification Workbench"]
        PDF["Client-Side PDF Report Generator (jsPDF)"]
        AuthClient["Supabase Auth JS SDK"]
    end

    subgraph Backend["Backend API & Guardrail Tier (Node.js + Express.js - JS)"]
        Gateway["Express Router & Rate Limiter"]
        JWT["Supabase JWT Auth Middleware"]
        TextParser["TXT / Text Sanitizer & Offset Indexer"]
        GeminiSvc["Gemini Extraction Service"]
        Validators["Deterministic Quote & Date Consistency Engine"]
        Gate["Editorial Publication Gatekeeper"]
    end

    subgraph ExternalFree["External Free-Tier Services (₹0)"]
        Gemini["Google Gemini API (Free Tier - AI Studio)"]
        SupaAuth["Supabase Authentication (Free Tier)"]
        SupaDB["Supabase PostgreSQL + RLS (Free Tier)"]
    end

    UI --> Sidebar
    UI --> Ingest
    UI --> Workbench
    Workbench --> PDF
    AuthClient <-->|"Sign-in / Session JWT"| SupaAuth

    Ingest -->|"HTTPS + Bearer JWT"| Gateway
    Workbench -->|"HTTPS + Bearer JWT"| Gateway
    Gateway --> JWT
    JWT -->|"Verify JWT"| SupaAuth

    Gateway --> TextParser
    TextParser --> GeminiSvc
    GeminiSvc -->|"Structured JSON Prompt (No Verification Authority)"| Gemini
    Gemini -->|"Raw Claims, Quotes, Dates, Numbers"| GeminiSvc
    GeminiSvc --> Validators
    Validators -->|"Force status = Pending + Verify Exact Quotes + Flag Date Conflicts"| SupaDB

    Gateway --> Gate
    Gate -->|"Check Zero Pending/Unsupported/Contradicted + Human Role"| SupaDB
```

---

## 3. Component Responsibilities

### 3.1 Frontend Layer (`client/`)
- **Routing & Layout:** Sidebar-driven workspace (`Dashboard`, `Submit Article`, `Verification Workbench`, `Editorial Reports`, `Rubric Reference`, `Settings`).
- **Auth Context:** Wraps Supabase Auth session state; attaches `Authorization: Bearer <access_token>` to all Express API calls.
- **Text Ingestion Component:** Supports pasting raw prose or dropping a `.txt` file (`FileReader` UTF-8 validation, client-side size/length pre-check).
- **Split-Pane Workbench:** Left pane displays the original article with highlighted claim spans and quotation anchors; right pane displays filterable claim cards (`Pending`, `Verified`, `Unsupported`, `Contradicted`, `Needs Further Review`, `Not Applicable`), date anomaly alerts, and source-attachment drawers.
- **PDF Generator:** Uses open-source `jspdf` + `jspdf-autotable` (100% browser-side, ₹0 cost) to render an audit-ready PDF verification report from verified backend JSON state.

### 3.2 Backend Layer (`server/`)
- **Auth & RBAC Middleware:** Validates Supabase JWTs and loads the user's editorial role (`reporter`, `editor`, `senior_editor`) from `profiles`.
- **Rate Limiter:** `express-rate-limit` protects Gemini Free Tier RPM/RPD quotas (e.g., max 10 AI extraction requests per user per 15 minutes).
- **Gemini Extraction Service:**
  - Uses official `@google/genai` (or `@google/generative-ai`) SDK in JSON structured output mode (`responseMimeType: "application/json"`).
  - Never asks Gemini to judge truth or assign `Verified`.
  - Wraps Gemini responses in strict Zod/Joi-equivalent schema validation (plain JS validator functions).
- **Deterministic Integrity Engine (Post-AI Guardrails):**
  1. **Status Overwrite:** Hardcodes `verification_status = 'Pending'` on every AI-extracted claim regardless of model output.
  2. **Exact Quote Verification:** Checks `article.raw_text.includes(claim.exact_quote)` for every `quotation` claim; flags exact substring offset or mismatch warning if whitespace/punctuation drifted.
  3. **Rule-Based Date Consistency Analyzer:** Parses ISO/natural dates alongside the article's `target_publish_date` and flags impossible calendar dates (e.g., Feb 30), weekday mismatches (e.g., "Monday, Dec 5, 2026" when Dec 5, 2026 is Saturday), future events phrased in past tense, and unanchored relative dates ("yesterday", "last Tuesday").
- **Editorial Gatekeeper Service:**
  - Enforces publication rules when an editor submits an article decision (`approved`, `rejected`, `revision_requested`).
  - Blocks `approved` if any claim is `Pending`, `Unsupported`, `Contradicted`, or `Needs Further Review`, or if any `Verified` claim lacks at least one attached editor-provided source URL.

### 3.3 Data & Auth Layer (Supabase)
- **Supabase Auth:** Email/password authentication (free tier), issuing short-lived JWTs.
- **Supabase PostgreSQL:** Stores normalized entities with foreign keys, check constraints (enforcing the exact 6 verification statuses and 3 claim types), and `editorial_audit_logs` tracking every claim status transition, source addition, and article approval/rejection.

---

## 4. Data Flow: End-to-End Verification Sequence

```mermaid
sequenceDiagram
    actor Editor
    participant UI as React Workbench
    participant API as Express.js Guardrail API
    participant AI as Google Gemini API (Free Tier)
    participant DB as Supabase PostgreSQL

    Editor->>UI: Paste article or upload .txt + click "Extract Claims"
    UI->>API: POST /api/articles (JWT, raw_text, title, target_date)
    API->>DB: Insert article (status: draft_submitted)
    API->>DB: Return article_id
    UI->>API: POST /api/articles/:id/extract
    API->>AI: Send Claim Extraction Prompt (Schema enforces no verification field)
    AI-->>API: JSON (claims[], quotes[], dates[], numbers[], ai_date_flags[])
    API->>API: Verify exact quote substrings + run deterministic date checks
    API->>API: Force every claim status = "Pending"
    API->>DB: Persist claims, extracted_dates, extracted_numbers, date_inconsistencies
    DB-->>API: Saved claim records
    API-->>UI: 200 OK (Claims + Date Flags)

    loop For Each Claim (Human Verification)
        Editor->>UI: Add Source URL + Quality Rubric Score + Stance
        UI->>API: POST /api/claims/:claimId/sources
        API->>DB: Insert claim_source + audit log
        Editor->>UI: Select Status (Verified/Unsupported/Contradicted/etc.) + Rationale
        UI->>API: PATCH /api/claims/:claimId/verify
        API->>DB: Update claim status + insert editorial_audit_logs
    end

    Editor->>UI: Click "Approve Article" (or Reject / Request Revision)
    UI->>API: POST /api/articles/:id/decision
    API->>Gate: Validate Gate Rules (0 Pending, 0 Unsupported, 0 Contradicted, sources present)
    Gate->>DB: Update article_status = "approved" + sign-off metadata + audit log
    DB-->>UI: Updated article
    Editor->>UI: Click "Download PDF Report"
    UI->>API: GET /api/articles/:id/report
    API-->>UI: Full verified dossier JSON
    UI->>UI: Generate & download PDF locally via jsPDF (₹0)
```

---

## 5. Zero-Budget (₹0) Deployment & Hosting Architecture

| Layer | Local Development (₹0) | Free Cloud Option (₹0) | Billing / Quota Guardrail |
| :--- | :--- | :--- | :--- |
| **Frontend** | Vite Dev Server (`localhost:5173`) | Vercel Hobby / Netlify Free / Cloudflare Pages | Static bundle; zero server compute cost |
| **Backend** | Node.js Express (`localhost:4000`) | Render Free Web Service / Railway Trial-Free / Localhost | Stateless Express; cold-start tolerant; rate-limited |
| **AI Model** | Google AI Studio API Key (Free Tier) | Google AI Studio Free Tier (`gemini-2.5-flash`) | Never attach Cloud Billing; enforce 15 RPM / daily cap protections in Express |
| **Database & Auth** | Supabase Cloud Free Tier (or Supabase CLI local Docker) | Supabase Free Project (500 MB DB, 50k MAU) | Auto-pause safe; lightweight text-only schema stays < 50 MB |
| **PDF Export** | Browser `jsPDF` | Browser `jsPDF` | Zero server CPU/memory spike; zero external API cost |

---

## 6. Security & Trust Boundaries

1. **Untrusted Inputs:**
   - Submitted article text & `.txt` uploads (sanitized; never executed as HTML/Markdown scripts).
   - Google Gemini JSON responses (treated as untrusted external output; strictly schema-validated and stripped of any truth claims).
   - Editor-provided source URLs (validated for `http:`/`https:` scheme, blocked from `javascript:`/`data:` URIs, stored as plain strings and rendered with `rel="noopener noreferrer"`).
2. **Trusted Authority:**
   - Authenticated Supabase JWT (`sub` UUID mapped to `profiles.role`).
   - Express Gatekeeper rules backed by PostgreSQL `CHECK` constraints and triggers/RLS.
3. **Audit Immutability:**
   - Every status change on a claim or decision on an article appends a record to `editorial_audit_logs` with `actor_id`, `previous_status`, `new_status`, `reason`, and `created_at`.
