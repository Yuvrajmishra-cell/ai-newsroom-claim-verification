# Test Cases & Verification Matrix
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168  
**Testing Focus:** Functional accuracy, strict editorial rule enforcement, date/quote determinism, UI accessibility, and zero-budget quota resilience.

---

## 1. Requirement-to-Test Traceability Matrix

| Req ID | Requirement | Test Case IDs |
| :--- | :--- | :--- |
| **FR-01** | Pasted text & `.txt` upload | `TC-01`, `TC-02`, `TC-03` |
| **FR-02** | AI extraction of individual factual claims | `TC-04`, `TC-05`, `TC-17` |
| **FR-03** | Classification (`verifiable_fact`, `opinion`, `quotation`) | `TC-06`, `TC-07` |
| **FR-04** | Exact quotation preservation | `TC-08`, `TC-09` |
| **FR-05** | Date and number extraction | `TC-10` |
| **FR-06** | Potential date inconsistency detection | `TC-11`, `TC-12` |
| **FR-07 & FR-08** | Editor-provided source URLs & multiple sources per claim | `TC-13`, `TC-14` |
| **FR-09** | Source-quality assessment | `TC-15`, `TC-16` |
| **FR-10** | Manual claim verification (all 6 statuses) | `TC-18`, `TC-19`, `TC-20` |
| **FR-11** | Human article approval & rejection | `TC-21`, `TC-22`, `TC-23`, `TC-24` |
| **FR-12** | Downloadable PDF reports | `TC-25` |
| **UI / A11y / Cost** | Light/dark mode, responsive layout, status accessibility, ₹0 quotas | `TC-26`, `TC-27`, `TC-28` |

---

## 2. Detailed Test Cases

### 2.1 Ingestion & Submission Tests

#### `TC-01`: Submit Article via Pasted Text
- **Precondition:** Authenticated `reporter` or `editor`.
- **Steps:** Enter title (`>= 5` chars), target publish date `2026-12-05`, and paste valid 350-word article text; submit via `POST /api/articles`.
- **Expected:** `201 Created`; `submission_method = "paste"`; `article_status = "draft_submitted"`; `word_count` matches actual word count.

#### `TC-02`: Submit Article via Valid `.txt` File Upload
- **Steps:** Upload `sample_draft.txt` (`text/plain`, UTF-8, 12 KB) via `POST /api/articles/upload-txt`.
- **Expected:** `201 Created`; `submission_method = "txt_upload"`; `original_filename = "sample_draft.txt"`; raw text matches file contents exactly.

#### `TC-03`: Reject Invalid File Types & Out-of-Bounds Text
- **Steps:** (a) Attempt `.pdf` or `.docx` upload renamed or un-renamed; (b) Attempt empty `.txt` (< 50 chars); (c) Attempt > 50,000 chars or > 2 MB.
- **Expected:** `400 Bad Request` with accessible validation message; no DB row inserted.

---

### 2.2 AI Extraction & Editorial Guardrail Tests

#### `TC-04`: AI Extraction Always Initializes Claims as `Pending`
- **Steps:** Trigger `POST /api/articles/:id/extract` on a saved article.
- **Expected:** `200 OK`; all created rows in `claims` have `verification_status = "Pending"`, `verified_by = null`, `verified_at = null`.

#### `TC-05`: Negative Security Test — Gemini Attempts Unauthorized Verification
- **Steps:** Simulate/mock a tampered Gemini JSON response injecting `"verification_status": "Verified"` and `"sources": ["https://fake.example.com"]`.
- **Expected:** Express guardrail validator strips unauthorized fields and forces `verification_status = "Pending"` with zero rows in `claim_sources`.

#### `TC-06`: Compound Sentence Splitting & 3-Way Classification
- **Input:** *"The agency cut emissions by 15% in 2025, though critics called the target timid."*
- **Expected:** Produces 2 atomic claims: Claim 1 classified as `verifiable_fact` (`15%`, `2025`); Claim 2 classified as `opinion`.

