# Paper to print on with PIL, and one sheet for all of it: what lounge_art.py began and basement_art.py uses.
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

UP = 3  # drawn this much larger, for smooth lines
CREAM, INK, PAPER = "#efe5cd", "#2a2226", "#f4ecd9"
FONTS = {"impact": "impact", "slab": "ROCKEB", "slab2": "ROCKB", "serif": "georgiab", "serif2": "georgia", "italic": "georgiai", "hand": "Inkfree", "print": "segoeprb", "sans": "bahnschrift", "round": "BAUHS93", "brush": "MISTRAL", "code": "courbd"}
sheet = []


def font(name, size):
    return ImageFont.truetype(f"C:/Windows/Fonts/{FONTS[name]}.ttf", round(size * UP))


def noise(w, h, size, seed, octaves=4):
    """Soft clouds between 0 and 1."""
    rng = np.random.default_rng(seed)
    out, total = np.zeros((h, w)), 0
    for o in range(octaves):
        cells = max(2, round(max(w, h) / size * 2 ** o))
        small = Image.fromarray((rng.random((max(2, round(cells * h / max(w, h))) + 1, max(2, round(cells * w / max(w, h))) + 1)) * 255).astype(np.uint8))
        out += np.asarray(small.resize((w, h), Image.BICUBIC), float) / 255 * 0.5 ** o
        total += 0.5 ** o
    return out / total


def worn(im, seed, strength=0.1, edge=0.12):
    """Paper is never quite even, and its edges get dark."""
    a = np.asarray(im.convert("RGB"), float)
    h, w = a.shape[:2]
    a *= (1 - strength / 2 + strength * noise(w, h, w / 3, seed))[..., None]
    y, x = np.mgrid[0:h, 0:w]
    rim = np.minimum(np.minimum(x, w - x) / w, np.minimum(y, h - y) / h)
    a *= (1 - edge * np.exp(-rim * 26))[..., None]
    a += np.random.default_rng(seed).normal(0, 3, (h, w, 1))
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


class Page:
    """A picture in the size it will have, drawn larger."""

    def __init__(self, name, w, h, back=CREAM):
        self.name, self.w, self.h = name, w, h
        self.im = Image.new("RGB", (w * UP, h * UP), back)
        self.d = ImageDraw.Draw(self.im)
        sheet.append(self)

    def s(self, *v):
        return [c * UP for c in v]

    def text(self, x, y, words, face, size, fill=INK, anchor="mm", turn=0):
        if not turn:
            self.d.text((x * UP, y * UP), words, font=font(face, size), fill=fill, anchor=anchor)
            return
        layer = Image.new("L", self.im.size)
        ImageDraw.Draw(layer).text((x * UP, y * UP), words, font=font(face, size), fill=255, anchor=anchor)
        self.im.paste(fill, (0, 0), layer.rotate(turn, center=(x * UP, y * UP), resample=Image.BICUBIC))

    def fit(self, x, y, words, face, width, fill=INK, anchor="mm", turn=0):
        size = 100 * width * UP / font(face, 100).getlength(words)
        self.text(x, y, words, face, size, fill, anchor, turn)
        return size

    def circle(self, x, y, r, fill=None, outline=None, width=1):
        self.d.ellipse(self.s(x - r, y - r, x + r, y + r), fill, outline, round(width * UP))

    def rect(self, x, y, w, h, fill=None, outline=None, width=1, round_=0):
        self.d.rounded_rectangle(self.s(x, y, x + w, y + h), round_ * UP, fill, outline, round(width * UP))

    def line(self, points, fill=INK, width=1):
        self.d.line([c * UP for p in points for c in p], fill, max(1, round(width * UP)), "curve")

    def poly(self, points, fill):
        self.d.polygon([c * UP for p in points for c in p], fill)

    def paste(self, im, x, y, turn=0, shadow=True):
        """A piece of paper on this one."""
        im = im.convert("RGBA").rotate(turn, expand=True, resample=Image.BICUBIC)
        if shadow:
            dark = Image.new("RGBA", im.size, (20, 10, 8, 120))
            dark.putalpha(im.getchannel("A").point(lambda v: v * 0.45).filter(ImageFilter.GaussianBlur(1.6 * UP)))
            self.im.paste(dark, (round(x * UP), round(y * UP + 2 * UP)), dark)
        self.im.paste(im, (round(x * UP), round(y * UP)), im)
        self.d = ImageDraw.Draw(self.im)

    def array(self, change):
        """Changes the pixels: `change` gets x and y from 0 to 1 and the colours."""
        a = np.asarray(self.im, float)
        y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        self.im = Image.fromarray(change(x / a.shape[1], y / a.shape[0], a).clip(0, 255).astype(np.uint8))
        self.d = ImageDraw.Draw(self.im)

    def blend(self, stops):
        """Colours from top to bottom."""
        at, colors = zip(*[(a, [int(c[i:i + 2], 16) for i in (1, 3, 5)]) for a, c in stops])
        self.array(lambda x, y, a: np.stack([np.interp(y, at, [c[i] for c in colors]) for i in range(3)], -1))

    def wear(self, seed, strength=0.1, edge=0.12):
        self.im = worn(self.im, seed, strength, edge)
        self.d = ImageDraw.Draw(self.im)


def pack(name, wide, high, out):
    """Puts every page on one sheet, writes it in two sizes and prints where each is."""
    result = Image.new("RGB", (wide, high), "#777064")
    EDGE = 4
    spots, free = {}, [(0, 0, wide, high)]
    for p in sorted(sheet, key=lambda p: -max(p.w, p.h) * 1000 - min(p.w, p.h)):
        w_, h_ = p.w + EDGE * 2, p.h + EDGE * 2
        fits = [(min(f[2] - w_, f[3] - h_), f) for f in free if f[2] >= w_ and f[3] >= h_]
        if not fits:
            sys.exit(f"no room for {p.name}")
        x, y = min(fits)[1][:2]
        im = p.im.resize((p.w, p.h), Image.LANCZOS)
        result.paste(im.resize((w_, h_), Image.NEAREST), (x, y))  # its edge goes on a little
        result.paste(im, (x + EDGE, y + EDGE))
        spots[p.name] = (x + EDGE, y + EDGE, p.w, p.h)
        cut = []
        for fx, fy, fw, fh in free:
            if x >= fx + fw or x + w_ <= fx or y >= fy + fh or y + h_ <= fy:
                cut.append((fx, fy, fw, fh))
                continue
            cut += [r for r in ((fx, fy, x - fx, fh), (x + w_, fy, fx + fw - x - w_, fh), (fx, fy, fw, y - fy), (fx, y + h_, fw, fy + fh - y - h_)) if r[2] > 0 and r[3] > 0]
        free = [r for i, r in enumerate(cut) if not any(k != i and o[0] <= r[0] and o[1] <= r[1] and o[0] + o[2] >= r[0] + r[2] and o[1] + o[3] >= r[1] + r[3] and (o != r or k < i) for k, o in enumerate(cut))]
    (out / "textures").mkdir(parents=True, exist_ok=True)
    result.save(out / f"textures/{name}.webp", quality=84, method=6)
    result.resize((wide // 2, high // 2), Image.LANCZOS).save(out / f"textures/{name}-small.webp", quality=68, method=6)
    print(f"{sum(p.w * p.h for p in sheet) / wide / high:.0%} full,", *(f"{f.stat().st_size // 1024} kB" for f in sorted((out / "textures").glob(f"{name}*"))))
    print("const ART = {\n" + "\n".join(f'  "{key}": [{", ".join(map(str, at))}],' for key, at in spots.items()) + "\n}")
