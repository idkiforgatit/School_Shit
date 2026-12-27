# Everything printed, painted and chalked in the lounge, on one sheet: python art/lounge_art.py [out=public]
# Writes textures/lounge-art.webp, once more as -small for phones, and prints where on it each picture is (ART in lounge-furniture.ts).
# The photographs were taken in the world itself; the inside of the drinks machine is by lounge_machine.py.
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else HERE.parent / "public")
UP = 3  # drawn this much larger, for smooth lines
WIDE, HIGH = 1536, 1536
CREAM, INK, PLUM, MUSTARD, CORAL, TEAL, GREEN, PAPER = "#efe5cd", "#2a2226", "#3d2436", "#d49a35", "#c9573f", "#2f6f73", "#3f5a43", "#f4ecd9"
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


# ---------- posters ----------
p = Page("space", 240, 330)
p.blend([(0, "#1c1530"), (0.55, "#3b2140"), (0.8, "#7a3b46"), (1, "#c9693f")])
rng = random.Random(4)
for _ in range(170):
    r = rng.random() ** 4 * 1.2 + 0.25
    p.circle(rng.random() * 240, rng.random() * 230, r, "#f6e7c4")
p.circle(120, 372, 118, "#e9a13f")
p.circle(120, 372, 108, "#f3c063")
for i, (r, a, size, color) in enumerate([(132, -112, 5, "#c7b9a0"), (156, -62, 9, "#d99b5b"), (182, -118, 9.5, "#5f97a8"), (208, -74, 6.5, "#c1523b"), (240, -104, 21, "#d8a878"), (276, -72, 17, "#e2c98f"), (306, -100, 11, "#7fb0ac")]):
    p.circle(120, 372, r, None, "#a4788a", 0.6)
    x, y = 120 + math.cos(math.radians(a)) * r, 372 + math.sin(math.radians(a)) * r
    p.circle(x, y, size, color)
    p.d.pieslice(p.s(x - size, y - size, x + size, y + size), -100, 80, None)
    if size > 20:
        for k in (-0.4, 0, 0.35):
            wide = math.sqrt(1 - k * k) * size
            p.line([(x - wide, y + k * size), (x + wide, y + k * size + 1)], "#b77a50", 2.2)
    if size == 17:
        p.d.ellipse(p.s(x - 31, y - 7, x + 31, y + 7), None, "#f0dfb4", 2 * UP)
p.fit(120, 34, "NIGHT SKY CLUB", "slab", 206, "#f3c063")
p.text(120, 56, "thursdays · on the roof · bring a blanket", "italic", 10.5, "#efe0c6")
p.wear(1)

p = Page("bands", 240, 330, MUSTARD)
p.circle(138, 150, 104, CORAL)
for y in range(0, 34):
    for x in range(0, 34):
        px, py = 34 + x * 6.4 + (y % 2) * 3.2, 46 + y * 6.4
        far = math.hypot(px - 138, py - 150)
        if far < 104:
            p.circle(px, py, max(0, 2.9 - far / 40 + (py - 150) / 60), "#a23d2d")
# A guitar, held up
body = [(118, 226), (92, 214), (84, 188), (98, 168), (96, 150), (112, 134), (134, 138), (142, 152), (160, 158), (170, 180), (160, 208), (140, 224)]
p.d.line([(138 * UP, 150 * UP), (190 * UP, 72 * UP)], INK, 9 * UP)
p.poly([(184, 74), (196, 82), (213, 57), (196, 52)], INK)
smooth_ = Image.new("L", p.im.size)
ImageDraw.Draw(smooth_).polygon([c * UP for q in body for c in q], fill=255)
p.im.paste(INK, (0, 0), smooth_.filter(ImageFilter.GaussianBlur(5 * UP)).point(lambda v: 255 if v > 120 else 0))
p.d = ImageDraw.Draw(p.im)
p.circle(130, 180, 13, MUSTARD)
p.line([(106, 206), (128, 218)], MUSTARD, 3)
p.fit(120, 34, "BATTLE OF", "impact", 214, INK)
p.rect(0, 246, 240, 52, INK)
p.fit(120, 272, "THE BANDS", "impact", 216, CREAM)
p.text(120, 312, "FRI 7 PM · THE LOUNGE · FREE CROISSANTS", "sans", 10.4, INK)
p.wear(2, 0.16)

p = Page("film", 240, 330)
p.blend([(0, "#142a33"), (0.6, "#2c5f63"), (0.82, "#d98d4c"), (1, "#c1583f")])
for _ in range(60):
    p.circle(rng.random() * 240, rng.random() * 150, rng.random() * 0.9 + 0.3, "#e9e0c2")
beam = Image.new("L", p.im.size)
ImageDraw.Draw(beam).polygon([c * UP for q in ((104, 98), (136, 98), (186, 250), (54, 250)) for c in q], fill=150)
p.im.paste("#f7e2a0", (0, 0), beam.filter(ImageFilter.GaussianBlur(2 * UP)))
p.d = ImageDraw.Draw(p.im)
p.d.ellipse(p.s(66, 78, 174, 108), "#8c3f39")
p.d.ellipse(p.s(66, 74, 174, 100), CORAL)
p.d.pieslice(p.s(92, 48, 148, 104), 180, 360, "#bfe0d6")
for x in (80, 100, 120, 140, 160):
    p.circle(x, 92 + 5 * math.sin((x - 66) / 108 * math.pi), 3, "#f7e2a0")
for i in range(9):  # noodles go up
    x = 88 + i * 8
    p.line([(x + 6 * math.sin(k * 0.9 + i), 246 - k * 9 - i % 3 * 8) for k in range(9)], "#f3d079", 3)
p.d.pieslice(p.s(58, 180, 182, 304), 0, 180, PAPER)
p.rect(52, 238, 136, 9, PAPER, round_=4)
p.rect(92, 300, 56, 8, PAPER, round_=2)
p.line([(66, 262), (174, 262)], CORAL, 3.4)
p.fit(120, 26, "NOODLES FROM MARS", "round", 206, "#f3c063")
p.text(120, 46, "\u201cI laughed, I cried, I had seconds\u201d", "italic", 10, "#e9e0c2")
p.text(120, 320, "movie night · wednesday · on the big wall", "sans", 9.6, "#2a2226")
p.wear(3)

