# What the students dragged into the cellar, and what was there before them. Pictures and screens come on top in basement.ts.
import math
import random

import bpy
from mathutils import Vector, noise
from shapes import bar, begin, box, curve, lathe, mesh, rod, slab, tube

CHROME, BRASS, BLACK, STEEL = "metal #c4c8ca", "metal #b08a45", "gloss #1c1a1d", "dull #8f9697"
PINE, DARK, RUBBER = "wood #b28a5c", "wood #4a2e22", "rubber #1f1e20"
rnd = random.Random(7)


def corners(w, d, r, steps=3):
    out = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        out += [(sx * (w / 2 - r) + r * math.cos(math.radians(a + 90 * k / steps)), sy * (d / 2 - r) + r * math.sin(math.radians(a + 90 * k / steps))) for k in range(steps + 1)]
    return out


def pad(size, material, at, r=0.05, bulge=0.03, n=8, turn=(0, 0, 0), rough=0.008, piping=None):
    """A stuffed cushion: a box with round edges whose sides swell, uneven like everything people sit on."""
    half = [s / 2 for s in size]
    points, faces, known = [], [], {}

    def spot(p):
        key = tuple(round(v, 4) for v in p)
        if key not in known:
            inner = [max(-h + r, min(h - r, v * h)) for v, h in zip(p, half)]
            way = Vector([v * h - i for v, h, i in zip(p, half, inner)])
            q = Vector(inner) + (way.normalized() * r if way.length > 1e-6 else way)
            for axis in range(3):
                if abs(p[axis]) > 0.999:
                    a, b = (p[k] for k in range(3) if k != axis)
                    q[axis] += math.copysign(bulge * (1 - a * a) * (1 - b * b), p[axis])
            q += Vector([noise.noise(q * 6 + Vector((k * 9 + at[0], at[1], 0))) for k in range(3)]) * rough
            known[key] = len(points)
            points.append(q)
        return known[key]

    for axis in range(3):
        for s in (-1, 1):
            for i in range(n):
                for k in range(n):
                    quad = []
                    for a, b in ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)):
                        p = [0, 0, 0]
                        p[axis], p[(axis + 1) % 3], p[(axis + 2) % 3] = s, math.sin((a / n * 2 - 1) * math.pi / 2) ** 1, math.sin((b / n * 2 - 1) * math.pi / 2)
                        quad.append(spot(p))
                    faces.append(quad if s > 0 else quad[::-1])
    mesh(points, faces, material, at, turn, smooth=180)
    if piping:
        for s in (-1, 1):
            z = s * (half[2] - r * 0.45)
            tube([(x, y, z) for x, y in corners(size[0] + 0.004, size[1] + 0.004, r, 2)], 0.006, piping, 5, at, closed=True).rotation_euler = [math.radians(a) for a in turn]


# ---------- air hockey: the field is 1.1 by 2.1 m at 0.82 (HOCKEY in plan.ts) ----------
begin("hockey")
NAVY, RIM = "gloss #24425c", "gloss #e4ddcb"
box((1.1, 2.1, 0.03), "gloss #eef0ec", (0, 0, 0.805), 0)
box((1.2, 2.2, 0.2), NAVY, (0, 0, 0.69), 0.02, 2)
box((1.06, 2.02, 0.1), "dull #2a2c30", (0, 0, 0.55), 0.02)
for s in (-1, 1):
    # The rail: round on top, open where the goals are
    box((0.075, 2.25, 0.075), RIM, (s * 0.5875, 0, 0.827), 0.02, 3)
    box((0.012, 2.1, 0.03), CHROME, (s * 0.549, 0, 0.836), 0.003)
    for q in (-1, 1):
        box((0.42, 0.075, 0.075), RIM, (s * 0.39, q * 1.0875, 0.827), 0.02, 3)
        box((0.4, 0.012, 0.03), CHROME, (s * 0.35, q * 1.049, 0.836), 0.003)
        lathe([(0, 0.04), (0.055, 0.037), (0.075, 0.02), (0.078, -0.03), (0.07, -0.05), (0, -0.05)], "gloss #26282c", (s * 0.575, q * 1.075, 0.836), 16)
        # Legs like those of an old jukebox
        box((0.13, 0.17, 0.5), NAVY, (s * 0.44, q * 0.84, 0.27), 0.02, 2, top=1.25)
        box((0.15, 0.19, 0.05), CHROME, (s * 0.44, q * 0.84, 0.06), 0.012)
        lathe([(0.035, 0), (0.04, 0.012), (0.03, 0.035), (0, 0.035)], RUBBER, (s * 0.44, q * 0.84, 0), 10)
    # The goals: a dark slot, a lip and a tray for the puck
    box((0.36, 0.09, 0.012), "rubber #0d0c0d", (0, s * 1.095, 0.8), 0)
    box((0.36, 0.05, 0.05), NAVY, (0, s * 1.11, 0.84), 0.012, 2)
    box((0.34, 0.02, 0.1), "rubber #0d0c0d", (0, s * 1.1, 0.71), 0.004)
    box((0.4, 0.07, 0.02), CHROME, (0, s * 1.13, 0.645), 0.006)
    for x in (-0.2, 0.2):
        box((0.02, 0.07, 0.07), CHROME, (x, s * 1.13, 0.675), 0.006)
