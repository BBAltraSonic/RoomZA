// Registry of every Piko image in /assets. Copy the `assets` folder into your
// public dir (e.g. `public/piko/`) or set a different base with <PikoProvider base="...">.

export const POSES = [
  // classic hoodie
  "wave", "point", "ponder", "search", "thumbs-up-phone", "jump",
  "stand", "sit", "peek", "lie-down", "back",
  // branded "Pinpoint" hoodie
  "present", "arms-crossed", "thumbs-up", "tablet", "curious", "scheme", "dance",
  "sit-branded", "lie-chin", "map", "laptop", "magnifier",
] as const;

export const FACES = [
  "happy", "wink", "surprised", "thinking", "laugh", "sad", "determined",
  "excited", "wink-2", "gasp", "wonder", "giggle", "worried", "grumpy", "nervous",
] as const;

export const STICKERS = ["idea", "love", "party", "cool", "sleepy"] as const;

export const BRAND = ["logo-pin", "wordmark", "piko-script", "logo-lockup", "piko-badge", "hoodie"] as const;

export type PikoPose = (typeof POSES)[number];
export type PikoFace = (typeof FACES)[number];
export type PikoSticker = (typeof STICKERS)[number];
export type PikoBrand = (typeof BRAND)[number];
export type PikoArt = PikoPose | PikoFace | PikoSticker | "avatar-ring";

const CATEGORY: Record<string, string> = {
  ...Object.fromEntries(POSES.map((p) => [p, "pose"])),
  ...Object.fromEntries(FACES.map((p) => [p, "face"])),
  ...Object.fromEntries(STICKERS.map((p) => [p, "sticker"])),
  ...Object.fromEntries(BRAND.map((p) => [p, "brand"])),
  "avatar-ring": "avatar",
};

export function pikoSrc(name: PikoArt | PikoBrand, base = "/piko", ext: "webp" | "png" = "webp") {
  return `${base.replace(/\/$/, "")}/${CATEGORY[name]}/piko-${name}.${ext}`;
}

/** App moments → the art that fits them. Use with <Piko mood="..."/>. */
export const MOODS = {
  welcome:   { pose: "wave",         face: "happy" },
  hello:     { pose: "present",      face: "excited" },
  searching: { pose: "magnifier",    face: "thinking" },
  loading:   { pose: "search",       face: "wonder" },
  found:     { pose: "point",        face: "surprised" },
  success:   { pose: "jump",         face: "laugh" },
  celebrate: { pose: "dance",        face: "giggle" },
  thinking:  { pose: "ponder",       face: "thinking" },
  idea:      { pose: "curious",      face: "wink" },
  empty:     { pose: "lie-chin",     face: "wonder" },
  noResults: { pose: "back",         face: "worried" },
  error:     { pose: "arms-crossed", face: "sad" },
  offline:   { pose: "sit",          face: "worried" },
  warning:   { pose: "scheme",       face: "nervous" },
  denied:    { pose: "arms-crossed", face: "grumpy" },
  tip:       { pose: "peek",         face: "wink" },
  explore:   { pose: "map",          face: "excited" },
  working:   { pose: "laptop",       face: "determined" },
  mobile:    { pose: "thumbs-up-phone", face: "happy" },
  done:      { pose: "thumbs-up",    face: "happy" },
} as const satisfies Record<string, { pose: PikoPose; face: PikoFace }>;

export type PikoMood = keyof typeof MOODS;
