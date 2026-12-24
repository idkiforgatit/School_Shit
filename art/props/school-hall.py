# What stands in the hall and is not a scan: lockers and everything people hang up, take off and forget there.
import math
import random

from make import ball, box, card, lathe, loft, moved, pipe, plate, prop, put, ring, rod, sweep

OAK, WALNUT, IRON, BRASS, STEEL = "wood #9c7a54", "wood #64493a", "dull #3b3f3e", "metal #b58c48", "metal #c9cdcc"
rnd = random.Random(8)
PLAIN = "chipped #ffffff"  # class-furniture.ts gives it its colour

# ---------- lockers, 60 cm wide and 46 deep: whoever hides in one looks out through the slits (haunt.ts) ----------


def door(color, dents, slits=True):
    """From its hinge at x 0 to the right, its face at y 0. Sheet steel, pressed, and kicked for thirty years."""
    w, h, nx, nz = 0.548, 1.67, 6, 13
    spots = [(rnd.uniform(0.1, 0.45), rnd.uniform(0.1, 0.8), rnd.uniform(0.07, 0.13), rnd.uniform(0.008, 0.017)) for _ in range(dents)]
    rows = []
    for k in range(nz + 1):
        z = 0.035 + (h - 0.07) * k / nz
        row = []
        for i in range(nx + 1):
            x = 0.035 + (w - 0.07) * i / nx
            row.append((x, 0.004 + sum(deep * math.exp(-((x - a) ** 2 + (z - b) ** 2) / r**2) for a, b, r, deep in spots), z))
        rows.append(row)
    n = nx + 1
    put([p for r in rows for p in r], [(k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i) for k in range(nz) for i in range(nx)], color)
    for x in (0.02, w - 0.02):
        box((0.036, 0.02, h), (x, 0.004, h / 2), color, 0.005)
    for z in (0.02, h - 0.02):
        box((w - 0.06, 0.02, 0.036), (w / 2, 0.004, z), color, 0.005)
    for z in [1.215 + i * 0.052 for i in range(6)] + [0.13 + i * 0.052 for i in range(3)]:
        box((0.3, 0.004, 0.022), (w / 2, 0.0015, z), "paint #17161a", 0)
        box((0.31, 0.022, 0.004), (w / 2, -0.006, z + 0.012), color, 0, (-32, 0, 0))
    box((0.052, 0.006, 0.15), (w - 0.075, -0.003, 0.9), IRON, 0.002)
    box((0.02, 0.022, 0.085), (w - 0.075, -0.014, 0.915), "gloss #ffffff", 0.006)
    rod(0.009, 0.008, (w - 0.075, -0.004, 0.852), "gloss #ffffff", (90, 0, 0), sides=8)
    for z in (0.2, 0.85, 1.5):
        rod(0.008, 0.07, (0.002, -0.004, z - 0.035), color, sides=6)


def coat(paint):
    """Hangs from its loop at a point: shoulders fallen in, folds that open downwards, and limp sleeves."""
    n = 18
    rings = []
    for t, w, d in ((0, 0.045, 0.035), (0.035, 0.075, 0.05), (0.08, 0.13, 0.062), (0.15, 0.165, 0.07), (0.3, 0.165, 0.075), (0.5, 0.175, 0.08), (0.68, 0.19, 0.085), (0.78, 0.2, 0.088)):
        r = []
        for k in range(n):
            a = math.tau * k / n
            fold = 1 + (0.05 + 0.2 * t) * math.sin(a * 6 + 1.3 + t * 1.5) * min(1, t * 6) + 0.05 * math.sin(a * 3 + t * 4)
            r.append((w * math.cos(a) * (0.75 + 0.25 * fold), d * math.sin(a) * fold + 0.012 * math.sin(t * 9), -t))
        rings.append(r)
    loft(rings, paint)
    for s in (-1, 1):
        arm = [(s * 0.1, 0, -0.07), (s * 0.165, -0.005, -0.12), (s * 0.195, -0.015, -0.25), (s * 0.2, -0.03, -0.42), (s * 0.19, -0.045, -0.6)]
        sweep(arm, ring(0.052, 7, 0.8), paint, size=lambda t: 0.8 + 0.3 * math.sin(2.6 * t + 0.3) * (1 + 0.08 * math.sin(t * 40)), up=(0, 1, 0))
        pipe([(s * 0.19, -0.045, -0.575), (s * 0.189, -0.0475, -0.61)], 0.043, "knit #2f2d33", 9)
    pipe([(0.004, -0.045, -0.05), (0.003, -0.074, -0.16), (0.0, -0.085, -0.4), (0.004, -0.098, -0.77)], 0.005, STEEL, 4)
    pipe([(math.cos(a) * 0.07, -math.sin(a) * 0.05 + 0.01, -0.03 - 0.02 * math.sin(a)) for a in (math.radians(-60 + i * 30) for i in range(11))], 0.02, paint, 6)
    for s in (-1, 1):
        box((0.085, 0.01, 0.012), (s * 0.095, -0.084, -0.5), paint, 0.004, (0, s * 24, 0))


