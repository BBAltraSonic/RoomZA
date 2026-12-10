// Piko — Pinpoint's mascot. React components (no dependencies beyond React).
//
//   import "./piko/piko.css";
//   import { Piko, PikoAvatar, PikoMessage, PikoState, PikoToast, PikoLoader, PikoLauncher, PikoCoachmark } from "./piko/Piko";
//
// Images are loaded from `/piko/...` by default (copy the `assets` folder to `public/piko`).
// Change it once with <PikoProvider base="https://cdn.example.com/piko">.
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { MOODS, pikoSrc, type PikoArt, type PikoFace, type PikoMood, type PikoPose } from "./assets";
import { Icon, type IconName } from "./icons";

const BaseCtx = createContext("/piko");
export function PikoProvider({ base, children }: { base: string; children: ReactNode }) {
  return <BaseCtx.Provider value={base}>{children}</BaseCtx.Provider>;
}
export const usePikoSrc = () => {
  const base = useContext(BaseCtx);
  return (name: PikoArt, ext: "webp" | "png" = "webp") => pikoSrc(name, base, ext);
};

type Anim = "bob" | "pop" | "wiggle" | "peek" | "jump" | "none";

const ALT: Partial<Record<PikoMood, string>> = {
  welcome: "Piko waving hello", success: "Piko jumping for joy", error: "Piko looking sad",
  searching: "Piko searching with a magnifying glass", empty: "Piko resting, nothing here yet",
};

/* ------------------------------------------------------------------ Piko */
export interface PikoProps {
  /** Pick by app moment (recommended) … */
  mood?: PikoMood;
  /** … or by exact art. */
  pose?: PikoPose | PikoFace | PikoArt;
  /** Use the head-and-shoulders art for the mood instead of the full body. */
  face?: boolean;
  size?: number | string;
  animate?: Anim;
  flip?: boolean;
  alt?: string;
  className?: string;
  style?: CSSProperties;
}

export function Piko({ mood = "welcome", pose, face, size = 160, animate = "none", flip, alt, className = "", style }: PikoProps) {
  const src = usePikoSrc();
  const art = pose ?? (face ? MOODS[mood].face : MOODS[mood].pose);
  const decorative = alt === "";
  return (
    <span className={`pk-piko ${flip ? "pk-piko--flip" : ""} ${animate !== "none" ? `pk-anim-${animate}` : ""} ${className}`}
      style={{ width: size, height: size, ...style }}>
      <picture>
        <source srcSet={src(art, "webp")} type="image/webp" />
        <img src={src(art, "png")} alt={decorative ? "" : alt ?? ALT[mood] ?? "Piko the meerkat"} loading="lazy" draggable={false} />
      </picture>
    </span>
  );
}

/* ------------------------------------------------------------ PikoAvatar */
export function PikoAvatar({ face = "happy", size = 40, online, variant = "ring", className = "" }:
  { face?: PikoFace; size?: number; online?: boolean; variant?: "ring" | "plain" | "soft"; className?: string }) {
  const src = usePikoSrc();
  return (
    <span className="pk-avatar-wrap">
      <span className={`pk-avatar ${variant === "plain" ? "pk-avatar--plain" : ""} ${variant === "soft" ? "pk-avatar--soft pk-avatar--plain" : ""} ${className}`}
        style={{ width: size, height: size }}>
        <img src={src(face)} alt="Piko" draggable={false} />
      </span>
      {online && <span className="pk-avatar__status" style={{ position: "absolute" }} aria-label="online" />}
    </span>
  );
}

/* ----------------------------------------------------------- PikoMessage */
export function PikoMessage({ children, from = "piko", tone = "light", face = "happy", icon, typing, showAvatar = true }: {
  children?: ReactNode; from?: "piko" | "user"; tone?: "light" | "brand"; face?: PikoFace;
  icon?: IconName; typing?: boolean; showAvatar?: boolean;
}) {
  const isPiko = from === "piko";
  return (
    <div className={`pk-msg ${isPiko ? "" : "pk-msg--user"}`}>
      {isPiko && (showAvatar ? <PikoAvatar face={face} size={34} variant="plain" /> : <span style={{ width: 34 }} />)}
      <div className={`pk-bubble ${isPiko ? (tone === "brand" ? "pk-bubble--brand" : "pk-bubble--piko") : "pk-bubble--user"}`}
        aria-live={isPiko ? "polite" : undefined}>
        {typing ? <span className="pk-typing" aria-label="Piko is typing"><i /><i /><i /></span> : <>
          {children}
          {icon && <span className="pk-bubble__icon"><Icon name={icon} size={16} filled /></span>}
        </>}
      </div>
    </div>
  );
}

