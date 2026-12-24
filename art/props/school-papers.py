# What hangs on the walls of the school: maps, tables, drawings, notices, signs, all from sheet.jpg.
import math
import random

from make import ball, box, card, frame, loft, moved, on, pipe, prop, put, rod
from sheet import CELLS, widths

OAK, WALNUT, BRASS = "wood #9c7a54", "wood #64493a", "metal #b58c48"
rnd = random.Random(12)


def pin(x, y, z):
    ball(0.008, (x, y - 0.006, z), rnd.choice(("gloss #b03a2c", "gloss #d9a13c", "gloss #33646a", "gloss #e8e2d2")), sides=5, rows=2)


def tape(x, y, z, turn):
    box((0.055, 0.0012, 0.02), (x, y, z), "paper #d9cda6", 0, (0, turn, 0))


# A map on canvas between two rods
with prop("map"):
    W, H = 2.0, 1.0
    canvas = lambda u, v: ((u - 0.5) * W, -0.034 - 0.008 * math.sin(u * math.pi) - 0.02 * math.sin(v * 3.1), (v - 0.5) * H - 0.03)
    card("world", W, H, (0, -0.003, 0), n=(8, 5), spot=canvas)
    edge = lambda u, v: ((u - 0.5) * (W + 0.09), canvas(0.5, 0.5)[1] + 0.022 - 0.012 * math.sin(v * 3.1), (v - 0.5) * 1.26 + 0.02)
    points = [edge(i / 8, j / 5) for j in range(6) for i in range(9)]
    put(points, [(j * 9 + i, j * 9 + i + 1, (j + 1) * 9 + i + 1, (j + 1) * 9 + i) for j in range(5) for i in range(8)], "paper #e2d3b0")
    card("title", 0.8, 0.1, (0, -0.05, 0.545))
    for z in (-0.62, 0.66):
        rod(0.016, W + 0.16, (-W / 2 - 0.08, -0.03, z), WALNUT, (0, 90, 0), sides=10)
        for s in (-1, 1):
            ball(0.024, (s * (W / 2 + 0.09), -0.03, z), WALNUT, sides=8, rows=5)
    pipe([(-0.7, -0.03, 0.675), (0, -0.01, 0.86), (0.7, -0.03, 0.675)], 0.0035, "fabric #b9a77e", 4)
    ball(0.012, (0, -0.012, 0.86), BRASS, sides=8, rows=4)

with prop("elements"):
    card("elements", 1.72, 1.0, (0, -0.006, 0), bow=0.012)
    for z in (-0.51, 0.51):
        box((1.76, 0.016, 0.028), (0, -0.014, z), OAK, 0.004)
with prop("timeline"):
    card("timeline", 3.3, 0.42, (0, -0.006, 0), n=(9, 1), spot=lambda u, v: ((u - 0.5) * 3.3, -0.004 * (1 + math.sin(u * 23)), (v - 0.5) * 0.42))
    for x in (-1.62, 0, 1.62):
        for z in (-0.2, 0.2):
            pin(x, -0.008, z)

for name, w, turn in (("cell", 0.62, 0.8), ("pythagoras", 0.62, -0.7), ("flower", 0.62, 0.5)):
    with prop(name):
        h = w * 590 / 420
        card(name, w, h, (0, -0.004, 0), (0, turn, 0), curl=0.03)
        for sx in (-1, 1):
            tape(sx * (w / 2 - 0.02), -0.006, h / 2 - 0.008, sx * 40)
with prop("planets"):
    frame(0.6, 0.6 * 590 / 420, (0, 0, 0), "wood #3a2a22", 0.03, 0.024)
    card("planets", 0.6, 0.6 * 590 / 420, (0, -0.012, 0))

