# What stands in the classroom and is not a scan.
import math
import random

from make import ball, box, card, corners, lathe, loft, moved, pipe, plate, prop, put, rod, rounded, sweep

OAK, PINE, WALNUT, IRON, BRASS, STEEL = "wood #9c7a54", "wood #b0906a", "wood #64493a", "dull #3b3f3e", "metal #b58c48", "metal #c9cdcc"
PAPER = "paper #e9e1cd"
rnd = random.Random(3)

# A desk with a shelf for books under its top, on bent steel tube. You sit at its front
with prop("desk"):
    plate(1.2, 0.56, 0.02, (0, 0, 0.72), "wood #a88660", 0.035, 0.005)
    plate(1.185, 0.545, 0.012, (0, 0, 0.709), WALNUT, 0.03, 0.002)
    box((0.36, 0.016, 0.003), (0, 0.235, 0.7395), "wood #5c3b26", 0)
    rod(0.026, 0.003, (0.52, 0.225, 0.7385), "metal #8a744a", sides=14)
    rod(0.019, 0.0035, (0.52, 0.225, 0.7388), "gloss #1d1b1e", sides=12)
    FRAME = "chipped #64756b"
    box((0.94, 0.34, 0.008), (0, 0.02, 0.6), FRAME, 0)
    box((0.94, 0.008, 0.11), (0, 0.19, 0.652), FRAME, 0)
    for s in (-1, 1):
        box((0.008, 0.34, 0.11), (s * 0.47, 0.02, 0.652), FRAME, 0)
        pipe([(s * 0.52, -0.2, 0.708), (s * 0.545, -0.235, 0.012), (s * 0.545, 0.235, 0.012), (s * 0.52, 0.2, 0.708)][:: s], 0.0135, FRAME, 7, 0.045)
        box((0.03, 0.44, 0.012), (s * 0.518, 0, 0.703), FRAME, 0.002)
        for y in (-0.19, 0.19):
            box((0.032, 0.05, 0.022), (s * 0.545, y, 0.011), "rubber #262626", 0)
        pipe([(s * 0.535, -0.12, 0.62), (s * 0.575, -0.12, 0.62), (s * 0.58, -0.12, 0.65)], 0.005, STEEL, 5)
    pipe([(-0.53, 0.2, 0.33), (0.53, 0.2, 0.33)], 0.011, FRAME, 7)
    for x, w, h, c, t in ((-0.28, 0.21, 0.035, "#8d3f35", 6), (-0.27, 0.19, 0.025, "#2f5a5c", -4), (0.25, 0.23, 0.02, "#c0a15e", 3)):
        box((w, 0.27, h), (x, -0.02 if h > 0.03 else -0.04, 0.605 + h / 2 + (0.036 if t == -4 else 0)), f"leather {c}", 0, (0, 0, t))

