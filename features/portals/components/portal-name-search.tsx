'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export function PortalNameSearch({
  initialQuery,
  value,
  onValueChange,
}: {
  initialQuery: string;
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [internalQuery, setInternalQuery] = useState(initialQuery);
  const isControlled = typeof value === 'string' && Boolean(onValueChange);
  const query = isControlled ? value : internalQuery;

  if (!isControlled && initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery);
    setInternalQuery(initialQuery);
  }

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const normalizedQuery = query.trim();

      if ((params.get('q') ?? '') === normalizedQuery) {
        return;
      }

      if (normalizedQuery) {
        params.set('q', normalizedQuery);
      } else {
        params.delete('q');
      }

      const search = params.toString();
      const nextUrl = search ? `${pathname}?${search}` : pathname;

      if (isControlled) {
        window.history.replaceState(null, '', nextUrl);
        return;
      }

      router.replace(nextUrl, {
        scroll: false,
      });
    }, isControlled ? 150 : 250);

    return () => window.clearTimeout(timeoutId);
  }, [isControlled, pathname, query, router]);

  return (
    <div className="relative mb-6 w-full">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        value={query}
        onChange={(event) => {
          const nextValue = event.target.value;
          if (onValueChange) {
            onValueChange(nextValue);
          } else {
            setInternalQuery(nextValue);
          }
        }}
        placeholder="Search company names"
        aria-label="Search company names"
        className="h-10 w-full pl-9"
      />
    </div>
  );
}