box((0.8, 1.6, 0.05), "dull #2a2c30", (0, 0, 0.2), 0.012)

begin("puck")
lathe([(0, 0), (0.031, 0), (0.035, 0.002), (0.035, 0.007), (0.031, 0.009), (0.022, 0.009), (0.02, 0.0078), (0, 0.0078)], "gloss #d8402f", sides=28)
begin("mallet")
lathe([(0, 0), (0.046, 0), (0.05, 0.004), (0.05, 0.018), (0.046, 0.024), (0.036, 0.022), (0.022, 0.024), (0.018, 0.034), (0.018, 0.052), (0.022, 0.06), (0.021, 0.07), (0.012, 0.076), (0, 0.077)], "gloss #f0ece2", sides=28, smooth=60)

# ---------- table football ----------
begin("football")
SIDE = "wood #6b4027"
box((1.36, 0.72, 0.02), "paint #3d6b49", (0, 0, 0.75), 0)
box((1.42, 0.78, 0.06), SIDE, (0, 0, 0.67), 0.01)
for s in (-1, 1):
    box((1.46, 0.03, 0.27), SIDE, (0, s * 0.385, 0.765), 0.006)
    box((0.03, 0.8, 0.27), SIDE, (s * 0.715, 0, 0.765), 0.006)
    box((1.48, 0.05, 0.014), "wood #a5764a", (0, s * 0.385, 0.907), 0.005)
    box((0.05, 0.82, 0.014), "wood #a5764a", (s * 0.715, 0, 0.907), 0.005)
    box((0.006, 0.22, 0.09), "rubber #0d0c0d", (s * 0.698, 0, 0.8), 0)
    box((0.004, 0.72, 0.002), "paint #e6e0d0", (s * 0.44, 0, 0.7605), 0)
    # Beads that count the goals
    bar((s * 0.735, -0.2, 0.86), (s * 0.735, 0.2, 0.86), 0.003, CHROME, sides=5)
    for i in range(8):
        lathe([(0.004, -0.012), (0.014, -0.008), (0.014, 0.008), (0.004, 0.012)], ("gloss #b8452f", "gloss #2f5f86")[s > 0], (s * 0.735, -0.18 + i * 0.026 + (i > 4) * 0.16, 0.86), 7, (90, 0, 0))
    for q in (-1, 1):
        box((0.09, 0.09, 0.64), SIDE, (s * 0.6, q * 0.29, 0.34), 0.008, top=1.25)
        lathe([(0.03, 0), (0.032, 0.012), (0.012, 0.03), (0, 0.03)], RUBBER, (s * 0.6, q * 0.29, 0), 8)
    box((1.1, 0.03, 0.07), SIDE, (0, s * 0.29, 0.24), 0.006)