# The blackboard: a moulded frame, a trough full of chalk dust, and what lies in it. Its slate is drawn by class-furniture.ts
W, H = 4.2, 2.62
with prop("blackboard"):
    for s in (-1, 1):
        for wide, deep, out, paint in ((0.12, 0.05, 0.0, "wood #6e5040"), (0.03, 0.068, 0.0, "wood #7c5d49")):
            at = wide / 2 + out
            edge = 0.006 if wide < 0.1 else 0
            box((W + 2 * (out + wide), deep, wide), (0, -deep / 2, s * (H / 2 + at)), paint, edge)
            box((wide, deep, H + 2 * out), (s * (W / 2 + at), -deep / 2, 0), paint, edge)
        for z in (-1, 0, 1):
            rod(0.011, 0.004, (s * (W / 2 + 0.058), -0.05, z * (H / 2 - 0.2)), BRASS, (90, 0, 0), sides=8)
    z = -H / 2 - 0.045
    box((3.7, 0.13, 0.022), (0, -0.115, z), "wood #6e5040", 0.004)
    box((3.7, 0.016, 0.045), (0, -0.182, z + 0.012), "wood #7c5d49", 0.005)
    box((3.4, 0.09, 0.002), (0.05, -0.125, z + 0.012), "paper #cfcabd", 0)
    for x in (-1.6, -0.55, 0.55, 1.6):
        box((0.03, 0.1, 0.07), (x, -0.1, z - 0.04), "wood #5e4535", 0.004)
    for x, c, long in ((-1.2, "#f2eee2", 0.08), (-1.08, "#f2eee2", 0.045), (-1.0, "#e6c15f", 0.07), (-0.86, "#d98a80", 0.06), (-0.3, "#f2eee2", 0.03), (0.9, "#8fb7c2", 0.065), (1.02, "#f2eee2", 0.075)):
        rod(0.0065, long, (x, -0.13 - rnd.random() * 0.02, z + 0.019), f"paper {c}", (90, 0, 60 + rnd.random() * 60), sides=5)
    for x, turn in ((0.35, 8), (1.45, -14)):
        box((0.15, 0.055, 0.022), (x, -0.125, z + 0.045), "wood #a9793f", 0.006, (0, 0, turn))
        box((0.15, 0.055, 0.022), (x, -0.125, z + 0.023), "carpet #59545a", 0.003, (0, 0, turn))
    # A screen rolled up in its case, above
    z = H / 2 + 0.17
    rod(0.036, 2.4, (-1.2, -0.12, z), "gloss #d8d3c5", (0, 90, 0), sides=12)
    box((2.36, 0.012, 0.03), (0, -0.12, z - 0.045), "rubber #2a2829", 0.003)
    for s in (-1, 1):
        rod(0.041, 0.03, (s * 1.215 - 0.015, -0.12, z), "gloss #35393b", (0, 90, 0), sides=12)
        box((0.03, 0.1, 0.03), (s * 1.1, -0.05, z + 0.02), IRON, 0.003)
    pipe([(0.3, -0.12, z - 0.055), (0.3, -0.122, z - 0.2)], 0.0022, PAPER, 4)
    rod(0.012, 0.035, (0.3, -0.122, z - 0.235), OAK, sides=7, top=0.008)

# The big wooden tools for drawing on it
with prop("board-tools"):
    box((0.055, 0.008, 1.0), (-0.36, -0.012, 0), "wood #caa264", 0.002)
    for k in range(11):
        box((0.028 if k % 5 == 0 else 0.016, 0.0012, 0.0035), (-0.37, -0.0165, -0.48 + k * 0.096), "paint #37291f", 0)
    a, b, c = (-0.22, -0.42), (0.36, -0.42), (-0.22, 0.42)
    for p, q in ((a, b), (b, c), (c, a)):
        long = math.dist(p, q)
        box((long + 0.03, 0.01, 0.055), ((p[0] + q[0]) / 2, -0.013, (p[1] + q[1]) / 2), "wood #c2985a", 0.003, (0, math.degrees(-math.atan2(q[1] - p[1], q[0] - p[0])), 0))
    for x, z in ((-0.36, 0.47), (-0.2, 0.4)):
        rod(0.006, 0.035, (x, 0, z), IRON, (90, 0, 0), sides=6)

with prop("globe"):
    lathe([(0.105, 0), (0.108, 0.012), (0.09, 0.022), (0.04, 0.03), (0.022, 0.05), (0.016, 0.075), (0.02, 0.085), (0.012, 0.1)], (0, 0, 0), WALNUT, 16)
    with moved((0, 0, 0.285), (0, 23.5, 20)):
        n, rows, r = 20, 10, 0.155
        spot = lambda u, v: (-r * math.sin(math.pi * v) * math.cos(math.tau * u), r * math.sin(math.pi * v) * math.sin(math.tau * u), -r * math.cos(math.pi * v))
        card("world", 1, 1, (0, 0, 0), n=(n, rows), spot=lambda u, v: spot(u, 0.004 + 0.992 * v))
        sweep([(0.176 * math.cos(a), 0, 0.176 * math.sin(a)) for a in (math.radians(-96 + 192 * i / 12) for i in range(13))], [(-0.009, -0.003), (0.009, -0.003), (0.009, 0.003), (-0.009, 0.003)], BRASS, up=(0, 1, 0))
        rod(0.004, 0.36, (0, 0, -0.18), BRASS, sides=6)
    pipe([(0, 0, 0.095), (0.01, 0, 0.115)], 0.009, BRASS, 8)

