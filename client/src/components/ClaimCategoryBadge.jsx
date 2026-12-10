import { FileCheck2, MessageSquareText, Quote } from 'lucide-react';

const CATEGORY_MAP = {
  verifiable_fact: {
    label: 'Verifiable Fact',
    icon: FileCheck2,
    classes:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/70',
  },
  opinion: {
    label: 'Opinion',
    icon: MessageSquareText,
    classes:
      'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800/70',
  },
  quotation: {
    label: 'Quotation',
    icon: Quote,
    classes:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/70',
  },
};

export default function ClaimCategoryBadge({ category }) {
  const item = CATEGORY_MAP[category] || CATEGORY_MAP.verifiable_fact;
  const Icon = item.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${item.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{item.label}</span>
    </span>
  );
}
