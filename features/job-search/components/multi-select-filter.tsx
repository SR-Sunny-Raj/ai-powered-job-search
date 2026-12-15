'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Label } from '@/components/ui/label';
import type { PreferenceOption } from '@/features/job-preferences/components/preference-option-group';

type MultiSelectFilterProps<T extends string> = {
  label: string;
  description: string;
  options: readonly PreferenceOption<T>[];
  values: T[];
  onChange: (values: T[]) => void;
  disabled?: boolean;
  maxSelections?: number;
};

export function MultiSelectFilter<T extends string>({
  label,
  description,
  options,
  values,
  onChange,
  disabled = false,
  maxSelections,
}: MultiSelectFilterProps<T>) {
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const selectedLabels = options
    .filter((option) => values.includes(option.value))
    .map((option) => option.label);

  function toggle(value: T) {
    if (values.includes(value)) {
      onChange(values.filter((selected) => selected !== value));
      return;
    }

    if (typeof maxSelections === 'number' && values.length >= maxSelections) {
      return;
    }

    onChange([...values, value]);
  }

  return (
    <div ref={containerRef} className="grid gap-2">
      <Label htmlFor={`${id}-trigger`}>{label}</Label>
      <p className="text-xs leading-5 text-muted-foreground">{description}</p>
      <div className="relative">
        <button
          id={`${id}-trigger`}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg border border-input bg-background px-3 py-2 text-left text-sm text-foreground outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="min-w-0 truncate text-muted-foreground">
            {selectedLabels.length === 0
              ? `Select ${label.toLocaleLowerCase()}`
              : selectedLabels.join(', ')}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label={label}
            aria-multiselectable="true"
            className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-border bg-white p-1.5 shadow-lg"
          >
            {options.map((option) => {
              const selected = values.includes(option.value);
              const atLimit =
                !selected &&
                typeof maxSelections === 'number' &&
                values.length >= maxSelections;

              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={atLimit}
                  onClick={() => toggle(option.value)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {option.label}
                  <span className={`flex size-4 items-center justify-center rounded border ${selected ? 'border-gold bg-gold text-white' : 'border-border'}`}>
                    {selected && <Check className="size-3" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {typeof maxSelections === 'number' && (
        <p className="text-xs text-muted-foreground">Select up to {maxSelections}.</p>
      )}
    </div>
  );
}