p = Page("fern", 200, 280, "#eee3c8")


def leaf(x, y, long, turn, color, vein="#dfe0b8"):
    left, right = [], []
    for k in range(13):
        t = k / 12
        half = math.sin(t * math.pi) ** 0.8 * long * 0.16
        cx, cy = x + math.cos(turn) * long * t, y + math.sin(turn) * long * t
        left.append((cx - math.sin(turn) * half, cy + math.cos(turn) * half))
        right.append((cx + math.sin(turn) * half, cy - math.cos(turn) * half))
    p.poly(left + right[::-1], color)
    p.line([(x, y), (x + math.cos(turn) * long * 0.95, y + math.sin(turn) * long * 0.95)], vein, 0.7)


for stem, bend, high in ((100, -16, 1), (88, -46, 0.72), (112, 40, 0.66)):
    path = [(stem + bend * (t / 20) ** 1.6, 232 - t / 20 * 190 * high) for t in range(21)]
    p.line(path, "#59683e", 2)
    for k in range(3, 21):
        t = k / 20
        long = (46 * math.sin(math.pi * (1 - t) ** 0.62) + 7) * high
        a = math.atan2(path[k][1] - path[k - 1][1], path[k][0] - path[k - 1][0])
        for s in (-1, 1):
            leaf(*path[k], long, a + s * (1.15 - t * 0.35), rng.choice(["#4f6b43", "#5d7a4b", "#6d8551", "#456040"]))
p.line([(60, 232), (140, 232)], "#6b5a40", 1.2)
p.text(100, 250, "Dryopteris filix-mas", "italic", 12, "#4a3b2c")
p.text(100, 264, "found behind the bike shed, by Michael", "hand", 9.5, "#6b5a40")
p.wear(4, 0.16, 0.2)

p = Page("rules", 200, 280, "#33584f")
p.rect(9, 9, 182, 262, None, "#e3d3a6", 1.4)
p.fit(100, 40, "HOUSE RULES", "slab", 160, "#edc05e")
p.line([(40, 58), (160, 58)], "#e3d3a6", 1.2)
for i, words in enumerate(("be kind", "wash your mug", "the cat was here first", "losers rack the balls", "ask, there are no", "stupid questions", "last one out feeds", "the plants")):
    p.text(100, 82 + i * 22.5 - (5 if i in (5, 7) else 0), words, "print", 12.4, "#f0e6cb")
p.wear(5)

# An island that somebody drew for a long game
p = Page("map", 400, 270, "#dcc797")
w, h = p.im.size
land = noise(w, h, w / 2.2, 11, 6)
y, x = np.mgrid[0:h, 0:w]
high = land - 0.95 * np.hypot((x / w - 0.44) * 1.35, (y / h - 0.52) * 1.5) ** 1.7 - 0.1
a = np.asarray(p.im, float)
paper = noise(w, h, w / 5, 5, 5)[..., None]
a = a * (0.9 + 0.2 * paper)
sea = high < 0.2
a[sea] = a[sea] * [0.72, 0.87, 0.88]
for k in range(4):  # rings in the water
    ring = np.abs(high - (0.185 - k * 0.022)) < 0.0016
    a[ring] = a[ring] * [0.62, 0.7, 0.75]
a[~sea] = a[~sea] * [1.04, 1.02, 0.86]
a[(high > 0.3) & (paper[..., 0] > 0.45)] *= [0.8, 0.92, 0.68]
coast = np.abs(high - 0.2) < 0.0035
a[coast] = [74, 50, 38]
p.im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
p.d = ImageDraw.Draw(p.im)
tops = [(int(q[0] / UP), int(q[1] / UP)) for q in ((rng.randrange(w), rng.randrange(h)) for _ in range(900)) if high[q[1], q[0]] > 0.36][:26]
for mx, my in sorted(tops, key=lambda q: q[1]):
    s = 5 + rng.random() * 5
    p.poly([(mx - s, my + s * 0.7), (mx, my - s), (mx + s, my + s * 0.7)], "#d9c18d")
    p.line([(mx - s, my + s * 0.7), (mx, my - s), (mx + s, my + s * 0.7)], "#4a3226", 1)
    p.line([(mx + 0.5, my - s * 0.8), (mx + s * 0.35, my + s * 0.4)], "#4a3226", 0.8)
trail = [(120, 190), (145, 172), (150, 150), (176, 140), (205, 150), (232, 132), (262, 122)]
for q, r in zip(trail, trail[1:]):
    for t in (0.1, 0.55):
        p.line([(q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t), (q[0] + (r[0] - q[0]) * (t + 0.28), q[1] + (r[1] - q[1]) * (t + 0.28))], "#a13a2a", 1.8)
p.line([(256, 116), (268, 128)], "#a13a2a", 2.6)
p.line([(268, 116), (256, 128)], "#a13a2a", 2.6)
for words, mx, my, size, turn in (("Mount Homework", 214, 100, 12, 8), ("Bay of Snacks", 118, 212, 11, -6), ("here be hamsters", 320, 214, 10, 0), ("The Great Nap Sea", 62, 60, 11, 12)):
    p.text(mx, my, words, "hand", size, "#3a241b", turn=turn)
p.fit(300, 32, "Isle of Studyland", "brush", 150, "#3a241b")
for k in range(8):
    a_ = k * math.pi / 4
    p.poly([(352, 62), (352 + math.cos(a_ + 0.35) * 5, 62 + math.sin(a_ + 0.35) * 5), (352 + math.cos(a_) * (22 if k % 2 == 0 else 13), 62 + math.sin(a_) * (22 if k % 2 == 0 else 13))], "#4a3226")
p.wear(6, 0.12, 0.35)

