"""Cut named sprites out of the cleaned sheets into trimmed transparent PNG + WebP."""
import json, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

# name: (sheet, x0, y0, x1, y1, category)
SPRITES = {
  # --- sheet 1: full body ---
  "wave":            (1,  15,   5,  310, 405, "pose"),
  "point":           (1, 335,   5,  578, 405, "pose"),
  "ponder":          (1, 585,   5,  805, 405, "pose"),
  "search":          (1, 820,   5, 1032, 405, "pose"),
  "thumbs-up-phone": (1,1040,   5, 1285, 405, "pose"),
  "jump":            (1,1285,   5, 1532, 405, "pose"),
  "stand":           (1,  30, 640,  195, 905, "pose"),
  "sit":             (1, 195, 640,  368, 905, "pose"),
  "peek":            (1, 396, 640,  505, 905, "pose"),
  "lie-down":        (1, 465, 640,  730, 905, "pose"),
  "back":            (1, 735, 640,  870, 905, "pose"),
  # --- sheet 1: heads ---
  "happy":           (1,  15, 410,  242, 638, "face"),
  "wink":            (1, 242, 410,  466, 638, "face"),
  "surprised":       (1, 466, 410,  690, 638, "face"),
  "thinking":        (1, 690, 410,  900, 638, "face"),
  "laugh":           (1, 900, 410, 1105, 638, "face"),
  "sad":             (1,1105, 410, 1318, 638, "face"),
  "determined":      (1,1318, 410, 1525, 638, "face"),
  "avatar-ring":     (1, 893, 638, 1058, 795, "avatar"),
  # --- sheet 2: full body (branded hoodie) ---
  "present":         (2,   5,   5,  352, 602, "pose"),
  "arms-crossed":    (2, 366,  18,  537, 392, "pose"),
  "thumbs-up":       (2, 540,  18,  718, 396, "pose"),
  "tablet":          (2, 720,  18,  918, 396, "pose"),
  "curious":         (2, 918,  18, 1106, 396, "pose"),
  "scheme":          (2,1106,  40, 1288, 398, "pose"),
  "dance":           (2,1290,  30, 1534, 402, "pose"),
  "sit-branded":     (2,  10, 602,  232, 862, "pose"),
  "lie-chin":        (2, 225, 650,  495, 868, "pose"),
  "map":             (2, 500, 600,  688, 885, "pose"),
  "laptop":          (2, 655, 660,  942, 892, "pose"),
  "magnifier":       (2, 900, 600, 1068, 892, "pose"),
  # --- sheet 2: heads ---
  "excited":         (2, 318, 405,  478, 598, "face"),
  "wink-2":          (2, 478, 405,  632, 598, "face"),
  "gasp":            (2, 632, 405,  786, 598, "face"),
  "wonder":          (2, 786, 405,  936, 598, "face"),
  "giggle":          (2, 936, 405, 1090, 598, "face"),
  "worried":         (2,1090, 405, 1246, 598, "face"),
  "grumpy":          (2,1246, 405, 1400, 598, "face"),
  "nervous":         (2,1400, 405, 1534, 598, "face"),
  # --- sheet 2: stickers ---
  "idea":            (2,   5, 876,  142,1022, "sticker"),
  "love":            (2, 140, 876,  270,1022, "sticker"),
  "party":           (2, 270, 876,  422,1022, "sticker"),
  "cool":            (2, 424, 876,  557,1022, "sticker"),
  "sleepy":          (2, 557, 876,  722,1022, "sticker"),
  # --- brand ---
  "logo-pin":        (2, 782, 898,  870,1010, "brand"),
  "wordmark":        (2, 878, 915, 1125,1000, "brand"),
  "piko-script":     (2,1178, 905, 1330,1015, "brand"),
  "logo-lockup":     (1,1318, 645, 1512, 805, "brand"),
  "piko-badge":      (1,1318, 800, 1512, 935, "brand"),
  "hoodie":          (2,1348, 900, 1534,1022, "brand"),
}

# hard-clip to the box (sprite is fused with neighbours) and/or erase stray rects
CLIP = {"peek", "excited", "wink-2", "gasp", "wonder", "giggle", "worried", "grumpy", "nervous",
        "idea", "love", "party", "cool", "sleepy", "sit"}
ERASE = {
  "peek":      [(462, 800, 520, 905)],
  "lie-down":  [(440, 640, 525, 780), (440, 780, 477, 830), (440, 830, 466, 905)],
  "magnifier": [(890, 770, 942, 892)],
  "laptop":    [(905, 600, 945, 775)],
  "sit":       [(355, 640, 370, 905)],
}