with prop("banker-lamp"):
    lathe([(0.085, 0), (0.087, 0.01), (0.07, 0.022), (0.02, 0.03), (0.012, 0.05), (0.009, 0.28), (0.014, 0.29), (0, 0.3)], (0, 0, 0), BRASS, 16)
    pipe([(-0.09, 0, 0.27), (0.09, 0, 0.27)], 0.006, BRASS, 6)
    half = [(0.075 * math.cos(a), 0.062 * math.sin(a)) for a in (math.radians(200 - 220 * i / 9) for i in range(10))]
    shell = half + [(x * 0.92, z * 0.9 - 0.004) for x, z in half[::-1]]
    loft([[(x, y * k, 0.262 + z * k) for y, z in shell] for x, k in ((-0.135, 0.72), (-0.125, 0.95), (0, 1), (0.125, 0.95), (0.135, 0.72))], "gloss #2c5a45")
    pipe([(0.03, -0.045, 0.25), (0.03, -0.047, 0.19)], 0.0015, BRASS, 4)

with prop("apple"):
    ball(0.04, (0, 0, 0.036), "gloss #b03a2c", (1, 1, 0.94), 12, 8, lambda p: p * (1 - 0.32 * math.exp(-((1 - abs(p.z)) / 0.12) ** 2 * 3) * (1 if p.z > 0 else 0.5)))
    pipe([(0, 0, 0.055), (0.004, 0, 0.075), (0.01, 0, 0.088)], 0.002, WALNUT, 5)

with prop("microscope"):
    BLACK = "gloss #26292b"
    box((0.13, 0.05, 0.026), (0, 0.06, 0.013), BLACK, 0.007)
    for s in (-1, 1):
        box((0.035, 0.16, 0.022), (s * 0.048, -0.02, 0.011), BLACK, 0.007)
    sweep(rounded([(0, 0.055, 0.02), (0, 0.075, 0.12), (0, 0.095, 0.22), (0, 0.03, 0.3)], 0.07), [(-0.016, -0.012), (0.016, -0.012), (0.016, 0.012), (-0.016, 0.012)], BLACK)
    box((0.1, 0.1, 0.01), (0, -0.015, 0.125), BLACK, 0.003)
    box((0.06, 0.022, 0.002), (0.004, -0.02, 0.131), "gloss #bcd0cf", 0)
    rod(0.02, 0.008, (0, -0.02, 0.08), STEEL, (38, 0, 0), sides=12)
    with moved((0, -0.02, 0.15), (-14, 0, 0)):
        lathe([(0.006, 0), (0.009, 0.012), (0.011, 0.035), (0.019, 0.045), (0.02, 0.065), (0.014, 0.07), (0.0145, 0.17), (0.012, 0.172), (0.012, 0.2), (0.016, 0.203), (0.016, 0.22), (0, 0.221)], (0, 0, 0), BRASS, 12)
        rod(0.007, 0.03, (0.012, 0, 0.045), STEEL, (0, 130, 0), sides=8)
    for s in (-1, 1):
        rod(0.022, 0.014, (s * 0.017, 0.085, 0.19), BRASS, (0, s * 90, 0), sides=12, edge=0.003)
        rod(0.012, 0.012, (s * 0.017, 0.082, 0.15), BRASS, (0, s * 90, 0), sides=10)

# Glass is painted: a pale skin, and what is in it
GLASS = "glass #c4d6d3"


def flask(x, y, z, r, color, kind):
    if kind == "cone":
        lathe([(r, 0), (r, 0.004), (r * 0.5, r * 1.15)], (x, y, z), f"glass {color}", 7)
        lathe([(r * 0.5, 0), (r * 0.3, r * 0.5), (r * 0.3, r * 1.1), (r * 0.36, r * 1.14)], (x, y, z + r * 1.15), GLASS, 7)
    elif kind == "round":
        ball(r, (x, y, z + r), f"glass {color}", sides=8, rows=5)
        lathe([(r * 0.3, 0), (r * 0.3, r * 1.2), (r * 0.38, r * 1.25)], (x, y, z + r * 1.9), GLASS, 7)
    else:
        lathe([(r, 0), (r, r * 1.5)], (x, y, z), f"glass {color}", 7)
        lathe([(r, 0), (r, r * 0.9), (r * 1.06, r * 0.95)], (x, y, z + r * 1.5), GLASS, 7)