box((0.004, 0.72, 0.002), "paint #e6e0d0", (0, 0, 0.7605), 0)
lathe([(0.088, 0), (0.092, 0)], "paint #e6e0d0", (0, 0, 0.7608), 20)
for i, count in enumerate((1, 2, 3, 3, 3, 3, 2, 1)):
    x, mine = -0.56 + i * 0.16, i in (0, 1, 3, 5)
    way, push = (-1 if mine else 1), (0.05, -0.04, 0.02, -0.06, 0.05, 0.0, -0.03, 0.04)[i]
    bar((x, -0.52 + push + (way < 0) * -0.06, 0.852), (x, 0.52 + push + (way > 0) * 0.06, 0.852), 0.008, CHROME, sides=6)
    lathe([(0, -0.055), (0.014, -0.05), (0.018, -0.02), (0.015, 0.02), (0.017, 0.045), (0.012, 0.055), (0, 0.055)], RUBBER, (x, way * 0.62 + push, 0.852), 8, (90, 0, 0))
    color = "gloss #b8452f" if mine else "gloss #2f5f86"
    lean = (12, -25, 8, 30, -14, 6, 22, -8)[i]
    for k in range(count):
        y = (k - (count - 1) / 2) * (0.62 / max(count, 2)) + push
        up = Vector((math.sin(math.radians(lean)), 0, math.cos(math.radians(lean))))
        at = lambda d: tuple(Vector((x, y, 0.852)) + up * d)
        box((0.022, 0.036, 0.055), color, at(-0.004), 0.005, turn=(0, lean, 0))
        box((0.018, 0.026, 0.045), "gloss #e8e0cc", at(-0.048), 0.004, turn=(0, lean, 0), top=1.2)
        lathe([(0, -0.014), (0.012, -0.007), (0.0125, 0.004), (0.006, 0.013), (0, 0.014)], "gloss #c99a74", at(0.037), 7, (0, lean, 0))
lathe([(0, -0.016), (0.012, -0.011), (0.016, 0), (0.012, 0.011), (0, 0.016)], "gloss #efe8d6", (0.09, 0.12, 0.777), 10)

# ---------- a wide arcade cabinet, 0.74 across ----------
begin("cabinet")
BODY = "gloss #2b2230"
side = [(0.38, 0), (0.38, 1.88), (-0.4, 1.88), (-0.33, 1.63), (-0.04, 1.52), (-0.18, 1.06), (-0.47, 0.965), (-0.49, 0.93), (-0.48, 0.86), (-0.31, 0.72), (-0.31, 0)]
for s in (-1, 1):
    slab([(-y, z) for y, z in side], 0.024, BODY, (s * 0.358, 0, 0), (0, 0, -90), rim="gloss #c8552f")
box((0.69, 0.03, 0.72), BODY, (0, -0.27, 0.36), 0)
box((0.69, 0.02, 1.84), BODY, (0, 0.35, 0.93), 0)
box((0.69, 0.72, 0.02), BODY, (0, 0.0, 1.86), 0)
box((0.69, 0.3, 0.028), "dull #37333c", (0, -0.325, 0.985), 0.004, turn=(18, 0, 0))
box((0.69, 0.03, 0.1), BODY, (0, -0.455, 0.89), 0.006)
box((0.69, 0.02, 0.24), BODY, (0, -0.375, 0.785), 0, turn=(-50, 0, 0))
box((0.69, 0.02, 0.5), "gloss #131114", (0, -0.06, 1.285), 0, turn=(-17, 0, 0))
for s in (-1, 1):
    box((0.05, 0.034, 0.48), BODY, (s * 0.32, -0.08, 1.285), 0.01, turn=(-17, 0, 0))
    box((0.012, 0.02, 0.24), CHROME, (s * 0.336, -0.366, 1.752), 0.004, turn=(15.6, 0, 0))
for z, y in ((1.515, -0.015), (1.062, -0.155)):
    box((0.69, 0.04, 0.03), BODY, (0, y, z), 0.008, turn=(-17, 0, 0))
box((0.69, 0.33, 0.02), BODY, (0, -0.18, 1.575), 0, turn=(-20.5, 0, 0))
for z, y in ((1.872, -0.392), (1.636, -0.326)):
    box((0.69, 0.02, 0.016), CHROME, (0, y, z), 0.004)