def load(n):
    rgb = np.array(Image.open(f"source/sheet-{n}.webp").convert("RGB"))
    fg = np.load(f"work/s{n}_fg.npy")
    lab, _ = ndi.label(fg)
    objs = ndi.find_objects(lab)
    cents = ndi.center_of_mass(fg, lab, range(1, len(objs) + 1))
    return rgb, fg, lab, objs, cents

def cut(sheet, box, name=""):
    rgb, fg, lab, objs, cents = sheet
    x0, y0, x1, y1 = box
    keep = np.zeros(fg.shape, bool)
    if name in CLIP:
        keep[y0:y1, x0:x1] = fg[y0:y1, x0:x1]
        for ex0, ey0, ex1, ey1 in ERASE.get(name, []): keep[ey0:ey1, ex0:ex1] = False
        l2, n2 = ndi.label(keep)
        sizes = ndi.sum(keep, l2, range(1, n2 + 1)); big = sizes.max()
        for k, sl in enumerate(ndi.find_objects(l2), start=1):
            edge = sl[1].start <= x0 + 1 or sl[1].stop >= x1 - 1 or sl[0].start <= y0 + 1
            if sizes[k - 1] < (0.08 if edge else 0.004) * big: keep[l2 == k] = False
        return finish(rgb, keep)
    for i, ((cy, cx), sl) in enumerate(zip(cents, objs), start=1):
        if not (x0 <= cx < x1 and y0 <= cy < y1): continue
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        comp = lab == i
        if w > 1.25 * (x1 - x0) or h > 1.25 * (y1 - y0):   # fused with a neighbour: clip to box
            clip = np.zeros_like(comp); clip[y0:y1, x0:x1] = True; comp &= clip
        keep |= comp
    # components that straddle the box but whose centroid sits in a neighbour (fused rows)
    region = np.zeros_like(keep); region[y0:y1, x0:x1] = True
    for i, ((cy, cx), sl) in enumerate(zip(cents, objs), start=1):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if (w > 1.25 * (x1 - x0) or h > 1.25 * (y1 - y0)):
            keep |= (lab == i) & region
    for ex0, ey0, ex1, ey1 in ERASE.get(name, []): keep[ey0:ey1, ex0:ex1] = False
    # drop crumbs
    l2, n2 = ndi.label(keep)
    if n2:
        sizes = ndi.sum(keep, l2, range(1, n2 + 1)); big = sizes.max()
        keep = np.isin(l2, [k + 1 for k, s in enumerate(sizes) if s >= max(30, 0.004 * big)])
    return finish(rgb, keep)

def finish(rgb, keep):
    ys, xs = np.nonzero(keep)
    by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    m = keep[by0:by1, bx0:bx1]
    alpha = Image.fromarray((ndi.binary_erosion(m, iterations=1) * 255).astype(np.uint8))
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.7))
    img = Image.fromarray(rgb[by0:by1, bx0:bx1]).convert("RGBA"); img.putalpha(alpha)
    pad = 4
    out = Image.new("RGBA", (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0)); out.paste(img, (pad, pad))
    return out

if __name__ == "__main__":
    import sys
    only = set(sys.argv[1:])
    sheets = {1: load(1), 2: load(2)}
    manifest = json.load(open("assets/manifest.json")) if only else {}
    for name, (s, x0, y0, x1, y1, cat) in SPRITES.items():
        if only and name not in only: continue
        im = cut(sheets[s], (x0, y0, x1, y1), name)
        d = f"assets/{cat}"; os.makedirs(d, exist_ok=True)
        im.save(f"{d}/piko-{name}.png", optimize=True)
        im.save(f"{d}/piko-{name}.webp", quality=92, method=6)
        manifest[name] = {"category": cat, "file": f"{cat}/piko-{name}", "width": im.width, "height": im.height}
    json.dump(manifest, open("assets/manifest.json", "w"), indent=2)
    # contact sheet on dark + light to inspect edges
    for bgname, col in (("light", (255, 255, 255, 255)), ("dark", (24, 40, 33, 255))):
        cell = 190; cols = 10; rows = (len(manifest) + cols - 1) // cols
        sheet = Image.new("RGBA", (cols * cell, rows * cell), col)
        for k, name in enumerate(manifest):
            im = Image.open(f"assets/{manifest[name]['file']}.png"); im.thumbnail((cell - 10, cell - 10))
            x = (k % cols) * cell + (cell - im.width) // 2; y = (k // cols) * cell + (cell - im.height) // 2
            sheet.alpha_composite(im, (x, y))
        sheet.convert("RGB").save(f"work/contact-{bgname}.png")
    print(len(manifest), "sprites")
