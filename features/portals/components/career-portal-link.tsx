import { ExternalLink } from 'lucide-react';

type CareerPortalLinkProps = {
  portalName: string;
  url: string;
  className?: string;
};

export function CareerPortalLink({
  portalName,
  url,
  className = '',
}: CareerPortalLinkProps) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open ${portalName} careers site`}
      className={`flex w-fit min-w-0 max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-muted-foreground shadow-sm ring-1 ring-card-border/50 transition-[color,box-shadow] hover:text-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${className}`}
    >
      <span className="min-w-0 truncate">{url}</span>
      <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}
