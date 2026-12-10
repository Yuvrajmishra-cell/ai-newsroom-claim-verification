import { FileText, SearchCheck, RotateCcw, CheckCheck, Ban } from 'lucide-react';

const ARTICLE_STATUS_MAP = {
  draft_submitted: {
    label: 'Draft Submitted',
    icon: FileText,
    classes:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  in_review: {
    label: 'In Review',
    icon: SearchCheck,
    classes:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  },
  revision_requested: {
    label: 'Revision Requested',
    icon: RotateCcw,
    classes:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  approved: {
    label: 'Approved',
    icon: CheckCheck,
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  rejected: {
    label: 'Rejected',
    icon: Ban,
    classes:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
};

export default function ArticleStatusBadge({ status }) {
  const item = ARTICLE_STATUS_MAP[status] || ARTICLE_STATUS_MAP.draft_submitted;
  const Icon = item.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${item.classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{item.label}</span>
    </span>
  );
}