up = lambda x, y: (x, y, 0.997 + (y + 0.325) * 0.325)
for x, color in ((-0.22, "#a8332b"), (0.13, "#2f6f86")):
    a = up(x, -0.33)
    bar(a, (a[0], a[1] - 0.02, a[2] + 0.075), 0.006, CHROME, sides=6)
    lathe([(0, -0.021), (0.013, -0.017), (0.021, -0.004), (0.02, 0.009), (0.01, 0.019), (0, 0.021)], f"gloss {color}", (a[0], a[1] - 0.025, a[2] + 0.088), 10)
    lathe([(0.032, 0), (0.03, 0.006), (0, 0.006)], BLACK, a, 12, (18, 0, 0))
    for k, (dx, dy) in enumerate(((0.075, 0.03), (0.125, 0.045), (0.085, -0.03), (0.135, -0.015))):
        lathe([(0.02, 0), (0.02, 0.008), (0.014, 0.01), (0.012, 0.016), (0, 0.016)], f"gloss {color if k < 2 else '#d9a441'}", up(x + dx, -0.33 + dy), 10, (18, 0, 0))
lathe([(0.012, 0), (0.012, 0.007), (0, 0.008)], "gloss #e8e0cc", up(-0.03, -0.24), 8, (18, 0, 0))
lathe([(0.012, 0), (0.012, 0.007), (0, 0.008)], "gloss #e8e0cc", up(0.03, -0.24), 8, (18, 0, 0))
box((0.28, 0.012, 0.32), "dull #55545a", (0, -0.29, 0.4), 0.005)
for x in (-0.06, 0.06):
    box((0.06, 0.012, 0.09), BLACK, (x, -0.299, 0.47), 0.004)
    box((0.02, 0.01, 0.034), "gloss #d9702f", (x, -0.306, 0.48), 0.003)
    box((0.055, 0.008, 0.05), BLACK, (x, -0.298, 0.33), 0.004)
box((0.66, 0.6, 0.05), RUBBER, (0, 0.03, 0.025), 0)

# ---------- a jukebox with a round top; its lights are a picture ----------
begin("jukebox")
WAL = "wood #6d3f27"
half = [(0.42, 0.06), (0.42, 0.98)] + [(0.42 * math.cos(a), 0.98 + 0.5 * math.sin(a)) for a in (math.pi / 2 * k / 9 for k in range(1, 10))]
outline = [*half, *[(-x, z) for x, z in half[-2::-1]]]
slab(outline, 0.5, WAL, (0, 0.04, 0), smooth=40)
inner = [(x * 0.8, 0.12 + (z - 0.06) * 0.93) for x, z in outline]
for k, (grow, y, color, r) in enumerate(((0.97, -0.215, CHROME, 0.02), (0.76, -0.215, CHROME, 0.014))):
    ring = [(x * grow, y, 0.1 + (z - 0.06) * (0.985 if k == 0 else 0.87)) for x, z in outline]
    tube(ring, r, color, 6)
slab([(x * 0.86, 0.1 + (z - 0.06) * 0.93) for x, z in outline], 0.03, "gloss #241a1c", (0, -0.21, 0), smooth=40)
box((0.62, 0.05, 0.05), CHROME, (0, -0.235, 0.86), 0.014, 2)
box((0.56, 0.09, 0.12), "gloss #2b2024", (0, -0.24, 0.77), 0.02, 2, turn=(-24, 0, 0))
for i in range(10):
    box((0.03, 0.016, 0.028), "gloss #efe4c6", (-0.225 + i * 0.05, -0.292, 0.785), 0.005, turn=(-24, 0, 0))
    box((0.03, 0.016, 0.028), ("gloss #b8452f", "gloss #efe4c6")[i % 2], (-0.225 + i * 0.05, -0.279, 0.748), 0.005, turn=(-24, 0, 0))
for i in range(7):
    box((0.012, 0.012, 0.42), CHROME, (-0.24 + i * 0.08, -0.232, 0.42), 0.004)
for z in (0.2, 0.42, 0.64):
    box((0.56, 0.014, 0.014), CHROME, (0, -0.236, z), 0.004)
lathe([(0, 0.02), (0.05, 0.016), (0.07, 0), (0.07, -0.01)], CHROME, (0, -0.24, 0.42), 14, (90, 0, 0))
box((0.88, 0.56, 0.1), WAL, (0, 0.03, 0.05), 0.02, 2)
box((0.86, 0.03, 0.05), CHROME, (0, -0.255, 0.115), 0.01)

# ---------- a cooler with a glass door ----------
begin("cooler")
RED = "gloss #b5402f"
box((0.72, 0.62, 1.86), RED, (0, 0.02, 0.97), 0.03, 2)
box((0.68, 0.58, 0.08), BLACK, (0, 0.03, 0.04), 0)
box((0.72, 0.05, 0.27), RED, (0, -0.31, 1.75), 0.014, 2)
for x in (-0.325, 0.325):
    box((0.055, 0.05, 1.34), "dull #d5d2c8", (x, -0.315, 0.92), 0.01, 2)