# ---------- paintings and drawings ----------
p = Page("fields", 190, 240, "#e6d9bd")
for i, (x, y, w_, h_, color) in enumerate([(14, 14, 162, 92, "#c4572f"), (14, 112, 92, 114, "#2e5f66"), (112, 112, 64, 58, "#d9a441"), (112, 176, 64, 50, "#54304a")]):
    layer = Image.new("L", p.im.size)
    ImageDraw.Draw(layer).rectangle(p.s(x, y, x + w_, y + h_), fill=255)
    rough = noise(*p.im.size, 60, 40 + i, 5) * 60
    streak = np.asarray(Image.fromarray((np.random.default_rng(i).random((p.im.size[1], 14)) * 255).astype(np.uint8)).resize(p.im.size, Image.BILINEAR), float) / 255 if i % 2 else np.asarray(Image.fromarray((np.random.default_rng(i).random((46, p.im.size[0])) * 255).astype(np.uint8)).resize(p.im.size, Image.BILINEAR), float) / 255
    mask = np.asarray(layer.filter(ImageFilter.GaussianBlur(5 * UP / 3)), float) + rough - 30
    mask = np.clip((mask - 110) * 6, 0, 255) * (0.86 + 0.14 * streak)
    c = [int(color[k:k + 2], 16) for k in (1, 3, 5)]
    a = np.asarray(p.im, float)
    k = (mask / 255)[..., None]
    p.im = Image.fromarray((a * (1 - k) + np.array(c) * (0.82 + 0.34 * streak[..., None]) * k).clip(0, 255).astype(np.uint8))
p.d = ImageDraw.Draw(p.im)
p.text(170, 233, "Blot 26", "hand", 8, "#4a3b2c")
p.wear(7, 0.08, 0.05)

p = Page("hills", 260, 180)  # a water colour of the hills behind the town
p.blend([(0, "#a9c2c6"), (0.35, "#e7d9bd"), (0.5, "#efc79a"), (1, "#e9dfc4")])
for i, (base, color) in enumerate([(86, "#8fa3a6"), (104, "#7d9186"), (124, "#6d8264"), (146, "#8a8f55")]):
    edge = noise(p.im.size[0], 1, 260, 60 + i, 5)[0]
    a = np.asarray(p.im, float).copy()
    y = np.arange(p.im.size[1])[:, None]
    top = (base - 44 * (edge - 0.4)) * UP
    inside = np.clip((y - top) / (2.2 * UP), 0, 1)
    pool = 1 + 0.32 * np.exp(-np.maximum(y - top, 0) / (4 * UP)) * -1 + 0.24 * noise(*p.im.size, 180, 90 + i)
    c = np.array([int(color[k:k + 2], 16) for k in (1, 3, 5)])
    k = (inside * 0.82)[..., None]
    a = a * (1 - k) + c * pool[..., None] * k
    p.im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
p.d = ImageDraw.Draw(p.im)
for x in (58, 66, 190, 199, 207):
    p.d.ellipse(p.s(x - 5, 100 + x % 7, x + 5, 126 + x % 7), "#47604a")
p.rect(128, 112, 20, 11, "#d8c8a8")
p.poly([(125, 113), (138, 103), (151, 113)], "#a4573d")
p.wear(8, 0.18, 0.02)

p = Page("crayon", 150, 190, "#f1ead9")  # Michael, by a small brother


def crayon(points, color, width=4, seed=0):
    r = random.Random(seed)
    for _ in range(3):
        p.line([(x + r.uniform(-0.9, 0.9), y + r.uniform(-0.9, 0.9)) for x, y in points], color, width * r.uniform(0.35, 0.6))


def blob(x, y, w_, h_, color, seed):
    r = random.Random(seed)
    for i in range(int(h_ * 1.1)):
        v = -1 + 2 * i / (h_ * 1.1)
        half = math.sqrt(max(0, 1 - v * v)) * w_ / 2
        p.line([(x - half + r.uniform(-2, 2), y + v * h_ / 2 + r.uniform(-1, 1)), (x + half + r.uniform(-2, 2), y + v * h_ / 2 - 3 + r.uniform(-1, 1))], color, r.uniform(0.7, 1.6))
    crayon([(x + math.cos(a) * w_ / 2, y + math.sin(a) * h_ / 2) for a in (k / 20 * math.tau for k in range(21))], color, 4, seed)


blob(75, 126, 62, 66, "#2f7f78", 1)
blob(75, 76, 74, 58, "#c57a35", 2)
blob(44, 48, 18, 18, "#c57a35", 3)
blob(106, 48, 18, 18, "#c57a35", 4)
blob(75, 92, 40, 22, "#f3e3c2", 5)
for s in (-1, 1):
    crayon([(75 + s * 17 + math.cos(a) * 13, 74 + math.sin(a) * 12) for a in (k / 14 * math.tau for k in range(15))], "#1d1a1c", 5, 9 + s)
    p.circle(75 + s * 17, 74, 4, "#1d1a1c")
    crayon([(75 + s * 14, 158), (75 + s * 16, 172)], "#c57a35", 9, 20 + s)
crayon([(68, 92), (75, 97), (82, 92)], "#1d1a1c", 3, 11)
p.circle(75, 88, 3.4, "#d0605a")
crayon([(10, 176), (140, 174)], "#5d8a45", 7, 12)
crayon([(12, 26), (24, 14), (36, 26)], "#e0a92e", 5, 13)
p.text(75, 18, "MICHAEL", "hand", 17, "#a6402f")
p.wear(9, 0.08, 0.05)

p = Page("print", 150, 150, "#e9dfc8")  # a lino cut of a crow
ink = Image.new("L", p.im.size)
g = ImageDraw.Draw(ink)
g.rectangle(p.s(12, 12, 138, 138), fill=255)
g.ellipse(p.s(86, 22, 128, 64), fill=0)
bird = [(28, 84), (44, 66), (60, 62), (82, 70), (104, 92), (132, 104), (104, 104), (86, 108), (66, 104), (50, 90)]
g.polygon([c * UP for q in bird for c in q], fill=0)
g.ellipse(p.s(47, 71, 52, 76), fill=255)
for i in range(7):
    g.line(p.s(62 + i * 6, 78 + i * 3, 78 + i * 6, 88 + i * 2.4), fill=255, width=round(1.4 * UP))
g.line(p.s(12, 118, 138, 112), fill=0, width=3 * UP)
for x in (70, 80):
    g.line(p.s(x, 104, x - 2, 116), fill=0, width=2 * UP)
for i in range(60):
    x, y = rng.uniform(14, 134), rng.uniform(14, 134)
    g.line(p.s(x, y, x + rng.uniform(3, 9), y + rng.uniform(-1, 1)), fill=0 if rng.random() < 0.6 else 255, width=max(1, round(0.6 * UP)))