with prop("flasks"):
    flask(-0.13, 0.02, 0, 0.05, "#3f8f8c", "cone")
    flask(0.13, 0.03, 0, 0.042, "#cf8a35", "jar")
    lathe([(0.045, 0), (0.05, 0.01), (0.03, 0.012), (0.03, 0.03)], (0.01, 0.03, 0), IRON, 10)
    flask(0.01, 0.03, 0.02, 0.045, "#b84a45", "round")
    box((0.2, 0.05, 0.012), (0.02, -0.07, 0.006), PINE, 0.002)
    box((0.2, 0.05, 0.01), (0.02, -0.07, 0.07), PINE, 0.002)
    for s in (-1, 1):
        box((0.01, 0.05, 0.075), (0.02 + s * 0.095, -0.07, 0.037), PINE, 0.002)
    for i, c in enumerate(("#c4d6d3", "#d9b64a", "#4a8a9c", "#c4d6d3", "#8a5a94")):
        lathe([(0.004, 0), (0.008, 0.006), (0.008, 0.11), (0.0095, 0.112)], (-0.05 + i * 0.035, -0.07, 0.013), f"glass {c}", 7)

# A cupboard full of science, with glazed doors above and drawers below
with prop("cupboard"):
    w, d, h = 1.16, 0.42, 1.98
    box((w - 0.04, d - 0.03, 0.08), (0, 0, 0.04), WALNUT, 0)
    for s in (-1, 1):
        box((0.028, d, h - 0.12), (s * (w / 2 - 0.014), 0, 0.07 + (h - 0.12) / 2), OAK, 0.003)
    box((w, 0.014, h - 0.12), (0, d / 2 - 0.007, 0.07 + (h - 0.12) / 2), "wood #6b5140", 0)
    for z in (0.08, 0.7, 1.12, 1.52):
        box((w - 0.05, d - 0.03, 0.022), (0, 0.005, z), OAK, 0.002)
    box((w + 0.05, d + 0.04, 0.03), (0, -0.01, h - 0.045), OAK, 0.006)
    box((w + 0.02, d + 0.02, 0.03), (0, -0.005, h - 0.075), WALNUT, 0.006)
    for s in (-1, 1):
        x = s * w / 4
        box((w / 2 - 0.034, 0.02, 0.17), (x, -d / 2 + 0.004, 0.6), OAK, 0.005)
        box((w / 2 - 0.034, 0.02, 0.4), (x, -d / 2 + 0.004, 0.3), OAK, 0.005)
        box((w / 2 - 0.15, 0.012, 0.28), (x, -d / 2 - 0.008, 0.3), "wood #8a6a4a", 0.005)
        ball(0.014, (x, -d / 2 - 0.02, 0.6), BRASS, sides=8, rows=5)
        ball(0.014, (s * 0.05, -d / 2 - 0.02, 0.36), BRASS, sides=8, rows=5)
        with moved((s * (w / 2 - 0.03), -d / 2 + 0.004, 0), (0, 0, s * -38 if s > 0 else 0)):  # one door stands open
            m, wide = -s * (w / 4 - 0.02), w / 2 - 0.036
            for z, hh in ((0.745, 0.05), (1.88, 0.05), (1.32, 0.02)):
                box((wide, 0.02, hh), (m, 0, z), OAK, 0.004)
            for k in (-1, 1):
                box((0.045, 0.022, 1.18), (m + k * (wide / 2 - 0.022), 0, 1.312), OAK, 0.004)
            box((0.018, 0.018, 1.12), (m, 0, 1.312), OAK, 0.003)
            ball(0.013, (m - s * (wide / 2 - 0.022), -0.022, 1.25), BRASS, sides=8, rows=5)
    for x, z, s_ in ((0.02, 1.131, 1), (0.42, 1.531, 0.8)):  # stones
        ball(0.06 * s_, (x, 0.02, z + 0.04 * s_), "stone #8d8478" if s_ == 1 else "stone #9c6f5a", (1.2, 0.8, 0.8), 8, 5, lambda p: p * (0.8 + 0.4 * rnd.random()))
    for i in range(4):
        box((0.22, 0.3, 0.035), (0.05, 0.02, 1.55 + i * 0.037), ("leather #6d4a63", "leather #c0a15e", "leather #35594f", "leather #a34a3c")[i], 0.003, (0, 0, i * 5 - 8))

