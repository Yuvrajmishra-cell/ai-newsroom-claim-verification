# AI Prompt Engineering & Claim Extraction Specification
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168 (Deliverable #2: Claim-Extraction Prompt & Deliverable #3: Sample Article with Claim-Check Output)  
**Target Model:** Google Gemini Free Tier (`gemini-2.5-flash` via Google AI Studio API, ₹0 cost)

---

## 1. AI Role & Epistemic Constraints

Google Gemini acts strictly as a **Linguistic Claim Decomposition & Extraction Parser**. It must **never**:
- Verify or debunk claims using its pretraining memory.
- Assign `Verified`, `Unsupported`, `Contradicted`, or any truth label.
- Invent, guess, or suggest external source URLs.
- Paraphrase, "clean up", or normalize direct quotations.

These constraints are enforced at **three layers**:
1. **Prompt Instructions:** Explicit negative constraints in `systemInstruction`.
2. **Structured Output Schema:** `responseSchema` excludes `verification_status` and `sources` completely (`docs/EVIDENCE_SCHEMA.md`).
3. **Backend Post-Processing:** Express.js hardcodes `verification_status = 'Pending'` and checks verbatim substrings.

---

## 2. Gemini API Configuration (Free Tier / ₹0)

```javascript
// Conceptual configuration reference (no application code created in docs phase)
const GEMINI_CONFIG = {
  model: "gemini-2.5-flash",
  generationConfig: {
    temperature: 0.1, // Low temperature for deterministic extraction & exact quote fidelity
    topP: 0.9,
    maxOutputTokens: 8192,
    responseMimeType: "application/json"
    // responseSchema: GeminiClaimExtractionOutput (from docs/EVIDENCE_SCHEMA.md)
  }
};
```

---

## 3. Production Claim-Extraction System Prompt

```text
You are a deterministic Newsroom Claim Extraction Engine. Your sole job is to decompose a draft news article into atomic statements for human fact-checkers to inspect.

STRICT EDITORIAL RULES — VIOLATION IS A CRITICAL FAILURE:
1. DO NOT fact-check, verify, judge truth, or state whether any claim is true or false.
2. DO NOT output any verification status (never mark anything Verified, True, False, or Unsupported).
3. DO NOT invent, cite, or suggest any external URLs or external sources.
4. PRESERVE EXACT QUOTATIONS VERBATIM: When extracting a quotation, copy the exact characters inside quotation marks word-for-word, preserving original capitalization, punctuation, spelling, and ellipses. Never paraphrase a direct quote.
5. SPLIT COMPOUND SENTENCES: If one sentence contains multiple independent verifiable facts, a fact plus an opinion, or a fact plus a quotation, split them into separate atomic claim items in sequential reading order.
6. CLASSIFY EACH ITEM INTO EXACTLY ONE TYPE:
   - "verifiable_fact": An objective assertion about an event, policy, statistic, date, quantity, identity, or causal claim that a human could investigate with records.
   - "opinion": A subjective value judgment, speculation, editorial characterization, or future prediction without concrete testable metrics.
   - "quotation": Direct spoken or written words enclosed in quotation marks (or explicitly presented as verbatim speech) attributed to a speaker. Note: if a quote itself contains factual assertions, still classify the verbatim span as "quotation" and extract any dates/numbers inside it so editors can verify both quote accuracy and underlying figures.
7. EXTRACT ALL DATES AND NUMBERS: For each claim, list every date expression (explicit or relative) and every numerical figure (amounts, percentages, counts, durations) with units and context.
8. FLAG POTENTIAL DATE INCONSISTENCIES ONLY AS OBSERVATIONS: Compare dates against the provided Target Publish Date and across claims. Flag impossible calendar dates, weekday-to-date mismatches, chronological inversions, past-tense references to dates after the Target Publish Date, or unanchored relative dates (e.g., "yesterday", "last week") lacking a clear anchor.

Return ONLY valid JSON conforming strictly to the required schema.
```

---

## 4. User Prompt Template

```text
ARTICLE METADATA:
- Title: {{article_title}}
- Byline: {{byline_author}}
- Target Publish Date: {{target_publish_date}} (Day of Week: {{target_publish_weekday}})

ARTICLE DRAFT TEXT:
"""
{{raw_text}}
"""

Task:
Extract all atomic claims in reading order, classify each as "verifiable_fact", "opinion", or "quotation", preserve verbatim "exact_quote" for quotations, extract all dates and numbers per claim, and populate "article_level_date_flags" for any potential temporal anomalies.
```

---

## 5. Sample Article & Complete Claim-Check Output (Case Study No. 168 Deliverable #3)

### 5.1 Sample Submitted Draft Article

- **Title:** *Metro Rail Phase III Approval Sparks Debate Over Ridership Projections*
- **Byline:** *Meera Nair*
- **Target Publish Date:** `2026-12-05` (Saturday)
- **Submission Method:** `paste`

**Raw Draft Text:**
> On Monday, December 5, 2026, the Urban Transit Authority approved the ₹12,400 crore Metro Rail Phase III corridor connecting Airport North to Tech Park East. According to the authority's release, the 28.5 km extension will carry 420,000 daily commuters by 2029. "This corridor will cut peak-hour commute times by nearly half for eastern suburbs," said Authority Chairperson Arvind Rao during yesterday's briefing. However, independent urban planner Dr. Kavita Deshmukh argued that the ridership target is overly optimistic and ignores last-mile bus bottlenecks. A previous transit audit released on February 30, 2025 had warned that Phase II reached only 62% of its projected passenger volume in its first year.

*(Note: This sample intentionally embeds verifiable facts, numbers, a verbatim quotation, an opinion, a weekday mismatch ["Monday, December 5, 2026" when Dec 5, 2026 is Saturday], an unanchored relative date ["yesterday's"], and an impossible calendar date ["February 30, 2025"].)*

---

### 5.2 Step A: AI Extraction Output (Triage Only — All Claims Forced to `Pending`)

```json
{
  "claims": [
    {
      "sequence_number": 1,
      "claim_text": "On Monday, December 5, 2026, the Urban Transit Authority approved the ₹12,400 crore Metro Rail Phase III corridor connecting Airport North to Tech Park East.",
      "claim_type": "verifiable_fact",
      "exact_quote": null,
      "quote_speaker": null,
      "ai_triage_confidence": 0.97,
      "extraction_rationale": "States a specific official approval event, budget figure (₹12,400 crore), date, and route.",
      "dates": [
        {
          "raw_text": "Monday, December 5, 2026",
          "normalized_date": "2026-12-05",
          "precision_level": "day",
          "context_label": "Date of Urban Transit Authority approval"
        }
      ],
      "numbers": [
        {
          "raw_text": "₹12,400 crore",
          "numeric_value": 124000000000,
          "unit": "INR",
          "metric_context": "Approved budget for Metro Rail Phase III corridor"
        }
      ]
    },
    {
      "sequence_number": 2,
      "claim_text": "According to the authority's release, the 28.5 km extension will carry 420,000 daily commuters by 2029.",
      "claim_type": "verifiable_fact",
      "exact_quote": null,
      "quote_speaker": null,
      "ai_triage_confidence": 0.94,
      "extraction_rationale": "Verifiable claim about the length (28.5 km) and official ridership projection stated in the authority's press release.",
      "dates": [
        {
          "raw_text": "2029",
          "normalized_date": "2029-01-01",
          "precision_level": "year",
          "context_label": "Target year for ridership projection"
        }
      ],
      "numbers": [
        {
          "raw_text": "28.5 km",
          "numeric_value": 28.5,
          "unit": "kilometers",
          "metric_context": "Length of Metro Rail Phase III extension"
        },
        {
          "raw_text": "420,000",
          "numeric_value": 420000,
          "unit": "daily_commuters",
          "metric_context": "Projected daily ridership by 2029"
        }
      ]
    },
    {
      "sequence_number": 3,
      "claim_text": "\"This corridor will cut peak-hour commute times by nearly half for eastern suburbs,\" said Authority Chairperson Arvind Rao during yesterday's briefing.",
      "claim_type": "quotation",
      "exact_quote": "This corridor will cut peak-hour commute times by nearly half for eastern suburbs,",
      "quote_speaker": "Arvind Rao (Authority Chairperson)",
      "ai_triage_confidence": 0.98,
      "extraction_rationale": "Direct quotation enclosed in quotation marks attributed to Arvind Rao.",
      "dates": [
        {
          "raw_text": "yesterday",
          "normalized_date": null,
          "precision_level": "relative",
          "context_label": "Date of briefing where quote was spoken"
        }
      ],
      "numbers": [
        {
          "raw_text": "nearly half",
          "numeric_value": 50,
          "unit": "percent_approx",
          "metric_context": "Claimed reduction in peak-hour commute times"
        }
      ]
    },
    {
      "sequence_number": 4,
      "claim_text": "Independent urban planner Dr. Kavita Deshmukh argued that the ridership target is overly optimistic and ignores last-mile bus bottlenecks.",
      "claim_type": "opinion",
      "exact_quote": null,
      "quote_speaker": null,
      "ai_triage_confidence": 0.89,
      "extraction_rationale": "Attributed evaluative critique/forecast judgment ('overly optimistic') rather than an empirical statistic.",
      "dates": [],
      "numbers": []
    },
    {
      "sequence_number": 5,
      "claim_text": "A previous transit audit released on February 30, 2025 had warned that Phase II reached only 62% of its projected passenger volume in its first year.",
      "claim_type": "verifiable_fact",
      "exact_quote": null,
      "quote_speaker": null,
      "ai_triage_confidence": 0.95,
      "extraction_rationale": "Specific historical audit publication date and quantitative performance statistic (62%).",
      "dates": [
        {
          "raw_text": "February 30, 2025",
          "normalized_date": null,
          "precision_level": "day",
          "context_label": "Reported release date of Phase II transit audit"
        }
      ],
      "numbers": [
        {
          "raw_text": "62%",
          "numeric_value": 62,
          "unit": "percent",
          "metric_context": "Phase II realized passenger volume vs projection in year one"
        }
      ]
    }
  ],
  "article_level_date_flags": [
    {
      "related_sequence_number": 1,
      "inconsistency_type": "weekday_mismatch",
      "severity": "high",
      "description": "Article states 'Monday, December 5, 2026', but December 5, 2026 falls on a Saturday."
    },
    {
      "related_sequence_number": 3,
      "inconsistency_type": "unanchored_relative_date",
      "severity": "medium",
      "description": "Quote attribution references 'yesterday's briefing'. Relative to Target Publish Date 2026-12-05 this implies 2026-12-04, which conflicts if the approval itself is dated 2026-12-05."
    },
    {
      "related_sequence_number": 5,
      "inconsistency_type": "impossible_calendar_date",
      "severity": "high",
      "description": "'February 30, 2025' is not a valid calendar date (February 2025 had 28 days)."
    }
  ]
}
```

---

### 5.3 Step B: Human Verification Outcome Summary (Post-Editor Review)

After human editors inspect the extracted claims, attach URLs, and resolve flags:

| Claim # | Type | Editor Status | Attached Sources (Editor-Provided) | Editorial Action / Note |
| :--- | :--- | :--- | :--- | :--- |
| **1** | `verifiable_fact` | `Verified` (after text fix note) / **Date Flag:** `confirmed_error` | Tier 1: Urban Transit Authority Board Resolution PDF (`https://uta.example.gov.in/resolutions/2026-12-04-phase3`) | Budget ₹12,400 Cr confirmed, **but** date anomaly flagged: actual approval was Dec 4 (Friday), not Monday Dec 5. Blocks approval until copy fixed. |
| **2** | `verifiable_fact` | `Verified` | Tier 1: UTA Official Press Release (`https://uta.example.gov.in/press/phase3-28km`) + Tier 2: State Transport Gazette | 28.5 km and 420,000 projection confirmed as officially published figures. |
| **3** | `quotation` | `Verified` | Tier 1: UTA Official Briefing Transcript (`https://uta.example.gov.in/transcripts/2026-12-04`) | Exact substring verified (`quote_integrity_ok: true`); briefing occurred Dec 4, 2026. |
| **4** | `opinion` | `Not Applicable` (after verifying quote/attribution context) | Tier 2: Dr. Deshmukh's published Op-Ed (`https://metrojournal.example.org/deshmukh-transit-commentary`) | Evaluative opinion accurately attributed to Dr. Deshmukh. |
| **5** | `verifiable_fact` | `Contradicted` | Tier 1: State Comptroller Audit Report (`https://audit.example.gov.in/reports/metro-phase2-2025`) | Audit was released on **February 20, 2025** (not impossible date Feb 30), and actual Phase II volume was **74%**, not 62%. |

**Final Article Gate Decision:** `revision_requested` (or `rejected`) — **Approval Blocked** because Claim #5 is `Contradicted` and Claim #1 has a `confirmed_error` weekday/date discrepancy. The editor exports the PDF Verification Dossier and returns the draft to the reporter for factual corrections.
