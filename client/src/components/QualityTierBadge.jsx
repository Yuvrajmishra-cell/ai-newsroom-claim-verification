const TIER_STYLES = {
  1: {
    label: 'Tier 1 · Primary',
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  2: {
    label: 'Tier 2 · Reputable',
    classes:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  },
  3: {
    label: 'Tier 3 · Contextual',
    classes:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  4: {
    label: 'Tier 4 · Unreliable',
    classes:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
};

export default function QualityTierBadge({ tier, score }) {
  const cfg = TIER_STYLES[tier] || TIER_STYLES[3];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${cfg.classes}`}
    >
      <span>{cfg.label}</span>
      {typeof score === 'number' && (
        <span className="font-mono-data opacity-80">({score}/100)</span>
      )}
    </span>
  );
}