# Drawings pegged to two strings
with prop("drawings"):
    for row, (z0, order) in enumerate(((0.52, (3, 1, 6, 8, 5)), (0.0, (7, 2, 4)))):
        long = 1.42
        sag = lambda x: z0 - 0.055 * (1 - (x / long) ** 2)
        pipe([(x, -0.03, sag(x)) for x in (long * (k / 4 - 1) for k in range(9))], 0.003, "fabric #cdbb90", 3)
        for s in (-1, 1):
            ball(0.013, (s * long, -0.02, z0), BRASS, sides=7, rows=4)
        for k, i in enumerate(order):
            x = (k - (len(order) - 1) / 2) * 0.53 + rnd.uniform(-0.03, 0.03) - (0.22 if row else 0)
            w, h = 0.3, 0.39
            turn = rnd.uniform(-3, 3)
            card(f"art-{i}", w, h, (x, -0.036, sag(x) - h / 2 + 0.012), (rnd.uniform(-4, 0), turn, rnd.uniform(-5, 5)), curl=0.02, bow=rnd.uniform(-0.012, 0.018))
            for s in (-1, 1):
                box((0.012, 0.016, 0.055), (x + s * 0.09, -0.04, sag(x) + 0.006), OAK, 0.003, (0, rnd.uniform(-8, 8), 0))

with prop("noticeboard"):
    frame(2.3, 1.08, (0, 0, 0), OAK, 0.045, 0.036, 0.006)
    box((2.3, 0.012, 1.08), (0, -0.006, 0), "card #b58a5a", 0)
    for cell, x, z, w, turn in (("play", -0.93, 0.18, 0.34, -2), ("football", -0.52, 0.24, 0.29, 3), ("chess", -0.6, -0.2, 0.27, -4), ("hours", -0.09, 0.3, 0.42, 1), ("menu", -0.19, -0.13, 0.28, 2), ("fair", 0.18, -0.24, 0.27, -5), ("cat", 0.4, 0.22, 0.27, 4), ("band", 0.72, -0.17, 0.28, 2), ("award", 0.83, 0.33, 0.36, -2), ("page-test", 0.98, -0.28, 0.21, 7),
                                ("photo-0", 0.45, -0.33, 0.12, -9), ("photo-2", 0.53, -0.18, 0.12, 6), ("month", -0.97, -0.34, 0.2, 3), ("photo-1", -0.28, 0.42, 0.1, 8), ("sticker-0", 0.11, 0.05, 0.07, 9), ("sticker-4", 1.08, 0.03, 0.06, -8)):
        h = w * CELLS[cell][3] / CELLS[cell][2]
        y = -0.014 - rnd.uniform(0, 0.007)
        card(cell, w, h, (x, y, z), (0, turn, 0), curl=0.0 if w < 0.15 else rnd.uniform(0.012, 0.045))
        pin(x + rnd.uniform(-0.03, 0.03), y, z + h / 2 - 0.02)
    for x, z, c in ((0.02, -0.02, "#e3c65a"), (-0.4, 0.02, "#d98a80"), (0.62, 0.45, "#a9c4b8")):
        box((0.075, 0.001, 0.075), (x, -0.024, z), f"paper {c}", 0, (0, rnd.uniform(-9, 9), 0))

for name, w, h in (("class", 0.95, 0.27), ("lounge", 0.95, 0.27), ("exit", 0.56, 0.2)):
    with prop(f"sign-{name}"):
        box((w + 0.02, 0.018, h + 0.02), (0, -0.009, 0), "gloss #d9cfb6", 0.004)
        card(name, w, h, (0, -0.0195, 0))
        for s in (-1, 1):
            ball(0.008, (s * (w / 2 - 0.015), -0.02, 0), BRASS, sides=7, rows=4)
with prop("fire-action"):
    box((0.27, 0.01, 0.35), (0, -0.005, 0), "gloss #d9cfb6", 0.003)
    card("fire", 0.26, 0.34, (0, -0.011, 0))
with prop("month"):
    card("month", 0.36, 0.456, (0, -0.005, 0), curl=0.02)
    box((0.37, 0.012, 0.018), (0, -0.007, 0.225), "metal #8f9695", 0.003)
with prop("award"):
    frame(0.36, 0.26, (0, 0, 0), WALNUT, 0.022, 0.018)
    card("award", 0.36, 0.26, (0, -0.008, 0))
with prop("lost-sign"):
    card("lost", 0.32, 0.178, (0, -0.002, 0), (0, -2, 0), curl=0.01)