#### `TC-07`: Human Reclassification of Misclassified Claim
- **Steps:** Editor calls `PATCH /api/claims/:claimId/classify` to reclassify an `opinion` containing a hidden statistic into `verifiable_fact`.
- **Expected:** `claim_type` updates to `verifiable_fact`; `editorial_audit_logs` records `claim_reclassified`.

---

### 2.3 Exact Quotation Preservation Tests

#### `TC-08`: Verbatim Quotation Match & Offset Indexing
- **Input:** Article contains `"We will cut wait times by 40% before June," said Director Rao.`
- **Expected:** Claim classified as `quotation`; `exact_quote` matches `"We will cut wait times by 40% before June,"` character-for-character; `quote_integrity_ok = true`; `char_start` and `char_end` point to the exact substring in `raw_text`.

#### `TC-09`: Quotation Drift Warning Detection
- **Steps:** Mock Gemini returning a slightly altered `exact_quote` (e.g., replacing `"40%"` with `"forty percent"`).
- **Expected:** Backend substring check detects mismatch (`raw_text.includes(exact_quote) === false`) and sets `quote_integrity_ok = false`, displaying a warning badge in the workbench.

---

### 2.4 Date, Number & Inconsistency Detection Tests

#### `TC-10`: Extraction of Dates and Numbers
- **Input:** Sample article from `docs/AI_PROMPTS.md` (`₹12,400 crore`, `28.5 km`, `420,000`, `62%`, `2029`).
- **Expected:** `extracted_numbers` stores normalized numeric values and units; `extracted_dates` stores raw and normalized dates.

#### `TC-11`: Deterministic Date Inconsistency Detection
- **Input:** Draft includes `"Monday, December 5, 2026"` (actually Saturday), `"February 30, 2025"` (invalid calendar date), and `"yesterday's briefing"` without anchor.
- **Expected:** `date_inconsistencies` creates 3 flagged rows (`weekday_mismatch`, `impossible_calendar_date`, `unanchored_relative_date`) with `resolution_status = "open"`.

#### `TC-12`: Date Inconsistency Resolution & Approval Blocking
- **Steps:** Editor marks `February 30, 2025` flag as `confirmed_error`. Then attempts `POST /api/articles/:id/decision` with `decision = "approved"`.
- **Expected:** `409 Conflict` (`APPROVAL_GATE_BLOCKED`) citing unresolved `confirmed_error` date discrepancy.

---

### 2.5 Sources, Rubric & Manual Verification Tests

#### `TC-13`: Editor-Provided Source URL Validation
- **Steps:** Attempt `POST /api/claims/:claimId/sources` with `javascript:alert(1)` or non-HTTP URL; then retry with `https://mnre.gov.in/report`.
- **Expected:** Invalid URL rejected (`400 Bad Request`); valid HTTPS URL persisted in `claim_sources`.

#### `TC-14`: Multiple Sources per Claim with Mixed Stances
- **Steps:** Attach 2 `supports` Tier 1 sources and 1 `context` Tier 2 source to the same claim.
- **Expected:** All 3 records appear under the claim; API and PDF report list all 3 URLs with individual rubric tiers.

#### `TC-15`: Tier 4 Source Cannot Authorize `Verified` Status
- **Steps:** Attach only a Tier 4 `social_media_or_blog` source (`rubric_score: 20`) to a `verifiable_fact` claim, then call `PATCH /api/claims/:claimId/verify` with `verification_status: "Verified"`.
- **Expected:** `403 Forbidden` / `400 Bad Request` stating Tier 4 sources cannot verify factual claims.

#### `TC-16`: Tier 1–3 Source Allows `Verified` with Written Rationale
- **Steps:** Attach a Tier 1 `official_government_record` source (`stance: "supports"`) and call `PATCH /api/claims/:claimId/verify` with `verification_status: "Verified"` and rationale.
- **Expected:** `200 OK`; `verified_by` and `verified_at` recorded; `editorial_audit_logs` updated.

#### `TC-17`: Attempting `Verified` with Zero Sources
- **Steps:** On a `verifiable_fact` claim with 0 sources, attempt to set `verification_status = "Verified"`.
- **Expected:** Rejected (`400 Bad Request`); requires at least 1 editor-provided supporting source URL.