/** Ready-made lines from the character sheet, keyed for reuse. */
export const PIKO_LINES = {
  hello: "Hey there! 👋",
  onIt: "I've got a pinpoint on that!",
  better: "Let's find you something better.",
  found: "Wait, I found something! ✨",
  watching: "Don't worry, I've got my eyes open. 😉",
  popped: "Something interesting just popped up! 🚀",
} as const;

/* ------------------------------------------------------------- PikoState */
export function PikoState({ mood = "empty", title, children, actions, size = 180, animate = "bob" }: {
  mood?: PikoMood; title: ReactNode; children?: ReactNode; actions?: ReactNode; size?: number; animate?: Anim;
}) {
  return (
    <section className="pk-state">
      <Piko mood={mood} size={size} animate={animate} alt="" />
      <h3 className="pk-state__title">{title}</h3>
      {children && <p className="pk-state__body">{children}</p>}
      {actions && <div className="pk-state__actions">{actions}</div>}
    </section>
  );
}

/* ------------------------------------------------------------- PikoToast */
export function PikoToast({ title, children, face = "excited", onClose }: {
  title: ReactNode; children?: ReactNode; face?: PikoFace; onClose?: () => void;
}) {
  return (
    <div className="pk-toast" role="status">
      <PikoAvatar face={face} size={44} variant="soft" />
      <div>
        <div className="pk-toast__title">{title}</div>
        {children && <div className="pk-toast__body">{children}</div>}
      </div>
      {onClose && <button className="pk-toast__close" onClick={onClose} aria-label="Dismiss"><Icon name="close" size={18} /></button>}
    </div>
  );
}

/* ------------------------------------------------------------ PikoLoader */
export function PikoLoader({ label = "Piko is looking…", size = 110 }: { label?: ReactNode; size?: number }) {
  return (
    <div className="pk-loader" role="status" aria-live="polite">
      <Piko pose="magnifier" size={size} alt="" />
      <span className="pk-loader__shadow" style={{ width: size * 0.55 }} />
      <span>{label}</span>
    </div>
  );
}

/* ---------------------------------------------------------- PikoLauncher */
export function PikoLauncher({ label = "Ask Piko", unread = 0, compact, onClick, face = "happy" }: {
  label?: string; unread?: number; compact?: boolean; onClick?: () => void; face?: PikoFace;
}) {
  return (
    <button className={`pk-fab ${compact ? "pk-fab--compact" : ""}`} onClick={onClick} aria-label={label}>
      <PikoAvatar face={face} size={44} variant="soft" />
      {!compact && <span>{label}</span>}
      {unread > 0 && <span className="pk-fab__badge">{unread > 9 ? "9+" : unread}</span>}
    </button>
  );
}

/* --------------------------------------------------------- PikoCoachmark */
export function PikoCoachmark({ title, children, size = 120 }: { title: ReactNode; children?: ReactNode; size?: number }) {
  return (
    <div className="pk-coach">
      <div className="pk-coach__card"><b>{title}</b>{children}</div>
      <Piko pose="peek" size={size} animate="peek" alt="" />
    </div>
  );
}

/* ---------------------------------------------------------- PikoIconTile */
export function PikoIconTile({ name, solid, label }: { name: IconName; solid?: boolean; label?: string }) {
  return (
    <span className={`pk-icon-tile ${solid ? "pk-icon-tile--solid" : ""}`} title={label} aria-label={label} role={label ? "img" : undefined}>
      <Icon name={name} size={20} />
    </span>
  );
}

export { Icon, PinMark, PinpointLogo } from "./icons";
export { MOODS, POSES, FACES, STICKERS } from "./assets";
export type { PikoMood, PikoPose, PikoFace } from "./assets";