# Drawers of plastic, the kind every school has
with prop("trays"):
    w, d, h, cols, rows_ = 1.05, 0.4, 0.8, 3, 5
    box((w, d, 0.025), (0, 0, h - 0.0125), PINE, 0.005)
    box((w, d, 0.025), (0, 0, 0.07), PINE, 0.002)
    box((w, 0.012, h - 0.08), (0, d / 2 - 0.006, 0.06 + (h - 0.08) / 2), "wood #94704a", 0)
    for i in range(cols + 1):
        box((0.02, d, h - 0.08), ((i / cols - 0.5) * (w - 0.02), 0, 0.06 + (h - 0.08) / 2), PINE, 0.003)
    for s in (-1, 1):
        box((0.05, d - 0.04, 0.06), (s * (w / 2 - 0.06), 0, 0.03), PINE, 0.004)
    colors = ("#3f5f62", "#a98a4c", "#96594c", "#53665a", "#8a867c")
    for i in range(cols):
        for k in range(rows_):
            if (i, k) == (1, 4):
                continue  # somebody has it
            out = {(0, 3): 0.13, (2, 1): 0.05}.get((i, k), rnd.random() * 0.012)
            x, z, y = ((i + 0.5) / cols - 0.5) * (w - 0.02), 0.09 + k * 0.137, -d / 2 + 0.012 - out
            tw, th, c = (w - 0.02) / cols - 0.036, 0.105, f"gloss {colors[(i * 2 + k * 3) % 5]}"
            box((tw, 0.008, th), (x, y, z + th / 2), c, 0.003)
            box((tw * 0.34, 0.012, 0.022), (x, y - 0.008, z + th - 0.018), c, 0.004)
            box((0.09, 0.002, 0.03), (x, y - 0.005, z + 0.035), PAPER, 0)
            if out > 0.03:
                for s in (-1, 1):
                    box((0.006, 0.3, th), (x + s * (tw / 2 - 0.003), y + 0.15, z + th / 2), c, 0)
                box((tw - 0.012, 0.29, 0.006), (x, y + 0.15, z + 0.06), PAPER, 0)

# A low open bookcase; its books come from the sheet
with prop("low-shelf"):
    w, d, h = 1.7, 0.3, 0.8
    for i in range(3):
        box((0.026, d, h - 0.03), ((i - 1) * (w / 2 - 0.013), 0, (h - 0.03) / 2), OAK, 0.003)
    box((w + 0.03, d + 0.02, 0.028), (0, -0.005, h - 0.014), OAK, 0.006)
    box((w - 0.03, 0.01, h - 0.03), (0, d / 2 - 0.005, (h - 0.03) / 2), "wood #6b5140", 0)
    for z in (0.075, 0.43):
        box((w - 0.03, d - 0.012, 0.022), (0, 0.004, z), OAK, 0.002)
    box((w - 0.03, 0.02, 0.06), (0, -d / 2 + 0.03, 0.034), OAK, 0)

# The skeleton: everybody calls it Kevin
BONE, DARK = "paint #d9cdb0", "paint #2b231d"


def bone(a, b, r, knobs=1.7, sides=5, mid=None):
    line = [a, *(mid or []), b]
    line = rounded(line, 0.1, 2) if mid else [tuple(p + (q - p) * t for p, q in zip(a, b)) for t in (0, 0.14, 0.86, 1)]
    pipe(line, r, BONE, sides, size=lambda t: 1 + (knobs - 1) * (abs(2 * t - 1) > 0.9))


