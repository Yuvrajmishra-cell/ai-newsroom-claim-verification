# Feature Specifications
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168  
**Scope:** Detailed functional specifications for all 12 core requirements and UI/UX design behaviors.

---

## 1. Feature Matrix Overview

| Code | Feature | Primary Actor | Key Inputs | Key Outputs |
| :--- | :--- | :--- | :--- | :--- |
| **F-01** | Article Ingestion (Paste & `.txt`) | Reporter / Editor | Pasted text or `.txt` file, metadata | Saved article draft, character/word count |
| **F-02** | AI Claim Extraction | Editor | Article ID | Atomic claims initialized as `Pending` |
| **F-03** | Claim Classification | AI + Editor | Claim text | `verifiable_fact`, `opinion`, or `quotation` |
| **F-04** | Exact Quotation Preservation | AI + Backend Validator | Article prose | Verbatim `exact_quote`, speaker, character offsets |
| **F-05** | Date & Number Extraction | AI + Parser | Claim / article text | Structured `extracted_dates` & `extracted_numbers` |
| **F-06** | Date Inconsistency Detection | Deterministic Rules + AI | Extracted dates + target publish date | Flagged anomalies with severity & explanation |
| **F-07** | Editor-Provided Source URLs | Editor | URL, title, publisher, excerpt | Validated, persisted source record |
| **F-08** | Multiple Sources per Claim | Editor | 1..N sources + stance | Multi-source evidence list per claim |
| **F-09** | Source-Quality Assessment | Editor | Rubric tier & criteria | Computed quality badge (Tier 1–4) |
| **F-10** | Manual Claim Verification | Editor | Status (6 values) + rationale | Updated claim status + audit log entry |
| **F-11** | Human Article Approval & Rejection | Editor / Senior Editor | Decision + summary note | Binding article status (`approved`/`rejected`/`revision_requested`) |
| **F-12** | Downloadable PDF Reports | Editor / Reporter | Verified article dossier | Formatted multi-page `.pdf` file |

---

## 2. Detailed Feature Specifications

### F-01: Article Submission (Pasted Text & `.txt` Upload)
- **Dual Input Modes:**
  - **Paste Text Tab:** Multi-line editor displaying live character count (limit: 50 – 50,000 characters), word count, and paragraph count.
  - **Upload `.txt` Tab:** Drag-and-drop or file picker accepting strictly `.txt` (`text/plain`) up to `2 MB`. File contents are read as UTF-8, previewed in the editor before submission, and sanitized against control characters.
- **Metadata Fields:**
  - `title` (required, 5–240 chars)
  - `byline_author` (optional, reporter name)
  - `target_publish_date` (optional ISO date `YYYY-MM-DD`, defaults to submission date; used as anchor for relative date checks)
  - `section_beat` (optional: Politics, Business, Tech, Health, World, General)
- **Validation & Edge Cases:** Empty files, non-UTF-8 binaries renamed to `.txt`, or inputs `< 50` chars are rejected with inline accessible error banners.

### F-02: AI Extraction of Individual Factual Claims
- **Trigger:** User clicks **"Analyze & Extract Claims"** after saving a draft (or via single-step submit-and-extract flow).
- **Behavior:**
  - Backend dispatches the article to Google Gemini API with the standardized extraction prompt (`docs/AI_PROMPTS.md`).
  - Compound sentences containing multiple assertions (e.g., *"The ministry cut tariffs by 12% in May 2025, which economists called reckless"*) are split into distinct atomic claims:
    1. `"The ministry cut tariffs by 12% in May 2025"` (`verifiable_fact`)
    2. `"economists called [the tariff cut] reckless"` (`opinion` / attribution requiring source check)
  - **Invariant:** Backend forces `verification_status = 'Pending'` on every newly extracted record and records `ai_extracted = true`.
- **Re-Extraction Guardrail:** If an article already has verified claims, re-running extraction warns the user before resetting/archiving prior claim ledgers.