speck = (noise(*p.im.size, 14, 3, 3) > 0.3) * 255
p.im.paste("#2b3a44", (0, 0), ImageChops.multiply(ink, Image.fromarray(speck.astype(np.uint8))))
p.d = ImageDraw.Draw(p.im)
p.wear(10, 0.08, 0.05)

# ---------- photographs ----------
photo = lambda name: Image.open(HERE / f"lounge-photos/{name}.jpg").convert("RGB")
for name, w_, h_ in (("friends", 300, 190), ("school", 250, 168)):
    p = Page(name, w_, h_)
    p.im = ImageOps.fit(photo(name), p.im.size, Image.LANCZOS)
    p.array(lambda x, y, a: (a * 0.86 + 16) * [1.05, 0.99, 0.9])
polaroids = {}
for name, words in (("noa", "best teacher ever"), ("swings", "swings, june")):
    p = Page(name, 116, 138, "#f2ecdf")
    p.im.paste(ImageOps.fit(photo(name), (p.s(100)[0], p.s(100)[0]), Image.LANCZOS), p.s(8, 8))
    p.array(lambda x, y, a: (a * 0.88 + 18) * [1.03, 0.99, 0.92])
    p.text(58, 122, words, "hand", 11.5, "#33425a")
    polaroids[name] = p.im.copy()

# ---------- the cork board ----------
p = Page("cork", 480, 300, "#a87c50")
fine = noise(*p.im.size, 14, 21, 3)
p.array(lambda x, y, a: a * (0.66 + 0.68 * fine)[..., None])


def slip(w_, h_, color, lines, face="hand", size=11, ink_=INK, title=None):
    im = Image.new("RGB", (w_ * UP, h_ * UP), color)
    d = ImageDraw.Draw(im)
    y = 17
    if title:
        d.text((w_ * UP / 2, y * UP), title, font=font("slab2", 12), fill=ink_, anchor="mm")
        y += 17
    for line in lines:
        d.text((w_ * UP / 2, y * UP), line, font=font(face, size), fill=ink_, anchor="mm")
        y += size * 1.35
    return worn(im, w_ + h_, 0.08, 0.08)


def pin(x, y, color):
    p.circle(x + 1.4, y + 2.4, 3.6, "#4a3018")
    p.circle(x, y, 3.8, color)
    p.circle(x - 1.1, y - 1.2, 1.2, "#f6efe0")


table = Image.new("RGB", (128 * UP, 92 * UP), "#f3eedf")
d = ImageDraw.Draw(table)
d.rectangle((0, 0, 128 * UP, 15 * UP), fill=TEAL)
d.text((64 * UP, 8 * UP), "CLUBS THIS WEEK", font=font("sans", 9), fill=PAPER, anchor="mm")
for i, (day, what) in enumerate((("MON", "chess, room 2"), ("TUE", "robots & solder"), ("WED", "movie night"), ("THU", "night sky"), ("FRI", "band practice"))):
    y = 24 + i * 14
    d.line((0, (y + 7) * UP, 128 * UP, (y + 7) * UP), fill="#c9bfa6", width=UP)
    d.text((8 * UP, y * UP), day, font=font("sans", 8.5), fill=CORAL, anchor="lm")
    d.text((36 * UP, y * UP), what, font=font("print", 8), fill=INK, anchor="lm")
notes = [
    (worn(table, 3), 14, 16, 1.5, 78, 20, CORAL), (slip(84, 66, "#e8cf6e", ["one grey sock.", "it is lonely.", "ask Blot"], title="LOST"), 156, 14, -4, 200, 21, TEAL),
    (polaroids["swings"].resize((80 * UP, 95 * UP), Image.LANCZOS), 254, 16, 5, 298, 25, MUSTARD), (slip(104, 74, "#d98a72", ["2 players short", "no talent needed", "(really)"], title="TABLE TENNIS"), 360, 18, -2, 412, 24, "#e8e2d2"),
    (slip(88, 104, "#f3eedf", ["guitar lessons", "from Michael", "price: snacks", "—", "take one:", "| | | | | |"]), 22, 126, -3, 66, 134, TEAL), (polaroids["noa"].resize((84 * UP, 100 * UP), Image.LANCZOS), 122, 104, 4, 166, 114, CORAL),
    (slip(110, 80, "#a9c0b4", ["who ate the cake", "with my NAME on it?", "I will find out.", "  - Michael"]), 224, 132, 3, 280, 140, MUSTARD), (slip(92, 112, "#f3eedf", ["x² + y² = r²", "", "a² + b² = c²", "", "tea > coffee"], "print", 9.5, "#33425a"), 366, 118, 2.5, 414, 126, CORAL),
    (slip(74, 42, "#e8cf6e", ["feed the", "cat ONCE"], size=12), 238, 228, -5, 276, 236, "#e8e2d2"), (slip(96, 46, "#c9b7cf", ["quiz on friday:", "ask Michael!"], size=11), 128, 222, 2, 176, 230, TEAL),
]
for im, x, y, turn, px, py, color in notes:
    p.paste(im, x, y, turn)
    pin(px, py, color)

# ---------- the menu, in chalk ----------
p = Page("menu", 400, 240, "#28302d")
smear = noise(*p.im.size, 300, 31, 5)
p.array(lambda x, y, a: a + (smear * 34)[..., None])
p.d = ImageDraw.Draw(p.im)
p.text(128, 34, "The Snack Bar", "brush", 34, "#f0e8d6")
p.line([(34, 56), (222, 53)], "#d9a94a", 1.8)
for i, (what, price) in enumerate((("croissant", "80"), ("tomato soup", "1.20"), ("cocoa, big", "90"), ("carrot cake", "1.10"), ("toast of the day", "60"))):
    y = 78 + i * 27
    p.text(30, y, what, "print", 15, "#f0e8d6", "lm")
    p.text(232, y, price, "print", 15, "#d9a94a", "rm")
    p.line([(36 + font("print", 15).getlength(what) / UP, y + 5), (228 - font("print", 15).getlength(price) / UP, y + 5)], "#75796f", 0.9)
p.text(128, 219, "wash your own mug, please", "hand", 12.5, "#c8a49a")
for points, color in (([(280, 112), (284, 168), (296, 184), (334, 184), (346, 168), (350, 112)], "#f0e8d6"), ([(350, 124), (370, 124), (374, 142), (364, 156), (346, 158)], "#f0e8d6"), ([(268, 194), (362, 194)], "#f0e8d6")):
    p.line(points, color, 2.6)
