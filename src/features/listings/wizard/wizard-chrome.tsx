"use client";

import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

import { listingPhases, listingSteps } from "./steps";

/** Phases shown in the stepper and the screens inside each. Property listings use their own. */
export type WizardJourney = {
  label: string;
  phases: readonly { id: string; label: string }[];
  steps: readonly { id: string; phase: string; label: string }[];
};

export const listingJourney: WizardJourney = { label: "Listing progress", phases: listingPhases, steps: listingSteps };

function journeyStep(journey: WizardJourney, id: string) {
  return journey.steps.find((step) => step.id === id) ?? journey.steps[0]!;
}

/** Where the current screen sits within its phase, for "Basics · Step 2 of 4". */
export function phasePosition(current: string, journey: WizardJourney = listingJourney) {
  const step = journeyStep(journey, current);
  const phaseSteps = journey.steps.filter((candidate) => candidate.phase === step.phase);
  const phase = journey.phases.find((candidate) => candidate.id === step.phase) ?? journey.phases[0]!;
  return { phase, number: phaseSteps.findIndex((candidate) => candidate.id === current) + 1, total: phaseSteps.length };
}

/**
 * The four phases of the listing journey as a stepper. Finished phases are ticked, the line
 * into the next phase fills as screens in the current phase are completed.
 */
export function WizardProgress<Id extends string>({
  current,
  reachable,
  onSelectStep,
  journey = listingJourney,
}: {
  current: Id;
  /** Screens people may jump to. Phases without one are not buttons. */
  reachable: readonly Id[];
  onSelectStep?: (id: Id) => void;
  journey?: WizardJourney;
}) {
  const currentPhase = journeyStep(journey, current).phase;
  const phaseOrder = journey.phases.map((phase) => phase.id);

  function phaseState(id: string) {
    const delta = phaseOrder.indexOf(id) - phaseOrder.indexOf(currentPhase);
    return delta < 0 ? "complete" : delta === 0 ? "current" : "upcoming";
  }

  function phaseFill(id: string) {
    const state = phaseState(id);
    if (state !== "current") return state === "complete" ? 1 : 0;
    const steps = journey.steps.filter((step) => step.phase === id);
    return steps.findIndex((step) => step.id === current) / steps.length;
  }

  /** The screen a phase opens on: the current one, else the furthest reachable one inside it. */
  function phaseTarget(id: string): Id | null {
    if (phaseState(id) === "current") return null;
    const inPhase = journey.steps.filter((step) => step.phase === id && (reachable as readonly string[]).includes(step.id));
    const target = phaseState(id) === "complete" ? inPhase[0] : inPhase[inPhase.length - 1];
    return (target?.id as Id | undefined) ?? null;
  }

  return (
    <nav aria-label={journey.label}>
      <ol className="flex items-start">
        {journey.phases.map((phase, index) => {
          const state = phaseState(phase.id);
          const target = onSelectStep ? phaseTarget(phase.id) : null;
          const isLast = index === journey.phases.length - 1;
          const marker = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-[1] flex size-7 items-center justify-center rounded-full border-2 transition-[background-color,border-color,box-shadow] duration-[var(--motion-standard)]",
                  state === "complete" && "border-ink bg-ink text-background",
                  state === "current" && "border-ink bg-panel ring-4 ring-ink/10",
                  state === "upcoming" && "border-border bg-panel",
                )}
              >
                {state === "complete" ? <Check className="size-3.5" strokeWidth={3} /> : null}
                {state === "current" ? <span className="size-2.5 rounded-full bg-ink" /> : null}
                {state === "upcoming" ? <span className="size-1.5 rounded-full bg-border" /> : null}
              </span>
              <span
                className={cn(
                  "mt-2 text-xs font-semibold sm:text-sm",
                  state === "upcoming" ? "text-muted-foreground" : "text-ink",
                )}
              >
                {phase.label}
                <span className="sr-only">
                  {state === "complete" ? ", complete" : state === "current" ? ", current" : ", not started"}
                </span>
              </span>
            </>
          );

          return (
            <li key={phase.id} className="relative flex flex-1 flex-col items-center" aria-current={state === "current" ? "step" : undefined}>
              {!isLast ? (
                <span aria-hidden="true" className="absolute left-1/2 top-3.5 h-0.5 w-full -translate-y-1/2 overflow-hidden rounded-full bg-border">
                  <span
                    className="block h-full origin-left bg-ink transition-transform duration-[var(--motion-slow)] ease-[var(--ease-out-expo)] motion-reduce:transition-none"
                    style={{ transform: `scaleX(${phaseFill(phase.id)})` }}
                  />
                </span>
              ) : null}
              {target ? (
                <button
                  type="button"
                  onClick={() => onSelectStep?.(target)}
                  className="flex min-h-11 flex-col items-center rounded-xl px-2 outline-none transition-opacity hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {marker}
                </button>
              ) : (
                <span className="flex min-h-11 flex-col items-center px-2">{marker}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** One question per screen. Hidden screens stay mounted so their answers are submitted. */
export function StepScreen({
  id,
  active,
  title,
  description,
  children,
  width = "narrow",
  headingRef,
  eyebrow,
  journey = listingJourney,
}: {
  id: string;
  active: boolean;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  width?: "narrow" | "wide";
  headingRef?: React.Ref<HTMLHeadingElement>;
  /** Replaces "Basics · Step 2 of 4" where a position would mislead. */
  eyebrow?: string;
  journey?: WizardJourney;
}) {
  const position = phasePosition(id, journey);
  const headingId = `step-${id}-title`;
  return (
    <section
      id={`step-${id}`}
      hidden={!active}
      aria-labelledby={headingId}
      className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-[var(--motion-standard)]"
    >
      <header className="mx-auto max-w-xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-ink">
          {eyebrow ?? `${position.phase.label} · Step ${position.number} of ${position.total}`}
        </p>
        <h2 id={headingId} ref={active ? headingRef : undefined} tabIndex={-1} className="mt-2 text-2xl font-bold tracking-tight text-ink outline-none sm:text-[1.75rem]">
          {title}
        </h2>
        {description ? <p className="mt-2 text-sm leading-6 text-muted-foreground sm:text-base">{description}</p> : null}
      </header>
      <div className={cn("mx-auto mt-8", width === "narrow" ? "max-w-2xl" : "max-w-3xl")}>{children}</div>
    </section>
  );
}

/** Back on the left, the next action on the right, the save state between them. */
export function WizardFooter({ back, status, actions }: { back: React.ReactNode; status?: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 border-t border-border bg-panel/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-7 sm:py-4">
      {status ? <div className="mb-2 text-center text-xs text-muted-foreground sm:hidden">{status}</div> : null}
      <div className="flex items-center justify-between gap-3">
        <div className="flex shrink-0 items-center">{back}</div>
        {status ? <div className="hidden min-w-0 flex-1 justify-center text-center text-xs text-muted-foreground sm:flex">{status}</div> : null}
        <div className="flex min-w-0 items-center justify-end gap-2">{actions}</div>
      </div>
    </div>
  );
}

/** Scroll the form's top into view and move focus to the new screen's heading. */
export function revealStep(container: HTMLElement | null, heading: HTMLElement | null) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (container && container.getBoundingClientRect().top < 0) {
    container.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }
  heading?.focus({ preventScroll: true });
}