with prop("skeleton"):
    lathe([(0.21, 0), (0.21, 0.02), (0.19, 0.035), (0.03, 0.05), (0.02, 0.09)], (0, 0.12, 0), IRON, 14)
    pipe([(0, 0.12, 0.04), (0, 0.13, 1.66), (0, 0.06, 1.72), (0, 0.012, 1.69)], 0.009, IRON, 6, 0.06)
    spine = lambda t: (0, 0.035 + 0.028 * math.sin(t * 5.4 + 0.5), 0.9 + t * 0.57)
    for i in range(12):
        t = i / 11
        x, y, z = spine(t)
        rod(0.021 - 0.007 * t, 0.036, (x, y, z), BONE, sides=5)
        box((0.05 - 0.02 * t, 0.012, 0.008), (0, y + 0.02, z + 0.012), BONE, 0)
    for i in range(10):  # ribs hang down to the front
        t = i / 9
        z, wide, deep = 1.365 - t * 0.27, 0.07 + 0.07 * math.sin(0.35 + t * 1.9), 0.075 + 0.035 * math.sin(0.3 + t * 2)
        reach, fall = (1.0 if i < 7 else 1.0 - (i - 6) * 0.17), 0.05 + 0.045 * t
        for s in (-1, 1):
            arc = [math.pi * reach * k / 5 for k in range(6)]
            pipe([(s * wide * math.sin(a) ** 0.8, 0.045 - deep * (1 - math.cos(a)) * 0.82 + 0.02 * math.sin(a), z - fall * (1 - math.cos(a)) / 2 + (0.022 * max(0, a - 2.4) if i < 7 else 0)) for a in arc], 0.0066, BONE, 4)
    box((0.03, 0.012, 0.055), (0, -0.112, 1.31), BONE, 0.005, (-12, 0, 0))
    box((0.022, 0.01, 0.13), (0, -0.128, 1.215), BONE, 0.004, (-7, 0, 0))
    for s in (-1, 1):
        bone((s * 0.015, -0.1, 1.345), (s * 0.165, -0.005, 1.375), 0.007, 1.5, 6, [(s * 0.07, -0.09, 1.36)])
        loft([[(s * 0.065, 0.085, 1.33 + e), (s * 0.15, 0.06, 1.36 + e), (s * 0.165, 0.03, 1.355 + e), (s * 0.085, 0.09, 1.2 + e)][::1] for e in (0,)] + [[(s * 0.065, 0.093, 1.33), (s * 0.15, 0.068, 1.36), (s * 0.165, 0.038, 1.355), (s * 0.085, 0.098, 1.2)]], BONE)
        # Arms
        shoulder, elbow, wrist = (s * 0.18, 0.015, 1.345), (s * 0.215, 0.03, 1.06), (s * 0.225, -0.035, 0.825)
        ball(0.021, shoulder, BONE, sides=6, rows=3)
        bone(shoulder, elbow, 0.0105)
        bone((elbow[0] - 0.012, elbow[1], elbow[2]), (wrist[0] - 0.012, wrist[1], wrist[2]), 0.0068)
        bone((elbow[0] + 0.012, elbow[1], elbow[2]), (wrist[0] + 0.012, wrist[1], wrist[2]), 0.0062)
        ball(0.02, (s * 0.226, -0.038, 0.808), BONE, (1, 0.6, 0.8), 5, 2)
        for k in range(5):
            x = s * (0.226 + (k - 2) * 0.0115)
            long = (0.085, 0.145, 0.158, 0.148, 0.12)[k]
            pipe([(x, -0.04, 0.8), (x + s * (k - 2) * 0.004, -0.052, 0.8 - long * 0.5), (x + s * (k - 2) * 0.006, -0.078, 0.8 - long)], 0.0048, BONE, 3, size=lambda t: 1.25 - 0.5 * t)
        # The hip: a wing and a ring
        wing = [(s * 0.02, 0.055, 0.955), (s * 0.06, 0.06, 1.015), (s * 0.115, 0.03, 1.03), (s * 0.14, -0.03, 1.0), (s * 0.118, -0.05, 0.945), (s * 0.075, -0.01, 0.905)]
        loft([wing, [(x * 0.96, y - 0.013, z - 0.002) for x, y, z in wing]], BONE)
        pipe([(s * 0.1, -0.02, 0.93), (s * 0.06, -0.075, 0.885), (s * 0.012, -0.08, 0.87), (s * 0.03, -0.05, 0.82), (s * 0.07, 0.0, 0.81), (s * 0.095, 0.0, 0.87), (s * 0.1, -0.02, 0.93)], 0.011, BONE, 5)
        # Legs
        hip, knee, ankle = (s * 0.125, 0.0, 0.88), (s * 0.095, 0.0, 0.47), (s * 0.095, 0.02, 0.105)
        ball(0.023, (s * 0.1, -0.003, 0.895), BONE, sides=6, rows=3)
        bone(hip, knee, 0.0135, 1.9)
        bone((knee[0] - s * 0.006, knee[1], knee[2] - 0.02), (ankle[0] - s * 0.006, *ankle[1:]), 0.0115, 1.9)
        bone((knee[0] + s * 0.022, knee[1] + 0.012, knee[2] - 0.04), (ankle[0] + s * 0.02, *ankle[1:]), 0.0055)
        ball(0.02, (s * 0.095, -0.03, 0.475), BONE, (1, 0.5, 1.1), 5, 3)
        ball(0.028, (s * 0.095, 0.045, 0.085), BONE, (0.8, 1.3, 0.8), 6, 3)
        ball(0.026, (s * 0.097, -0.005, 0.085), BONE, (1, 1.2, 0.7), 6, 3)
        for k in range(5):
            x = s * (0.097 + (k - 2) * 0.014)
            pipe([(x * 0.99, -0.025, 0.082), (x + s * (k - 2) * 0.003, -0.085, 0.066), (x + s * (k - 2) * 0.004, -0.13 + k * 0.007, 0.056)], 0.0066, BONE, 3, size=lambda t: 1.3 - 0.55 * t)
    box((0.045, 0.02, 0.09), (0, 0.07, 0.95), BONE, 0.008, (12, 0, 0))