for z in (0.27, 1.57):
    box((0.7, 0.05, 0.055), "dull #d5d2c8", (0, -0.315, z), 0.01, 2)
tube([(0.315, -0.34, 0.72), (0.315, -0.385, 0.75), (0.315, -0.385, 1.12), (0.315, -0.34, 1.15)], 0.012, CHROME, 7)
for i in range(6):
    box((0.6, 0.012, 0.01), BLACK, (0, -0.292, 0.11 + i * 0.022), 0)

# ---------- a television in a wooden case, from when they were furniture ----------
begin("console-tv")
CASE = "wood #7a4a2c"
for s in (-1, 1):
    box((0.03, 0.46, 0.66), CASE, (s * 0.495, 0.02, 0.45), 0.008)
    for q in (-1, 1):
        bar((s * 0.42, q * 0.15, 0.13), (s * 0.45, q * 0.19, 0), 0.02, DARK, 0.012, 8)
for z in (0.12, 0.78):
    box((1.03, 0.48, 0.03), CASE, (0, 0.02, z), 0.008)
box((0.98, 0.02, 0.64), "wood #3d271b", (0, 0.22, 0.45), 0)
box((0.68, 0.03, 0.62), "gloss #2a2526", (-0.14, -0.185, 0.45), 0.012, 2)
frame = corners(0.6, 0.48, 0.07, 3)
tube([(x - 0.14, -0.202, z + 0.45) for x, z in frame], 0.013, "gloss #15130f", 6, closed=True)
box((0.27, 0.03, 0.62), "wood #8c5a36", (0.345, -0.185, 0.45), 0.006)
box((0.21, 0.02, 0.24), "fabric #a58f66", (0.345, -0.203, 0.31), 0.004)
for i in range(6):
    box((0.21, 0.01, 0.006), DARK, (0.345, -0.216, 0.21 + i * 0.04), 0)
for z, r in ((0.68, 0.045), (0.54, 0.036)):
    lathe([(r, 0), (r * 1.02, 0.008), (r * 0.8, 0.014), (r * 0.42, 0.016), (r * 0.36, 0.034), (0, 0.036)], BRASS, (0.345, -0.2, z), 14, (90, 0, 0))
for s in (-1, 1):
    bar((0.02 * s, 0.05, 0.8), (0.24 * s, 0.1, 1.24), 0.0035, CHROME, sides=5)
lathe([(0.055, 0), (0.05, 0.02), (0.02, 0.035), (0, 0.036)], BLACK, (0, 0.05, 0.795), 12)

begin("console")
box((0.3, 0.22, 0.055), "gloss #cfc8b6", (0, 0, 0.036), 0.012, 2)
box((0.3, 0.22, 0.014), "gloss #4a454c", (0, 0, 0.008), 0.004)
box((0.13, 0.07, 0.05), "gloss #8b8478", (0, 0.03, 0.075), 0.008)
box((0.1, 0.02, 0.06), "gloss #7d3f56", (0, 0.03, 0.115), 0.004)
for x, color in ((-0.1, "#a8332b"), (0.1, "#4a454c")):
    box((0.03, 0.02, 0.012), f"gloss {color}", (x, -0.06, 0.066), 0.004)
for x in (-0.09, 0.09):
    box((0.05, 0.01, 0.018), BLACK, (x, -0.109, 0.03), 0.003)

begin("controller")
pts = curve([(-0.07, 0.03), (0, 0.022), (0.07, 0.03), (0.085, 0.0), (0.075, -0.05), (0.05, -0.045), (0.03, -0.012), (-0.03, -0.012), (-0.05, -0.045), (-0.075, -0.05), (-0.085, 0.0)], 3)
slab(pts, 0.026, "gloss #cfc8b6", (0, 0, 0.016), (-90, 0, 0), 0.007, steps=2, smooth=60)
box((0.026, 0.009, 0.006), BLACK, (-0.05, 0.004, 0.031), 0.002)
box((0.009, 0.026, 0.006), BLACK, (-0.05, 0.004, 0.031), 0.002)
for dx, dy, color in ((0.0, -0.011, "#d9a441"), (0.0, 0.011, "#2f6f86"), (-0.011, 0, "#4f7a45"), (0.011, 0, "#a8332b")):
    lathe([(0.0055, 0), (0.005, 0.005), (0, 0.006)], f"gloss {color}", (0.05 + dx, 0.004 + dy, 0.028), 7)

