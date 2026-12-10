# Product Requirements Document (PRD)
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168  
**Document Version:** 1.0.0  
**Status:** Approved for Architecture & Implementation Planning  
**Budget Constraint:** ₹0 (Strictly Free-Tier & Local-First Development)

---

## 1. Executive Summary

**AI Newsroom** is an editorial verification workbench built to help newsroom editors, fact-checkers, and copy desks audit draft news articles before publication. Instead of letting generative AI act as an autonomous arbiter of truth, the platform enforces a strict **Human-in-the-Loop (HITL)** architecture: Google Gemini is used exclusively as a structured **claim extraction and triage assistant**, while all evidentiary research, source validation, claim verification, and final publication decisions are performed and signed off by authenticated human editors.

The platform accepts draft articles via pasted text or `.txt` file upload, decomposes the prose into atomic claims classified as **Verifiable Facts**, **Opinions**, or **Quotations**, preserves exact quotation wording, extracts dates and numerical figures, flags potential chronological inconsistencies, and provides a structured verification ledger where editors attach multiple source URLs rated against a formal source-quality rubric. Once every claim is reviewed, the platform outputs a downloadable, audit-ready PDF verification dossier alongside a binding human **Approve**, **Reject**, or **Request Revision** decision.

---

## 2. Problem Statement

Modern digital newsrooms face severe time pressure between breaking news cycles and rigorous pre-publication fact-checking. Common failure modes include:
1. **Compound Claim Oversight:** Dense paragraphs bury unverified statistics or secondary claims inside otherwise accurate reporting.
2. **Quotation Drift:** Paraphrased or slightly altered quotes slip into drafts without verbatim verification against primary transcripts.
3. **Chronological & Numerical Errors:** Conflicting dates (e.g., mismatched weekdays, event dates vs. report dates, post-publication references) and misstated percentages/currencies go unnoticed during fast copy edits.
4. **AI Hallucination Risk:** Naive "AI fact-checker" tools falsely mark claims as true or fabricate citations, creating severe reputational and legal liability.
5. **Missing Audit Trails:** Informal verification in chat threads or spreadsheets leaves no persistent, exportable record of which sources justified publication.

---

## 3. Product Goals & Non-Goals

### 3.1 Goals
- **Structured Decomposition:** Automatically break any draft news article into discrete, inspectable claims (`Verifiable Fact`, `Opinion`, `Quotation`) with character offsets and verbatim quote preservation.
- **Temporal & Quantitative Extraction:** Extract all dates and numbers per claim and surface deterministic + AI-assisted date inconsistency warnings.
- **Strict Epistemic Guardrails:** Guarantee at the prompt, API, database, and UI layers that AI output is never treated as evidence and Gemini can never mark any claim as `Verified`.
- **Multi-Source Evidence Ledger:** Enable editors to attach multiple source URLs per claim, capture stance (`Supports`, `Contradicts`, `Provides Context`), and score each source using a standardized Source-Quality Rubric.
- **Human Publication Gate:** Require explicit human approval from an authenticated editor before an article can transition to `Approved`, blocking publication when `Pending`, `Unsupported`, or unresolved `Contradicted` claims remain.
- **Auditability & Portability:** Generate downloadable PDF verification reports summarizing the article, all claims, evidence links, quality scores, and the editor's final decision.
- **Zero-Cost Operation:** Operate entirely at ₹0 using React + Vite, Tailwind CSS, Express.js, Supabase Free Tier (PostgreSQL + Auth), Google Gemini API Free Tier, and client-side/open-source PDF generation.

### 3.2 Non-Goals
- **Autonomous AI Fact-Checking:** The system will never autonomously browse the web to verify claims or assign `Verified` status.
- **Automated Publishing to CMS:** The platform outputs verification statuses and PDF audit reports; it does not push directly to third-party CMS platforms in v1.
- **Rich Media / Video Forensics:** v1 focuses strictly on English-language text drafts (pasted text and `.txt` uploads), not image, audio, or deepfake video verification.
- **Paid SaaS Dependencies:** No paid monitoring, paid PDF APIs, paid vector databases, or paid Gemini billing tiers.

---

## 4. Target Users & Personas

