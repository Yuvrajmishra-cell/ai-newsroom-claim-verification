# AI Newsroom — Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168  
**Budget Target:** ₹0 (Strictly Free-Tier Services & Local Development)  
**Status:** Full-Stack Implementation, Security Audit & Deployment Packaging Complete

**AI Newsroom** is a human-in-the-loop (HITL) pre-publication news content verification platform. It pairs structured **Google Gemini** claim decomposition (`gemini-3.5-flash-lite`) with deterministic quote/date validators, a 5-criterion **Source-Quality Rubric**, PostgreSQL + Row-Level Security (RLS) persistence via **Supabase**, strict human editorial publication gates, and multi-page downloadable **PDF Claim-Check Reports**.

---

## Application Walkthrough & Screenshots

> *Note: The sample article shown in the screenshots (**"Kalyan Civic Library Announces New Digital Reading Programme"**) is clearly marked fictional/illustrative content for demonstrating the verification workflow.*

### 1. Editorial Dashboard
Track incoming drafts, claim extraction totals, verified vs. unsupported counts, live Express API status, and recent audit activity at a glance.

![Editorial Dashboard](docs/screenshots/01-editorial-dashboard.jpg)

### 2. Articles Queue
Search and filter submitted articles by editorial status or risk flags, inspect word counts and claim completion progress, and jump directly to article details or verification.

![Articles Queue](docs/screenshots/02-articles-queue.png)

### 3. Submit Draft Article
Paste draft news prose or upload a UTF-8 `.txt` file with author attribution, newsroom beat, and target publish date.

![Submit Draft Article](docs/screenshots/03-submit-article.png)

### 4. AI Claim Analysis
Decomposes each submission into individual `Verifiable Fact`, `Quotation` (with verbatim quote callouts), and `Opinion` records alongside extracted dates, figures, and evidence counts—all initialized safely as `Pending`.

![AI Claim Analysis](docs/screenshots/04-ai-claim-analysis.jpg)

### 5. Claim Verification Workbench
Editors inspect AI-extracted claims alongside attached sources, review informational-only triage scores, choose from the 6 editorial verification statuses, and record mandatory editor notes.

![Claim Verification Workbench](docs/screenshots/05-claim-verification-workbench.jpg)

### 6. Evidence Management & Source-Quality Rubric
Attach, edit, or remove multiple source URLs per claim with stance, quality tier, and a 5-criterion (0–100) rubric. Incomplete source metadata automatically displays a warning refusing a trustworthy label.

![Evidence Management](docs/screenshots/06-evidence-management.jpg)

### 7. Claim-Checking Reports (PDF, JSON & Print)
Generates multi-page verification dossiers directly from PostgreSQL records, complete with an explicit preliminary-AI disclaimer and full Claim-Check Table (`Claim`, `Type`, `Source`, `Date`, `Verification Status`, `Editor Notes`).

![Claim-Checking Reports](docs/screenshots/07-verification-reports.jpg)

---

## Critical Editorial Rules (Enforced Across UI, API & PostgreSQL)

1. **AI output is not evidence.** Gemini extraction output is treated strictly as preliminary triage metadata.
2. **Gemini never independently marks claims as verified.** Every extracted claim enters the database as `Pending`.
3. **Editor-provided source links must be stored.** Multiple HTTP/HTTPS sources per claim and reusable sources across claims are persisted in `sources` and `claim_evidence`.
4. **Unsupported claims must be flagged.** `Unsupported` and `Contradicted` claims display warning badges and block publication approval.
5. **Exact quotations must be preserved.** Verbatim quotes are indexed character-for-character and flagged if drifted.
6. **Publication requires human approval.** Only authenticated editors (`editor`, `senior_editor`, `administrator`) may approve or reject articles after editorial gate checks pass.
7. **AI confidence never authorizes publication.** Informational triage scores are ignored by every approval gate.

---

## Technology Stack (₹0 Cost)

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, JavaScript, Tailwind CSS v4 (Light & Dark Modes), React Router 7, Axios, Lucide React, `jsPDF` + `jspdf-autotable` |
| **Backend** | Node.js 22, Express.js, JavaScript, `dotenv`, `helmet`, `cors`, `express-rate-limit`, `multer`, `zod`, `@google/genai` |
| **Database & Auth** | Supabase PostgreSQL + Row-Level Security (RLS) + Supabase Auth (`@supabase/supabase-js`) |
| **Deployment** | Vercel Hobby Free Tier (`client/vercel.json`) + Render Free Web Service (`render.yaml`) |

---

## Project Structure