p.d.ellipse(p.s(280, 104, 350, 120), None, "#f0e8d6", round(2.6 * UP))
for x in (298, 315, 332):
    p.line([(x + 5 * math.sin(k * 0.9), 96 - k * 6) for k in range(8)], "#d9a94a", 1.8)
p.line([(286, 146), (345, 146)], "#c8705c", 2)
p.im = Image.fromarray((np.asarray(p.im, float) * (0.86 + 0.2 * noise(*p.im.size, 4, 8, 2))[..., None]).clip(0, 255).astype(np.uint8))

p = Page("sum", 210, 150, "#26332f")  # for Michael's easel
smear = noise(*p.im.size, 160, 33, 5)
p.array(lambda x, y, a: a + (smear * 36)[..., None])
p.text(98, 44, "3x + 4 = 19", "print", 25, "#f0e8d6")
p.text(112, 84, "3x = 15", "print", 25, "#f0e8d6")
p.text(116, 122, "x = ?", "print", 27, "#e0b04e")
p.line([(92, 138), (146, 136)], "#c8705c", 2)
p.im = Image.fromarray((np.asarray(p.im, float) * (0.86 + 0.2 * noise(*p.im.size, 4, 9, 2))[..., None]).clip(0, 255).astype(np.uint8))

# ---------- games ----------
p = Page("darts", 200, 200, "#1c1a1b")
order = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
ring = lambda r, i, color: p.d.pieslice(p.s(100 - r, 100 - r, 100 + r, 100 + r), -99 + i * 18, -81 + i * 18, color)
for i in range(20):
    ring(78, i, ["#a83a2c", "#3d6b49"][i % 2])
    ring(74, i, ["#1f1c1c", "#d9c8a0"][i % 2])
    ring(49, i, ["#a83a2c", "#3d6b49"][i % 2])
    ring(45, i, ["#1f1c1c", "#d9c8a0"][i % 2])
    a = math.radians(-90 + i * 18)
    p.line([(100 + math.cos(a + 0.157) * 8, 100 + math.sin(a + 0.157) * 8), (100 + math.cos(a + 0.157) * 80, 100 + math.sin(a + 0.157) * 80)], "#a8a6a0", 0.6)
    p.text(100 + math.cos(a) * 89, 100 + math.sin(a) * 89, str(order[i]), "sans", 12, "#cfccc4")
for r in (78, 74, 49, 45):
    p.circle(100, 100, r, None, "#a8a6a0", 0.6)
p.circle(100, 100, 8, "#3d6b49", "#a8a6a0", 0.6)
p.circle(100, 100, 3.6, "#a83a2c")
p.array(lambda x, y, a: a * (0.86 + 0.22 * noise(a.shape[1], a.shape[0], 5, 2, 2))[..., None])

SPRITES = {
    "bug": ("00100000100", "00010001000", "00111111100", "01101110110", "11111111111", "10111111101", "10100000101", "00011011000"),
    "jelly": ("00011000", "00111100", "01111110", "11011011", "11111111", "00100100", "01011010", "10100101"),
    "ship": ("0000100000", "0001110000", "0001110000", "0111111100", "1111111110", "1111111110"),
    "toast": ("0111111110", "1111111111", "1101111011", "1111111111", "1110000111", "1111111111", "1111111111", "0111111110"),
}


def sprite(name, x, y, size, color):
    for r, row in enumerate(SPRITES[name]):
        for c, bit in enumerate(row):
            if bit == "1":
                p.rect(x + c * size, y + r * size, size, size, color)


def tube_(p, seed):
    """Lines, a little glow and dark corners, as on an old screen."""
    glow = p.im.filter(ImageFilter.GaussianBlur(3 * UP))
    p.im = ImageChops.screen(p.im, glow.point(lambda v: v * 0.6))
    p.array(lambda x, y, a: a * ((0.8 + 0.2 * (np.floor(y * p.h / 1.5) % 2)) * (1 - 0.75 * (np.abs(x - 0.5) ** 3.2 + np.abs(y - 0.5) ** 3.2) * 4))[..., None])


p = Page("crumbs-screen", 200, 160, "#0d0a1c")
for _ in range(60):
    p.rect(rng.randrange(200), rng.randrange(150), 1, 1, "#5d5a86")
for r, (name, color) in enumerate((("jelly", "#e0708a"), ("bug", "#e8b64c"), ("bug", "#59c1b4"))):
    for c in range(8):
        if (r, c) not in ((2, 5), (2, 6), (1, 6)):
            sprite(name, 14 + c * 21.5, 26 + r * 19, 1.5, color)
for x in (30, 78, 126):
    p.rect(x, 122, 24, 9, "#6fae5c")
    p.rect(x + 8, 127, 8, 5, "#0d0a1c")
sprite("ship", 92, 140, 1.7, "#f0e8d6")
p.rect(99, 96, 2, 9, "#f0e8d6")
p.text(8, 10, "SCORE 04120", "code", 9, "#f0e8d6", "lm")
p.text(192, 10, "HI 99990", "code", 9, "#e0708a", "rm")
tube_(p, 1)

p = Page("toast-screen", 200, 160, "#24304a")
p.blend([(0, "#2b3a66"), (0.45, "#c0647a"), (0.52, "#f0a35c"), (0.521, "#2d6a57"), (1, "#1f4a42")])
p.circle(100, 74, 19, "#f7d983")
for i in range(26):
    t = (i / 26) ** 2
    y0, y1 = 83 + t * 77, 83 + ((i + 1) / 26) ** 2 * 77
    wide = lambda y: 7 + (y - 83) * 1.15
    p.poly([(100 - wide(y0) * 1.14, y0), (100 + wide(y0) * 1.14, y0), (100 + wide(y1) * 1.14, y1), (100 - wide(y1) * 1.14, y1)], ["#c1442f", "#efe7d4"][i % 2])
    p.poly([(100 - wide(y0), y0), (100 + wide(y0), y0), (100 + wide(y1), y1), (100 - wide(y1), y1)], ["#3f3a48", "#484353"][i % 2])
