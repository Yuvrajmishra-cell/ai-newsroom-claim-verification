# API Specifications
## AI Newsroom – Intelligent News Content Verification Platform

**Base URL (Local Dev):** `http://localhost:4000/api`  
**Authentication:** `Authorization: Bearer <supabase_access_token>` on all `/api/*` endpoints (except `/api/health`)  
**Content-Type:** `application/json` (with `multipart/form-data` supported on `.txt` upload endpoint)

---

## 1. Common Conventions & Error Format

All API responses use a consistent JSON envelope:

```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "2026-12-05T14:00:00.000Z"
  }
}
```

Error responses:

```json
{
  "success": false,
  "error": {
    "code": "APPROVAL_GATE_BLOCKED",
    "message": "Cannot approve article: 2 claims are Unsupported and 1 claim is Pending.",
    "details": {
      "pending_count": 1,
      "unsupported_count": 2,
      "contradicted_count": 0,
      "needs_review_count": 0
    }
  }
}
```

| HTTP Status | Meaning |
| :--- | :--- |
| `200 OK` | Request succeeded |
| `201 Created` | Resource created |
| `400 Bad Request` | Validation error (invalid URL, missing rationale, malformed `.txt`) |
| `401 Unauthorized` | Missing or invalid Supabase JWT |
| `403 Forbidden` | Insufficient role (e.g., `reporter` attempting `approve`) or editorial guardrail violation |
| `404 Not Found` | Article, claim, or source not found |
| `409 Conflict` | Editorial gate blocked (e.g., approving with `Pending` / `Unsupported` claims) |
| `429 Too Many Requests` | Free-tier Gemini rate limit protection triggered |
| `502 Bad Gateway` | Upstream Gemini API error or invalid JSON output |

---

## 2. Endpoint Reference

### 2.1 Health & Auth Profile

#### `GET /api/health`
Returns service health and environment readiness (does not expose secrets).
- **Auth:** Public
- **Response `200`:**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "gemini_configured": true,
    "supabase_configured": true
  }
}
```

#### `GET /api/me`
Returns authenticated user's profile and editorial role.
- **Auth:** Required (`reporter`, `editor`, `senior_editor`)

---

### 2.2 Article Submission & Management

#### `GET /api/articles`
Lists submitted articles for the Editorial Queue with verification progress counts.
- **Query Params:** `?status=in_review&search=tariff&page=1&limit=20`
- **Response `200`:** Array of article summaries with aggregated counts (`total_claims`, `verified_count`, `unsupported_count`, `contradicted_count`, `pending_count`, `date_flag_count`).

#### `POST /api/articles`
Submits a new article via pasted plain text.
- **Auth:** Required (`reporter`, `editor`, `senior_editor`)
- **Request Body:**
```json
{
  "title": "Central Bank Announces Q4 Liquidity Measures Amid Inflation Shift",
  "byline_author": "Ananya Verma",
  "section_beat": "Business",
  "target_publish_date": "2026-12-06",
  "raw_text": "Full pasted article prose (50 to 50,000 chars)..."
}
```
- **Response `201`:** Created article record (`article_status: "draft_submitted"`).

#### `POST /api/articles/upload-txt`
Submits a new article via `.txt` file upload (`multipart/form-data`).
- **Form Fields:** `file` (`.txt`, `text/plain`, `<= 2 MB`), `title`, `byline_author`, `section_beat`, `target_publish_date`.
- **Validation:** Verifies `.txt` extension, UTF-8 text readability, and 50–50,000 char range after trimming BOM/control bytes.
- **Response `201`:** Created article record (`submission_method: "txt_upload"`, `original_filename` stored).

#### `GET /api/articles/:articleId`
Returns the full article, all extracted claims, attached `claim_sources`, `extracted_dates`, `extracted_numbers`, `date_inconsistencies`, and `editorial_audit_logs`.

#### `DELETE /api/articles/:articleId`
Deletes a draft article (only allowed if `article_status` is `draft_submitted` or `in_review` and user is submitter or `senior_editor`). Approved/rejected audit records are preserved.

---

### 2.3 AI Claim Extraction & Deterministic Analysis

#### `POST /api/articles/:articleId/extract`
Invokes Google Gemini API (Free Tier) to extract claims, quotes, dates, numbers, and potential temporal flags, then runs deterministic quote and date checks.
- **Auth:** Required (`editor`, `senior_editor`, or submitter)
- **Rate Limit:** Max 10 requests / 15 min / user (protects Gemini free tier)
- **Request Body (optional):**
```json
{
  "replace_existing": false
}
```
- **Guardrail Enforcement:**
  1. Rejects if `claims` already exist and `replace_existing` is `false` (`409 Conflict`).
  2. Strips/ignores any `verification_status` or `verified` field if returned unexpectedly by AI.
  3. Sets `verification_status = "Pending"` on every inserted claim.
  4. Runs `raw_text.includes(exact_quote)` for every `quotation` claim and computes `char_start` / `char_end`.
  5. Runs deterministic calendar/weekday/relative-date analyzer and merges with AI temporal flags into `date_inconsistencies`.
  6. Transitions `article_status` from `draft_submitted` to `in_review`.
- **Response `200`:**
```json
{
  "success": true,
  "data": {
    "article_id": "uuid",
    "article_status": "in_review",
    "claims_extracted": 7,
    "dates_extracted": 5,
    "numbers_extracted": 4,
    "date_inconsistencies_flagged": 1
  }
}
```

---

### 2.4 Claim Classification, Verification & Source Management

#### `PATCH /api/claims/:claimId/classify`
Allows a human editor to reclassify a claim's `claim_type` (`verifiable_fact`, `opinion`, `quotation`).
- **Auth:** Required (`editor`, `senior_editor`)
- **Request Body:**
```json
{
  "claim_type": "verifiable_fact",
  "reason": "Statement contains a testable budget figure despite editorial framing."
}
```

#### `POST /api/claims/:claimId/sources`
Attaches an editor-provided source URL and Source-Quality Rubric evaluation to a claim. Supports multiple sources per claim.
- **Auth:** Required (`editor`, `senior_editor`)
- **Request Body:**
```json
{
  "source_url": "https://pib.gov.in/PressReleasePage.aspx?PRID=2012345",
  "source_title": "Ministry of Finance Q3 Tariff Notification",
  "publisher_name": "Press Information Bureau (Government of India)",
  "source_published_date": "2026-11-18",
  "stance": "supports",
  "relevant_excerpt": "Basic customs duty on solar cells was revised from 25% to 20% effective November 18.",
  "quality_tier": 1,
  "source_category": "official_government_record",
  "is_primary_source": true,
  "is_independent": true,
  "has_conflict_of_interest": false,
  "rubric_score": 95,
  "quality_notes": "Official primary government gazette notification."
}
```
- **Validation:** `source_url` must match `^https?://`; `quality_tier` 1–4; `rubric_score` 0–100; optional `rubric_breakdown` (`reliability`, `authority`, `relevance`, `publication_date`, `supporting_evidence` 0–20 each). Returns computed `rubric_assessment` (`insufficient_info` whenever publisher, title, publication date, supporting excerpt, or editor notes are missing).

