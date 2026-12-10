import { useState } from "react";
import {
  Piko, PikoAvatar, PikoMessage, PikoState, PikoToast, PikoLoader, PikoLauncher, PikoCoachmark,
  PikoIconTile, PinpointLogo, PinMark, Icon, PIKO_LINES, MOODS, POSES, FACES, STICKERS,
} from "../../react/Piko";
import { ICON_NAMES } from "../../react/icons";
import type { PikoMood } from "../../react/assets";

const NAV = [["home", "Home"], ["search", "Search"], ["jobs", "Jobs"], ["food", "Food"], ["deals", "Deals"],
  ["places", "Places"], ["stay", "Stays"], ["car", "Rides"], ["gift", "Gifts"]] as const;

export default function App() {
  const [mood, setMood] = useState<PikoMood>("welcome");
  const [toast, setToast] = useState(true);
  return (
    <div className="page">
      <header className="top">
        <PinpointLogo size={26} withPiko />
        <button className="theme" onClick={() => {
          const r = document.documentElement; r.dataset.theme = r.dataset.theme === "dark" ? "light" : "dark";
        }}>Toggle theme</button>
      </header>

      <section className="hero">
        <div>
          <h1>Meet Piko.</h1>
          <p>Pinpoint's sidekick — {POSES.length} poses, {FACES.length} faces, {STICKERS.length} stickers, and the UI pieces that put him to work.</p>
          <div className="row"><button className="pk-btn">Get started <Icon name="arrowRight" size={18} /></button>
            <button className="pk-btn pk-btn--ghost">See the kit</button></div>
        </div>
        <Piko mood="hello" size={260} animate="bob" />
      </section>

      <h2>Moods <small>&lt;Piko mood="…" /&gt;</small></h2>
      <div className="chips">
        {(Object.keys(MOODS) as PikoMood[]).map((m) => (
          <button key={m} className={`chip ${m === mood ? "on" : ""}`} onClick={() => setMood(m)}>{m}</button>))}
      </div>
      <div className="mood-preview card">
        <Piko key={mood} mood={mood} size={200} animate="pop" />
        <Piko key={mood + "f"} mood={mood} face size={140} animate="pop" />
        <code>{`<Piko mood="${mood}" />  →  pose "${MOODS[mood].pose}", face "${MOODS[mood].face}"`}</code>
      </div>

      <h2>Chat <small>&lt;PikoMessage /&gt;</small></h2>
      <div className="card chat">
        <PikoMessage face="excited">{PIKO_LINES.hello}</PikoMessage>
        <PikoMessage from="user">Find me a cheap sushi spot near Rosebank</PikoMessage>
        <PikoMessage tone="brand" face="determined" icon="pin">{PIKO_LINES.onIt}</PikoMessage>
        <PikoMessage face="surprised" icon="sparkle">Wait, I found something!</PikoMessage>
        <PikoMessage face="wink" showAvatar={false}>{PIKO_LINES.watching}</PikoMessage>
        <PikoMessage typing face="thinking" />
      </div>

      <h2>States <small>&lt;PikoState /&gt;</small></h2>
      <div className="grid3">
        <div className="card"><PikoState mood="empty" title="Nothing saved yet" actions={<button className="pk-btn">Explore</button>}>
          Tap the heart on any place and Piko will keep it here.</PikoState></div>
        <div className="card"><PikoState mood="error" title="That didn't work" animate="wiggle"
          actions={<button className="pk-btn pk-btn--ghost">Try again</button>}>We couldn't reach Pinpoint. Check your connection.</PikoState></div>
        <div className="card"><PikoState mood="success" title="You're all set!" animate="jump">Your booking is confirmed.</PikoState></div>
      </div>

      <h2>Feedback</h2>
      <div className="grid3">
        <div className="card center"><PikoLoader /></div>
        <div className="card center">
          {toast ? <PikoToast title="Something popped up!" onClose={() => setToast(false)}>3 new deals near you</PikoToast>
            : <button className="pk-btn" onClick={() => setToast(true)}>Show toast</button>}
        </div>
        <div className="card center"><PikoCoachmark title="Pro tip">Long-press a pin to save it for later.</PikoCoachmark></div>
      </div>

      <h2>Avatars <small>&lt;PikoAvatar /&gt;</small></h2>
      <div className="card row wrap">
        {FACES.map((f, i) => <PikoAvatar key={f} face={f} size={i % 3 === 0 ? 56 : 44} online={i === 0}
          variant={i % 3 === 1 ? "soft" : i % 3 === 2 ? "plain" : "ring"} />)}
      </div>

      <h2>Navigation & icons</h2>
      <nav className="card row wrap">
        {NAV.map(([n, l]) => <span key={n} className="nav-item"><PikoIconTile name={n} solid={n === "home"} label={l} /><small>{l}</small></span>)}
      </nav>
      <div className="card row wrap icons">{ICON_NAMES.map((n) => <span key={n} title={n}><Icon name={n} size={24} /></span>)}
        <PinMark size={28} /></div>

      <h2>All art</h2>
      <div className="gallery">
        {[...POSES, ...FACES, ...STICKERS].map((p) => (
          <figure key={p}><Piko pose={p} size={120} alt={p} /><figcaption>{p}</figcaption></figure>))}
      </div>

      <PikoLauncher unread={2} />
    </div>
  );
}