### F-03: Classification into Verifiable Facts, Opinions, and Quotations
- **Three Mutually Exclusive Categories:**
  1. `verifiable_fact`: Objective assertion about events, statistics, policies, entities, dates, or causal actions that can be checked against external records.
  2. `opinion`: Subjective value judgment, prediction, editorial commentary, or unattributed characterization.
  3. `quotation`: Direct spoken or written statement enclosed in quotation marks or explicitly presented as verbatim speech attributed to a named/unnamed source.
- **Human Override:** Editors can manually reclassify a claim's `claim_type` in the workbench (e.g., changing a misclassified `opinion` that contains an embedded statistic into `verifiable_fact`). Reclassifications are logged in `editorial_audit_logs`.

### F-04: Exact Quotation Preservation
- **Verbatim Guarantee:**
  - For every `quotation` claim, Gemini extracts `exact_quote` (exact text inside quotes, preserving capitalization, punctuation, spelling, and ellipses) and `quote_speaker`.
  - **Deterministic Substring Check:** The Express backend verifies whether `raw_text.includes(exact_quote)`.
  - If an exact match is found, `char_start` and `char_end` offsets are stored so the UI highlights the exact span in the article pane.
  - If Gemini alters even a single character, the backend sets `quote_integrity_warning = true` and falls back to regex quote-span matching or flags the claim for immediate human inspection.

### F-05: Date and Number Extraction
- **Extracted Dates (`extracted_dates`):**
  - Captures `raw_text` (e.g., `"March 14, 2024"`, `"last Tuesday"`, `"Q3 2025"`), `normalized_date` (`YYYY-MM-DD` when unambiguous, else `null`), `precision` (`day`, `month`, `year`, `quarter`, `relative`), and `context_label`.
- **Extracted Numbers (`extracted_numbers`):**
  - Captures `raw_text` (e.g., `"₹450 crore"`, `"18.4%"`, `"1,250 beds"`), `numeric_value` (`4500000000`, `18.4`, `1250`), `unit` (`INR`, `percent`, `count`, `USD`, etc.), and `metric_context`.
- **UI Presentation:** Displayed as structured chips inside each claim card and summarized in an **"Article Timeline & Figures"** side tab so editors can audit all numbers at a glance.

### F-06: Potential Date Inconsistency Detection
- **Hybrid Detection (Deterministic Rules + AI Cross-Check):**
  1. **Impossible Calendar Dates:** Flags dates like `February 30, 2025` or `April 31`.
  2. **Weekday-to-Date Mismatch:** When a text states `"Monday, December 5, 2026"`, deterministic JS calendar logic checks the actual weekday (Saturday) and flags a `weekday_mismatch`.
  3. **Chronological Inversion:** Flags sequences where an effect precedes a cause or a reported announcement predates the referenced baseline report without explanation.
  4. **Target-Publish-Date / Future Anomaly:** Flags past-tense reporting of dates after `target_publish_date` (or current date).
  5. **Unanchored Relative Dates:** Flags `"yesterday"`, `"two weeks ago"`, `"next Friday"` when no anchor date exists in the article header/dateline.
- **Resolution:** Editors can mark a flagged date inconsistency as `Confirmed Error` (blocking approval until text is fixed) or `Dismissed (Contextual)` with an explanation note.

