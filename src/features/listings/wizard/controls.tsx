"use client";

import { useId, useState } from "react";
import { Check, CircleAlert, Minus, Plus, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type ChoiceOption<Value extends string> = {
  value: Value;
  label: string;
  description?: string;
  icon?: LucideIcon;
};

/** A field's first error, linked to its control through `${name}-error`. */
export function FieldError({ name, message }: { name: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={`${name}-error`} className="mt-2 flex items-start gap-1.5 text-sm font-medium text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

function FieldLegend({ children, hint, hidden = false }: { children: React.ReactNode; hint?: React.ReactNode; hidden?: boolean }) {
  if (hidden) return <legend className="sr-only">{children}</legend>;
  return (
    <legend className="mb-3 w-full">
      <span className="block text-sm font-semibold text-ink">{children}</span>
      {hint ? <span className="mt-0.5 block text-sm text-muted-foreground">{hint}</span> : null}
    </legend>
  );
}

const gridColumns = {
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
} as const;

/**
 * Single choice shown as cards. Native radios underneath, so arrow keys, form submission
 * and screen readers behave as they would for any radio group.
 */
export function ChoiceCards<Value extends string>({
  name,
  legend,
  hint,
  hideLegend = false,
  options,
  value,
  defaultValue,
  onValueChange,
  columns = 4,
  layout = "tile",
  error,
}: {
  name: string;
  legend: string;
  hint?: React.ReactNode;
  hideLegend?: boolean;
  options: readonly ChoiceOption<Value>[];
  value?: Value | null;
  defaultValue?: Value | null;
  onValueChange?: (value: Value) => void;
  columns?: keyof typeof gridColumns;
  layout?: "tile" | "row";
  error?: string | null;
}) {
  const baseId = useId();
  const controlled = value !== undefined;

  return (
    <fieldset aria-invalid={error ? true : undefined} aria-describedby={error ? `${name}-error` : undefined}>
      <FieldLegend hint={hint} hidden={hideLegend}>{legend}</FieldLegend>
      <div className={cn("grid gap-3", layout === "row" ? "grid-cols-1 sm:grid-cols-2" : gridColumns[columns])}>
        {options.map((option) => {
          const Icon = option.icon;
          const descriptionId = option.description ? `${baseId}-${option.value}-description` : undefined;
          return (
            <label
              key={option.value}
              className={cn(
                "group relative flex cursor-pointer rounded-2xl border bg-panel shadow-[var(--shadow-control)]",
                "transition-[border-color,box-shadow,transform] duration-[var(--motion-fast)] ease-[var(--ease-out-expo)]",
                "hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-[var(--shadow-card)] active:translate-y-0 motion-reduce:transform-none",
                "has-[:checked]:border-ink has-[:checked]:ring-1 has-[:checked]:ring-ink",
                "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40",
                error ? "border-destructive/60" : "border-border",
                layout === "tile"
                  ? "min-h-28 flex-col items-center justify-center gap-2.5 px-3 py-4 text-center"
                  : "min-h-16 items-center gap-3.5 px-4 py-3.5 text-left",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                className="sr-only"
                aria-label={option.label}
                aria-describedby={descriptionId}
                {...(controlled
                  ? { checked: value === option.value, onChange: () => onValueChange?.(option.value) }
                  : { defaultChecked: defaultValue === option.value, onChange: () => onValueChange?.(option.value) })}
              />
              <span
                aria-hidden="true"
                className="absolute right-2.5 top-2.5 flex size-5 scale-75 items-center justify-center rounded-full bg-selection text-selection-foreground opacity-0 transition-[opacity,transform] duration-[var(--motion-fast)] group-has-[:checked]:scale-100 group-has-[:checked]:opacity-100 motion-reduce:transition-none"
              >
                <Check className="size-3" strokeWidth={3} />
              </span>
              {Icon ? (
                <span
                  aria-hidden="true"
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground transition-colors duration-[var(--motion-fast)] group-hover:text-ink group-has-[:checked]:bg-selection group-has-[:checked]:text-selection-foreground"
                >
                  <Icon className="size-5" strokeWidth={1.75} />
                </span>
              ) : null}
              <span className={cn("min-w-0", layout === "row" && "pr-6")}>
                <span className="block text-sm font-semibold text-ink">{option.label}</span>
                {option.description ? (
                  <span id={descriptionId} className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {option.description}
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError name={name} message={error} />
    </fieldset>
  );
}

/** Two to four short answers in one pill, such as Included / Not included / Not sure. */
export function SegmentedChoice({
  name,
  legend,
  options,
  defaultValue,
}: {
  name: string;
  legend: string;
  options: readonly { value: string; label: string }[];
  defaultValue: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-semibold text-muted-foreground">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col rounded-full border border-border bg-muted/50 p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-full px-2.5 text-center text-xs font-semibold text-muted-foreground transition-[background-color,color,box-shadow] duration-[var(--motion-fast)] sm:text-sm",
              "hover:text-ink has-[:checked]:bg-panel has-[:checked]:text-ink has-[:checked]:shadow-[var(--shadow-control)]",
              "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40",
            )}
          >
            <input type="radio" name={name} value={option.value} defaultChecked={defaultValue === option.value} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function formatStepperValue(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** A count with − and + buttons. People can still type the number. */
export function NumberStepper({
  id,
  name,
  label,
  hint,
  defaultValue,
  value: controlledValue,
  onValueChange,
  min = 0,
  max = 99,
  step = 1,
  start = 1,
  error,
}: {
  id: string;
  name: string;
  label: string;
  hint?: string;
  defaultValue?: number | null;
  value?: string;
  onValueChange?: (value: string) => void;
  min?: number;
  max?: number;
  step?: number;
  /** What + sets when the field is still empty. */
  start?: number;
  error?: string | null;
}) {
  const [ownValue, setOwnValue] = useState(defaultValue === null || defaultValue === undefined ? "" : String(defaultValue));
  const value = controlledValue ?? ownValue;
  const setValue = (next: string) => {
    if (controlledValue === undefined) setOwnValue(next);
    onValueChange?.(next);
  };
  const numeric = value === "" ? null : Number(value);
  const valid = numeric !== null && Number.isFinite(numeric);

  function nudge(direction: 1 | -1) {
    const next = !valid ? (direction === 1 ? Math.max(min, start) : min) : Math.min(max, Math.max(min, numeric + direction * step));
    setValue(formatStepperValue(next));
  }

  const buttonClass =
    "flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-panel text-ink shadow-[var(--shadow-control)] transition-[background-color,border-color,transform] duration-[var(--motion-fast)] hover:border-ink/30 hover:bg-accent active:scale-95 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:active:scale-100";

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 rounded-2xl border bg-panel px-4 py-3 shadow-[var(--shadow-control)]",
        error ? "border-destructive/60" : "border-border",
      )}
    >
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-semibold text-ink">{label}</label>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
        <FieldError name={name} message={error} />
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button type="button" className={buttonClass} onClick={() => nudge(-1)} disabled={valid && numeric <= min} aria-label={`Fewer ${label.toLowerCase()}`}>
          <Minus className="size-4" aria-hidden="true" />
        </button>
        <input
          id={id}
          name={name}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          placeholder="–"
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-error` : undefined}
          className="h-11 w-14 rounded-lg border border-transparent bg-transparent text-center text-lg font-semibold tabular-nums text-ink outline-none [appearance:textfield] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button type="button" className={buttonClass} onClick={() => nudge(1)} disabled={valid && numeric >= max} aria-label={`More ${label.toLowerCase()}`}>
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** A rand amount with its label and helper text. */
export function MoneyField({
  id,
  name,
  label,
  hint,
  placeholder,
  defaultValue,
  value,
  onValueChange,
  min = 0,
  size = "default",
  error,
}: {
  id: string;
  name: string;
  label: string;
  hint?: string;
  placeholder: string;
  defaultValue?: number | null;
  value?: string;
  onValueChange?: (value: string) => void;
  min?: number;
  size?: "default" | "lg";
  error?: string | null;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [error ? `${name}-error` : null, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">{label}</label>
      <div className="relative mt-2">
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground",
            size === "lg" ? "text-xl" : "text-sm",
          )}
        >
          R
        </span>
        <input
          id={id}
          name={name}
          type="number"
          inputMode="numeric"
          min={min}
          placeholder={placeholder}
          {...(value !== undefined
            ? { value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => onValueChange?.(event.target.value) }
            : { defaultValue: defaultValue ?? "", onChange: (event: React.ChangeEvent<HTMLInputElement>) => onValueChange?.(event.target.value) })}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "w-full min-w-0 rounded-xl border bg-background text-ink shadow-none outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
            "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
            size === "lg" ? "h-16 pl-10 pr-4 text-2xl font-semibold tabular-nums" : "h-11 pl-9 pr-3 text-base",
            error ? "border-destructive/60" : "border-input",
          )}
        />
      </div>
      {hint ? <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted-foreground">{hint}</p> : null}
      <FieldError name={name} message={error} />
    </div>
  );
}