def shoe(x, y, z, paint, long=0.26):
    """Points to -y."""
    sections = ((0.0, 0.024, 0.075, 0.105), (0.08, 0.031, 0.075, 0.1), (0.24, 0.031, 0.06, 0.1), (0.4, 0.031, 0.045, 0.085), (0.55, 0.037, 0.04, 0.062), (0.75, 0.043, 0.036, 0.05), (0.9, 0.036, 0.034, 0.042), (1.0, 0.016, 0.03, 0.03))
    with moved((x, y, z)):
        sole = [[(w * 1.1 * math.cos(a), long * (0.5 - t) + (0.006 if t == 0 else -0.004 if t == 1 else 0), h) for a, h in ((math.pi, 0), (0, 0), (0, 0.024), (math.pi, 0.024))] for t, w, *_ in sections]
        loft(sole, "rubber #e3dccb")
        body = []
        for t, w, _, h in sections:
            body.append([(w * math.cos(a), long * (0.5 - t), 0.02 + (h - 0.02) * max(0, math.sin(a)) ** 0.7) for a in (math.pi * k / 8 for k in range(9))])
        loft(body, paint)
        ball(0.026, (0, long * 0.3, 0.1), "paint #241f24", (0.85, 1.7, 0.25), 8, 4)
        for i in range(4):
            box((0.05 - i * 0.002, 0.006, 0.005), (0, long * (0.07 - i * 0.055), 0.088 - i * 0.0095), "fabric #efe8d8", 0, (16, 0, 0))


with prop("locker"):
    inside = "dull #4b4e4b"
    for s in (-1, 1):
        box((0.014, 0.44, 1.74), (s * 0.292, 0.01, 0.97), PLAIN)
        box((0.028, 0.02, 1.71), (s * 0.285, -0.2, 0.97), PLAIN)
    box((0.598, 0.44, 0.014), (0, 0.01, 1.843), PLAIN)
    box((0.57, 0.01, 1.74), (0, 0.16, 0.97), inside)  # off the wall, which has tiles down here
    box((0.57, 0.42, 0.012), (0, 0.01, 0.106), inside)
    box((0.57, 0.38, 0.1), (0, 0.02, 0.05), "dull #26272a")
    for z, h in ((0.111, 0.022), (1.831, 0.03)):
        box((0.598, 0.02, h), (0, -0.2, z), PLAIN)
with prop("locker-door"):
    door(PLAIN, 3)
# Somebody forgot to shut theirs: what stands in it, and what is stuck on the inside of its door
with prop("locker-things"):
    box((0.57, 0.32, 0.01), (0, 0, 1.5), "dull #4b4e4b")
    for i, (c, h) in enumerate((("#8d3f35", 0.24), ("#c0a15e", 0.27), ("#2f5a5c", 0.22), ("#54466a", 0.25), ("#cfc1a0", 0.26))):
        box((0.035, 0.18, h), (-0.24 + i * 0.041, 0.03, 1.507 + h / 2), f"leather {c}", 0, (0, 0 if i < 4 else 9, 0))
    ball(0.075, (0.14, 0.02, 1.575), "leather #b9713c", sides=10, rows=7)
    pipe([(-0.28, 0.05, 1.44), (0.28, 0.05, 1.44)], 0.008, STEEL, 5)