### F-07 & F-08: Editor-Provided Source URLs & Multiple Sources per Claim
- **Source Attachment Form:**
  - `source_url` (required, validated `http://` or `https://`)
  - `source_title` (required, e.g., *"Ministry of Finance Press Release, May 2025"*)
  - `publisher_name` (required, e.g., *"Press Information Bureau"*)
  - `source_published_date` (optional `YYYY-MM-DD`)
  - `stance` (required: `supports`, `contradicts`, `context`)
  - `relevant_excerpt` (optional quote/summary from the source supporting the editor's judgment)
- **Multi-Source Support:** Claims have a 1-to-many relationship with `claim_sources`. Editors can attach 2, 3, or more independent corroborating or contradicting URLs to satisfy high-stakes verification rules.
- **No AI URL Fabrication:** The AI extraction step never populates `claim_sources`.

### F-09: Source-Quality Assessment
- Every attached source is evaluated by the editor against the 4-tier **Source Quality Rubric** (`docs/SOURCE_QUALITY_RUBRIC.md`):
  - **Tier 1 – Primary / Authoritative Documentary** (Official filings, court records, peer-reviewed journals, verbatim primary transcripts)
  - **Tier 2 – Reputable Independent Secondary** (Established wire services, recognized newsrooms with editorial standards, vetted institutional datasets)
  - **Tier 3 – Limited / Interested / Contextual** (Corporate press releases, partisan think tanks, single-witness blogs — requires corroboration)
  - **Tier 4 – Unreliable / Unverified / Discredited** (Anonymous social posts, unverified aggregators, known misinformation outlets — cannot support `Verified`)
- Additional boolean/scored criteria: `is_primary_source`, `is_independent`, `has_conflict_of_interest`, and `timeliness_ok`.
- **Guardrail:** A claim supported *only* by Tier 4 sources cannot be marked `Verified` (API rejects or requires upgrading evidence).

### F-10: Manual Claim Verification
- **6 Canonical Verification Statuses:**
  - `Pending`
  - `Verified`
  - `Unsupported`
  - `Contradicted`
  - `Needs Further Review`
  - `Not Applicable`
- **Verification Rules per Status:**
  - Selecting `Verified` for a `verifiable_fact` or `quotation` **requires** ≥ 1 attached source URL (`stance = 'supports'`, quality Tier 1–3) and a written `verification_notes` rationale.
  - Selecting `Contradicted` **requires** ≥ 1 attached source URL (`stance = 'contradicts'`) or explicit explanation of internal contradiction, plus rationale.
  - Selecting `Unsupported` or `Needs Further Review` **requires** a brief rationale explaining what was checked or remains missing.
  - Selecting `Not Applicable` is permitted only for `opinion` claims (or editorially reclassified non-factual framing) with a brief rationale.
- **Unsupported Flagging:** Claims marked `Unsupported` or `Contradicted` trigger prominent warning badges at both the claim card level and article header summary.

### F-11: Human Article Approval and Rejection
- **Article Lifecycle States:**
  - `draft_submitted` → `extracting` → `in_review` → (`approved` | `rejected` | `revision_requested`)
- **Hard Approval Gate Rules (Enforced by Express API & PostgreSQL):**
  An article can transition to `approved` **ONLY IF**:
  1. Authenticated user has `editor` or `senior_editor` role.
  2. Total extracted claims `> 0`.
  3. Count of claims with status `Pending` `== 0`.
  4. Count of claims with status `Needs Further Review` `== 0`.
  5. Count of claims with status `Unsupported` `== 0`.
  6. Count of claims with status `Contradicted` `== 0`.
  7. Every `Verified` claim has `>= 1` valid `claim_sources` record.
  8. No unresolved `Confirmed Error` date inconsistencies remain.
  9. Editor provides a final sign-off note (`decision_notes`).
- **Rejection / Revision:** An editor may choose `rejected` or `revision_requested` at any time during `in_review` (even with `Unsupported` or `Contradicted` claims—in fact, that is the expected path when claims fail verification) by providing mandatory `decision_notes`.
- **AI Confidence Exclusion:** AI confidence/ambiguity hints are never evaluated in the gatekeeper check.

### F-12: Downloadable PDF Reports
- **Trigger:** Available on any article in `in_review`, `approved`, `rejected`, or `revision_requested` state via **"Export PDF Verification Report"**.
- **Contents of PDF Dossier:**
  1. **Header & Disclaimer Banner:** Platform branding, report generation timestamp, and explicit disclaimer: *"AI assisted with claim extraction only. All verification statuses and publication decisions were authorized by human editors."*
  2. **Article Summary:** Title, byline, target publish date, submission timestamp, final editorial decision (`APPROVED` / `REJECTED` / `REVISION REQUESTED` / `IN REVIEW`), reviewing editor name/email, decision notes.
  3. **Verification Metrics Scorecard:** Counts of total claims, breakdown by type (`Verifiable Fact`, `Opinion`, `Quotation`) and status (`Verified`, `Unsupported`, `Contradicted`, `Needs Further Review`, `Not Applicable`, `Pending`).
  4. **Date & Numerical Audit Summary:** Extracted dates, figures, and any flagged date inconsistencies with resolution status.
  5. **Claim-by-Claim Evidence Ledger:** For every claim: claim ID, text, verbatim quote (if quotation), assigned status badge, editor rationale, and full list of editor-provided source URLs with Tier ratings and stances.

---

## 3. UI/UX & Design Specifications

### 3.1 Visual & Typography System
- **Design Language:** Clean, high-trust editorial SaaS (inspired by Linear + modern newsroom desks).
- **Fonts (Google Fonts / Local System Fallbacks, ₹0):**
  - UI & Controls: `Inter` / `Plus Jakarta Sans`
  - Article Prose Pane: `Source Serif 4` or `Newsreader` (improves long-form copy reading and quote spotting)
  - Data, Timestamps, Offsets, Numbers: `JetBrains Mono`
- **Light & Dark Modes:**
  - **Light Mode:** Background `#F8FAFC`, Elevated Cards `#FFFFFF`, Borders `#E2E8F0`, Primary Text `#0F172A`, Muted Text `#475569`.
  - **Dark Mode:** Background `#0B1120`, Elevated Cards `#111827`, Borders `#1E293B`, Primary Text `#F1F5F9`, Muted Text `#94A3B8`.

### 3.2 Accessible Status Indicators (Color + Icon + Text)
| Status | Light Mode Badge | Dark Mode Badge | Icon |
| :--- | :--- | :--- | :--- |
| `Pending` | Slate `#F1F5F9` / `#475569` | `#1E293B` / `#CBD5E1` | Clock |
| `Verified` | Emerald `#DCFCE7` / `#166534` | `#064E3B` / `#6EE7B7` | CheckCircle |
| `Unsupported` | Amber `#FEF3C7` / `#92400E` | `#451A03` / `#FCD34D` | AlertTriangle |
| `Contradicted` | Rose `#FEE2E2` / `#991B1B` | `#450A0A` / `#FCA5A5` | XCircle |
| `Needs Further Review` | Indigo `#E0E7FF` / `#3730A3` | `#1E1B4B` / `#A5B4FC` | HelpCircle |
| `Not Applicable` | Zinc `#F4F4F5` / `#52525B` | `#27272A` / `#A1A1AA` | MinusCircle |

### 3.3 Navigation & Responsive Layout
- **Sidebar Navigation (Collapsible):**
  1. `Editorial Queue` (Dashboard of submitted articles, filterable by status)
  2. `Submit Draft` (Paste text / `.txt` upload)
  3. `Verification Workbench` (Active article split-pane inspector)
  4. `Audit Reports` (Completed articles & PDF exports)
  5. `Source Quality Rubric` (Interactive in-app reference guide)
  6. `Settings & Theme` (Light/Dark toggle, profile role info)
- **Responsive Behavior:**
  - `>= 1280px`: Persistent sidebar (240px) + 45/55 split-pane workbench (Article Prose left | Claims & Evidence right).
  - `768px–1279px`: Collapsible icon sidebar + tabbed/stacked Article & Claims view.
  - `< 768px`: Slide-over drawer navigation + vertical card layout with sticky status summary bar.
