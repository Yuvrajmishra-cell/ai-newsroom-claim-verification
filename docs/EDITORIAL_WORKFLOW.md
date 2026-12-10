# Editorial Fact-Check Workflow
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168 (Deliverable #1: Editorial Fact-Check Workflow)  
**Enforcement:** Enforced jointly by the React Workbench UI, Express.js Gatekeeper API, and PostgreSQL triggers.

---

## 1. End-to-End Editorial Workflow Diagram (Mermaid)

```mermaid
flowchart TD
    Start(["Draft Article Created"]) --> Ingest["Stage 1: Paste Text or Upload .txt"]
    Ingest --> SaveDraft["Save Draft in PostgreSQL (status: draft_submitted)"]
    SaveDraft --> Extract["Stage 2: AI Claim Extraction via Gemini Free Tier"]
    Extract --> Guardrails["Stage 3: Deterministic Guardrails & Parsers"]

    Guardrails --> ForcePending["Force All Claims status = Pending"]
    Guardrails --> QuoteCheck["Verify Exact Quotation Substrings"]
    Guardrails --> DateCheck["Detect Date & Number Inconsistencies"]

    ForcePending --> Workbench["Stage 4: Human Verification Workbench (status: in_review)"]
    QuoteCheck --> Workbench
    DateCheck --> Workbench

    Workbench --> InspectClaim{"Inspect Claim Type"}
    InspectClaim -->|"verifiable_fact / quotation"| Research["Editor Researches & Attaches Source URLs"]
    InspectClaim -->|"opinion"| CheckHiddenFact{"Contains Hidden Fact or Stat?"}

    CheckHiddenFact -->|"Yes"| Reclassify["Reclassify to verifiable_fact"]
    Reclassify --> Research
    CheckHiddenFact -->|"No"| MarkNA["Mark Not Applicable + Note"]

    Research --> Rubric["Score Each Source (Tier 1-4 Rubric)"]
    Rubric --> AssignStatus{"Editor Assigns Claim Status"}

    AssignStatus -->|"Tier 1-3 Support + Note"| Verified["Verified"]
    AssignStatus -->|"No Credible Source"| Unsupported["Unsupported (Flagged)"]
    AssignStatus -->|"Refuted by Source"| Contradicted["Contradicted (Flagged)"]
    AssignStatus -->|"Awaiting Second Source"| FurtherReview["Needs Further Review"]

    Verified --> ResolveDates["Stage 5: Resolve Date Inconsistency Flags"]
    Unsupported --> ResolveDates
    Contradicted --> ResolveDates
    FurtherReview --> ResolveDates
    MarkNA --> ResolveDates

    ResolveDates --> GateCheck{"Stage 6: Publication Gate Check"}
    GateCheck -->|"Any Pending, Unsupported, Contradicted, Needs Review, or Confirmed Date Error"| BlockApprove["Approval Blocked: Request Revision or Reject"]
    GateCheck -->|"All Facts/Quotes Verified, Opinions N/A, Zero Open Date Errors"| AllowApprove["Human Editor Signs Off: Approved"]

    BlockApprove --> DecisionRev["Decision: revision_requested or rejected"]
    AllowApprove --> DecisionApp["Decision: approved"]

    DecisionRev --> ExportPDF["Stage 7: Download PDF Verification Dossier"]
    DecisionApp --> ExportPDF
```

---

## 2. Article State Machine

```mermaid
stateDiagram-v2
    [*] --> draft_submitted : Paste text or upload .txt
    draft_submitted --> extracting : Editor clicks Extract Claims
    extracting --> in_review : Gemini + deterministic checks complete (all claims Pending)
    extracting --> draft_submitted : Gemini API failure / retry
    in_review --> revision_requested : Editor requests corrections (Unsupported / Contradicted / Date Errors)
    in_review --> rejected : Editor rejects draft
    in_review --> approved : Gate passes + Human Editor approves
    revision_requested --> draft_submitted : Reporter submits revised text
    approved --> [*]
    rejected --> [*]
```

---

## 3. Stage-by-Stage Editorial Responsibilities

### Stage 1: Submission & Provenance Capture
- Reporter or Editor submits draft prose (`paste` or `.txt` upload) with title, byline, section, and `target_publish_date`.
- System stores raw text immutably for the current review cycle and computes word count.

### Stage 2: AI Claim Decomposition (No Verification Authority)
- Editor triggers **"Extract Claims"**.
- Backend sends text to Gemini using the strict extraction prompt (`docs/AI_PROMPTS.md`).
- Gemini returns atomic statements categorized as `verifiable_fact`, `opinion`, or `quotation`, alongside extracted dates, numbers, and temporal observations.

### Stage 3: Post-AI Deterministic Verification Prep
- Express backend:
  1. Overwrites/sets every claim's `verification_status` to `Pending`.
  2. Checks exact substring preservation for every `quotation` (`raw_text.includes(exact_quote)`).
  3. Runs rule-based calendar checks (leap years, invalid day-of-month, weekday mismatches, relative dates) to populate `date_inconsistencies`.

### Stage 4: Claim-by-Claim Human Verification
- Editor opens the **Split-Pane Verification Workbench**:
  - **Left Pane:** Full article prose with color+icon highlighted claims and verbatim quote spans.
  - **Right Pane:** Claim ledger with filter tabs (`All`, `Pending`, `Flagged`, `Verified`, `Dates & Figures`).
- For each claim:
  1. Confirm or correct `claim_type` (`verifiable_fact`, `opinion`, `quotation`).
  2. Attach **1 or more editor-provided source URLs** (`claim_sources`), specifying publisher, published date, relevant excerpt, and stance (`supports`, `contradicts`, `context`).
  3. Score each source using the **Source Quality Rubric** (`Tier 1`–`Tier 4`, 0–100 score).
  4. Select one of the 6 verification statuses (`Verified`, `Unsupported`, `Contradicted`, `Needs Further Review`, `Not Applicable`, or keep `Pending`) and record written rationale.
  5. Note: `ai_triage_confidence` may be used only to sort ambiguous claims first; it never grants `Verified` status.

### Stage 5: Temporal & Quantitative Cross-Check
- Editor opens the **Date & Number Audit Drawer**.
- Reviews all extracted dates and numbers against primary records.
- Resolves each `date_inconsistencies` alert as either:
  - `confirmed_error` (actual chronological mistake in prose — blocks approval until fixed)
  - `dismissed_contextual` (e.g., intentional hypothetical or explained historical reference)

### Stage 6: Human Publication Gate (`Approve`, `Reject`, `Request Revision`)
- The **Publish / Decision Panel** displays a live **Approval Readiness Checklist**:
  - Total Claims Reviewed (`Pending == 0`)
  - Zero `Unsupported` Claims
  - Zero `Contradicted` Claims
  - Zero `Needs Further Review` Claims
  - Every `Verified` claim backed by ≥ 1 Tier 1–3 URL
  - Zero `confirmed_error` date anomalies
- If any check fails, the **Approve Article** button is disabled in the UI **and** blocked with `409 Conflict` on `POST /api/articles/:id/decision` + PostgreSQL trigger.
- Editor may select **Request Revision** or **Reject** with detailed feedback at any point.

### Stage 7: Audit Dossier Export (PDF)
- Editor (or Reporter) clicks **"Download PDF Report"**.
- Browser compiles the complete dossier (metadata, metrics, dates/numbers, claim-by-claim sources, rubric tiers, and human sign-off) into a portable PDF using `jsPDF`.
- Action is logged in `editorial_audit_logs`.