# ---------- a sofa of worn corduroy: two seats, deep and soft ----------
begin("cord-sofa")
CORD, PIPE = "carpet #a8703a", "fabric #8a5a2f"
box((1.92, 0.9, 0.18), CORD, (0, 0.03, 0.16), 0.03, 2)
for s in (-1, 1):
    pad((0.24, 0.94, 0.5), CORD, (s * 0.94, 0.0, 0.37), 0.09, 0.03, 8, piping=PIPE)
    pad((0.83, 0.74, 0.17), CORD, (s * 0.415, -0.09, 0.315), 0.055, 0.035, 9, rough=0.012, piping=PIPE)
    pad((0.82, 0.26, 0.52), CORD, (s * 0.415, 0.3, 0.63), 0.1, 0.05, 9, (12, 0, s * 1.5), 0.014)
    for q in (-1, 1):
        box((0.06, 0.06, 0.08), DARK, (s * 0.9, 0.03 + q * 0.38, 0.04), 0.006)
box((1.9, 0.16, 0.6), CORD, (0, 0.42, 0.4), 0.05, 2)

begin("mattress")  # on the pallets, 1.2 by 0.8
pad((1.18, 0.78, 0.15), "fabric #54707a", (0, 0, 0.075), 0.045, 0.022, 10, rough=0.012, piping="fabric #cfc4a8")
for x in (-0.3, 0, 0.3):
    for y in (-0.19, 0.19):
        lathe([(0.016, -0.004), (0.014, 0.004), (0, 0.006)], "fabric #cfc4a8", (x, y, 0.152 + 0.014 * (1 - abs(x))), 7)

begin("back-cushion")
pad((0.58, 0.18, 0.44), "fabric #ffffff", (0, 0, 0.22), 0.07, 0.05, 9, rough=0.016, piping="fabric #dddddd")

# ---------- a pallet, 1.2 by 0.8 by 0.144 ----------
begin("pallet")
for i in range(7):
    box((1.2, 0.09, 0.02), f"boards #{('b39468', 'a08259', 'bb9d72', 'a88a60')[i % 4]}", (rnd.uniform(-0.004, 0.004), -0.355 + i * 0.1183, 0.134), 0.004)
for y in (-0.35, 0, 0.35):
    box((1.2, 0.1, 0.02), "boards #94784f", (0, y, 0.01), 0.004)
    for x in (-0.53, 0, 0.53):
        box((0.14, 0.1, 0.082), "boards #a48558", (x, y, 0.061), 0.005)
for x in (-0.53, 0, 0.53):
    box((0.1, 0.8, 0.02), "boards #9c7f56", (x, 0, 0.112), 0.004)
begin("caster")
lathe([(0, -0.014), (0.03, -0.014), (0.036, -0.008), (0.036, 0.008), (0.03, 0.014), (0, 0.014)], RUBBER, (0, 0.012, 0.036), 12, (90, 0, 0))
box((0.05, 0.02, 0.05), STEEL, (0, 0, 0.055), 0.004)
box((0.07, 0.06, 0.006), STEEL, (0, 0, 0.081), 0)

# ---------- a drum for cable that became a table ----------
begin("drum")
for z, r, thick in ((0.7175, 0.52, 0.035), (0.0275, 0.46, 0.04)):
    n = 7
    for i in range(n):
        a, b = -r + 2 * r * i / n + 0.002, -r + 2 * r * (i + 1) / n - 0.002
        cut = lambda y: math.sqrt(max(0, r * r - y * y))
        ys = [a + (b - a) * k / 4 for k in range(5)]
        edge = [(cut(y), y) for y in ys] + [(-cut(y), y) for y in reversed(ys)]
        slab(edge, thick, f"wood #{('b08a5a', 'a27c4e', 'b99364', '9c784c')[(i * 3) % 4]}", (0, 0, z), (-90, 0, 0), 0.004)