with prop("locker-photos"):
    for cell, x, z, turn in (("photo-0", 0.17, 1.02, 5), ("photo-1", 0.31, 0.95, -7), ("photo-2", 0.2, 0.78, -3), ("sticker-4", 0.36, 0.76, 12)):
        card(cell, 0.11 if "photo" in cell else 0.08, 0.132 if "photo" in cell else 0.08, (x, 0.024, z), (0, turn, 180))
    box((0.18, 0.004, 0.24), (0.27, 0.017, 1.22), "glass #aebcc0")

# The numbers of a row, and what people stuck on their doors. They lie against the doors
FRONT = -0.2155
with prop("numbers-hall"):
    for i in range(8):
        card(f"no-{i + 1}", 0.085, 0.05, ((i - 3.5) * 0.6, FRONT, 1.27), (0, (i % 3 - 1) * 1.5, 0))
    for cell, i, x, z, size, turn in (("sticker-0", 1, -0.02, 1.0, 0.09, 10), ("sticker-5", 3, 0.02, 0.96, 0.13, -6), ("sticker-2", 3, -0.13, 0.86, 0.09, 14), ("sticker-1", 3, 0.06, 0.8, 0.08, 4), ("sticker-3", 6, 0.03, 0.98, 0.1, -12), ("sticker-7", 6, -0.1, 0.84, 0.11, 7), ("sticker-6", 4, 0.0, 1.05, 0.08, 20)):
        card(cell, size, size, ((i - 3.5) * 0.6 + x, FRONT - 0.002, z), (0, turn, 0))
    card("photo-1", 0.11, 0.132, (-3.5 * 0.6 - 0.04, FRONT - 0.002, 0.99), (0, 4, 0))
for row, first in (("numbers-class", 9), ("numbers-lounge", 11)):
    with prop(row):
        for i in range(2):
            card(f"no-{first + i}", 0.085, 0.05, ((i - 0.5) * 0.6, FRONT, 1.27), (0, i * 2 - 1, 0))

# ---------- hooks, and what hangs there ----------

with prop("hooks"):
    box((2.0, 0.02, 0.11), (0, -0.01, 0), WALNUT, 0.005)
    for i in range(6):
        x = (i - 2.5) * 0.34
        box((0.03, 0.006, 0.075), (x, -0.022, 0.005), IRON, 0.002)
        pipe([(x, -0.024, 0.02), (x, -0.065, 0.03), (x, -0.085, 0.075)], 0.0055, IRON, 5)
        pipe([(x, -0.024, -0.02), (x, -0.052, -0.035), (x, -0.062, -0.005)], 0.0055, IRON, 5)
        for y, z in ((-0.086, 0.08), (-0.063, 0.0)):
            ball(0.009, (x, y, z), IRON, sides=6, rows=3)
with prop("coat"):
    coat("fabric #ffffff")
with prop("scarf"):
    for s, long in ((-1, 0.72), (1, 0.55)):
        for k in range(7):
            a, b = k / 7, (k + 1) / 7
            at = lambda t: (s * (0.012 + 0.03 * t) + 0.01 * math.sin(t * 7), -0.03 + s * 0.02, -t * long)
            sweep([at(a), at(b)], [(-0.05, -0.008), (0.05, -0.008), (0.05, 0.008), (-0.05, 0.008)], ("knit #a34b3c", "knit #d8c9a4")[k % 2], up=(0, 1, 0))
    pipe([(-0.012, -0.05, -0.01), (0, -0.03, 0.02), (0.012, -0.01, -0.01)], 0.045, "knit #a34b3c", 8)

