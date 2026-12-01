"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CircleAlert, CircleCheck, LocateFixed, MapPin, Pencil } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LocationPickerLoader } from "@/features/listings/location-picker-loader";
import { FieldError } from "@/features/listings/wizard/controls";
import { revealStep } from "@/features/listings/wizard/wizard-chrome";
import { cn } from "@/lib/utils";

/*
 * One question per screen for Specials (Shopping Offers, Places and Events), built on the
 * property listing wizard's chrome so every kind of listing is created the same way.
 */

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = () => window.location.hash;

/** Which screen is showing, how far people have got, and moving between screens. */
export function useWizardSteps<Id extends string>(ids: readonly Id[], initial: Id) {
  const hash = useSyncExternalStore(subscribeToHash, readHash, () => "");
  const [chosen, setChosen] = useState<Id | null>(null);
  const fromHash = ids.find((id) => `#${id}` === hash) ?? null;
  const step = fromHash ?? chosen ?? initial;
  const index = ids.indexOf(step);
  const [furthest, setFurthest] = useState(ids.indexOf(initial));
  const reachable = ids.slice(0, Math.max(furthest, index) + 1);
  const containerRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    revealStep(containerRef.current, headingRef.current);
  }, [step]);

  // The address keeps the screen, so a reload or a shared link lands on the same question
  // and editing the address moves between screens.
  function goTo(id: Id) {
    moved.current = true;
    window.history.replaceState(window.history.state, "", `#${id}`);
    setChosen(id);
    setFurthest((current) => Math.max(current, ids.indexOf(id)));
  }

  return {
    step,
    index,
    reachable,
    goTo,
    isFirst: index === 0,
    next: () => goTo(ids[index + 1] ?? step),
    back: () => goTo(ids[index - 1] ?? step),
    containerRef,
    headingRef,
  };
}

/**
 * The answers on a Special's screens and the rules for moving between them: a screen's
 * problems show only after someone tries to leave it, and moving on saves first.
 */
export function useSpecialWizard<Id extends string, Values extends object>(
  ids: readonly Id[],
  initial: Id,
  initialValues: () => Values,
  onMove?: () => void,
) {
  const { goTo: moveTo, next, ...steps } = useWizardSteps(ids, initial);
  const [values, setValues] = useState(initialValues);
  const [dirty, setDirty] = useState(false);
  const [attempted, setAttempted] = useState<Id | null>(null);

  function change(update: Partial<Values>) {
    setValues((current) => ({ ...current, ...update }));
    setDirty(true);
  }
  function goTo(id: Id) {
    setAttempted(null);
    onMove?.();
    moveTo(id);
  }
  /** Leave the screen only once it has no problems and anything changed has saved. */
  async function advance(problems: Record<string, string>, save: () => Promise<boolean>) {
    if (Object.keys(problems).length) { setAttempted(steps.step); return; }
    setAttempted(null);
    if (await save()) next();
  }

  return { ...steps, goTo, advance, values, change, dirty, setDirty, showProblems: attempted === steps.step };
}

/** A single written answer with its helper text, a character count and its error. */
export function TextAnswer({
  id,
  label,
  hint,
  value,
  onChange,
  maxLength,
  placeholder,
  multiline = false,
  size = "default",
  error,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder?: string;
  multiline?: boolean;
  size?: "default" | "lg";
  error?: string | null;
}) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null, `${id}-count`].filter(Boolean).join(" ");
  const shared = {
    id,
    name: id,
    value,
    maxLength,
    placeholder,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    autoComplete: "off",
  } as const;
  const nearLimit = value.length > maxLength * 0.85;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">{label}</label>
      {multiline ? (
        <Textarea {...shared} onChange={(event) => onChange(event.target.value)} className="mt-2 min-h-32 rounded-xl bg-background text-base shadow-none" />
      ) : (
        <Input
          {...shared}
          onChange={(event) => onChange(event.target.value)}
          className={cn("mt-2 rounded-xl bg-background shadow-none", size === "lg" ? "h-14 text-lg font-semibold lg:h-14 lg:text-lg" : "h-12 text-base lg:h-12 lg:text-base")}
        />
      )}
      <div className="mt-1.5 flex items-start justify-between gap-3 text-xs text-muted-foreground">
        {hint ? <p id={`${id}-hint`}>{hint}</p> : <span />}
        <p id={`${id}-count`} className={cn("shrink-0 tabular-nums", nearLimit && "font-semibold text-ink")} aria-live={nearLimit ? "polite" : "off"}>
          {value.length}/{maxLength}
        </p>
      </div>
      <FieldError name={id} message={error} />
    </div>
  );
}