for i in range(12):
    a = i / 12 * math.tau
    box((0.1, 0.025, 0.65), "wood #8d6c44", (math.sin(a) * 0.2, math.cos(a) * 0.2, 0.375), 0.004, turn=(0, 0, -math.degrees(a)))
for i in range(4):
    a = i / 4 * math.tau + 0.4
    lathe([(0.022, 0), (0.02, 0.006), (0.008, 0.008), (0, 0.012)], "dull #6d6a64", (math.sin(a) * 0.26, math.cos(a) * 0.26, 0.735), 6)
lathe([(0.05, 0), (0.046, 0.003), (0, 0.003)], "rubber #17130f", (0, 0, 0.735), 14)

# ---------- the boiler ----------
begin("boiler")
IRON, SOOT = "chipped #4d524c", "dull #2c2b2a"
lathe([(0, 0.12), (0.44, 0.12), (0.44, 0.16), (0.42, 0.17), (0.42, 0.62), (0.435, 0.63), (0.435, 0.69), (0.42, 0.7), (0.42, 1.18), (0.435, 1.19), (0.435, 1.25), (0.42, 1.26), (0.4, 1.36), (0.33, 1.46), (0.2, 1.53), (0.1, 1.55), (0, 1.55)], IRON, sides=28, smooth=30)
lathe([(0.1, 1.54), (0.1, 1.6), (0.13, 1.6), (0.13, 1.63), (0.095, 1.64), (0.095, 2.62)], SOOT, sides=16)
lathe([(0.13, 2.02), (0.13, 2.05), (0.096, 2.05)], SOOT, sides=16)
for z in (0.66, 1.22):
    for k in range(18):
        a = k / 18 * math.tau
        lathe([(0.013, 0), (0.009, 0.007), (0, 0.009)], IRON, (math.sin(a) * 0.434, -math.cos(a) * 0.434, z), 6, (90, 0, math.degrees(a)))
for k in range(4):
    a = math.tau * k / 4 + math.pi / 4
    box((0.07, 0.07, 0.16), SOOT, (math.cos(a) * 0.32, math.sin(a) * 0.32, 0.08), 0.01)
# The door for the coal, a little window in it, and the ash pan
box((0.4, 0.1, 0.36), SOOT, (0, -0.39, 0.44), 0.02, 2)
box((0.33, 0.03, 0.27), IRON, (0, -0.452, 0.45), 0.014, 2)
for z in (0.36, 0.53):
    lathe([(0.016, -0.03), (0.016, 0.03)], CHROME, (-0.19, -0.455, z), 8)
tube([(0.1, -0.47, 0.4), (0.14, -0.5, 0.42), (0.14, -0.5, 0.48), (0.1, -0.47, 0.5)], 0.009, BRASS, 6)
box((0.34, 0.05, 0.1), SOOT, (0, -0.42, 0.2), 0.01)
box((0.12, 0.03, 0.016), BRASS, (0, -0.455, 0.2), 0.005)
# Its gauge, valves and pipes
lathe([(0.07, -0.02), (0.075, 0.0), (0.075, 0.02), (0.062, 0.022), (0.06, 0.014), (0, 0.014)], BRASS, (0, -0.44, 0.96), 18, (90, 0, 0))
lathe([(0.06, 0), (0, 0)], "paper #efe8d4", (0, -0.4555, 0.96), 16, (90, 0, 0))
box((0.006, 0.002, 0.05), "gloss #a8332b", (0.012, -0.457, 0.975), 0, turn=(0, 32, 0))
for s, z in ((-1, 1.0), (1, 0.8)):
    tube([(s * 0.36, -0.1, z), (s * 0.52, -0.1, z), (s * 0.56, -0.1, z + 0.05), (s * 0.56, -0.1, 2.7)], 0.03, "metal #a5714c", 10)
    lathe([(0.045, -0.03), (0.045, 0.03)], BRASS, (s * 0.56, -0.1, 1.45), 10)
    lathe([(0.012, 0), (0.012, 0.05), (0.05, 0.05), (0.055, 0.06), (0.05, 0.07), (0, 0.07)], "gloss #a8332b", (s * 0.56, -0.13, 1.45), 12, (90, 0, 0))

