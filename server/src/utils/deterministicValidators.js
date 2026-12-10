const MONTHS = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11,
};

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/**
 * Verifies exact character-for-character substring presence for verbatim quotations.
 */
export const checkExactQuoteIntegrity = (rawText, exactQuote) => {
  if (!exactQuote) {
    return { quote_integrity_ok: true, char_start: null, char_end: null };
  }
  const index = rawText.indexOf(exactQuote);
  if (index === -1) {
    return { quote_integrity_ok: false, char_start: null, char_end: null };
  }
  return {
    quote_integrity_ok: true,
    char_start: index,
    char_end: index + exactQuote.length,
  };
};

/**
 * Deterministic calendar & temporal consistency checks:
 * 1. Impossible calendar dates (e.g., February 30, 2025).
 * 2. Weekday-to-date mismatches (e.g., Monday, December 5, 2026 when Dec 5 is Saturday).
 * 3. Unanchored relative temporal words ("yesterday", "last week").
 */
export const detectDeterministicDateInconsistencies = (rawText, targetPublishDate = null) => {
  const anomalies = [];

  const sentenceAround = (text, index, length) => {
    const boundaries = ['.', '!', '?'];
    const sentenceStart = Math.max(
      ...boundaries.map((mark) => text.lastIndexOf(mark, index - 1) + 1)
    );
    const sentenceEnds = boundaries
      .map((mark) => text.indexOf(mark, index + length))
      .filter((position) => position !== -1);
    const sentenceEnd = sentenceEnds.length ? Math.min(...sentenceEnds) + 1 : text.length;
    return text.slice(sentenceStart, sentenceEnd);
  };

  // Check explicit "Weekday?, Month Day, Year" patterns
  const datePattern =
    /\b(?:(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),?\s+)?(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})\b/gi;

  for (const match of rawText.matchAll(datePattern)) {
    const [, weekdayStr, monthStr, dayStr, yearStr] = match;
    const monthIdx = MONTHS[monthStr.toLowerCase()];
    const day = Number.parseInt(dayStr, 10);
    const year = Number.parseInt(yearStr, 10);

    const candidate = new Date(Date.UTC(year, monthIdx, day));
    const isValidCalendarDate =
      candidate.getUTCFullYear() === year &&
      candidate.getUTCMonth() === monthIdx &&
      candidate.getUTCDate() === day;

    if (!isValidCalendarDate) {
      anomalies.push({
        inconsistency_type: 'impossible_calendar_date',
        severity: 'high',
        description: `'${monthStr} ${day}, ${year}' is not a valid calendar date.`,
        detection_source: 'deterministic_rule',
        resolution_status: 'open',
      });
      continue;
    }

    if (weekdayStr) {
      const actualWeekday = WEEKDAYS[candidate.getUTCDay()];
      if (actualWeekday !== weekdayStr.toLowerCase()) {
        const prettyActual = actualWeekday.charAt(0).toUpperCase() + actualWeekday.slice(1);
        anomalies.push({
          inconsistency_type: 'weekday_mismatch',
          severity: 'high',
          description: `Draft states '${match[0]}', but ${monthStr} ${day}, ${year} falls on a ${prettyActual}.`,
          detection_source: 'deterministic_rule',
          resolution_status: 'open',
        });
      }
    }

    if (targetPublishDate) {
      const publishTs = Date.parse(`${targetPublishDate}T23:59:59Z`);
      const sentence = sentenceAround(rawText, match.index, match[0].length);
      const explicitlyPlanned =
        /\b(?:will|would|expected to|planned to|planned for|plans? to|scheduled to|proposed|set to|due to|intends? to|aims? to|forecast to|projected to)\b/i.test(
          sentence
        );
      const explicitPastEvent =
        /\b(?:happened|occurred|opened|began|started|completed|ended|finished|launched|inaugurated|approved|issued|released|reported|closed|signed|passed|built|constructed)\b|\btook place\b/i.test(
          sentence
        );

      if (
        !Number.isNaN(publishTs) &&
        candidate.getTime() > publishTs &&
        explicitPastEvent &&
        !explicitlyPlanned
      ) {
        anomalies.push({
          inconsistency_type: 'future_event_past_tense',
          severity: 'medium',
          description: `The draft describes an event as already having happened on '${monthStr} ${day}, ${year}', which is after the target publish date ${targetPublishDate}. Review whether the event date or tense is incorrect.`,
          detection_source: 'deterministic_rule',
          resolution_status: 'open',
        });
      }
    }
  }

  // Check relative temporal expressions lacking explicit anchor
  if (/\b(yesterday|last week|last monday|last tuesday|last friday)\b/i.test(rawText)) {
    anomalies.push({
      inconsistency_type: 'unanchored_relative_date',
      severity: 'medium',
      description:
        'Draft uses relative time expressions (e.g., "yesterday" / "last week") that should be verified against an explicit calendar date.',
      detection_source: 'deterministic_rule',
      resolution_status: 'open',
    });
  }

  return anomalies;
};