```text
AI-TOOLS/
├── client/                         # React + Vite + Tailwind SPA (vercel.json)
│   ├── src/
│   │   ├── assets/                 # SVG logo & visual assets
│   │   ├── components/             # StatusBadge, ArticleStatusBadge, ProtectedRoute, StatCard, etc.
│   │   ├── context/                # AuthContext, NewsroomContext, ThemeContext
│   │   ├── data/                   # Fictional Case Study No. 168 sample dataset
│   │   ├── hooks/                  # useBackendHealth
│   │   ├── layouts/                # Responsive AppLayout (Sidebar + Topbar)
│   │   ├── pages/                  # Login, Dashboard, Articles, Submit, Details, AI Analysis, Verify, Evidence, Reports, Settings, Rules
│   │   ├── services/               # apiClient, supabaseClient, newsroomApi, healthService
│   │   └── utils/                  # authHelpers, pdfReportGenerator, sourceRubric, editorialHelpers, env
│   └── tests/                      # authHelpers.test.js, pdfReportGenerator.test.js
├── server/                         # Node.js + Express.js Guardrail API
│   ├── src/
│   │   ├── config/                 # env, cors, constants, supabase
│   │   ├── controllers/            # article, claim, evidence, dateInconsistency, report, health
│   │   ├── middleware/             # authMiddleware, uploadMiddleware, validateRequest, rateLimiter, errorHandler
│   │   ├── routes/                 # articleRoutes, claimRoutes, dateInconsistencyRoutes, healthRoutes, index
│   │   ├── services/               # geminiService, analysisService, articleService, claimService, evidenceService, editorialGateService, reportService, persistenceGateway
│   │   └── utils/                  # validationSchemas, deterministicValidators, sourceRubric, apiResponse, appError
│   └── tests/                      # api.test.js, editorialWorkflow.test.js, geminiService.test.js, persistenceGateway.test.js, reportService.test.js
├── database/
│   ├── migrations/                 # 20261206_atomic_article_analysis.sql
│   ├── schema.sql                  # Core tables, triggers, approval gate functions
│   └── rls_policies.sql            # Row-Level Security policies
├── docs/
│   ├── screenshots/                # GitHub README walkthrough screenshots
│   └── *.md                        # Architecture, PRD, Schemas, Testing & Deployment Reports
├── render.yaml                     # Render Free Web Service blueprint
└── .gitignore
```

---

## Local Setup & Testing

### 1. Database & Environment Setup
Follow [docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md) to run [database/schema.sql](database/schema.sql) and [database/rls_policies.sql](database/rls_policies.sql) on a free Supabase project, then create your local `.env` files from the templates:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

> **Security Note:** Never commit `.env` files or place `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` in `client/.env`. Ensure `PORT=4000` in `server/.env` matches `VITE_API_BASE_URL=http://localhost:4000/api` in `client/.env`, and `CLIENT_ORIGIN=http://localhost:5173` matches the Vite dev server URL.

### 2. Install & Run Locally

```bash
# Terminal 1 — Express Backend (http://localhost:4000)
cd server && npm install && npm run dev

# Terminal 2 — React + Vite Frontend (http://localhost:5173)
cd client && npm install && npm run dev
```

### 3. Run Automated Tests & Production Build

```bash
# Backend API, Gemini, Rubric, Persistence, Workflow & Report Tests (15/15 passing)
npm --prefix server test

# Frontend Auth Helper & PDF Report Generator Tests (6/6 passing)
node --test client/tests/*.test.js

# Frontend Production Build
npm --prefix client run build
```

---

## Free-Tier Deployment

- **Frontend (Vercel Hobby Free Tier):** Configured via [client/vercel.json](client/vercel.json) with SPA rewrites and `VITE_*` public variables.
- **Backend (Render Free Tier):** Configured via [render.yaml](render.yaml) (`plan: free`, `healthCheckPath: /api/health`).
- **Database & AI:** Uses **Supabase Free Tier** (PostgreSQL + Auth + RLS) and **Google Gemini API Free Tier** (`gemini-3.5-flash-lite`) with no paid billing required.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for step-by-step deployment instructions and local demonstration guidelines.

---

## Documentation Index

| Document | Purpose |
| :--- | :--- |
| [PRD](docs/PRD.md) | Vision, personas, 12 requirements, and editorial invariants |
| [System Architecture](docs/ARCHITECTURE.md) | 3-tier architecture, Mermaid diagrams, and trust boundaries |
| [Feature Specifications](docs/FEATURE_SPECIFICATIONS.md) | Functional specs, Light/Dark palette, and accessible badges |
| [Database Schema](docs/DATABASE_SCHEMA.md) & [Database Setup](docs/DATABASE_SETUP.md) | ERD, PostgreSQL DDL, RLS policies, and Supabase setup |
| [API Specifications](docs/API_SPECIFICATIONS.md) | REST endpoints, validation rules, and error envelopes |
| [AI Prompts](docs/AI_PROMPTS.md) & [Evidence Schema](docs/EVIDENCE_SCHEMA.md) | Gemini extraction prompt, JSON schemas, and sample output |
| [Source-Quality Rubric](docs/SOURCE_QUALITY_RUBRIC.md) | 4-tier hierarchy and 5-criterion 0–100 evaluation matrix |
| [Editorial Workflow](docs/EDITORIAL_WORKFLOW.md) | Mermaid workflow and human publication gate state machine |
| [Sample Fictional Output](docs/SAMPLE_ARTICLE_CLAIM_CHECK.md) | Clearly labeled Case Study No. 168 fictional claim-check demonstration |
| [Deployment Guide](docs/DEPLOYMENT.md) | Free-tier Vercel + Render + Supabase + Gemini deployment & local demo guide |
| [Testing Report](docs/TESTING_REPORT.md) | Executed test results, security audit findings, and known limitations |
| [Project Completion Report](docs/PROJECT_COMPLETION_REPORT.md) | Final completion summary and Case Study No. 168 deliverable mapping |
