# Editor Verification & Source-Quality Rubric
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168 (Deliverable #4: Editor Verification & Source-Quality Rubric)  
**Purpose:** Standardizes how human editors evaluate external source URLs, assign reliability tiers, and determine claim verification statuses.

---

## 1. Fundamental Principles

1. **Human Authority:** Only human editors evaluate evidence and assign verification statuses. AI output is never cited as a source.
2. **Traceability:** Every `Verified` or `Contradicted` factual claim must link to at least one persistent HTTP/HTTPS source URL stored in `claim_sources`.
3. **Proportionality:** High-impact, statistical, or contested claims require multiple independent Tier 1 or Tier 2 sources.
4. **Independence:** Self-published claims by an interested party (e.g., a company touting its own safety record) cannot alone verify contested empirical assertions.

---

## 2. Four-Tier Source Hierarchy

| Tier | Classification | Eligible Categories (`source_category`) | Examples | Verification Authority |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1** | **Primary & Authoritative Documentary** | `official_government_record`, `court_or_regulatory_filing`, `peer_reviewed_research`, `primary_transcript_or_dataset` | Gazette notifications, court dockets, SEC/SEBI filings, peer-reviewed studies, official verbatim video/audio transcripts, statutory statistical agencies | Sufficient alone for non-contested facts and verbatim quotes (2+ sources recommended for major investigative claims) |
| **Tier 2** | **Reputable Independent Secondary** | `established_news_wire`, `institutional_report`, `expert_interview` | Reuters/AP/PTI wire reports, established newsrooms with documented corrections policies, World Bank/WHO/RBI reports, named independent subject-matter experts | Sufficient for `Verified` when primary document is unavailable or corroborated by a second independent source |
| **Tier 3** | **Interested / Contextual / Single-Perspective** | `corporate_or_org_press_release`, `expert_interview` (with stake) | Company press releases, NGO advocacy briefs, political party statements, official spokesperson remarks | **Can verify attribution** (*"Company X stated Y"*), but **cannot alone verify contested empirical truth** without Tier 1/2 corroboration |
| **Tier 4** | **Unverified / Low-Reliability / Discredited** | `social_media_or_blog`, `unverified_aggregator` | Anonymous X/Reddit posts, unvetted personal blogs, AI-generated content farms, outlets with repeated fabrication history | **Disqualified from supporting `Verified` status.** May only be attached with `stance = 'context'` or `'contradicts'` if investigating a viral rumor |

---

## 3. Source Scoring Matrix (0–100 Rubric Score)

When attaching or updating a source URL, editors assess five weighted criteria (0–20 pts each, total 0–100 `rubric_score`):

| Dimension | Weight | Scoring Criteria |
| :--- | :--- | :--- |
| **1. Reliability** | **20 pts** | Track record for factual accuracy, transparent corrections, and absence of fabrication history |
| **2. Authority** | **20 pts** | Primary institutional, statutory, court, peer-reviewed, or official verbatim standing |
| **3. Relevance** | **20 pts** | Directly addresses the exact claim, actors, geography, and quantitative metrics |
| **4. Publication Date** | **20 pts** | Timely and aligned with the event timeframe referenced in the draft |
| **5. Supporting Evidence** | **20 pts** | Cites primary documents, datasets, or verifiable transcripts with an explicit excerpt |

> [!IMPORTANT]
> **Adequate Information Guardrail:** The platform never automatically labels a source trustworthy without adequate information. If publisher, source title, publication date, supporting excerpt, or editor notes are missing, the rubric evaluator returns `Insufficient Information — Human Review Required` regardless of numeric score.

### Tier Mapping Guide
- **80–100 pts → Tier 1** (Authoritative Primary)
- **60–79 pts → Tier 2** (Reputable Independent Secondary)
- **35–59 pts → Tier 3** (Interested / Contextual — requires secondary corroboration for empirical claims)
- **0–34 pts → Tier 4** (Unreliable — blocked from marking a claim `Verified`)

---

## 4. Claim-Type Verification Decision Matrix

### 4.1 `verifiable_fact`
| Evidence Found by Editor | Required Status | Rationale / Action |
| :--- | :--- | :--- |
| ≥ 1 Tier 1 source (or ≥ 2 independent Tier 2 sources) directly confirm all dates, numbers, and actors | **`Verified`** | Attach source URLs (`stance = supports`), enter rationale. |
| Only Tier 3 interested press release exists for a contested empirical claim, or no credible source found after search | **`Unsupported`** | Flag claim; require reporter to supply primary proof or qualify/remove claim. |
| Credible Tier 1–2 source directly disproves figures, dates, or occurrence | **`Contradicted`** | Attach contradicting URL (`stance = contradicts`); block article approval. |
| Partial confirmation (e.g., figure matches older year, awaiting agency reply) | **`Needs Further Review`** | Escalate to Senior Editor or hold draft; blocks approval. |

### 4.2 `quotation`
1. **Verbatim Check (`quote_integrity_ok`):** Verify the extracted `exact_quote` matches both the article draft and the primary recording/transcript/publication word-for-word.
2. **Attribution Check:** Confirm the named speaker actually made the statement on the stated occasion.
3. **Verdict Rules:**
   - Exact wording + accurate speaker attribution confirmed in primary/wire source → **`Verified`**.
   - Minor misquote (altered words/meaning) or misattributed speaker → **`Contradicted`** (blocks approval until fixed).
   - No verifiable record of the quote found (e.g., unrecorded off-the-cuff claim without transcript/confirmation) → **`Unsupported`** or **`Needs Further Review`**.
   - *Important:* If a speaker utters a false factual claim inside an accurate verbatim quote, the `quotation` claim can be marked `Verified` for **quote accuracy**, while the editor should note in `verification_notes` (or split out a `verifiable_fact` claim) whether the underlying assertion is separately contradicted.

### 4.3 `opinion`
- Pure value judgments, forecasts, or rhetorical framing (e.g., *"the policy is overly optimistic"*):
  - If unattributed editorial opinion or general commentary requiring no empirical proof → **`Not Applicable`** (with note explaining why it is non-factual opinion).
  - If attributed to a named expert (e.g., *"Dr. X argued Y"*), verify attribution if disputed; otherwise mark **`Not Applicable`** after confirming no hidden empirical statistics were misclassified as opinion.
  - **Guardrail:** If an editor spots a verifiable number/date inside an `opinion` claim, reclassify it to `verifiable_fact` before verifying!

---

## 5. Editor Checklist Before Article Approval

Before clicking **Approve for Publication**, the Reviewing Editor must confirm:
- [ ] Zero claims remain in `Pending` or `Needs Further Review`.
- [ ] Zero claims remain in `Unsupported` or `Contradicted`.
- [ ] Every `Verified` claim has ≥ 1 attached Tier 1–3 URL (`stance = supports`).
- [ ] Every `quotation` has `quote_integrity_ok = true` and verified speaker attribution.
- [ ] All extracted dates, numbers, and flagged date inconsistencies are resolved (`dismissed_contextual` or corrected in a revised draft).
- [ ] Written `decision_notes` accurately summarize editorial sign-off.
