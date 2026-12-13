export type PortalBadgeTone =
  | 'neutral'
  | 'positive'
  | 'violet'
  | 'sky'
  | 'mustard'
  | 'attention'
  | 'warning'
  | 'danger';

export function getPortalCategoryTone(category: string): PortalBadgeTone {
  if (category === 'top product') {
    return 'violet';
  }

  if (category === 'mid tier product') {
    return 'sky';
  }

  if (category === 'service based') {
    return 'mustard';
  }

  return 'neutral';
}

export function getPortalStatusTone(status: string): PortalBadgeTone {
  if (status === 'supported') {
    return 'positive';
  }

  if (status === 'partial') {
    return 'sky';
  }

  if (status === 'needs review') {
    return 'attention';
  }

  if (status === 'temporarily unavailable') {
    return 'warning';
  }

  if (status === 'unsupported') {
    return 'danger';
  }

  return 'neutral';
}

export function PortalBadge({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: PortalBadgeTone;
}) {
  const toneClasses: Record<PortalBadgeTone, string> = {
    neutral: 'bg-muted text-muted-foreground',
    positive: 'bg-emerald-50 text-emerald-700',
    violet: 'bg-violet-50 text-violet-600',
    sky: 'bg-sky-50 text-sky-600',
    mustard: 'bg-gold/15 text-mustard',
    attention: 'bg-primary/10 text-primary',
    warning: 'bg-amber-50 text-amber-700',
    danger: 'bg-red-50 text-red-700',
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}