with prop("bag"):
    # A rucksack that is full at the bottom; its straps are at the back
    C, D = "fabric #ffffff", "fabric #6f6f73"
    body = []
    for t, w, d, y in ((0, 0.25, 0.13, 0), (0.03, 0.29, 0.165, -0.003), (0.15, 0.305, 0.185, -0.01), (0.27, 0.3, 0.17, -0.005), (0.36, 0.275, 0.14, 0.005), (0.415, 0.22, 0.1, 0.018), (0.44, 0.13, 0.05, 0.03)):
        r = min(w, d) * 0.36
        out = []
        for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            out += [(sx * (w / 2 - r) + r * math.cos(math.radians(a0 + 30 * k)), y + sy * (d / 2 - r) + r * math.sin(math.radians(a0 + 30 * k)), t + 0.006 * math.sin(k * 2 + t * 30)) for k in range(4)]
        body.append(out)
    loft(body, C)
    with moved((0, -0.1, 0.035)):
        loft([[(x * k, -y, z) for x, y in ((-0.115, -0.02), (0.115, -0.02), (0.12, 0.02), (0.09, 0.048), (-0.09, 0.048), (-0.12, 0.02))] for z, k in ((0, 0.9), (0.02, 1), (0.13, 1), (0.165, 0.9))], C)
    pipe([(-0.112, -0.137, 0.165), (0, -0.142, 0.182), (0.112, -0.137, 0.165)], 0.0045, D, 4)
    pipe([(-0.14, -0.045, 0.22), (-0.128, -0.05, 0.34), (-0.07, -0.032, 0.41), (0, -0.02, 0.425), (0.07, -0.032, 0.41), (0.128, -0.05, 0.34), (0.14, -0.045, 0.22)], 0.0045, D, 4)
    for x, z in ((0.09, 0.15), (0.12, 0.27)):
        pipe([(x, -0.146 + (0.09 if z > 0.2 else 0), z), (x, -0.15 + (0.09 if z > 0.2 else 0), z - 0.045)], 0.004, STEEL, 4)
    box((0.07, 0.004, 0.05), (0, -0.153, 0.11), "leather #7a4f33", 0.001)
    pipe([(-0.03, 0.045, 0.425), (-0.022, 0.05, 0.47), (0.022, 0.05, 0.47), (0.03, 0.045, 0.425)], 0.007, D, 6, 0.02)
    for s in (-1, 1):
        sweep([(s * 0.06, 0.06, 0.41), (s * 0.075, 0.12, 0.36), (s * 0.09, 0.135, 0.24), (s * 0.11, 0.1, 0.1), (s * 0.12, 0.07, 0.05)], [(-0.024, -0.006), (0.024, -0.006), (0.024, 0.006), (-0.024, 0.006)], D, up=(0, 1, 0))
        box((0.012, 0.07, 0.13), (s * 0.155, 0.0, 0.1), D, 0.005)

with prop("boots"):
    for x, y, turn in ((-0.07, 0.0, 6), (0.07, 0.025, -9)):
        with moved((x, y, 0), (0, 0, turn)):
            leg = [(0.0, 0.05, 0.125, -0.045), (0.02, 0.05, 0.125, -0.045), (0.05, 0.047, 0.115, -0.04), (0.085, 0.045, 0.08, -0.01), (0.12, 0.046, 0.058, 0.012), (0.2, 0.05, 0.055, 0.016), (0.29, 0.056, 0.06, 0.016), (0.295, 0.058, 0.062, 0.016), (0.31, 0.057, 0.061, 0.016), (0.31, 0.05, 0.054, 0.016), (0.2, 0.042, 0.046, 0.016)]
            loft([[(w * math.cos(a), y0 + d * math.sin(a), z) for a in (math.tau * k / 12 for k in range(12))] for z, w, d, y0 in leg], "gloss #ffffff")
            loft([[(w * math.cos(a), -0.045 + d * math.sin(a), z) for a in (math.tau * k / 12 for k in range(12))] for z, w, d in ((0, 0.054, 0.13), (0.018, 0.055, 0.132))], "rubber #55504c")
with prop("shoes"):
    shoe(-0.06, 0, 0, "fabric #3f6f75")
    with moved((0.06, 0.03, 0), (0, 0, -16)):
        shoe(0, 0, 0, "fabric #3f6f75")

