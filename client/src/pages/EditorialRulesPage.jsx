import { ShieldAlert } from 'lucide-react';

const EDITORIAL_RULES = [
  'AI output is not evidence.',
  'Gemini must never independently mark claims as verified.',
  'Editor-provided source links must be stored.',
  'Unsupported claims must be flagged.',
  'Exact quotations must be preserved.',
  'Publication must require human approval.',
  'AI confidence must never authorize publication.',
];

export default function EditorialRulesPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        <h1 className="text-xl font-bold tracking-tight">Critical Editorial Guardrails</h1>
      </div>
      <ul className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900">
        {EDITORIAL_RULES.map((rule) => (
          <li key={rule} className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span>{rule}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