const chipClass = (pressed: boolean) =>
  cn(
    "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50",
    pressed ? "border-ink bg-ink text-background" : "border-border bg-panel text-ink hover:border-ink/30 hover:bg-accent",
  );

/** Tap to add or remove a common line, so most people never type their conditions. */
export function QuickLines({ legend, lines, value, onChange }: { legend: string; lines: readonly string[]; value: string; onChange: (value: string) => void }) {
  const current = value.split("\n").map((line) => line.trim()).filter(Boolean);
  function toggle(line: string) {
    const next = current.includes(line) ? current.filter((item) => item !== line) : [...current, line];
    onChange(next.join("\n"));
  }
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {lines.map((line) => (
          <button key={line} type="button" aria-pressed={current.includes(line)} onClick={() => toggle(line)} className={chipClass(current.includes(line))}>
            {line}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/* ─── Dates, in South Africa time (UTC+02:00 all year) ─── */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Wall-clock arithmetic on "YYYY-MM-DDTHH:mm" strings that are already in SAST. */
function wallClock(value: string) {
  return Date.parse(`${value.slice(0, 16)}:00Z`);
}
function formatWallClock(ms: number) {
  return new Date(ms).toISOString().slice(0, 16);
}
export function sastNow() {
  return formatWallClock(Math.floor((Date.now() + 2 * 60 * MINUTE) / MINUTE) * MINUTE);
}
function atTime(value: string, time: string) {
  return `${value.slice(0, 10)}T${time}`;
}
function plusDays(value: string, days: number) {
  return formatWallClock(wallClock(value) + days * DAY);
}

export type ScheduleOption = { id: string; label: string; apply: (start: string) => string };

export const startOptions: readonly ScheduleOption[] = [
  { id: "now", label: "Now", apply: () => sastNow() },
  { id: "tomorrow", label: "Tomorrow", apply: () => atTime(plusDays(sastNow(), 1), "08:00") },
  {
    id: "saturday",
    label: "This Saturday",
    apply: () => {
      const now = sastNow();
      const weekday = new Date(wallClock(now)).getUTCDay();
      return atTime(plusDays(now, (6 - weekday + 7) % 7), "08:00");
    },
  },
];

export const offerLengths: readonly ScheduleOption[] = [
  { id: "day", label: "Today only", apply: (start) => atTime(start, "23:59") },
  { id: "week", label: "1 week", apply: (start) => atTime(plusDays(start, 6), "23:59") },
  { id: "fortnight", label: "2 weeks", apply: (start) => atTime(plusDays(start, 13), "23:59") },
  { id: "month", label: "1 month", apply: (start) => atTime(plusDays(start, 29), "23:59") },
];

export const eventLengths: readonly ScheduleOption[] = [
  { id: "2h", label: "2 hours", apply: (start) => formatWallClock(wallClock(start) + 120 * MINUTE) },
  { id: "4h", label: "4 hours", apply: (start) => formatWallClock(wallClock(start) + 240 * MINUTE) },
  { id: "day", label: "All day", apply: (start) => atTime(start, "23:59") },
  { id: "weekend", label: "3 days", apply: (start) => atTime(plusDays(start, 2), "23:59") },
];

export const placeLengths: readonly ScheduleOption[] = [
  { id: "month", label: "1 month", apply: (start) => atTime(plusDays(start, 29), "23:59") },
  { id: "quarter", label: "3 months", apply: (start) => atTime(plusDays(start, 90), "23:59") },
  { id: "half", label: "6 months", apply: (start) => atTime(plusDays(start, 181), "23:59") },
  { id: "year", label: "1 year", apply: (start) => atTime(plusDays(start, 364), "23:59") },
];

const sastFormat = new Intl.DateTimeFormat("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
/** "Mon 1 Dec, 09:41" for a SAST wall-clock value. */
export function describeSast(value: string) {
  const ms = wallClock(value);
  return Number.isFinite(ms) ? sastFormat.format(ms) : "";
}

/** The schedule problem to show on the dates screen, if any. */
export function scheduleIssue(startsAt: string, endsAt: string) {
  if (!startsAt) return { field: "startsAt", message: "Choose when it starts." } as const;
  if (!endsAt) return { field: "endsAt", message: "Choose when it ends." } as const;
  if (wallClock(endsAt) <= wallClock(startsAt)) return { field: "endsAt", message: "The end must be after the start." } as const;
  if (wallClock(endsAt) <= wallClock(sastNow())) return { field: "endsAt", message: "The end has already passed. Choose a later end." } as const;
  return null;
}

export function ScheduleAnswer({
  idPrefix,
  startsAt,
  endsAt,
  lengths,
  startLabel,
  endLabel,
  lengthLegend,
  onChange,
  error,
}: {
  idPrefix: string;
  startsAt: string;
  endsAt: string;
  lengths: readonly ScheduleOption[];
  startLabel: string;
  endLabel: string;
  lengthLegend: string;
  onChange: (value: { startsAt: string; endsAt: string }) => void;
  error?: { field: "startsAt" | "endsAt"; message: string } | null;
}) {
  const [startChoice, setStartChoice] = useState<string | null>(null);
  const [lengthChoice, setLengthChoice] = useState<string | null>(null);
  const summary = startsAt && endsAt && !scheduleIssue(startsAt, endsAt) ? `${describeSast(startsAt)} until ${describeSast(endsAt)}` : null;

  function pickStart(option: ScheduleOption) {
    const start = option.apply("");
    const length = lengths.find((item) => item.id === lengthChoice);
    setStartChoice(option.id);
    onChange({ startsAt: start, endsAt: length ? length.apply(start) : endsAt });
  }
  function pickLength(option: ScheduleOption) {
    const start = startsAt || sastNow();
    setLengthChoice(option.id);
    if (!startsAt) setStartChoice("now");
    onChange({ startsAt: start, endsAt: option.apply(start) });
  }

  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">{startLabel}</legend>
        <div className="flex flex-wrap items-center gap-2">
          {startOptions.map((option) => (
            <button key={option.id} type="button" aria-pressed={startChoice === option.id} onClick={() => pickStart(option)} className={chipClass(startChoice === option.id)}>
              {option.label}
            </button>
          ))}
        </div>
        <label htmlFor={`${idPrefix}-startsAt`} className="mt-4 block text-xs font-semibold text-muted-foreground">Or pick a date and time</label>
        <Input
          id={`${idPrefix}-startsAt`}
          type="datetime-local"
          step={60}
          value={startsAt.slice(0, 16)}
          onChange={(event) => { setStartChoice(null); onChange({ startsAt: event.target.value, endsAt }); }}
          aria-invalid={error?.field === "startsAt" ? true : undefined}
          aria-describedby={error?.field === "startsAt" ? `${idPrefix}-startsAt-error` : undefined}
          className="mt-1.5 h-11 w-full rounded-full bg-background px-4 shadow-none sm:w-auto lg:h-11"
        />
        <FieldError name={`${idPrefix}-startsAt`} message={error?.field === "startsAt" ? error.message : null} />
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">{lengthLegend}</legend>
        <div className="flex flex-wrap items-center gap-2">
          {lengths.map((option) => (
            <button key={option.id} type="button" aria-pressed={lengthChoice === option.id} onClick={() => pickLength(option)} className={chipClass(lengthChoice === option.id)}>
              {option.label}
            </button>
          ))}
        </div>
        <label htmlFor={`${idPrefix}-endsAt`} className="mt-4 block text-xs font-semibold text-muted-foreground">{endLabel}</label>
        <Input
          id={`${idPrefix}-endsAt`}
          type="datetime-local"
          step={60}
          value={endsAt.slice(0, 16)}
          onChange={(event) => { setLengthChoice(null); onChange({ startsAt, endsAt: event.target.value }); }}
          aria-invalid={error?.field === "endsAt" ? true : undefined}
          aria-describedby={error?.field === "endsAt" ? `${idPrefix}-endsAt-error` : undefined}
          className="mt-1.5 h-11 w-full rounded-full bg-background px-4 shadow-none sm:w-auto lg:h-11"
        />
        <FieldError name={`${idPrefix}-endsAt`} message={error?.field === "endsAt" ? error.message : null} />
      </fieldset>

      <p className="rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm text-ink" aria-live="polite">
        {summary ? <><span className="font-semibold">{summary}</span><span className="block text-xs text-muted-foreground">South Africa time (UTC+02:00)</span></> : <span className="text-muted-foreground">Times are South Africa time (UTC+02:00).</span>}
      </p>
    </div>
  );
}

/* ─── The exact public spot ─── */

export type Spot = { address: string; latitude: string; longitude: string };

export function spotIssue(spot: Spot) {
  if (!spot.address.trim()) return "Add the street address people should go to.";
  if (!spot.latitude.trim() || !spot.longitude.trim()) return "Drop the pin on the exact spot.";
  return null;
}

/**
 * The map pin picker where a map is configured. Without one: the address, the device's
 * location, and typed coordinates as a last resort.
 */
export function SpotAnswer({ idPrefix, mapApiKey, value, onChange, error }: { idPrefix: string; mapApiKey?: string; value: Spot; onChange: (value: Spot) => void; error?: string | null }) {
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");
  const pinned = Boolean(value.latitude && value.longitude);

  function useDeviceLocation() {
    if (!navigator.geolocation) { setLocateError("This device cannot share its location. Enter the coordinates instead."); return; }
    setLocating(true); setLocateError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onChange({ ...value, latitude: position.coords.latitude.toFixed(6), longitude: position.coords.longitude.toFixed(6) });
      },
      () => { setLocating(false); setLocateError("Location was not shared. Allow location for this site, or enter the coordinates instead."); },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  if (mapApiKey) {
    return (
      <div className="space-y-3">
        <LocationPickerLoader
          mapApiKey={mapApiKey}
          defaultAddress={value.address || undefined}
          defaultLat={value.latitude ? Number(value.latitude) : undefined}
          defaultLng={value.longitude ? Number(value.longitude) : undefined}
          invalid={Boolean(error)}
          onLocationChange={(location) => onChange(location
            ? { address: location.address, latitude: location.lat.toFixed(6), longitude: location.lng.toFixed(6) }
            : { ...value, latitude: "", longitude: "" })}
        />
        <FieldError name={`${idPrefix}-spot`} message={error} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TextAnswer id={`${idPrefix}-address`} label="Street address" hint="Shown publicly so people can find it." value={value.address} maxLength={500} placeholder="e.g. 12 Long Street, Cape Town" onChange={(address) => onChange({ ...value, address })} />
      <div className="rounded-2xl border border-border bg-panel p-4 shadow-[var(--shadow-control)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", pinned ? "bg-selection text-selection-foreground" : "bg-muted text-muted-foreground")}><MapPin className="size-5" /></span>
            <p className="min-w-0 text-sm">
              <span className="block font-semibold text-ink">{pinned ? "Pin placed" : "No pin yet"}</span>
              <span className="block text-xs text-muted-foreground">{pinned ? `${value.latitude}, ${value.longitude}` : "Standing at the spot? Use your location."}</span>
            </p>
          </div>
          <button type="button" onClick={useDeviceLocation} disabled={locating} className={chipClass(false)}>
            <LocateFixed className="mr-2 size-4" aria-hidden="true" />{locating ? "Finding you…" : "Use my location"}
          </button>
        </div>
        {locateError ? <p role="alert" className="mt-3 text-sm text-destructive">{locateError}</p> : null}
        <details className="mt-3 text-sm" open={Boolean(locateError) || undefined}>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-ink">Enter coordinates instead</summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {(["latitude", "longitude"] as const).map((key) => (
              <label key={key} className="grid gap-1.5 text-xs font-semibold text-muted-foreground">
                {key === "latitude" ? "Latitude" : "Longitude"}
                <Input type="number" step="any" inputMode="decimal" min={key === "latitude" ? -90 : -180} max={key === "latitude" ? 90 : 180} value={value[key]} onChange={(event) => onChange({ ...value, [key]: event.target.value })} className="h-11 rounded-xl bg-background shadow-none lg:h-11" />
              </label>
            ))}
          </div>
        </details>
      </div>
      <FieldError name={`${idPrefix}-spot`} message={error} />
    </div>
  );
}