# An exercise book, in any colour
with prop("exercise-book"):
    for k in (-1, 1):
        box((0.17, 0.225, 0.0015), (0, 0, 0.0055 + k * 0.0045), "leather #ffffff", 0, (0, 0, k * 0.6))
    box((0.164, 0.219, 0.008), (0.002, 0, 0.0055), "paper #e2d9c2", 0)
    box((0.018, 0.226, 0.0115), (-0.0775, 0, 0.0056), "leather #3a3538", 0.001)
    box((0.09, 0.055, 0.0006), (0.012, 0.045, 0.0111), "paper #efe8d8", 0)
    for y in (0.055, 0.04):
        box((0.066, 0.0015, 0.0008), (0.012, y, 0.0112), "paper #6d6a78", 0)

# Lying: they face up, their lower edge to the front
FLAT = (-90, 0, 0)
with prop("open-book"):
    for s, cell in ((-1, "page-text"), (1, "page-sum")):
        thick = lambda u, v, s=s: (s * (0.002 + u * 0.19) if s > 0 else -0.002 - (1 - u) * 0.19, (v - 0.5) * 0.26, 0.008 + 0.017 * math.sin(min(1, (u if s > 0 else 1 - u) * 1.25 + 0.12) * math.pi) ** 0.7 * (1 - 0.3 * (u if s > 0 else 1 - u)))
        card(cell, 1, 1, (0, 0, 0), n=(5, 1), spot=thick)
        outline = [thick((k / 5 if s > 0 else 1 - k / 5), 0) for k in range(6)]
        for y in (0, 1):
            side = [(x, (y - 0.5) * 0.26, z) for x, _, z in outline]
            foot = [(x, (y - 0.5) * 0.26, 0.004) for x, _, _ in outline]
            put(side + foot, [((k, k + 1, k + 7, k + 6) if (s > 0) == (y == 1) else (k + 6, k + 7, k + 1, k)) for k in range(5)], "paper #e2d9c2")
    box((0.396, 0.272, 0.005), (0, 0, 0.0025), "leather #35594f", 0.001)
with prop("sheet-sum"):
    card("page-sum", 0.2, 0.272, (0, 0, 0.002), FLAT, curl=0.006)
with prop("sheet-test"):
    card("page-test", 0.2, 0.272, (0, 0, 0.002), FLAT, curl=0.008)
with prop("rug"):
    card("rug", 2.2, 1.52, (0, 0, 0.012), FLAT, n=(6, 4), spot=lambda u, v: ((u - 0.5) * 2.2, -0.0015 * (1 + math.sin(u * 9 + v * 5)), (v - 0.5) * 1.52))
    for s in (-1, 1):
        for k in range(30):
            x, z, lean = s * 1.1, (k / 29 - 0.5) * 1.47, rnd.uniform(-0.02, 0.02)
            put([(x, z - s * 0.014, 0.008), (x + s * 0.055, z + lean, 0.004), (x, z + s * 0.014, 0.008)], [(0, 1, 2)], "fabric #d8c9a4")

# Rows of books. The front of each is round
for name, seed in (("a", 1), ("b", 2)):
    with prop(f"books-{name}"):
        long, high, x = 0.79, 0.222, 0.0
        for i, part in enumerate(widths(seed)):
            w, h, d = part * long, high * (0.82 + 0.18 * random.Random(seed * 50 + i).random()), 0.15 + 0.03 * random.Random(seed * 70 + i).random()
            mid = (x + w / 2) - long / 2
            u0, u1 = x / long, (x + w) / long
            curve = [(-0.5, 0.0), (-0.28, 0.008), (0.28, 0.008), (0.5, 0.0)]
            points, uv = [], []
            for z, v in ((0, 0), (h, 1)):
                for t, out in curve:
                    points.append((mid + t * (w - 0.001), -d / 2 - out, z))
                    uv.append(on(f"spines-{name}", u0 + (u1 - u0) * (t + 0.5), v))
            faces = [(k, k + 1, k + 5, k + 4) for k in range(3)]
            put(points, faces, f"spines-{name}", [[uv[c] for c in f] for f in faces])
            back = [(mid + s * (w - 0.001) / 2, y, z) for z in (0, h) for s, y in ((-1, -d / 2), (1, -d / 2), (1, d / 2), (-1, d / 2))]
            put(back, [(1, 2, 6, 5), (3, 0, 4, 7)], "leather #6b4a3a")
            put(back, [(4, 5, 6, 7), (2, 3, 7, 6)], "paper #ddd2b6")
            x += w