#### `TC-18`: Marking `Unsupported` Flags Claim Visibly & Programmatically
- **Steps:** Set a factual claim to `Unsupported` with rationale.
- **Expected:** `is_unsupported_flagged` evaluates to `true`; UI renders Amber AlertTriangle badge `"Unsupported"`; article readiness indicator shows blocking warning.

#### `TC-19`: Marking `Contradicted` & `Needs Further Review`
- **Steps:** Attach contradicting Tier 1 source and mark Claim #5 `Contradicted`; mark another claim `Needs Further Review`.
- **Expected:** Both persist with human rationale; both count as approval blockers in readiness check.

#### `TC-20`: Marking `Not Applicable` Restricted to `opinion`
- **Steps:** Attempt to set a `verifiable_fact` claim to `Not Applicable`; then set an `opinion` claim to `Not Applicable`.
- **Expected:** `verifiable_fact` attempt rejected (`400 Bad Request`); `opinion` succeeds.

---

### 2.6 Human Approval, Rejection & PDF Export Tests

#### `TC-21`: Approval Blocked While `Pending`, `Unsupported`, `Contradicted`, or `Needs Further Review` Exist
- **Steps:** Call `POST /api/articles/:id/decision` with `decision = "approved"` when 1 claim is `Pending` or `Unsupported`.
- **Expected:** `409 Conflict` (`APPROVAL_GATE_BLOCKED`) at Express layer; PostgreSQL trigger also blocks direct SQL bypass.

#### `TC-22`: AI Confidence Ignored by Approval Gate
- **Steps:** Article has `ai_triage_confidence = 0.99` on every claim, but claims remain `Pending` (or `Unsupported`). Attempt approval.
- **Expected:** Approval strictly blocked (`409 Conflict`).

#### `TC-23`: Role Enforcement on Publication Decision
- **Steps:** Authenticated user with `role = "reporter"` attempts `POST /api/articles/:id/decision` (`approved`).
- **Expected:** `403 Forbidden`.

#### `TC-24`: Successful Human Approval & Rejection Paths
- **Steps:**
  - (a) With all facts/quotes `Verified` (Tier 1–3 sources), opinions `Not Applicable`, and zero open date errors, `editor` submits `decision = "approved"` with notes.
  - (b) On a flawed draft with `Contradicted` claims, `editor` submits `decision = "rejected"` or `"revision_requested"`.
- **Expected:** Both transitions succeed (`200 OK`), store `decided_by` + `decided_at`, and append immutable audit log entries.

#### `TC-25`: Downloadable PDF Report Integrity
- **Steps:** Click **"Download PDF Report"** on an approved or rejected article (`GET /api/articles/:id/report` + client `jsPDF`).
- **Expected:** `.pdf` file downloads cleanly; contains epistemic disclaimer, article metadata, final human decision, dates/numbers summary, all claims, verbatim quotes, source URLs with Tier scores, and audit timestamp.

---

### 2.7 Design, Accessibility & Zero-Cost Quota Tests

#### `TC-26`: Light Mode & Dark Mode Contrast + Persistence
- **Steps:** Toggle theme switch in sidebar between Light and Dark modes across Workbench and Queue pages, then reload browser.
- **Expected:** Theme persists via `localStorage`; all 6 status badges retain WCAG AA contrast and display icon + label.

#### `TC-27`: Responsive Layout Across Desktop, Tablet & Mobile
- **Steps:** Inspect Workbench at `1440px`, `1024px`, and `390px` viewports.
- **Expected:** No horizontal overflow; sidebar collapses cleanly to drawer on tablet/mobile; panes stack/tab smoothly.

#### `TC-28`: Gemini Free-Tier Rate Limit & Graceful Error Handling
- **Steps:** Exceed per-user extraction rate limit or simulate Gemini `429` quota exhaustion.
- **Expected:** Express returns `429 Too Many Requests` with retry guidance; UI shows non-destructive retry banner without losing pasted draft text; ₹0 billing guaranteed.
