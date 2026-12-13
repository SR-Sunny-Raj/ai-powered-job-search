'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';

export type PreferenceOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
};

type PreferenceOptionGroupProps<T extends string> = {
  label: string;
  description: string;
  options: readonly PreferenceOption<T>[];
  values: T[];
  onChange: (values: T[]) => void;
  disabled?: boolean;
  maxSelections?: number;
};

export function PreferenceOptionGroup<T extends string>({
  label,
  description,
  options,
  values,
  onChange,
  disabled = false,
  maxSelections,
}: PreferenceOptionGroupProps<T>) {
  const descriptionId = useId();

  function toggleValue(value: T) {
    if (values.includes(value)) {
      onChange(values.filter((selectedValue) => selectedValue !== value));
      return;
    }

    onChange([...values, value]);
  }

  return (
    <fieldset
      disabled={disabled}
      aria-describedby={descriptionId}
      className="grid gap-3"
    >
      <div>
        <legend className="text-sm font-semibold leading-none text-foreground">
          {label}
        </legend>

        <p
          id={descriptionId}
          className="mt-2 text-xs leading-5 text-muted-foreground"
        >
          {description}
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {options.map((option) => {
          const selected = values.includes(option.value);
          const optionDisabled =
            disabled ||
            (!selected &&
              typeof maxSelections === 'number' &&
              values.length >= maxSelections);

          return (
            <Button
              key={option.value}
              type="button"
              variant={selected ? 'primary' : 'outline'}
              aria-pressed={selected}
              onClick={() => toggleValue(option.value)}
              disabled={optionDisabled}
              className="h-auto min-h-10 w-full justify-start whitespace-normal px-3 py-2 text-left"
            >
              <span className="flex min-w-0 flex-col items-start gap-0.5">
                <span>{option.label}</span>

                {option.description && (
                  <span
                    className={`text-xs font-normal ${
                      selected ? 'text-white/70' : 'text-muted-foreground'
                    }`}
                  >
                    {option.description}
                  </span>
                )}
              </span>
            </Button>
          );
        })}
      </div>
    </fieldset>
  );
}
