export const VERIFICATION_STATUSES = [
  'Pending',
  'Verified',
  'Unsupported',
  'Contradicted',
  'Needs Further Review',
  'Not Applicable',
];

export const CLAIM_TYPES = ['verifiable_fact', 'opinion', 'quotation'];

export const ARTICLE_STATUSES = [
  'draft_submitted',
  'extracting',
  'in_review',
  'revision_requested',
  'approved',
  'rejected',
];

export const EDITORIAL_DECISIONS = ['approved', 'rejected', 'revision_requested'];

export const SOURCE_STANCES = ['supports', 'contradicts', 'context'];

export const SOURCE_CATEGORIES = [
  'official_government_record',
  'court_or_regulatory_filing',
  'peer_reviewed_research',
  'primary_transcript_or_dataset',
  'established_news_wire',
  'institutional_report',
  'corporate_or_org_press_release',
  'expert_interview',
  'social_media_or_blog',
  'unverified_aggregator',
];

export const ROLES = {
  REPORTER: 'reporter',
  EDITOR: 'editor',
  SENIOR_EDITOR: 'senior_editor',
  ADMINISTRATOR: 'administrator',
};

export const EDITOR_ROLES = [ROLES.EDITOR, ROLES.SENIOR_EDITOR, ROLES.ADMINISTRATOR];
export const ADMIN_ROLES = [ROLES.ADMINISTRATOR];
export const ALL_ROLES = [
  ROLES.REPORTER,
  ROLES.EDITOR,
  ROLES.SENIOR_EDITOR,
  ROLES.ADMINISTRATOR,
];

export const UPLOAD_LIMITS = {
  MAX_TXT_BYTES: 2 * 1024 * 1024, // 2 MB
  MIN_ARTICLE_CHARS: 50,
  MAX_ARTICLE_CHARS: 50000,
};
