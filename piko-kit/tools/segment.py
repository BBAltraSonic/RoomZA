"""Remove the baked checkerboard background from a sprite sheet and find sprite boxes."""
import sys, json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

def bg_mask(rgb):
    r, g, b = rgb[..., 0].astype(int), rgb[..., 1].astype(int), rgb[..., 2].astype(int)
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
    cand = ((mx - mn) < 14) & (mn >= 204)
    lab, n = ndi.label(cand)
    H, W = cand.shape
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    keep = np.zeros(n + 1, bool)
    for l in border: keep[l] = True
    # enclosed holes that still show the checker pattern: a solid share of the darker
    # checker tone (<230) plus a real interior. Eye whites / logo fills fail this.
    idx = np.arange(1, n + 1)
    area = ndi.sum(np.ones_like(lab), lab, idx)
    dark = ndi.sum(mn < 230, lab, idx)
    core_area = ndi.sum(ndi.binary_erosion(cand, iterations=4), lab, idx)
    for i, (a, d, ca) in enumerate(zip(area, dark, core_area), start=1):
        if not keep[i] and a >= 250 and ca >= 50 and d / a >= 0.22:
            keep[i] = True
    return keep[lab]

if __name__ == "__main__":
    src, out_prefix = sys.argv[1], sys.argv[2]
    rgb = np.array(Image.open(src).convert("RGB"))
    bg = bg_mask(rgb)
    fg = ~bg
    fg = ndi.binary_opening(fg, iterations=1)
    # group parts that sit close together (tails, props) into one sprite
    grouped = ndi.binary_dilation(fg, iterations=6)
    lab, n = ndi.label(grouped)
    boxes = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        ys, xs = sl
        area = int(((lab[sl] == i) & fg[sl]).sum())
        if area < 300: continue
        boxes.append([xs.start, ys.start, xs.stop, ys.stop, area])
    boxes.sort(key=lambda b: (b[1] // 120, b[0]))
    np.save(out_prefix + "_fg.npy", fg)
    json.dump(boxes, open(out_prefix + "_boxes.json", "w"))
    ov = Image.fromarray(rgb).convert("RGB")
    tint = np.array(ov).copy(); tint[bg] = (tint[bg] * 0.3 + np.array([255, 0, 255]) * 0.7).astype(np.uint8)
    ov = Image.fromarray(tint); d = ImageDraw.Draw(ov)
    for k, (x0, y0, x1, y1, a) in enumerate(boxes):
        d.rectangle([x0, y0, x1, y1], outline=(255, 0, 0), width=2)
        d.rectangle([x0, y0, x0 + 26, y0 + 16], fill=(255, 0, 0)); d.text((x0 + 3, y0 + 2), str(k), fill=(255, 255, 255))
    ov.save(out_prefix + "_overview.png")
    print(n, "groups,", len(boxes), "kept")