with prop("cloak-bench"):
    # Slats on cast iron, with a rack for shoes below
    for y in (-0.14, -0.02, 0.1):
        box((2.0, 0.1, 0.026), (0, y, 0.43), OAK, 0.007)
    for x in (-0.86, 0, 0.86):
        for y in (-0.15, 0.11):
            pipe([(x, y, 0), (x, y * 0.92, 0.41)], 0.014, IRON, 7)
            rod(0.026, 0.008, (x, y, 0), IRON, sides=8)
        pipe([(x, -0.14, 0.405), (x, 0.1, 0.405)], 0.012, IRON, 6)
        pipe([(x, -0.146, 0.14), (x, 0.106, 0.14)], 0.009, IRON, 6)
    for y in (-0.1, -0.02, 0.06):
        pipe([(-0.92, y, 0.15), (0.92, y, 0.15)], 0.007, IRON, 6)

# ---------- the glass case with the cups ----------


CUP = "metal #ffffff"  # gold, silver or bronze
with prop("cup"):
    box((0.13, 0.13, 0.035), (0, 0, 0.0175), "gloss #2a2226")
    box((0.1, 0.1, 0.03), (0, 0, 0.05), "gloss #2a2226")
    box((0.06, 0.002, 0.016), (0, -0.051, 0.05), CUP)
    lathe([(0.036, 0.065), (0.038, 0.073), (0.012, 0.088), (0.01, 0.1), (0.018, 0.11), (0.01, 0.12), (0.013, 0.135), (0.05, 0.16), (0.068, 0.2), (0.074, 0.26), (0.08, 0.268), (0.074, 0.268), (0.0, 0.18)], (0, 0, 0), CUP, 12)
    for k in (-1, 1):
        pipe([(k * 0.07, 0, 0.25), (k * 0.115, 0, 0.262), (k * 0.118, 0, 0.21), (k * 0.055, 0, 0.172)], 0.0055, CUP, 5)
with prop("cup-lid"):
    lathe([(0.078, 0), (0.07, 0.017), (0.03, 0.037), (0.008, 0.042), (0.008, 0.057), (0.016, 0.067), (0.008, 0.082), (0, 0.084)], (0, 0, 0), CUP, 12)

with prop("trophy-case"):
    GOLD, SILVER, BRONZE = "metal #c9a24a", "metal #c4c8c8", "metal #a06a3c"
    w, d = 1.3, 0.36
    box((w - 0.06, d - 0.03, 0.09), (0, 0.01, 0.045), WALNUT, 0)
    box((w, d, 0.02), (0, 0, 0.1), OAK, 0.003)
    for s in (-1, 1):
        box((0.03, d, 1.96), (s * (w / 2 - 0.015), 0, 1.07), OAK, 0.003)
        box((w / 2 - 0.035, 0.02, 0.56), (s * w / 4, -d / 2 + 0.006, 0.4), OAK, 0.005)
        box((w / 2 - 0.16, 0.012, 0.42), (s * w / 4, -d / 2 - 0.006, 0.4), "wood #8a6a4a", 0.006)
        ball(0.014, (s * 0.05, -d / 2 - 0.018, 0.45), BRASS, sides=8, rows=5)
        for x in (0.045, w / 2 - 0.05):
            box((0.04, 0.02, 1.25), (s * x if x > 0.1 else s * 0.022, -d / 2 + 0.006, 1.38), OAK, 0.004)
        for z in (0.775, 1.985):
            box((w / 2 - 0.035, 0.02, 0.045), (s * w / 4, -d / 2 + 0.006, z), OAK, 0.004)
    box((w, 0.012, 1.96), (0, d / 2 - 0.006, 1.07), "fabric #4a2835", 0)
    box((w - 0.05, d - 0.02, 0.03), (0, 0, 0.725), OAK, 0.003)
    box((w - 0.05, d - 0.09, 0.02), (0, 0.03, 1.2), OAK, 0.003)
    box((w - 0.05, d - 0.09, 0.02), (0, 0.03, 1.62), OAK, 0.003)
    for out, z, h in ((0.03, 2.04, 0.03), (0.055, 2.068, 0.026)):
        box((w + out, d + out, h), (0, -out / 4, z), OAK, 0.007)
    for x, z, c in ((0.24, 0.86, GOLD), (-0.06, 1.36, SILVER)):  # shields
        shape = [(-0.08, 0.1), (0.08, 0.1), (0.085, 0.0), (0.05, -0.08), (0, -0.115), (-0.05, -0.08), (-0.085, 0.0)]
        for k, y, paint in ((1, 0.13, "wood #5a3323"), (0.62, 0.118, c)):
            loft([[(x + a * k, y - 0.012, z + b * k) for a, b in shape], [(x + a * k * 0.96, y - 0.02, z + b * k * 0.96) for a, b in shape]], paint)
    with moved((0.13, 0.08, 1.77), (-9, 0, 0)):
        frame_w, frame_h = 0.4, 0.275
        card("team", frame_w, frame_h, (0, -0.008, 0))
        for k in (-1, 1):
            box((frame_w + 0.05, 0.02, 0.025), (0, -0.006, k * (frame_h / 2 + 0.012)), "wood #3f2a20", 0.004)
            box((0.025, 0.02, frame_h), (k * (frame_w / 2 + 0.012), -0.006, 0), "wood #3f2a20", 0.004)
    for i, c in enumerate(("#a34b3c", "#3b5672", "#4b6b50")):  # medals on their ribbons
        x = 0.12 + i * 0.09
        for k in (-1, 1):
            box((0.02, 0.003, 0.17), (x + k * 0.012, 0.135, 1.5), f"fabric {c}", 0, (0, k * 7, 0))
        rod(0.026, 0.006, (x, 0.134, 1.4), (GOLD, SILVER, BRONZE)[i], (90, 0, 0), sides=14, edge=0.002)

