'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type TagInputProps = {
  label: string;
  description: string;
  placeholder: string;
  values: string[];
  onChange: (values: string[]) => void;
  required?: boolean;
  disabled?: boolean;
  maxItems?: number;
  maxLength?: number;
};

export function TagInput({
  label,
  description,
  placeholder,
  values,
  onChange,
  required = false,
  disabled = false,
  maxItems = 20,
  maxLength = 80,
}: TagInputProps) {
  const fieldId = useId();
  const descriptionId = `${fieldId}-description`;
  const errorId = `${fieldId}-error`;

  const [inputValue, setInputValue] = useState('');
  const [error, setError] = useState('');

  function addValue() {
    const normalizedValue = inputValue.trim();

    if (!normalizedValue) {
      return;
    }

    if (normalizedValue.length > maxLength) {
      setError(`${label} values must be ${maxLength} characters or fewer.`);
      return;
    }

    if (values.length >= maxItems) {
      setError(`You can add at most ${maxItems} ${label.toLowerCase()}.`);
      return;
    }

    const alreadyExists = values.some(
      (value) => value.toLowerCase() === normalizedValue.toLowerCase(),
    );

    if (alreadyExists) {
      setError(`${normalizedValue} has already been added.`);
      return;
    }

    onChange([...values, normalizedValue]);
    setInputValue('');
    setError('');
  }

  function removeValue(valueToRemove: string) {
    onChange(values.filter((value) => value !== valueToRemove));
    setError('');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') {
      return;
    }

    event.preventDefault();
    addValue();
  }

  const describedBy = error ? `${descriptionId} ${errorId}` : descriptionId;

  return (
    <div className="grid self-start gap-2">
      <Label htmlFor={fieldId}>
        {label}

        {required && (
          <span className="ml-1 text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>

      <div className="flex items-center gap-2">
        <Input
          id={fieldId}
          className="placeholder:text-sm!"
          value={inputValue}
          onChange={(event) => {
            setInputValue(event.target.value);

            if (error) {
              setError('');
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={Boolean(error)}
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          onClick={addValue}
          disabled={disabled || !inputValue.trim() || values.length >= maxItems}
        >
          Add
        </Button>
      </div>

      <p id={descriptionId} className="text-xs leading-5 text-muted-foreground">
        {description} Press Enter or use Add. Maximum {maxItems}.
      </p>

      {values.length > 0 && (
        <ul
          aria-label={`Selected ${label.toLowerCase()}`}
          className="flex flex-wrap gap-2 pt-1"
        >
          {values.map((value) => (
            <li
              key={value.toLowerCase()}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground"
            >
              <span className="max-w-56 truncate">{value}</span>

              <button
                type="button"
                onClick={() => removeValue(value)}
                disabled={disabled}
                aria-label={`Remove ${value}`}
                className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-border/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}

          <li>
            <button
              type="button"
              onClick={() => {
                onChange([]);
                setError('');
              }}
              disabled={disabled}
              className="inline-flex cursor-pointer items-center rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
            >
              Clear filters
            </button>
          </li>
        </ul>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
