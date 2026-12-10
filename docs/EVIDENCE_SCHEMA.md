# Evidence Schema Specification
## AI Newsroom – Intelligent News Content Verification Platform

**Case Study Reference:** Case Study No. 168 (Deliverable #2: Evidence Schema & Deliverable #3: Sample Claim-Check Output)  
**Purpose:** Defines the canonical JSON structures for AI claim extraction output, human evidence records, date/number extraction, and the complete Verification Dossier used for PDF reporting.

---

## 1. Epistemic Separation in the Schema

The Evidence Schema intentionally separates data into **two distinct namespaces**:
1. **`ai_extraction_payload` (Untrusted Triage Metadata):** Produced by Google Gemini. Contains **only** extracted text spans, classifications, exact quotes, dates, numbers, and temporal anomaly hints. It has **no `verification_status` field** and **no `sources` array**.
2. **`human_evidence_record` (Trusted Editorial Ledger):** Created and updated exclusively by authenticated human editors in PostgreSQL. Contains verification statuses, editor-provided source URLs, Source-Quality Rubric scores, and final publication sign-off.

---

## 2. Schema 1: AI Extraction Response JSON Schema (Gemini Output)

Passed to Gemini via structured JSON configuration (`responseSchema` / JSON mode).

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "GeminiClaimExtractionOutput",
  "type": "object",
  "required": ["claims", "article_level_date_flags"],
  "additionalProperties": false,
  "properties": {
    "claims": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "required": [
          "sequence_number",
          "claim_text",
          "claim_type",
          "exact_quote",
          "quote_speaker",
          "ai_triage_confidence",
          "extraction_rationale",
          "dates",
          "numbers"
        ],
        "additionalProperties": false,
        "properties": {
          "sequence_number": { "type": "integer", "minimum": 1 },
          "claim_text": { "type": "string", "minLength": 3 },
          "claim_type": {
            "type": "string",
            "enum": ["verifiable_fact", "opinion", "quotation"]
          },
          "exact_quote": {
            "type": ["string", "null"],
            "description": "Character-for-character verbatim substring if claim_type is quotation; null otherwise."
          },
          "quote_speaker": {
            "type": ["string", "null"],
            "description": "Attributed speaker name/title if claim_type is quotation; null otherwise."
          },
          "ai_triage_confidence": {
            "type": "number",
            "minimum": 0,
            "maximum": 1,
            "description": "Extraction clarity score for human triage sorting ONLY. Never authorizes publication."
          },
          "extraction_rationale": {
            "type": "string",
            "description": "Why this span was classified as verifiable_fact, opinion, or quotation."
          },
          "dates": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["raw_text", "normalized_date", "precision_level", "context_label"],
              "additionalProperties": false,
              "properties": {
                "raw_text": { "type": "string" },
                "normalized_date": { "type": ["string", "null"], "pattern": "^\\d{4}-\\d{2}-\\d{2}$" },
                "precision_level": {
                  "type": "string",
                  "enum": ["day", "month", "year", "quarter", "relative", "ambiguous"]
                },
                "context_label": { "type": "string" }
              }
            }
          },
          "numbers": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["raw_text", "numeric_value", "unit", "metric_context"],
              "additionalProperties": false,
              "properties": {
                "raw_text": { "type": "string" },
                "numeric_value": { "type": ["number", "null"] },
                "unit": { "type": ["string", "null"] },
                "metric_context": { "type": "string" }
              }
            }
          }
        }
      }
    },
    "article_level_date_flags": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["related_sequence_number", "inconsistency_type", "severity", "description"],
        "additionalProperties": false,
        "properties": {
          "related_sequence_number": { "type": ["integer", "null"] },
          "inconsistency_type": {
            "type": "string",
            "enum": [
              "impossible_calendar_date",
              "weekday_mismatch",
              "chronological_inversion",
              "future_event_past_tense",
              "unanchored_relative_date",
              "conflicting_dates_across_claims"
            ]
          },
          "severity": { "type": "string", "enum": ["high", "medium", "low"] },
          "description": { "type": "string" }
        }
      }
    }
  }
}
```

---

## 3. Schema 2: Canonical Verification & Evidence Dossier (API / PDF Export)

This JSON structure is returned by `GET /api/articles/:articleId/report` and consumed by the client-side PDF report generator.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "VerificationDossier",
  "type": "object",
  "required": ["report_metadata", "article", "summary_metrics", "date_inconsistencies", "claims", "editorial_decision"],
  "properties": {
    "report_metadata": {
      "type": "object",
      "properties": {
        "platform": { "const": "AI Newsroom – Intelligent News Content Verification Platform" },
        "generated_at": { "type": "string", "format": "date-time" },
        "epistemic_disclaimer": {
          "const": "AI output is not evidence. Google Gemini assisted exclusively with claim extraction. All verification statuses, source evaluations, and publication decisions were performed by authenticated human editors."
        }
      }
    },
    "article": {
      "type": "object",
      "properties": {
        "id": { "type": "string", "format": "uuid" },
        "title": { "type": "string" },
        "byline_author": { "type": ["string", "null"] },
        "section_beat": { "type": "string" },
        "submission_method": { "enum": ["paste", "txt_upload"] },
        "original_filename": { "type": ["string", "null"] },
        "target_publish_date": { "type": "string", "format": "date" },
        "word_count": { "type": "integer" },
        "raw_text": { "type": "string" },
        "article_status": {
          "enum": ["draft_submitted", "extracting", "in_review", "revision_requested", "approved", "rejected"]
        }
      }
    },
    "summary_metrics": {
      "type": "object",
      "properties": {
        "total_claims": { "type": "integer" },
        "by_type": {
          "type": "object",
          "properties": {
            "verifiable_fact": { "type": "integer" },
            "opinion": { "type": "integer" },
            "quotation": { "type": "integer" }
          }
        },
        "by_status": {
          "type": "object",
          "properties": {
            "Pending": { "type": "integer" },
            "Verified": { "type": "integer" },
            "Unsupported": { "type": "integer" },
            "Contradicted": { "type": "integer" },
            "Needs Further Review": { "type": "integer" },
            "Not Applicable": { "type": "integer" }
          }
        },
        "total_sources_attached": { "type": "integer" },
        "open_date_inconsistencies": { "type": "integer" }
      }
    },
    "claims": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": { "type": "string", "format": "uuid" },
          "sequence_number": { "type": "integer" },
          "claim_text": { "type": "string" },
          "claim_type": { "enum": ["verifiable_fact", "opinion", "quotation"] },
          "exact_quote": { "type": ["string", "null"] },
          "quote_speaker": { "type": ["string", "null"] },
          "quote_integrity_ok": { "type": "boolean" },
          "verification_status": {
            "enum": ["Pending", "Verified", "Unsupported", "Contradicted", "Needs Further Review", "Not Applicable"]
          },
          "is_unsupported_flagged": { "type": "boolean" },
          "verification_notes": { "type": ["string", "null"] },
          "verified_by_name": { "type": ["string", "null"] },
          "verified_at": { "type": ["string", "null"], "format": "date-time" },
          "dates": { "type": "array" },
          "numbers": { "type": "array" },
          "sources": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["source_url", "source_title", "publisher_name", "stance", "quality_tier", "rubric_score"],
              "properties": {
                "source_url": { "type": "string", "format": "uri" },
                "source_title": { "type": "string" },
                "publisher_name": { "type": "string" },
                "source_published_date": { "type": ["string", "null"], "format": "date" },
                "stance": { "enum": ["supports", "contradicts", "context"] },
                "relevant_excerpt": { "type": ["string", "null"] },
                "quality_tier": { "type": "integer", "minimum": 1, "maximum": 4 },
                "source_category": { "type": "string" },
                "is_primary_source": { "type": "boolean" },
                "is_independent": { "type": "boolean" },
                "has_conflict_of_interest": { "type": "boolean" },
                "rubric_score": { "type": "integer", "minimum": 0, "maximum": 100 },
                "quality_notes": { "type": ["string", "null"] }
              }
            }
          }
        }
      }
    },
    "date_inconsistencies": { "type": "array" },
    "editorial_decision": {
      "type": "object",
      "properties": {
        "status": { "type": "string" },
        "decided_by_name": { "type": ["string", "null"] },
        "decided_by_role": { "type": ["string", "null"] },
        "decided_at": { "type": ["string", "null"], "format": "date-time" },
        "decision_notes": { "type": ["string", "null"] }
      }
    }
  }
}
```

