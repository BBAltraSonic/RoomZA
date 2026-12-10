# Piko UI kit — Pinpoint's mascot

Cut-out art and React components for Piko, built from the two character sheets in `source/`.

```
assets/            transparent PNG + WebP, trimmed
  pose/            23 full-body poses   (piko-wave, piko-magnifier, piko-laptop, …)
  face/            15 head-and-shoulder expressions (piko-happy, piko-sad, …)
  sticker/         5 reaction stickers (idea, love, party, cool, sleepy)
  avatar/          ready-made round avatar
  brand/           logo pin, wordmark, Piko script, lockup, badge, hoodie
  manifest.json    name → file, size
react/             drop into src/ (React 18/19, no other deps)
  piko.css         tokens (light + dark) and component styles
  assets.ts        art registry + MOODS (app moment → art)
  icons.tsx        24px icon set, PinMark, PinpointLogo
  Piko.tsx         components
demo/              Vite playground that shows everything (npm i && npm run dev)
tools/             the scripts that cut the sheets (re-run if the art changes)
```

## Use it in your app

1. Copy `assets/` to `public/piko/` and `react/` to `src/piko/`.
2. `import "./piko/piko.css"` once (and load the Nunito font, weights 600–900).
3. Use the components:

```tsx
import { Piko, PikoMessage, PikoState, PikoToast, PikoLoader, PikoLauncher, PikoCoachmark, PIKO_LINES } from "./piko/Piko";

<Piko mood="welcome" size={200} animate="bob" />          // pick by moment
<Piko pose="laptop" />                                     // or by exact art
<Piko mood="error" face />                                 // head-only version

<PikoMessage face="excited">{PIKO_LINES.hello}</PikoMessage>
<PikoMessage tone="brand" icon="pin">{PIKO_LINES.onIt}</PikoMessage>
<PikoMessage typing />

<PikoState mood="empty" title="Nothing saved yet" actions={<button className="pk-btn">Explore</button>}>
  Tap the heart on any place and Piko will keep it here.
</PikoState>

<PikoLoader label="Finding spots near you…" />
<PikoToast title="Something popped up!" onClose={close}>3 new deals near you</PikoToast>
<PikoCoachmark title="Pro tip">Long-press a pin to save it.</PikoCoachmark>
<PikoLauncher unread={2} onClick={openChat} />
```

Art served from somewhere other than `/piko`? Wrap the app in `<PikoProvider base="https://cdn…/piko">`.

### Moods

| mood | pose | face | | mood | pose | face |
|---|---|---|---|---|---|---|
| welcome | wave | happy | | empty | lie-chin | wonder |
| hello | present | excited | | noResults | back | worried |
| searching | magnifier | thinking | | error | arms-crossed | sad |
| loading | search | wonder | | offline | sit | worried |
| found | point | surprised | | warning | scheme | nervous |
| success | jump | laugh | | denied | arms-crossed | grumpy |
| celebrate | dance | giggle | | tip | peek | wink |
| thinking | ponder | thinking | | explore | map | excited |
| idea | curious | wink | | working | laptop | determined |
| done | thumbs-up | happy | | mobile | thumbs-up-phone | happy |

Change the table in `react/assets.ts` to re-cast Piko for any moment.

## Notes

- The sheets are 1536×1024, so each sprite is roughly 150–600 px tall. That's sharp up to about
  the sizes used in the demo; for large hero art (>400 px) ask your illustrator for high-res exports
  of those poses and drop them in with the same filenames.
- Chat bubbles, icons and the wordmark are rebuilt in CSS/SVG rather than cut from the sheet, so they
  stay crisp, theme with dark mode and are translatable.
- Animations respect `prefers-reduced-motion`.