# ---------- by the doors ----------

with prop("fountain"):
    box((0.42, 0.02, 0.62), (0, -0.01, 0.08), "ceramic #dcdccd", 0)
    for z in (-0.235, 0.395):
        box((0.44, 0.026, 0.018), (0, -0.013, z), "gloss #3f6a5c", 0.004)
    prof = [(-0.0, -0.17), (-0.13, -0.16), (-0.27, -0.03), (-0.3, 0.02), (-0.3, 0.05), (0.0, 0.05)]
    loft([[(x, y, z) for y, z in prof] for x in (-0.18, 0.18)], STEEL)
    plate(0.35, 0.29, 0.012, (0, -0.15, 0.048), STEEL, 0.05, 0.004)
    lathe([(0.0, 0.0), (0.1, 0.003), (0.115, 0.012), (0.108, 0.0135)], (0, -0.165, 0.049), "metal #8f9695", 16)
    pipe([(-0.09, -0.05, 0.06), (-0.09, -0.055, 0.12), (-0.065, -0.1, 0.15), (-0.05, -0.12, 0.137)], 0.009, STEEL, 8, 0.03)
    rod(0.018, 0.014, (0.1, -0.298, 0.02), BRASS, (90, 0, 0), sides=10, edge=0.003)
    pipe([(0, -0.08, -0.15), (0, -0.08, -0.36), (0, 0.0, -0.4)], 0.018, "metal #a9a48f", 8, 0.05)
    card("water", 0.2, 0.092, (0, -0.0225, 0.285))

with prop("umbrella-stand"):
    lathe([(0.115, 0), (0.12, 0.01), (0.12, 0.03), (0.112, 0.035), (0.125, 0.5), (0.131, 0.505), (0.131, 0.52), (0.123, 0.52), (0.105, 0.04), (0, 0.035)], (0, 0, 0), "metal #6d5c46", 14)
    for x, y, tilt, spin, c in ((-0.045, 0.02, 7, 20, "#35506b"), (0.05, -0.02, -8, 200, "#a34b3c"), (0.01, 0.055, 4, 110, "#26272b")):
        with moved((x * 0.4, y * 0.4, 0.045), (tilt * 0.6, tilt, spin)):
            folds = lambda r, t: [((r * (1 + 0.28 * math.sin(k * math.pi + t * 5))) * math.cos(math.tau * k / 10), (r * (1 + 0.28 * math.sin(k * math.pi + t * 5))) * math.sin(math.tau * k / 10)) for k in range(10)]
            loft([[(a, b, z) for a, b in folds(r, z)] for z, r in ((0.05, 0.008), (0.2, 0.026), (0.42, 0.038), (0.58, 0.036), (0.62, 0.018))], f"fabric {c}")
            rod(0.005, 0.06, (0, 0, 0), STEEL, sides=6)
            pipe([(0, 0, 0.6), (0, 0, 0.8), (0.0, 0.0, 0.86), (0.045, 0, 0.88), (0.075, 0, 0.84), (0.075, 0, 0.8)], 0.0105, WALNUT, 6)