# Its head by itself: props.py may take corners out of the bones, but not out of the face
with prop("skull"):
    def skull(p):
        p = p.copy()
        if p.z < -0.1:
            p.y *= 1 + 0.12 * p.z
            p.x *= 1 + 0.42 * (p.z + 0.1)
        for sx in (-1, 1):  # eye sockets, and hollow temples
            hole = math.exp(-(((p.x - sx * 0.44) / 0.24) ** 2 + ((p.z + 0.2) / 0.22) ** 2)) * (p.y < 0)
            p.y += 0.42 * hole
            p.x -= sx * 0.13 * math.exp(-(((p.z + 0.25) / 0.3) ** 2 + ((p.y + 0.45) / 0.3) ** 2)) * (p.x * sx > 0.55)
        return p
    ball(0.082, (0, 0, 0.03), BONE, (0.92, 1.12, 1.0), 14, 9, skull)
    for s in (-1, 1):
        ball(0.0165, (s * 0.031, -0.062, 0.014), DARK, (1.05, 0.55, 0.95), 8, 4)
        pipe([(s * 0.066, 0.0, -0.012), (s * 0.063, -0.045, -0.012), (s * 0.036, -0.077, -0.018)], 0.0065, BONE, 5)
        pipe([(s * 0.056, -0.002, -0.02), (s * 0.052, -0.012, -0.066), (s * 0.034, -0.055, -0.088), (0, -0.079, -0.092)], 0.0095, BONE, 6, 0.03)
    ball(0.03, (0, -0.06, -0.03), BONE, (1.05, 0.75, 0.75), 8, 4)
    loft([[(0, -0.0925, 0.008), (-0.011, -0.088, -0.02), (0.011, -0.088, -0.02)], [(0, -0.07, 0.008), (-0.011, -0.07, -0.02), (0.011, -0.07, -0.02)]], DARK)
    box((0.045, 0.008, 0.004), (0, -0.079, -0.0545), DARK, 0)
    for k in range(5):  # every second tooth is a gap between two
        a = (k - 2) * 0.24
        box((0.009, 0.006, 0.027), (0.048 * math.sin(a), -0.035 - 0.05 * math.cos(a), -0.055), "gloss #e6dcc2", 0, (0, 0, math.degrees(a)))

# A sink for brushes and sponges
with prop("sink"):
    TILE, POT = "ceramic #dcdccd", "gloss #e8e4d8"
    box((0.95, 0.02, 0.62), (0, -0.01, 1.2), TILE, 0)
    box((0.97, 0.028, 0.022), (0, -0.014, 1.52), "gloss #3f6a5c", 0.004)
    for s in (-1, 1):
        box((0.02, 0.028, 0.62), (s * 0.48, -0.014, 1.2), "gloss #3f6a5c", 0.004)
        box((0.045, 0.38, 0.2), (s * 0.29, -0.23, 0.79), POT, 0.012)
        box((0.03, 0.36, 0.035), (s * 0.24, -0.2, 0.67), IRON, 0.004)
        pipe([(s * 0.1, -0.02, 1.0), (s * 0.1, -0.1, 1.0), (s * 0.1, -0.13, 0.965)], 0.0105, BRASS, 8, 0.03)
        rod(0.012, 0.03, (s * 0.1, -0.075, 1.005), BRASS, sides=8)
        for a in (0, 90):
            pipe([(s * 0.1 - 0.028 * math.cos(math.radians(a)), -0.075 - 0.028 * math.sin(math.radians(a)), 1.036), (s * 0.1 + 0.028 * math.cos(math.radians(a)), -0.075 + 0.028 * math.sin(math.radians(a)), 1.036)], 0.0065, BRASS, 6)
    box((0.625, 0.05, 0.2), (0, -0.4, 0.79), POT, 0.012)
    box((0.625, 0.045, 0.24), (0, -0.045, 0.81), POT, 0.012)
    box((0.56, 0.34, 0.02), (0, -0.22, 0.705), POT, 0)
    rod(0.022, 0.004, (0, -0.22, 0.715), STEEL, sides=10)
    pipe([(0, -0.22, 0.7), (0, -0.22, 0.5), (0, -0.1, 0.46), (0, -0.1, 0.56), (0, 0, 0.56)], 0.02, "metal #a9a48f", 8, 0.05)
    box((0.09, 0.06, 0.03), (-0.26, -0.06, 0.945), "carpet #d9b44a", 0.008, (0, 0, 12))
    lathe([(0.032, 0), (0.035, 0.09), (0.031, 0.09), (0.029, 0.01)], (0.26, -0.055, 0.93), "gloss #7d9aa0", 10)
    for k in range(3):
        a, long = k * 1.9, 0.13 + rnd.random() * 0.05
        x, y = 0.26 + 0.01 * math.cos(a), -0.055 + 0.01 * math.sin(a)
        tip = (x + 0.035 * math.cos(a), y + 0.02 * math.sin(a), 0.95 + long)
        pipe([(x, y, 0.95), tip], 0.0035, ("gloss #b45a48", PINE, "gloss #33646a")[k % 3], 4)
        ball(0.007, (tip[0], tip[1], tip[2] + 0.01), "carpet #5a4636", (1, 1, 2), 5, 3)

