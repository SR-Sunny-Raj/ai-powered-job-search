import type { ComponentPropsWithRef } from 'react';

export function Input({
  className = '',
  ...props
}: ComponentPropsWithRef<'input'>) {
  return (
    <input
      className={`h-8 w-full min-w-0 rounded-lg border border-input/50 bg-transparent px-2.5 py-1 text-base outline-none transition-colors file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-input-focus focus-visible:ring-3 focus-visible:ring-input-focus/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm ${className}`}
      {...props}
    />
  );
}