# ---------- small things ----------
begin("lamp")  # hangs from its top; the light is below
lathe([(0.232, -0.248), (0.243, -0.248), (0.243, -0.24), (0.235, -0.235), (0.19, -0.16), (0.09, -0.08), (0.055, -0.05), (0.05, 0.0), (0.0, 0.0)], "gloss #2f5046", sides=28, smooth=50)
lathe([(0.0, -0.09), (0.08, -0.095), (0.185, -0.168), (0.232, -0.248)], "gloss #efe7d3", sides=28, smooth=60)
lathe([(0.03, 0.0), (0.03, 0.03), (0.012, 0.045), (0, 0.045)], BRASS, sides=10)

begin("speaker")
box((0.42, 0.34, 0.86), "wood #5d3a26", (0, 0, 0.43), 0.01)
box((0.37, 0.012, 0.8), "gloss #1c1a1b", (0, -0.17, 0.43), 0.004)
for z, r in ((0.26, 0.155), (0.52, 0.075), (0.7, 0.045)):
    lathe([(r, 0.004), (r, 0.012), (r * 0.9, 0.014), (r * 0.8, 0.004), (r * 0.35, -0.02), (r * 0.3, -0.006), (0, 0.0)], "rubber #2e2b2c", (0, -0.176, z), 18, (90, 0, 0), smooth=50)
    lathe([(r * 1.06, 0.002), (r * 1.06, 0.008), (r * 0.99, 0.01)], CHROME, (0, -0.176, z), 18, (90, 0, 0))

begin("cone")
ORANGE, WHITE = "rubber #d1592a", "gloss #e8e2d4"
box((0.34, 0.34, 0.03), ORANGE, (0, 0, 0.015), 0.012, 2)
lathe([(0.125, 0.03), (0.095, 0.15)], ORANGE, sides=18)
lathe([(0.0955, 0.15), (0.0755, 0.24)], WHITE, sides=18)
lathe([(0.075, 0.24), (0.058, 0.31)], ORANGE, sides=18)
lathe([(0.0585, 0.31), (0.044, 0.375)], WHITE, sides=18)
lathe([(0.044, 0.375), (0.026, 0.46), (0.018, 0.46), (0.018, 0.4)], ORANGE, sides=18)

begin("can")
lathe([(0.0, 0.004), (0.022, 0.0), (0.026, 0.002), (0.033, 0.012), (0.033, 0.104), (0.027, 0.116)], "gloss #ffffff", sides=14)
lathe([(0.027, 0.116), (0.0285, 0.12), (0.026, 0.121), (0.024, 0.116), (0.0, 0.115)], CHROME, sides=14)
box((0.012, 0.02, 0.0015), CHROME, (0, -0.004, 0.1175), 0)

begin("popcorn")
lathe([(0, 0.004), (0.06, 0.0), (0.07, 0.006), (0.13, 0.08), (0.14, 0.1), (0.134, 0.1), (0.12, 0.075)], "gloss #b8452f", sides=22, smooth=60)
for i in range(46):
    a, far = i * 2.39996, math.sqrt(i / 46) * 0.115
    r = rnd.uniform(0.014, 0.021)
    lathe([(0, -r), (r * 0.9, -r * 0.3), (r, r * 0.3), (0, r)], ("paint #f3e6bd", "paint #ecd79a", "paint #f8f0d8")[i % 3], (math.cos(a) * far, math.sin(a) * far, 0.088 + 0.035 * (1 - (far / 0.12) ** 2) + rnd.uniform(-0.005, 0.005)), 5, (rnd.uniform(0, 90), rnd.uniform(0, 90), 0))

begin("board-game")  # opened on a table: a board, pieces and dice
box((0.44, 0.44, 0.008), "card #7d2f2b", (0, 0, 0.004), 0)
for i in range(9):
    a = i * 2.4
    lathe([(0.011, 0), (0.011, 0.004), (0.005, 0.014), (0.007, 0.022), (0.004, 0.028), (0, 0.029)], ("gloss #b8452f", "gloss #2f5f86", "gloss #d9a441")[i % 3], (math.cos(a) * (0.06 + i * 0.014), math.sin(a) * (0.06 + i * 0.014), 0.009), 8)
box((0.018, 0.018, 0.018), "gloss #efe8d6", (0.26, 0.06, 0.009), 0.003, turn=(0, 0, 20))
box((0.018, 0.018, 0.018), "gloss #efe8d6", (0.29, 0.02, 0.009), 0.003, turn=(0, 0, 50))
