// Pinpoint icon set — rounded 24px stroke icons matching the mascot sheets.
// <Icon name="pin" size={20} />  — colour follows `currentColor`.
import type { ReactElement, SVGProps } from "react";

const P = {
  pin: <><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="10" r="2.6" /></>,
  home: <><path d="M3.5 10.5 12 3.5l8.5 7" /><path d="M5.5 9v10.5h4.5v-5.5h4v5.5h4.5V9" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
  jobs: <><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18" /></>,
  food: <><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10" /><path d="M17 21V3c-2.2 1.2-3.5 3.6-3.5 7v3H17" /></>,
  deals: <><path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1l8 8a1.5 1.5 0 0 1 0 2.1l-7 7a1.5 1.5 0 0 1-2.1 0l-8-8Z" /><circle cx="8.5" cy="8.5" r="1.6" /></>,
  places: <><path d="M4 21V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V21M14 10h4.5A1.5 1.5 0 0 1 20 11.5V21M2.5 21h19" /><path d="M7.5 8h3M7.5 12h3M7.5 16h3M17 14v.01M17 17.5v.01" /></>,
  stay: <><path d="M3 18V6M3 14h18v4M21 14v-2.5A3.5 3.5 0 0 0 17.5 8H11v6" /><circle cx="7" cy="11" r="2" /></>,
  car: <><path d="M5 16.5h14M4 16.5V12l2-5h12l2 5v4.5M3 12h18" /><circle cx="7.5" cy="16.5" r="2" /><circle cx="16.5" cy="16.5" r="2" /></>,
  gift: <><rect x="3.5" y="8" width="17" height="4.5" rx="1" /><path d="M5 12.5V20h14v-7.5M12 8v12M12 8c-1.5-3.5-5.5-4-5.5-1.5S10 8 12 8Zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 8 12 8Z" /></>,
  chat: <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17h0A1.5 1.5 0 0 1 4 15.5Z" /><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" /></>,
  bot: <><rect x="4" y="8" width="16" height="11" rx="4" /><path d="M12 8V4.5M9 13h.01M15 13h.01M2 12.5v2M22 12.5v2" /><circle cx="12" cy="4" r="1" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />,
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z" />,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></>,
  percent: <><circle cx="12" cy="12" r="9" /><path d="m8.5 15.5 7-7" /><circle cx="9" cy="9" r="1.1" /><circle cx="15" cy="15" r="1.1" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>,
  sparkle: <path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7ZM19 15.5c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3Z" />,
  rocket: <><path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2c.9-.9.9-2.1 0-3s-2.1-.9-3 0Z" /><path d="M9 15 6.5 12.5C8 8 11.5 4 20 4c0 8.5-4 12-8.5 13.5Z" /><circle cx="15" cy="9" r="1.6" /></>,
  thumbsUp: <><path d="M7 10v10H4.5A1.5 1.5 0 0 1 3 18.5v-7A1.5 1.5 0 0 1 4.5 10Z" /><path d="M7 10l4-7a2.5 2.5 0 0 1 2.5 2.8L13 9.5h5.6a2 2 0 0 1 2 2.4l-1.4 6.5a2 2 0 0 1-2 1.6H7" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof P;
export const ICON_NAMES = Object.keys(P) as IconName[];

const FILLED = new Set<IconName>(["heart", "star", "sparkle"]);

export function Icon({ name, size = 20, filled, strokeWidth = 2, ...rest }:
  { name: IconName; size?: number; filled?: boolean } & SVGProps<SVGSVGElement>) {
  const fill = filled ?? false;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill && FILLED.has(name) ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={rest["aria-label"] ? undefined : true} {...rest}>
      {P[name]}
    </svg>
  );
}

/** Solid brand pin — the Pinpoint mark. */
export function PinMark({ size = 32, color = "var(--pk-green-700)", dot = "#fff" }: { size?: number; color?: string; dot?: string }) {
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 40 50" aria-hidden>
      <path d="M20 49C20 49 37 31.5 37 18.5A17 17 0 1 0 3 18.5C3 31.5 20 49 20 49Z" fill={color} />
      <circle cx="20" cy="18" r="7" fill={dot} />
    </svg>
  );
}

/** Pinpoint wordmark lockup (pin + text). Uses the app font — pair with Nunito/Poppins 800. */
export function PinpointLogo({ size = 28, color = "var(--pk-green-700)", withPiko = false }:
  { size?: number; color?: string; withPiko?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: size * 0.3, color, fontFamily: "var(--pk-font)",
      fontWeight: 800, fontSize: size, letterSpacing: "-0.02em", lineHeight: 1 }}>
      <PinMark size={size * 0.95} color={color} />
      Pinpoint
      {withPiko && <>
        <span style={{ width: 2, height: size * 1.1, background: "currentColor", opacity: .5, borderRadius: 1 }} />
        <span style={{ fontStyle: "italic", fontWeight: 900 }}>Piko</span>
      </>}
    </span>
  );
}