| Persona | Role in Newsroom | Primary Tasks | Key Needs |
| :--- | :--- | :--- | :--- |
| **Fact-Checker / Verification Editor** | Evaluates factual accuracy of incoming drafts | Runs AI claim extraction, inspects dates/numbers, attaches multiple source URLs, scores source quality, assigns claim verification statuses | Fast split-pane view linking claims to exact source spans; clear flags for unsupported claims and date contradictions |
| **Senior / Managing Editor** | Final publication gatekeeper | Reviews verification ledger, audits source quality ratings, approves or rejects article for publication, downloads PDF dossier | Hard guardrails preventing premature approval; complete audit log and printable PDF sign-off |
| **Reporter / Desk Contributor** | Submits draft articles for review | Pastes draft text or uploads `.txt` files, views flagged unsupported claims or revision notes, submits revised drafts | Clear feedback on which specific claims failed verification and why |

---

## 5. Critical Editorial Rules (Non-Negotiable System Invariants)

These seven rules govern every architectural and UI decision:

1. **AI Output Is Not Evidence:** Gemini extraction output is treated strictly as untrusted structural metadata for triage, never as factual proof.
2. **Gemini Must Never Independently Mark Claims as Verified:** Every AI-extracted claim enters the database with `verification_status = 'Pending'`. The Gemini JSON schema does not even contain a `Verified` enum option, and backend validation rejects any AI payload attempting to set verification outcomes.
3. **Editor-Provided Source Links Must Be Stored:** All supporting or contradicting evidence must originate from human editors submitting valid HTTP/HTTPS URLs, source metadata, and quality assessments stored persistently in PostgreSQL.
4. **Unsupported Claims Must Be Flagged:** Any verifiable claim marked `Unsupported` (or lacking sufficient corroborating sources) is visibly badged in the UI, aggregated in article readiness indicators, and blocks clean approval.
5. **Exact Quotations Must Be Preserved:** Claims classified as `Quotation` must store the character-for-character verbatim substring (`exact_quote`) from the submitted draft, alongside speaker attribution, without paraphrasing or normalizing punctuation.
6. **Publication Must Require Human Approval:** Only an authenticated human editor (`editor` or `senior_editor` role) can execute an article-level `Approve` or `Reject` action after mandatory preconditions pass.
7. **AI Confidence Must Never Authorize Publication:** Any confidence or ambiguity score returned by Gemini is restricted to sorting/triaging attention in the UI. Backend publication gates inspect only human-assigned claim statuses and source records, ignoring AI confidence entirely.

---

## 6. Functional Requirements Summary

| ID | Requirement | Priority | Verification Criteria |
| :--- | :--- | :--- | :--- |
| **FR-01** | Article submission via pasted text and `.txt` upload | Must Have | Accepts UTF-8 plain text (min 50 chars, max 50,000 chars) via textarea or `.txt` file (`<= 2 MB`), captures optional title, author, publication target date, and source draft label. |
| **FR-02** | AI extraction of individual factual claims | Must Have | Calls Gemini API via backend proxy to segment draft into atomic claims with character offsets and assigns initial status `Pending`. |
| **FR-03** | Classification into Verifiable Facts, Opinions, and Quotations | Must Have | Every extracted unit has `claim_type` in `['verifiable_fact', 'opinion', 'quotation']`; editors can reclassify if AI misclassified. |
| **FR-04** | Exact quotation preservation | Must Have | Extracts verbatim `exact_quote` matching the draft text exactly; backend verifies substring integrity against raw article text. |
| **FR-05** | Date and number extraction | Must Have | Extracts normalized and raw date mentions (`extracted_dates`) and numerical values (`extracted_numbers` with value, unit, context) per claim and article. |
| **FR-06** | Potential date inconsistency detection | Must Have | Runs deterministic date checks + AI temporal cross-checks to flag internal conflicts, impossible calendar dates, future-date anomalies, and ambiguous relative dates (`date_inconsistencies`). |
| **FR-07** | Editor-provided source URLs | Must Have | Editors add source URL, title, publisher, published date, and relevant excerpt per claim; URL syntax validated (`http://` or `https://`). |
| **FR-08** | Multiple sources per claim | Must Have | Supports 0-to-N sources per claim (`claim_sources` table) with per-source stance (`supports`, `contradicts`, `context`). |
| **FR-09** | Source-quality assessment | Must Have | Every attached source is scored against the 4-tier Source Quality Rubric (Tier 1–4, independence, primary/secondary nature, reliability score). |
| **FR-10** | Manual claim verification | Must Have | Authenticated editor selects one of the 6 canonical statuses (`Pending`, `Verified`, `Unsupported`, `Contradicted`, `Needs Further Review`, `Not Applicable`) plus written rationale. |
| **FR-11** | Human article approval and rejection | Must Have | Enforces editorial gate rules; records final decision (`approved`, `rejected`, `revision_requested`), decision notes, reviewer ID, and timestamp. |
| **FR-12** | Downloadable PDF reports | Must Have | Generates a multi-section PDF verification report client-side (₹0) containing article metadata, claim ledger, quotes, dates/numbers, date anomalies, source URLs/scores, and human sign-off. |