sprite("toast", 82, 120, 3.6, "#d99a4e")
sprite("toast", 118, 96, 1.5, "#e8d9b0")
p.text(8, 10, "LAP 2/3", "code", 10, "#f7efd8", "lm")
p.text(192, 10, "3RD", "code", 13, "#f7d983", "rm")
p.rect(8, 20, 50, 5, "#1c1a24")
p.rect(8, 20, 34, 5, "#e0708a")
tube_(p, 2)

p = Page("tv-screen", 200, 160)
p.blend([(0, "#6fb3c9"), (0.7, "#c6dcc2"), (1, "#c6dcc2")])
for x, y in ((24, 34), (96, 24), (160, 42)):
    for dx in (0, 10, 20):
        p.circle(x + dx, y - (4 if dx == 10 else 0), 8, "#f2efe2")
for x, h_ in ((0, 50), (46, 68), (104, 44), (150, 60)):
    p.poly([(x - 14, 136), (x + 28, 136 - h_), (x + 70, 136)], "#7fae7a")
for x in range(0, 200, 10):
    if not 88 <= x < 110:
        p.rect(x, 136, 9.4, 9.4, "#b06a3c")
        p.rect(x, 146, 9.4, 14, "#8a4f2e")
        p.rect(x, 134, 10, 3.4, "#5f9a4c")
for x, y in ((40, 104), (50, 104), (60, 104), (122, 92), (132, 92)):
    p.rect(x, y, 9.4, 9.4, "#d99a3e")
    p.rect(x + 3, y + 3, 3.4, 3.4, "#8a4f2e")
for x in (44, 54, 126):
    p.circle(x, 94 if x < 100 else 82, 3.4, "#f3cf55")
sprite("jelly", 150, 121, 1.7, "#7a4b8c")
p.circle(74, 124, 5.4, "#c57a35")  # the hamster runs
p.circle(80, 118, 5, "#c57a35")
p.rect(69, 124, 9, 6, "#2f7f78")
p.circle(82, 117, 1.6, "#1d1a1c")
p.text(8, 11, "HAMSTER x3", "code", 12, "#fbf3dc", "lm")
tube_(p, 3)

for name, words, colors, art in (("crumbs-sign", "STAR CRUMBS", ("#251a4a", "#7a3b78", "#f0c25a", "#e0708a"), "jelly"), ("toast-sign", "TURBO TOAST", ("#7a2a24", "#d9773c", "#f7e3a4", "#2f6f73"), "toast")):
    p = Page(name, 240, 72)
    p.blend([(0, colors[0]), (1, colors[1])])
    for i in range(9):
        p.line([(120, 90), (-20 + i * 35, -10)], colors[1], 4)
    size = 100 * 176 * UP / font("round", 100).getlength(words)
    for off, color in ((3, INK), (0, colors[2])):
        p.text(120 + off, 37 + off, words, "round", size, color)
    sprite(art, 6, 24, 2.4, colors[3])
    sprite(art, 211, 24, 2.4, colors[3])
    p.array(lambda x, y, a: a * (0.72 + 0.42 * np.exp(-((y - 0.5) * 2.2) ** 2))[..., None])

for name, colors, art in (("crumbs-side", ("#1d1638", "#4a2a63", "#e0708a", "#f0c25a"), "jelly"), ("toast-side", ("#7f2f26", "#c4622f", "#f0dfae", "#2f6f73"), "toast")):
    p = Page(name, 180, 430)
    p.blend([(0, colors[0]), (1, colors[1])])
    for i, color in enumerate((colors[2], colors[3], colors[2])):
        p.line([(-20, 330 - i * 26), (70, 290 - i * 26), (210, 120 - i * 26)], color, 13)
    p.circle(96, 170, 58, colors[0])
    p.circle(96, 170, 58, None, colors[3], 4)
    n = len(SPRITES[art][0])
    sprite(art, 96 - n * 4.4, 170 - 8 * 4.4, 8.8, colors[2])
    p.wear(12, 0.2, 0.05)
    scratch = random.Random(name)
    for _ in range(26):
        x, y = scratch.uniform(0, 180), scratch.uniform(180, 430)
        p.line([(x, y), (x + scratch.uniform(-14, 14), y + scratch.uniform(-3, 8))], colors[1], 0.5)

# ---------- small prints ----------
for i, (words, one, two, three) in enumerate((("LOW TIDE", "#2f6f73", "#e9dcc0", "#d49a35"), ("Velvet Gym", "#c9573f", "#3d2436", "#efc79a"), ("MOTH", "#22252b", "#b9ae94", "#8f3f37"), ("sunday cassette", "#d9b25e", "#8d4a35", "#2f5a4c"), ("The Bus Stops", "#e4d8bd", "#38506a", "#c9573f"))):
    p = Page(f"record-{i}", 96, 96, one)
    if i == 0:
        for k in range(7):
            p.line([(x, 44 + k * 8 + 3 * math.sin(x / 9 + k)) for x in range(-4, 104, 4)], two, 2)
        p.circle(66, 30, 12, three)
    elif i == 1:
        for k in range(6):
            p.circle(48, 54, 40 - k * 7, [two, three][k % 2])
    elif i == 2:
        for s in (-1, 1):
            p.poly([(48, 40), (48 + s * 38, 24), (48 + s * 32, 58), (48 + s * 8, 60)], two)
            p.circle(48 + s * 24, 40, 6, three)
        p.d.ellipse(p.s(44, 30, 52, 72), two)
    elif i == 3:
        p.rect(14, 34, 68, 44, two, round_=4)
        p.rect(20, 40, 56, 18, one)
        for x in (34, 62):
            p.circle(x, 66, 6, one)
    else:
        p.rect(12, 34, 72, 36, three, round_=6)
        for x in range(4):
            p.rect(18 + x * 16, 40, 12, 12, one)
        for x in (28, 68):
            p.circle(x, 72, 7, two)
    p.text(48, 15 if i else 14, words, ["sans", "brush", "slab", "hand", "round"][i], [12, 17, 15, 12, 12][i], two if i in (0, 2) else INK if i != 1 else "#f0dfc0")
    p.wear(20 + i, 0.14, 0.2)