# The set that comes in when the teacher is ill
with prop("tv-cart"):
    CART = "dull #3a4246"
    for x in (-1, 1):
        for y in (-1, 1):
            box((0.03, 0.03, 1.06), (x * 0.36, y * 0.24, 0.62), CART, 0.004)
            rod(0.035, 0.022, (x * 0.36 - 0.011, y * 0.24, 0.035), "rubber #232323", (0, 90, 0), sides=10)
            box((0.036, 0.03, 0.05), (x * 0.36, y * 0.24, 0.075), STEEL, 0.004)
    for z in (0.2, 0.68, 1.15):
        box((0.76, 0.52, 0.02), (0, 0, z), CART, 0.004)
        box((0.76, 0.012, 0.045), (0, 0.255, z + 0.02), CART, 0.002)
    box((0.42, 0.3, 0.085), (-0.05, 0.0, 0.735), "gloss #26282b", 0.006)
    box((0.2, 0.004, 0.028), (-0.1, -0.151, 0.748), "gloss #0f1012", 0)
    for i, c in enumerate(("#c7c0ae", "#2e2c30", "#8a4a3c", "#2e2c30")):
        box((0.19, 0.105, 0.026), (0.02 + (i % 2) * 0.012, -0.02, 0.224 + i * 0.027), f"gloss {c}", 0.003, (0, 0, i * 9 - 12))
    pipe([(0.2, 0.2, 1.16), (0.27, 0.27, 0.9), (0.24, 0.28, 0.6), (0.3, 0.27, 0.3), (0.33, 0.3, 0.06), (0.5, 0.36, 0.008), (0.62, 0.3, 0.008)], 0.005, "rubber #1f1f21", 5, 0.12)

# Rolled up paper that missed the bin, and a plane that didn't
with prop("crumpled"):
    ball(0.042, (0, 0, 0.034), PAPER, sides=9, rows=6, bump=lambda p: p * (0.72 + 0.42 * rnd.random()))
with prop("paper-plane"):
    w, long = 0.085, 0.24
    for s in (-1, 1):
        for side in (1, -1):
            tri = [(0, -long / 2, 0.02), (s * w, long / 2, 0.035), (s * 0.008, long / 2, 0.02)]
            keel = [(0, -long / 2, 0.02), (s * 0.004, long / 2, 0.02), (0, long / 2, -0.03)]
            for t in (tri, keel):
                put(t if side > 0 else t[::-1], [(0, 1, 2)], PAPER)

# A canvas blind; `scale` makes it as long as it hangs down
with prop("blind"):
    rod(0.028, 2.3, (-1.15, -0.06, -0.03), "fabric #8d9c80", (0, 90, 0), sides=10)
    box((2.26, 0.006, 1.0), (0, -0.085, -0.53), "fabric #8d9c80", 0)
    rod(0.012, 2.26, (-1.13, -0.085, -1.03), OAK, (0, 90, 0), sides=8)