#### `PATCH /api/claims/:claimId/sources/:sourceId`
Updates an existing attached source's metadata, stance, excerpt, quality tier, or rubric scores and recalculates `rubric_assessment`.
- **Auth:** Required (`editor`, `senior_editor`, `administrator`)

#### `DELETE /api/claims/:claimId/sources/:sourceId`
Removes a mistakenly attached source URL and logs `source_removed` in `activity_logs`.

#### `PATCH /api/claims/:claimId/verify`
Human editor assigns one of the 6 canonical verification statuses to a claim.
- **Auth:** Required (`editor`, `senior_editor`)
- **Request Body:**
```json
{
  "verification_status": "Verified",
  "verification_notes": "Confirmed exact 20% tariff figure against official PIB gazette notification (Tier 1)."
}
```
- **Server-Side Editorial Validation:**
  - `verification_status` must be in `['Pending', 'Verified', 'Unsupported', 'Contradicted', 'Needs Further Review', 'Not Applicable']`.
  - If `Verified`:
    - Claim must have `>= 1` attached `claim_sources` row with `stance = 'supports'` and `quality_tier IN (1, 2, 3)`.
    - `verification_notes` is required (`>= 5` chars).
    - If `claim_type === 'quotation'` and `quote_integrity_ok === false`, requires explicit note confirming exact wording checked against primary transcript.
  - If `Contradicted`: requires `>= 1` contradicting source or detailed explanation of internal/factual contradiction (`>= 10` chars).
  - If `Unsupported` or `Needs Further Review`: requires `verification_notes` (`>= 5` chars).
  - If `Not Applicable`: allowed only when `claim_type === 'opinion'`.
- **Response `200`:** Updated claim + `is_unsupported_flagged` boolean.

---

### 2.5 Date Inconsistency Resolution

#### `GET /api/articles/:articleId/date-inconsistencies`
Lists all deterministic and AI-flagged date anomalies for an article.
- **Auth:** Required (`reporter`, `editor`, `senior_editor`, `administrator`)

#### `PATCH /api/date-inconsistencies/:inconsistencyId/resolve`
Allows an editor to investigate and resolve a flagged temporal discrepancy (`open`, `confirmed_error`, `dismissed_contextual`).
- **Auth:** Required (`editor`, `senior_editor`, `administrator`)
- **Request Body:**
```json
{
  "resolution_status": "confirmed_error",
  "resolution_notes": "Draft states Wednesday, Dec 5, 2026; Dec 5, 2026 is a Saturday. Must be corrected before approval."
}
```

---

### 2.6 Human Article Publication Decision

#### `PATCH /api/articles/:articleId/decision` (and `POST /api/articles/:articleId/decision`)
Executes final human editorial decision (`approved`, `rejected`, or `revision_requested`).
- **Auth:** Required (`editor`, `senior_editor`, `administrator`). Once an article is finalized as `approved` or `rejected`, overriding the decision requires `senior_editor` or `administrator` (`403 DECISION_LOCKED` otherwise).
- **Request Body:**
```json
{
  "decision": "approved",
  "decision_notes": "All 6 verifiable claims and 2 direct quotations verified with Tier 1-2 sources; 1 opinion marked N/A; date typo corrected in revision."
}
```
- **Approval Gate Enforcement (`decision === 'approved'`):**
  1. `total_claims > 0`
  2. `Pending === 0`, `Unsupported === 0`, `Contradicted === 0`, `Needs Further Review === 0`
  3. Every `Verified` claim has `>= 1` supporting Tier 1–3 source
  4. Zero `confirmed_error` items in `date_inconsistencies`
  5. `decision_notes` `>= 10` characters
  - **Explicitly Ignored:** `ai_triage_confidence` is never checked or weighted in this decision.
  - On violation, returns `409 Conflict` with detailed breakdown of blocking claims.

---

### 2.7 Report Export Data

#### `GET /api/articles/:articleId/report`
Returns the structured verification dossier payload used by the client-side `jsPDF` generator to build the downloadable PDF report, and appends a `pdf_report_exported` entry to `editorial_audit_logs`.
- **Auth:** Required (`reporter`, `editor`, `senior_editor`)
- **Response `200`:** Complete normalized dossier matching `docs/EVIDENCE_SCHEMA.md`.