const normalizeDateItems = (dates = []) => {
  if (!Array.isArray(dates)) return [];
  return dates.map((d) => {
    if (typeof d === 'string') {
      const isoMatch = d.match(/^\d{4}-\d{2}-\d{2}$/);
      return {
        raw_text: d,
        normalized_date: isoMatch ? d : null,
        precision_level: isoMatch ? 'day' : 'ambiguous',
        context_label: 'Extracted date mention',
      };
    }
    return {
      raw_text: String(d.raw_text || ''),
      normalized_date:
        d.normalized_date && /^\d{4}-\d{2}-\d{2}$/.test(d.normalized_date)
          ? d.normalized_date
          : null,
      precision_level: d.precision_level || 'ambiguous',
      context_label: d.context_label || 'Extracted date mention',
    };
  });
};

const normalizeNumberItems = (numbers = []) => {
  if (!Array.isArray(numbers)) return [];
  return numbers.map((n) => {
    if (typeof n === 'string') {
      const parsed = Number.parseFloat(n.replace(/[^0-9.-]/g, ''));
      return {
        raw_text: n,
        numeric_value: Number.isNaN(parsed) ? null : parsed,
        unit: null,
        metric_context: 'Extracted numerical figure',
      };
    }
    return {
      raw_text: String(n.raw_text || ''),
      numeric_value: typeof n.numeric_value === 'number' ? n.numeric_value : null,
      unit: n.unit || null,
      metric_context: n.metric_context || 'Extracted numerical figure',
    };
  });
};

/**
 * Strips any unauthorized verification fields from AI payloads and forces Pending status.
 */
export const sanitizeExtractedClaims = (rawText, aiClaims = []) => {
  return aiClaims.map((item, idx) => {
    const claimType = ['verifiable_fact', 'opinion', 'quotation'].includes(item.claim_type)
      ? item.claim_type
      : 'verifiable_fact';

    const quoteMeta =
      claimType === 'quotation'
        ? checkExactQuoteIntegrity(rawText, item.exact_quote)
        : { quote_integrity_ok: true, char_start: null, char_end: null };

    const issues = Array.isArray(item.potential_issues)
      ? item.potential_issues.map((i) => String(i).trim()).filter(Boolean)
      : [];

    if (claimType === 'quotation' && !quoteMeta.quote_integrity_ok) {
      issues.push(
        'Exact quotation substring could not be matched verbatim against the submitted article draft.'
      );
    }

    return {
      sequence_number: item.sequence_number || idx + 1,
      claim_text: String(item.claim_text || '').trim(),
      claim_type: claimType,
      exact_quote: claimType === 'quotation' ? item.exact_quote || null : null,
      quote_speaker: claimType === 'quotation' ? item.quote_speaker || null : null,
      quote_integrity_ok: quoteMeta.quote_integrity_ok,
      char_start: quoteMeta.char_start,
      char_end: quoteMeta.char_end,
      ai_triage_confidence:
        typeof item.ai_triage_confidence === 'number'
          ? Math.min(1, Math.max(0, item.ai_triage_confidence))
          : null,
      ai_extraction_rationale: item.extraction_rationale || null,
      entities: Array.isArray(item.entities)
        ? item.entities.map((e) => String(e).trim()).filter(Boolean)
        : [],
      needs_source:
        typeof item.needs_source === 'boolean'
          ? item.needs_source
          : claimType !== 'opinion',
      potential_issues: issues,
      // CRITICAL EDITORIAL RULE: AI must NEVER verify or approve claims
      verification_status: 'Pending',
      verification_notes: null,
      verified_by: null,
      verified_at: null,
      dates: normalizeDateItems(item.dates),
      numbers: normalizeNumberItems(item.numbers),
    };
  });
};