---

## 4. Concrete Verified Evidence Example (Excerpt)

The following JSON illustrates a completed `claim` record after human investigation (demonstrating multiple sources per claim and Tier scoring):

```json
{
  "id": "b72e1102-8f64-482e-9b7a-18c4a120a551",
  "sequence_number": 2,
  "claim_text": "India's rooftop solar installations crossed 14.5 GW cumulative capacity in October 2026, representing a 24% year-on-year increase.",
  "claim_type": "verifiable_fact",
  "exact_quote": null,
  "quote_speaker": null,
  "quote_integrity_ok": true,
  "verification_status": "Verified",
  "is_unsupported_flagged": false,
  "verification_notes": "Confirmed 14.52 GW capacity and 24.1% YoY growth via MNRE Monthly Progress Report and corroborated by CEA capacity bulletin.",
  "verified_by_name": "Rohan Kulkarni",
  "verified_at": "2026-12-05T15:12:40Z",
  "dates": [
    {
      "raw_text": "October 2026",
      "normalized_date": "2026-10-01",
      "precision_level": "month",
      "context_label": "Measurement period for rooftop solar capacity"
    }
  ],
  "numbers": [
    {
      "raw_text": "14.5 GW",
      "numeric_value": 14.5,
      "unit": "GW",
      "metric_context": "Cumulative rooftop solar capacity"
    },
    {
      "raw_text": "24%",
      "numeric_value": 24,
      "unit": "percent",
      "metric_context": "Year-on-year growth rate"
    }
  ],
  "sources": [
    {
      "source_url": "https://mnre.gov.in/physical-progress-oct-2026",
      "source_title": "MNRE Physical Progress Report – October 2026",
      "publisher_name": "Ministry of New and Renewable Energy",
      "source_published_date": "2026-11-12",
      "stance": "supports",
      "relevant_excerpt": "Grid-connected rooftop solar reached 14,520 MW as of 31 Oct 2026, up 24.1% from 11,700 MW in Oct 2025.",
      "quality_tier": 1,
      "source_category": "official_government_record",
      "is_primary_source": true,
      "is_independent": true,
      "has_conflict_of_interest": false,
      "rubric_score": 96,
      "quality_notes": "Primary ministry statistical dataset."
    },
    {
      "source_url": "https://cea.nic.in/monthly-installed-capacity-2026-10",
      "source_title": "All India Installed Capacity Report (Oct 2026)",
      "publisher_name": "Central Electricity Authority",
      "source_published_date": "2026-11-15",
      "stance": "supports",
      "relevant_excerpt": "Rooftop PV cumulative installed base stands at 14.52 GW.",
      "quality_tier": 1,
      "source_category": "primary_transcript_or_dataset",
      "is_primary_source": true,
      "is_independent": true,
      "has_conflict_of_interest": false,
      "rubric_score": 94,
      "quality_notes": "Independent statutory grid authority corroboration."
    }
  ]
}
```