with prop("fuse-box"):
    GREY, DARKER = "chipped #8b938d", "dull #6d7571"
    box((0.44, 0.13, 0.6), (0, -0.065, 0), GREY, 0.006)
    with moved((-0.21, -0.134, 0), (0, 0, -7)):
        box((0.42, 0.016, 0.57), (0.21, -0.008, 0), GREY, 0.005)
        box((0.35, 0.006, 0.5), (0.21, -0.018, 0), GREY, 0.004)
        card("danger", 0.15, 0.15, (0.13, -0.0225, 0.13), (0, -2, 0))
        box((0.03, 0.02, 0.05), (0.385, -0.024, 0.09), STEEL, 0.004)
        for z in (-0.2, 0.2):
            rod(0.008, 0.06, (0.0, -0.006, z - 0.03), DARKER, sides=6)
        for k in range(4):
            box((0.12, 0.004, 0.008), (0.13, -0.0215, -0.05 - k * 0.022), "paint #1c1d1f", 0)
    # The lever
    rod(0.035, 0.03, (0.1, -0.155, -0.12), IRON, (90, 0, 0), sides=12, edge=0.005)
    box((0.03, 0.022, 0.19), (0.1, -0.195, -0.045), IRON, 0.006, (12, 0, 0))
    rod(0.017, 0.085, (0.1, -0.21, 0.03), "gloss #a8382b", (12, 0, 0), sides=10, edge=0.005)
    for x, r in ((-0.12, 0.017), (0.02, 0.022), (0.14, 0.013)):
        pipe([(x, -0.06, 0.3), (x, -0.06, 0.42), (x * 0.45, -0.045, 0.62), (x * 0.45, -0.045, 2.24)], r, DARKER, 6)
        rod(r + 0.008, 0.03, (x, -0.06, 0.298), IRON, sides=8)
    for z in (0.8, 1.6):
        box((0.17, 0.03, 0.02), (0.0, -0.035, z), IRON, 0.003)

# ---------- things on top of the lockers ----------

with prop("sports-bag"):
    loft([[(x, y * k * 0.14, 0.135 + z * k * 0.135) for y, z in ring(1, 14, 1.0)] for x, k in ((-0.27, 0.8), (-0.265, 0.95), (-0.12, 1.02), (0.05, 0.97), (0.2, 1.02), (0.265, 0.95), (0.27, 0.8))], "leather #ffffff")
    for x in (-0.12, 0.12):
        pipe([(x, 0.142 * math.cos(a), 0.135 + 0.139 * math.sin(a)) for a in (math.pi * k / 9 for k in range(10))], 0.011, "fabric #7a756c", 5)
    pipe([(-0.12, -0.1, 0.235), (-0.07, -0.09, 0.33), (0.07, -0.05, 0.34), (0.12, -0.1, 0.235)], 0.0095, "fabric #7a756c", 6, 0.04)
    pipe([(-0.24, 0, 0.271), (0.24, 0, 0.271)], 0.006, "metal #8a8478", 4)
with prop("football"):
    ball(0.11, (0, 0, 0.11), "leather #ddd3bd", sides=10, rows=7)
    for a, b in [(0, 90)] + [(k * 72, 27) for k in range(5)] + [(k * 72 + 36, -27) for k in range(5)]:
        with moved((0, 0, 0.11), (0, 0, a)):
            with moved(turn=(-b, 0, 0)):
                rod(0.036, 0.0025, (0, -0.1075, 0), "leather #2a262a", (90, 0, 0), sides=5)