/* ─── Review ─── */

export type SpecialReviewItem<Id extends string> = { step: Id; label: string; summary: string; issue?: string | null; note?: string | null };

/** Every answer as a card; each opens the screen that changes it. */
export function ReviewCards<Id extends string>({ items, onEdit, disabled }: { items: readonly SpecialReviewItem<Id>[]; onEdit: (step: Id) => void; disabled?: boolean }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li key={`${item.step}-${item.label}`}>
          <button
            type="button"
            disabled={disabled}
            aria-label={`${item.issue ? "Fix" : "Edit"} ${item.label}: ${item.summary}${item.issue ? `. ${item.issue}` : ""}`}
            onClick={() => onEdit(item.step)}
            className={cn(
              "group flex h-full w-full items-start gap-3 rounded-2xl border bg-panel p-4 text-left shadow-[var(--shadow-control)] transition-[border-color,box-shadow,transform] duration-[var(--motion-fast)] hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-60 motion-reduce:transform-none",
              item.issue ? "border-status-warning-border" : "border-border",
            )}
          >
            {item.issue
              ? <CircleAlert className="mt-0.5 size-5 shrink-0 text-status-warning-text" aria-hidden="true" />
              : <CircleCheck className={cn("mt-0.5 size-5 shrink-0", item.note ? "text-muted-foreground" : "text-ink")} aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{item.label}</span>
              <span className="mt-1 block whitespace-pre-wrap break-words text-sm font-medium text-ink">{item.summary}</span>
              {item.issue ? <span className="mt-1 block text-xs font-medium text-status-warning-text">{item.issue}</span> : null}
              {!item.issue && item.note ? <span className="mt-1 block text-xs text-muted-foreground">{item.note}</span> : null}
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-ink">
              <Pencil className="size-3.5" aria-hidden="true" />
              {item.issue ? "Fix" : "Edit"}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
