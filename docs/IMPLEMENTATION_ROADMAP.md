# Implementation Roadmap (₹0 Zero-Budget Plan)
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168  
**Target Budget:** ₹0 (Local-first development + Free Tiers only, zero paid billing)

---

## 1. Phase Overview

| Phase | Focus Area | Key Deliverables | Cost |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation, Git & Supabase Setup | Monorepo structure, `.env.example`, Supabase Free Tier project, SQL schema & RLS migrations | ₹0 |
| **Phase 2** | Express.js Guardrail API & Gemini Engine | Auth middleware, `.txt`/paste ingestion, Gemini extraction service, deterministic quote/date validators, approval gatekeeper | ₹0 |
| **Phase 3** | React + Vite + Tailwind SaaS Shell | Auth flow, Sidebar navigation, Light/Dark mode, Editorial Queue, Article Submission UI | ₹0 |
| **Phase 4** | Verification Workbench, Rubric & PDF Export | Split-pane claim ledger, multi-source URL drawer, Source-Quality Rubric scorer, date anomaly panel, `jsPDF` report export | ₹0 |
| **Phase 5** | Testing, Hardening & Free Deployment | Integration/unit tests against `TEST_CASES.md`, WCAG accessibility audit, README/demo walkthrough, optional free hosting | ₹0 |

---

## 2. Detailed Phase Breakdown

### Phase 1: Project Scaffolding & Supabase Database Setup
1. Initialize Git repository and GitHub remote (`main` + feature branches).
2. Create clean directory layout:
   - `client/` (React + Vite + Tailwind CSS, JavaScript)
   - `server/` (Node.js + Express.js, JavaScript)
   - `supabase/` (SQL migration scripts from `docs/DATABASE_SCHEMA.md`)
   - `docs/` (completed architectural specifications)
3. Provision a **Supabase Free Tier** project (or run local Supabase CLI) — **no credit card / no paid add-ons**.
4. Apply SQL tables, `CHECK` constraints, `enforce_article_approval_gate()` trigger, and RLS policies.
5. Configure Supabase Email/Password Auth and create seed test accounts (`reporter`, `editor`, `senior_editor`).

### Phase 2: Backend Guardrail API & Gemini Integration
1. Set up Express server (`cors`, `helmet`, `express-rate-limit`, `multer` memory storage for `.txt` upload).
2. Obtain free **Google AI Studio Gemini API Key** (Free Tier only — confirm Google Cloud Billing is **disabled**).
3. Implement `services/geminiExtractor.js`:
   - Uses system prompt + JSON `responseSchema` (`docs/AI_PROMPTS.md` & `docs/EVIDENCE_SCHEMA.md`).
   - Wraps API calls with retry/backoff for free-tier 429 limits.
4. Implement `services/deterministicValidators.js`:
   - Forces `verification_status = 'Pending'` on all extracted claims.
   - Verifies exact substring integrity (`raw_text.includes(exact_quote)`) and computes `char_start` / `char_end`.
   - Runs calendar/weekday/relative-date checks (`date_inconsistencies`).
5. Implement REST endpoints (`docs/API_SPECIFICATIONS.md`) including `claim_sources`, `PATCH /verify`, `POST /decision` approval gate, and `GET /report`.

### Phase 3: Frontend SaaS Layout & Ingestion Flow
1. Scaffold React + Vite (JavaScript) + Tailwind CSS (`darkMode: 'class'`).
2. Build design tokens (typography: `Inter`, `Source Serif 4`, `JetBrains Mono`; accessible status badges with color + icon + text).
3. Implement Supabase Auth login/signup screen and protected route wrapper.
4. Build **App Shell**: collapsible responsive sidebar navigation, Light/Dark theme toggle persisted in `localStorage`, and top context bar.
5. Build **Editorial Queue** (dashboard filtering by `draft_submitted`, `in_review`, `approved`, `rejected`, `revision_requested`) and **Submit Draft** view (Paste Text tab + `.txt` Drag-and-Drop Upload tab).

### Phase 4: Split-Pane Verification Workbench & PDF Dossier
1. Build **Split-Pane Workbench**:
   - **Left Pane:** Article prose reader with highlighted claim anchors, verbatim quote markers, and click-to-focus scroll sync.
   - **Right Pane:** Claim cards with type badges (`Verifiable Fact`, `Opinion`, `Quotation`), extracted date/number chips, and 6-status verification selector.
2. Build **Source Attachment & Rubric Drawer**:
   - Multi-source list per claim.
   - Add Source URL form + interactive 5-criterion Source-Quality Rubric calculator (`Tier 1`–`Tier 4`, `0–100` score).
3. Build **Date & Number Audit Panel** for resolving `date_inconsistencies` (`confirmed_error` vs `dismissed_contextual`).
4. Build **Human Decision Gate Panel** showing live blocking checklist before enabling **Approve Article** (while keeping **Request Revision** and **Reject** accessible).
5. Implement client-side **PDF Report Exporter** (`jspdf` + `jspdf-autotable`) consuming `GET /api/articles/:id/report`.

### Phase 5: Verification, Testing & Zero-Cost Launch
1. Execute all 28 test cases in `docs/TEST_CASES.md`, including negative guardrail tests (mocked AI truth override, Tier 4 verification block, approval gate bypass attempt).
2. Run accessibility & responsive checks (keyboard navigation, WCAG contrast in Light & Dark modes, 390px/1024px/1440px layouts).
3. Verify Case Study No. 168 sample article walkthrough end-to-end.
4. Optional Free Deployment (₹0):
   - Frontend: Vercel Hobby / Netlify Free / Cloudflare Pages
   - Backend: Render Free Web Service (or run locally via `npm run dev`)
   - Database/Auth: Supabase Free Tier

---

## 3. Zero-Budget Guardrail Checklist

- [ ] Google Cloud Billing **NOT** enabled on Gemini API project (strictly AI Studio Free Tier).
- [ ] Supabase project strictly on **Free Plan** with spend cap / no card attached.
- [ ] PDF generation runs 100% in browser via `jspdf` (zero paid PDF services).
- [ ] All fonts, icons (`lucide-react`), and CSS (`tailwindcss`) are MIT/SIL open-source.
- [ ] Git & GitHub free tier used for version control.
