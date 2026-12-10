import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateOnly, formatDateTime } from './editorialHelpers.js';

const CLAIM_TYPE_LABELS = {
  verifiable_fact: 'Verifiable Fact',
  opinion: 'Opinion',
  quotation: 'Quotation',
};

/**
 * Inserts soft wrap newlines in long URLs so jsPDF autoTable never clips text.
 */
export const formatPdfUrl = (url = '', maxSegment = 36) => {
  const raw = String(url || '').trim();
  if (!raw) return '—';
  const parts = raw.replace(/([/?&=])/g, '$1\n').split('\n');
  const lines = [];
  let current = '';

  for (const part of parts) {
    if ((current + part).length > maxSegment) {
      if (current) lines.push(current);
      if (part.length > maxSegment) {
        const chunks = part.match(new RegExp(`.{1,${maxSegment}}`, 'g')) || [part];
        lines.push(...chunks.slice(0, -1));
        current = chunks[chunks.length - 1];
      } else {
        current = part;
      }
    } else {
      current += part;
    }
  }
  if (current) lines.push(current);
  return lines.join('\n');
};

/**
 * Generates a multi-page editorial claim-check PDF report from a verification dossier.
 * Handles long articles, wrapped URLs, missing evidence indicators, and page numbering.
 */
export const buildVerificationPdfDocument = (dossier, { isSampleFictional = false } = {}) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // ~841.89 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // ~595.28 pt
  const margin = 36;
  const contentWidth = pageWidth - margin * 2; // ~769.89 pt

  const article = dossier.article || {};
  const metrics = dossier.summary_metrics || {};
  const decision = dossier.editorial_decision || {};
  const claims = dossier.claims || [];
  const inconsistencies = dossier.date_inconsistencies || [];

  let cursorY = margin;

  // Header Banner
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(margin, cursorY, contentWidth, 44, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('AI NEWSROOM — EDITORIAL CLAIM-CHECK REPORT', margin + 14, cursorY + 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(191, 219, 254);
  doc.text(
    isSampleFictional
      ? 'ILLUSTRATIVE FICTIONAL SAMPLE (CASE STUDY NO. 168) — NOT REAL VERIFIED NEWS'
      : 'Case Study No. 168 · Human-in-the-Loop Pre-Publication Audit Dossier',
    margin + 14,
    cursorY + 34
  );

  cursorY += 54;

  // Preliminary AI Notice Banner
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  const disclaimerText =
    dossier.report_metadata?.epistemic_disclaimer ||
    'PRELIMINARY AI NOTICE: AI analysis is preliminary and is NOT evidence. Editor verification is required for every claim, source evaluation, and publication decision.';
  const disclaimerLines = doc.splitTextToSize(disclaimerText, contentWidth - 20);
  const disclaimerHeight = disclaimerLines.length * 11 + 14;
  doc.roundedRect(margin, cursorY, contentWidth, disclaimerHeight, 4, 4, 'FD');
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(disclaimerLines, margin + 10, cursorY + 15);
  cursorY += disclaimerHeight + 12;

  // Article Metadata & Editorial Decision Grid
  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 115, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentWidth / 2 - 115 },
      2: { cellWidth: 115, fontStyle: 'bold', fillColor: [248, 250, 252] },
      3: { cellWidth: contentWidth / 2 - 115 },
    },
    body: [
      [
        'Article Title',
        article.title || 'Untitled',
        'Final Article Decision',
        String(decision.status || article.article_status || 'in_review').toUpperCase(),
      ],
      [
        'Article Author',
        article.byline_author || 'Unknown',
        'Reviewing Editor',
        decision.decided_by_name
          ? `${decision.decided_by_name}${decision.decided_by_role ? ` (${decision.decided_by_role})` : ''}`
          : 'Pending Final Human Sign-Off',
      ],
      [
        'Submission Date',
        formatDateTime(article.submitted_at || article.created_at),
        'Review Date',
        formatDateTime(decision.decided_at),
      ],
      [
        'AI Analysis Date',
        article.analyzed_at || article.ai_extracted_at
          ? `${formatDateTime(article.analyzed_at || article.ai_extracted_at)} (${article.ai_model_used || 'Gemini'})`
          : 'Not yet analyzed',
        'Target Publish Date',
        formatDateOnly(article.target_publish_date),
      ],
      [
        'Review / Decision Notes',
        {
          content: decision.decision_notes || 'No final publication decision notes recorded yet.',
          colSpan: 3,
        },
      ],
    ],
  });

  cursorY = doc.lastAutoTable.finalY + 12;

  // Scorecard Summary Row
  const statusCounts = metrics.by_status || {};
  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      halign: 'center',
      cellPadding: 5,
      lineColor: [226, 232, 240],
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    head: [
      [
        'Total Claims',
        'Verified',
        'Unsupported',
        'Contradicted',
        'Needs Review',
        'Not Applicable',
        'Pending',
        'Sources Attached',
        'Missing Evidence',
      ],
    ],
    body: [
      [
        String(metrics.total_claims ?? claims.length),
        String(statusCounts.Verified ?? 0),
        String(statusCounts.Unsupported ?? 0),
        String(statusCounts.Contradicted ?? 0),
        String(statusCounts['Needs Further Review'] ?? 0),
        String(statusCounts['Not Applicable'] ?? 0),
        String(statusCounts.Pending ?? 0),
        String(metrics.total_sources_attached ?? 0),
        String(metrics.claims_missing_evidence ?? 0),
      ],
    ],
  });

  cursorY = doc.lastAutoTable.finalY + 14;

  // Date Inconsistencies Section (if present)
  if (inconsistencies.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Flagged Date Inconsistencies', margin, cursorY);
    cursorY += 6;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 4,
        overflow: 'linebreak',
        lineColor: [226, 232, 240],
      },
      headStyles: {
        fillColor: [254, 243, 199],
        textColor: [146, 64, 14],
        fontStyle: 'bold',
      },
      head: [['Type', 'Severity', 'Description', 'Resolution Status', 'Editor Notes']],
      body: inconsistencies.map((flag) => [
        String(flag.inconsistency_type || '').replaceAll('_', ' '),
        String(flag.severity || 'medium').toUpperCase(),
        flag.description || '',
        flag.resolution_status || 'open',
        flag.resolution_notes || 'Pending investigation',
      ]),
    });

    cursorY = doc.lastAutoTable.finalY + 14;
  }

  // Main Claim-Check Table (Exact 6 Required Columns)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Claim-Check Evidence Ledger', margin, cursorY);
  cursorY += 6;

  const claimRows = claims.map((claim) => {
    const claimParts = [`#${claim.sequence_number}: ${claim.claim_text}`];
    if (claim.exact_quote) {
      claimParts.push(
        `\nExact Quotation: "${claim.exact_quote}"${
          claim.quote_speaker ? ` — ${claim.quote_speaker}` : ''
        } [${claim.quote_integrity_ok === false ? 'Drift Warning' : 'Verbatim OK'}]`
      );
    }

    const sources = claim.sources || [];
    let sourceText;
    if (sources.length === 0) {
      sourceText =
        claim.claim_type === 'opinion'
          ? 'No source required (Opinion framing).'
          : 'MISSING EVIDENCE: No editor-provided source URL attached.';
    } else {
      sourceText = sources
        .map((src, idx) => {
          const qualityLabel =
            src.rubric_assessment?.assessment_label ||
            `Tier ${src.quality_tier} (${src.rubric_score ?? 'N/A'}/100)`;
          const excerpt = src.relevant_excerpt
            ? `\nEvidence excerpt: “${src.relevant_excerpt}”`
            : '\nEvidence excerpt: No excerpt supplied.';
          return `${idx + 1}. [${String(src.stance || 'supports').toUpperCase()}] ${src.source_title || 'Untitled'} (${src.publisher_name || 'Unknown'})\nURL: ${formatPdfUrl(src.source_url)}\nQuality: ${qualityLabel}${excerpt}`;
        })
        .join('\n\n');
    }

    const claimDates = (claim.dates || []).map((d) => d.raw_text || d).filter(Boolean);
    const claimNumbers = (claim.numbers || []).map((n) => n.raw_text || n).filter(Boolean);
    const sourceDates = sources
      .map((s) => (s.source_published_date ? `Src: ${s.source_published_date}` : null))
      .filter(Boolean);
    const dateAndNumberLines = [
      claimDates.length ? `Claim dates:\n${claimDates.join('\n')}` : null,
      claimNumbers.length ? `Numbers:\n${claimNumbers.join('\n')}` : null,
      sourceDates.length ? `Source dates:\n${sourceDates.join('\n')}` : null,
    ].filter(Boolean);
    const dateAndNumberCell = dateAndNumberLines.join('\n') || '—';

    const editorNotesCell = [
      claim.verification_notes || 'No editor notes recorded yet.',
      claim.verified_by_name
        ? `\nVerified by: ${claim.verified_by_name} (${formatDateTime(claim.verified_at)})`
        : '',
    ]
      .filter(Boolean)
      .join('');

    return [
      claimParts.join(''),
      CLAIM_TYPE_LABELS[claim.claim_type] || claim.claim_type,
      sourceText,
      dateAndNumberCell,
      claim.verification_status || 'Pending',
      editorNotesCell,
    ];
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin, bottom: 42 },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'auto',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 5,
      overflow: 'linebreak',
      valign: 'top',
      lineColor: [203, 213, 225],
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 200 }, // Claim
      1: { cellWidth: 68 }, // Type
      2: { cellWidth: 205 }, // Source
      3: { cellWidth: 82 }, // Date
      4: { cellWidth: 82, fontStyle: 'bold' }, // Verification Status
      5: { cellWidth: contentWidth - 637 }, // Editor Notes (~132.89 pt)
    },
    head: [['Claim', 'Type', 'Source', 'Dates / Numbers', 'Verification Status', 'Editor Notes']],
    body:
      claimRows.length > 0
        ? claimRows
        : [['No claims extracted yet.', '—', 'MISSING EVIDENCE', '—', 'Pending', '—']],
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        const text = String(data.cell.raw || '');
        if (text.includes('MISSING EVIDENCE')) {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fillColor = [255, 251, 235];
          data.cell.styles.fontStyle = 'bold';
        }
      }
      if (data.section === 'body' && data.column.index === 4) {
        const status = String(data.cell.raw || '');
        if (status === 'Verified') data.cell.styles.textColor = [22, 101, 52];
        if (status === 'Contradicted') data.cell.styles.textColor = [153, 27, 27];
        if (status === 'Unsupported') data.cell.styles.textColor = [146, 64, 14];
      }
    },
  });

  // Page Numbering & Footer on every page
  const totalPages = doc.getNumberOfPages();
  const generatedStamp = formatDateTime(
    dossier.report_metadata?.generated_at || new Date().toISOString()
  );

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    doc.setPage(pageNum);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 28, pageWidth - margin, pageHeight - 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated ${generatedStamp} · AI analysis is preliminary; human editor verification required.`,
      margin,
      pageHeight - 15
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 15,
      { align: 'right' }
    );
  }

  return doc;
};

export const downloadVerificationPdf = (dossier, options = {}) => {
  const doc = buildVerificationPdfDocument(dossier, options);
  const slug = String(dossier?.article?.id || 'article')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  const suffix = options.isSampleFictional ? 'sample-fictional-report' : 'claim-check-report';
  doc.save(`${slug}-${suffix}.pdf`);
  return doc;
};