p = Page("notes", 190, 126, "#f0e8d3")  # sheet music, two pages
for side_ in (0, 1):
    x0 = 10 + side_ * 95
    p.text(x0 + 38, 11, ["Rainy Day Rag", ""][side_], "serif", 7.5)
    for r in range(4):
        y = 24 + r * 25
        for k in range(5):
            p.line([(x0, y + k * 3), (x0 + 76, y + k * 3)], "#6f675a", 0.45)
        x = x0 + 9
        while x < x0 + 72:
            up_ = rng.randrange(0, 5) * 3
            p.d.ellipse(p.s(x - 2, y + up_ - 1.5, x + 2, y + up_ + 1.5), INK)
            p.line([(x + 1.8, y + up_), (x + 1.8, y + up_ - 9)], INK, 0.7)
            if rng.random() < 0.4 and x < x0 + 64:
                p.line([(x + 1.8, y + up_ - 9), (x + 8.8, y + up_ - 8)], INK, 1.8)
            x += 7
p.array(lambda x, y, a: a * (1 - 0.3 * np.exp(-np.abs(x - 0.5) * 60))[..., None])
p.wear(30, 0.08)

grid = lambda color: [p.line([(x, 0), (x, p.h)], color, 0.4) for x in range(0, p.w, 7)] + [p.line([(0, y), (p.w, y)], color, 0.4) for y in range(0, p.h, 7)]
p = Page("sums", 100, 136, "#f4f0e4")
grid("#b9cbd0")
for i, words in enumerate(("7a - 3 = 25", "7a = 28", "a = 4  !!", "", "y = 2x + 1")):
    p.text(12, 16 + i * 14, words, "hand", 13, ["#2d3f78", "#2d3f78", "#a6402f"][min(i, 2)] if i < 3 else "#2d3f78", "lm")
p.line([(18, 128), (18, 84)], "#3a3a3a", 0.9)
p.line([(12, 122), (84, 122)], "#3a3a3a", 0.9)
p.line([(18, 118), (62, 84)], "#a6402f", 1.4)
p.wear(31, 0.04, 0.04)

p = Page("essay", 100, 136, "#f6f1e2")
for y in range(16, 134, 8):
    p.line([(0, y), (100, y)], "#b7c5d6", 0.4)
p.line([(16, 0), (16, 136)], "#d79a93", 0.5)
p.text(56, 11, "Why volcanoes?", "print", 8.5, "#2a2a38")
for y in range(22, 118, 8):
    x = 20
    while x < 88 - (y == 110) * 40:
        long = rng.uniform(5, 13)
        p.line([(x + k * long / 5, y + rng.uniform(-1.6, 1.2)) for k in range(6)], "#34466e", 0.9)
        x += long + 3
p.circle(84, 124, 8, None, "#a6402f", 1.1)
p.text(84, 124, "A", "print", 10, "#a6402f")
p.wear(32, 0.04, 0.04)

p = Page("comic", 100, 136, "#e3b23f")
p.rect(0, 0, 100, 32, "#a83a2c")
p.fit(50, 17, "CAPTAIN CRUST", "impact", 92, "#f6e7b8")
p.circle(50, 88, 34, "#f0d37c")
sprite("toast", 26, 58, 4.8, "#b8743a")
p.poly([(26, 78), (6, 124), (40, 98)], "#2f6f73")
p.poly([(76, 70), (98, 48), (92, 76)], "#b8743a")
p.text(50, 127, "No. 7", "slab2", 9, INK)
p.wear(33, 0.1, 0.1)

p = Page("pizza", 150, 150, "#c8a877")
p.array(lambda x, y, a: a * (0.9 + 0.18 * noise(a.shape[1], a.shape[0], 80, 2, 4))[..., None])
bake = noise(*p.im.size, 60, 71, 5)
y, x = np.mgrid[0:p.im.size[1], 0:p.im.size[0]] / UP
r = np.hypot(x - 75, y - 75) + (bake - 0.5) * 7
a = np.asarray(p.im, float).copy()
a[r < 70] = (np.array([196, 134, 66]) * (0.7 + 0.6 * bake)[..., None])[r < 70]
a[r < 60] = (np.array([176, 62, 34]) * (0.85 + 0.3 * bake)[..., None])[r < 60]
cheese = (r < 58) & (noise(*p.im.size, 26, 72, 3) > 0.4)
a[cheese] = (np.array([238, 194, 104]) * (0.82 + 0.34 * bake)[..., None])[cheese]
for i in range(11):
    t, far = i * 2.4, 16 + (i * 17) % 34
    cx, cy = 75 + math.cos(t) * far, 75 + math.sin(t) * far
    q = np.hypot(x - cx, y - cy)
    a[q < 8.2] = np.array([128, 36, 24])
    a[q < 7.2] = (np.array([172, 56, 38]) * (0.8 + 0.4 * bake)[..., None])[q < 7.2]
for k in range(4):  # cut in eight
    t = k * math.pi / 4 + 0.2
    cut = (np.abs((x - 75) * math.sin(t) - (y - 75) * math.cos(t)) < 0.9) & (r < 69)
    a[cut] *= 0.55
gone = (np.arctan2(y - 75, x - 75) % math.tau - 0.2) % math.tau < math.pi / 2  # two pieces are gone
box_ = np.asarray(p.im, float) * (1 - 0.16 * (r < 58))[..., None]
a[gone] = box_[gone]
p.im = Image.fromarray(a.clip(0, 255).astype(np.uint8))

p = Page("machine", 232, 428)
p.im = ImageOps.fit(photo("machine"), p.im.size, Image.LANCZOS)
p = Page("machine-sign", 240, 44)
p.blend([(0, "#f0e2bf"), (1, "#e3cc96")])
p.text(120, 23, "SNACKS & FIZZ", "round", 27, "#8e3b33")
p.array(lambda x, y, a: a * (0.78 + 0.26 * np.exp(-((x - 0.5) * 2) ** 2))[..., None])

p = Page("shade", 128, 64)  # a linen lampshade with the bulb inside
p.array(lambda x, y, a: np.array([255, 214, 150]) * ((0.62 + 0.5 * np.exp(-((y - 0.62) * 2.6) ** 2)) * (0.93 + 0.07 * np.sin(x * math.tau * 28)))[..., None] * (0.97 + 0.05 * noise(a.shape[1], a.shape[0], 6, 4, 2))[..., None])
p.rect(0, 0, 128, 2.5, "#c99a5c")
p.rect(0, 61, 128, 3, "#c99a5c")