---

## 7. Verification Statuses & Editorial Semantics

All claims support exactly six canonical statuses:

| Status | Meaning | Eligible Claim Types | Blocks Article Approval? |
| :--- | :--- | :--- | :--- |
| **Pending** | Newly extracted or awaiting editor inspection | All | **Yes** (cannot approve while any claim is `Pending`) |
| **Verified** | Confirmed by ≥1 credible editor-provided source URL meeting rubric standards | `verifiable_fact`, `quotation` | No |
| **Unsupported** | Insufficient credible evidence found after investigation; claim remains unsubstantiated | `verifiable_fact`, `quotation` | **Yes** (flagged; must be removed/revised or article rejected) |
| **Contradicted** | Credible evidence directly refutes the claim or quotation attribution | `verifiable_fact`, `quotation` | **Yes** (flagged; blocks approval, requires correction/rejection) |
| **Needs Further Review** | Ambiguous, awaiting second-source confirmation, or escalated to Senior Editor | All | **Yes** (blocks final approval until resolved) |
| **Not Applicable** | Non-factual opinion or rhetorical framing requiring no empirical proof | Primarily `opinion` | No (once confirmed as opinion by human editor) |

---

## 8. Non-Functional Requirements

### 8.1 Zero-Budget & Infrastructure Constraints
- **₹0 Operational Cost:** Must run locally (`localhost`) or on strictly free-tier services (Supabase Free Tier: 500 MB DB, 50,000 MAU Auth; Google AI Studio Gemini Free Tier; Vercel/Render free hosting if deployed).
- **Quota Protection:** Backend enforces per-user extraction rate limits, input character caps, and graceful HTTP 429 retry/backoff handling for Gemini free-tier RPM/TPM limits.

### 8.2 Security & Privacy
- **API Key Isolation:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` reside exclusively in the Express.js backend `.env` and are never exposed to the React client bundle.
- **Authentication & Authorization:** Supabase Auth JWTs verified on every Express API route; Row-Level Security (RLS) enabled on all PostgreSQL tables.
- **Input Sanitization:** Strict payload validation, `.txt` MIME/extension verification, and XSS-safe rendering of pasted text and source URLs.

### 8.3 UX, Accessibility & Design System
- **Newsroom SaaS Aesthetic:** Clean editorial workspace inspired by modern journalism tools, featuring a collapsible left sidebar navigation, sticky article-vs-claims split pane, and crisp visual hierarchy.
- **Themes:** Full **Light Mode** (warm off-white paper canvas, slate ink text) and **Dark Mode** (deep charcoal-slate canvas, high-contrast legibility) persisted in `localStorage`.
- **Responsive Breakpoints:** Desktop (`>= 1280px` 2-column split workbench), Tablet (`768px–1279px` drawer navigation + stacked/tabbed pane), Mobile (`< 768px` bottom/drawer nav + single-column cards).
- **Accessibility (WCAG 2.1 AA):** Every verification status indicator combines **distinct color + semantic icon + explicit text label** (never color alone), full keyboard navigation, and `aria-live` announcements for async extraction/save events.

---

## 9. Success Metrics (Case Study No. 168 Evaluation)

1. **100% Rule Compliance:** Zero code paths allow Gemini to set `Verified` or trigger article `Approved` state.
2. **Exact Quote Fidelity:** 100% of extracted `Quotation` claims match the source draft substring byte-for-byte.
3. **Inconsistency Recall:** Deterministic + AI date checks reliably surface planted chronological discrepancies in sample test articles.
4. **End-to-End Auditability:** Every approved or rejected article exports a complete PDF dossier showing human attribution and editor-supplied source URLs.
5. **₹0 Cost Verification:** Complete stack runs locally and on free tiers with zero paid billing accounts attached.