p = Page("pennant", 210, 84, "#8e3b33")
p.fit(74, 43, "STUDYLAND", "slab", 108, "#f0dfb4")
p.rect(0, 0, 9, 84, "#f0dfb4")
p.text(155, 44, "F.C.", "slab", 18, "#f0dfb4")
p.wear(41, 0.14, 0)

# ---------- for the kitchen, the drinks machine and the low table ----------
p = Page("tea", 150, 200, "#d2a24a")
p.circle(75, 98, 58, "#e3bd6d")
p.poly([(44, 84), (106, 84), (114, 112), (102, 138), (48, 138), (36, 112)], TEAL)
p.circle(75, 111, 38, TEAL)
p.d.arc(p.s(96, 86, 136, 128), -95, 110, TEAL, 8 * UP)
p.poly([(42, 126), (12, 88), (22, 84), (50, 104)], TEAL)
p.rect(50, 72, 50, 8, CREAM, round_=4)
p.circle(75, 67, 7, CREAM)
p.rect(38, 110, 74, 7, CREAM)
for x in (18, 26):
    p.line([(x + 3 * math.sin(k * 1.1 + x), 78 - k * 5) for k in range(7)], CREAM, 2)
p.fit(75, 24, "BUT FIRST,", "slab2", 96, INK)
p.fit(75, 174, "TEA", "impact", 64, INK)
p.wear(51, 0.14)

p = Page("egg", 130, 130, TEAL)
outline = [(65 + (42 + 7 * math.sin(k * 0.9 + 1) + 5 * math.sin(k * 1.7)) * math.cos(k * math.tau / 14), 66 + (38 + 6 * math.cos(k * 1.3)) * math.sin(k * math.tau / 14)) for k in range(14)]
white = Image.new("L", p.im.size)
ImageDraw.Draw(white).polygon([c * UP for q in outline for c in q], fill=255)
p.im.paste("#f6efdd", (0, 0), white.filter(ImageFilter.GaussianBlur(5 * UP)).point(lambda v: 255 if v > 120 else 0))
p.d = ImageDraw.Draw(p.im)
p.circle(70, 62, 18, "#d98f2b")
p.circle(69, 61, 16.5, "#e9ab3c")
p.circle(63, 55, 4, "#f7dc9a")
p.wear(52, 0.14)

p = Page("year", 210, 140, "#cbb78f")  # a school photograph from long ago
old = ImageOps.grayscale(ImageOps.fit(photo("school"), (190 * UP, 106 * UP), Image.LANCZOS))
p.im.paste(ImageOps.colorize(ImageOps.autocontrast(old), "#33241b", "#e3d2ac"), (10 * UP, 10 * UP))
p.d = ImageDraw.Draw(p.im)
p.text(105, 128, "The school in the year it opened, 1903", "italic", 9.5, "#3b2a20")
p.wear(53, 0.2, 0.2)

p = Page("fizz", 140, 270, "#8e3b33")  # printed on the side of the drinks machine, half worn off
for k, color in enumerate((CREAM, MUSTARD, TEAL)):
    wave = [(x, 176 + k * 17 - 62 * math.sin(x / 140 * math.pi * 1.15 - 0.3)) for x in range(-4, 150, 4)]
    p.poly(wave + [(x, y + 11) for x, y in wave[::-1]], color)
p.fit(70, 44, "ICE", "impact", 70, CREAM)
p.fit(70, 92, "COLD", "impact", 104, CREAM)
p.text(70, 240, "SNACKS & FIZZ", "round", 16, CREAM)
scrape = noise(*p.im.size, 34, 54, 5)
p.array(lambda x, y, a: np.where((scrape > 0.64)[..., None], a * 0.4 + np.array([142, 59, 51]) * 0.6, a))
p.wear(54, 0.12, 0)

p = Page("note", 96, 70, "#f0e2a4")
for i, words in enumerate(("Eats 50p coins.", "Kick here, twice", "Sorry!")):
    p.text(8, 17 + i * 18, words, "print", 10, "#28324e", "lm")
p.poly([(74, 52), (88, 52), (81, 64)], CORAL)
p.wear(55, 0.08)

p = Page("game", 190, 190, "#efe3c4")  # a board game that somebody made: round and round to the middle
p.rect(3, 3, 184, 184, None, PLUM, 5, 4)
way, n = [], 7
x0_, y0_, x1_, y1_ = 0, 0, n - 1, n - 1
while x0_ <= x1_:
    way += [(x, y0_) for x in range(x0_, x1_ + 1)] + [(x1_, y) for y in range(y0_ + 1, y1_ + 1)] + [(x, y1_) for x in range(x1_ - 1, x0_ - 1, -1)] + [(x0_, y) for y in range(y1_ - 1, y0_ + 1, -1)]
    x0_, y0_, x1_, y1_ = x0_ + 2, y0_ + 2, x1_ - 2, y1_ - 2
    if x0_ <= x1_:
        way.append((x0_ - 1, y0_))
for i, (x, y) in enumerate(way):
    color = (MUSTARD, TEAL, CREAM, CORAL, GREEN)[i % 5]
    p.rect(13 + x * 23.6, 13 + y * 23.6, 22, 22, color, INK, 1, 3)
    p.text(24 + x * 23.6, 24 + y * 23.6, "?" if i % 5 == 3 else "END" if i == len(way) - 1 else str(i + 1), "slab2", 11 if i < len(way) - 1 else 8, INK if color in (MUSTARD, CREAM) else CREAM)
p.wear(56, 0.12)

# ---------- all on one sheet ----------
result = Image.new("RGB", (WIDE, HIGH), "#777064")
EDGE = 4
spots, free = {}, [(0, 0, WIDE, HIGH)]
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
(OUT / "textures").mkdir(parents=True, exist_ok=True)
result.save(OUT / "textures/lounge-art.webp", quality=84, method=6)
result.resize((WIDE // 2, HIGH // 2), Image.LANCZOS).save(OUT / "textures/lounge-art-small.webp", quality=68, method=6)
print(f"{sum(p.w * p.h for p in sheet) / WIDE / HIGH:.0%} full,", *(f"{f.stat().st_size // 1024} kB" for f in sorted((OUT / "textures").glob("lounge-art*"))))
print("const ART = {\n" + "\n".join(f'  "{name}": [{", ".join(map(str, at))}],' for name, at in spots.items()) + "\n}")
