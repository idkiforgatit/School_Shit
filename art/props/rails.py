# The underground railway: the mine cart, the doors in the wall with three arches, what blocks a track, timber, iron and rock.
# tunnel.ts puts it together. The rock is two scans of cliffs, bent into the two halves of a tunnel.
import glob
import math
import random
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

from make import ball, box, corners, lathe, loft, moved, pipe, prop, put, ring, rod, sweep

rnd = random.Random(11)
near = lambda k: rnd.uniform(-k, k)
OLD, OAK, TAR = "boards #a07a55 uv", "boards #b58d63 uv", "boards #6d5644 uv"
IRON, RUST, STEEL, BRASS = "dull #4a4340", "stone #6d4632", "metal #b9b4ab", "metal #b98f47"
RED, WHITE = "chipped #b03a2c", "chipped #e6dcc6"
WORN = "chipped #a8402e"
BOARD = 78 / 512 * 1.1  # how wide one of the boards in the picture is


def plank(long, wide, thick, at, turn=(0, 0, 0), paint=OLD, rough=0.004, cut=0.006, parts=2):
    """A sawn plank along x, `wide` along y, that shows just one of the boards in the picture. Never quite straight."""
    rings, half = [], (wide / 2, thick / 2)
    outline = [(half[0], half[1] - cut), (half[0] - cut, half[1]), (cut - half[0], half[1]), (-half[0], half[1] - cut), (-half[0], cut - half[1]), (cut - half[0], -half[1]), (half[0] - cut, -half[1]), (half[0], cut - half[1])]
    for i in range(parts + 1):
        x = (i / parts - 0.5) * long
        dy, dz = near(rough), near(rough)
        rings.append([(x + near(rough) * (i in (0, parts)), y + dy + near(rough / 2), z + dz + near(rough / 2)) for y, z in outline])
    row, shift = rnd.randrange(5), rnd.random() * 1.1
    fit = min(1, BOARD * 0.92 / max(wide, thick))
    uv = lambda x, a: (x + shift, 1 - ((78 + 78 * row) / 512 * 1.1 + a * fit))
    points = [p for r in rings for p in r]
    faces, spots = [], []
    for i in range(parts):
        for k in range(8):
            j = (k + 1) % 8
            f = [i * 8 + k, i * 8 + j, i * 8 + 8 + j, i * 8 + 8 + k]
            flat = abs(outline[k][0] - outline[j][0]) > abs(outline[k][1] - outline[j][1])
            faces.append(f)
            spots.append([uv(points[p][0], points[p][1] if flat else points[p][2]) for p in f])
    for end in (0, parts):
        f = [end * 8 + k for k in range(8)]
        faces.append(f if end else f[::-1])
        spots.append([uv(points[p][2] * 0.4, points[p][1]) for p in faces[-1]])
    with moved(at, turn):
        # rings run against the clock seen from +x, so the sides have to be turned round
        put(points, [f[::-1] for f in faces[:-2]] + [faces[-2][::-1], faces[-1][::-1]], paint, [s[::-1] for s in spots])


def post(long, r, at, turn=(0, 0, 0), paint=TAR, sides=8, squeeze=1.0):
    """A hewn beam that stands on `at`: the trunk still shows in it."""
    rings, wobble = [], [near(0.12) for _ in range(sides)]
    for i in range(5):
        z = i / 4 * long
        dx, dy = near(r * 0.12), near(r * 0.12)
        rings.append([(math.cos(a) * r * (1 + wobble[k] + near(0.05)) + dx, math.sin(a) * r * squeeze * (1 + wobble[k] + near(0.05)) + dy, z) for k, a in enumerate(math.tau * (k + 0.5) / sides for k in range(sides))])
    points = [p for s in rings for p in s]
    row, shift = rnd.randrange(5), rnd.random()
    faces, uv = [], []
    for i in range(4):
        for k in range(sides):
            faces.append([i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k])
            v = lambda q: 1 - ((40 + 78 * row) / 512 * 1.1 + q / sides * math.tau * r)
            uv.append([(points[faces[-1][c]][2] + shift, v(k + (c in (1, 2)))) for c in range(4)])
    for end in (0, 4):
        f = [end * sides + k for k in range(sides)]
        faces.append(f if end else f[::-1])
        uv.append([(points[p][0] * 0.3, 1 - 0.17 - points[p][1] * 0.3) for p in faces[-1]])
    with moved(at, turn):
        put(points, faces, paint, uv)


def bounds(w, d, low, high):
    """Two triangles without a size, so that props.py finds the origin where it is here: `low` becomes its foot."""
    for s in (-1, 1):
        put([(s * w, s * d, z) for z in (low, high, high)], [(0, 1, 2)], IRON)


def rivets(spots, paint=IRON, r=0.011, turn=(0, 0, 0)):
    for at in spots:
        lathe([(r, 0), (r * 0.8, r * 0.55), (0, r * 0.75)], at, paint, 6, turn)


# ---------- the cart: ahead is +y here, which is -z in the world. Its middle between the wheels, on top of the rails ----------

FLOOR, RIM = 0.47, 1.1
wide = lambda z: 0.455 + 0.11 * (z - FLOOR) / (RIM - FLOOR)  # half of what it measures at a height
long = lambda z: 0.70 + 0.14 * (z - FLOOR) / (RIM - FLOOR)
LEAN_X, LEAN_Y = (math.degrees(math.atan(k / (RIM - FLOOR))) for k in (0.11, 0.14))


def tub(gone=()):
    rows = 4
    h = (RIM - FLOOR) / rows
    for k in range(rows):
        z = FLOOR + (k + 0.5) * h
        for s in (-1, 1):
            if ("side", s, k) not in gone:
                plank(long(z) * 2 + 0.03, h - 0.006, 0.036, (s * wide(z), 0, z), (90 + LEAN_X, 0, 90 * s), OAK if (k + s) % 3 else OLD, 0.003)
            if ("end", s, k) not in gone:
                plank(wide(z) * 2 - 0.03, h - 0.006, 0.036, (0, s * long(z), z), (90 + LEAN_Y, 0, 90 + 90 * s), OLD if (k + s) % 3 else OAK, 0.003)
    for k in range(6):
        plank(1.4, 0.147, 0.03, (-0.375 + k * 0.15, 0, FLOOR - 0.015), (0, 0, 90), OLD, 0.003)


def strap(x, y, side, w=0.055, foot=0.36, dent=0.0):
    """Flat iron up the outside of the tub, bent under it and over the rim. `side`: 0 front, 1 back, 2 left, 3 right."""
    out = {0: (0, 1), 1: (0, -1), 2: (-1, 0), 3: (1, 0)}[side]
    half = long if side < 2 else wide
    spots = []
    for z in (foot, FLOOR, FLOOR + 0.22, FLOOR + 0.44, RIM + 0.012):
        d = half(max(z, FLOOR)) + 0.027 + (dent if FLOOR < z < RIM else 0)
        spots.append((x * abs(out[1]) + out[0] * d, y * abs(out[0]) + out[1] * d, z))
    top = spots[-1]
    spots.append((top[0] - out[0] * 0.075, top[1] - out[1] * 0.075, top[2]))
    sweep(spots, [(w / 2, 0.006), (-w / 2, 0.006), (-w / 2, -0.006), (w / 2, -0.006)], IRON, up=(out[1], -out[0], 0))
    turn = {0: (-90, 0, 0), 1: (90, 0, 0), 2: (0, -90, 0), 3: (0, 90, 0)}[side]
    rivets([(p[0] + out[0] * 0.005, p[1] + out[1] * 0.005, p[2] + d) for p, d in ((spots[1], 0.04), (spots[2], 0), (spots[3], 0.0), (spots[4], -0.06))], IRON, 0.013, turn)


def body(gone=()):
    tub(gone)
    for x in (-0.3, 0.3):
        strap(x, 0, 0)
        strap(x, 0, 1, dent=-0.004)
    for y in (-0.42, 0.02, 0.44):
        strap(0, y, 2)
        strap(0, y, 3, dent=-0.005)
    # Corners: two strips of iron that meet, and the rim, knocked about
    for sx in (-1, 1):
        for sy in (-1, 1):
            low, high = (sx * (wide(FLOOR) + 0.024), sy * (long(FLOOR) + 0.024), FLOOR - 0.02), (sx * (wide(RIM) + 0.024), sy * (long(RIM) + 0.024), RIM + 0.004)
            angle = [(0, 0), (-sx * 0.075, 0), (-sx * 0.075, -sy * 0.01), (-sx * 0.01, -sy * 0.01), (-sx * 0.01, -sy * 0.075), (0, -sy * 0.075)]
            loft([[(p[0] + a, p[1] + b, p[2]) for a, b in angle] for p in (low, tuple((l + h) / 2 for l, h in zip(low, high)), high)], IRON)
            for t in (0.15, 0.5, 0.85):
                at = [l + (h - l) * t for l, h in zip(low, high)]
                rivets([(at[0] - sx * 0.045, at[1], at[2])], IRON, 0.012, (-90 * sy, 0, 0))
                rivets([(at[0], at[1] - sy * 0.045, at[2])], IRON, 0.012, (0, 90 * sx, 0))
    line = []
    w, l = wide(RIM), long(RIM)
    edge = [(-w, -l), (w, -l), (w, l), (-w, l)]
    for (x0, y0), (x1, y1) in zip(edge, edge[1:] + edge[:1]):
        line += [(x0 + (x1 - x0) * t + near(0.007), y0 + (y1 - y0) * t + near(0.007), RIM + 0.004 + near(0.006)) for t in (0.04, 0.27, 0.5, 0.73, 0.96)]
    flat = [(-0.03, -0.028), (0.03, -0.028), (0.03, 0.006), (0.022, 0.012), (-0.022, 0.012), (-0.03, 0.006)]
    rings = []
    for i, p in enumerate(line):
        a, b = Vector(line[i - 1]), Vector(line[(i + 1) % len(line)])
        way = (b - a).normalized()
        side = way.cross(Vector((0, 0, 1))).normalized()
        rings.append([tuple(Vector(p) + side * u + Vector((0, 0, v))) for u, v in flat])
    loft(rings + rings[:1], IRON, (False, False))
    # Under it: two beams, a cross beam with a buffer at each end, and what holds the axles
    for x in (-0.27, 0.27):
        plank(1.86, 0.13, 0.11, (x, 0, FLOOR - 0.1), (90, 0, 90), TAR, 0.004, 0.012)
    for y in (-0.88, 0.88):
        plank(0.96, 0.15, 0.09, (0, y, FLOOR - 0.11), (90, 0, 0), TAR, 0.004, 0.012)
        s = 1 if y > 0 else -1
        lathe([(0.03, 0), (0.03, 0.05), (0.075, 0.06), (0.08, 0.075), (0.06, 0.085)], (0, y + s * 0.045, FLOOR - 0.1), IRON, 12, (-90 * s, 0, 0))
        for x in (-0.38, 0.38):
            rivets([(x, y + s * 0.046, FLOOR - 0.08), (x, y + s * 0.046, FLOOR - 0.14)], IRON, 0.016, (-90 * s, 0, 0))
    for y in (-0.46, 0.46):
        for x in (-0.27, 0.27):
            box((0.13, 0.16, 0.14), (x, y, 0.245), IRON, 0.02)
            box((0.05, 0.3, 0.03), (x, y, 0.32), IRON, 0.008)
    # A hook and three links of chain at the back
    pipe([(0, -0.96, 0.3), (0, -1.0, 0.29), (0, -1.025, 0.25), (0, -1.0, 0.215), (0, -0.975, 0.225)], 0.011, IRON, 6)


def lantern():
    """A round brass lamp, looking along +y."""
    with moved((0, 0, 0)):
        lathe([(0.0, -0.1), (0.045, -0.1), (0.075, -0.07), (0.088, -0.01), (0.088, 0.055), (0.108, 0.07), (0.112, 0.085), (0.1, 0.095), (0.09, 0.09), (0.07, 0.03), (0.0, 0.0)], (0, 0, 0), BRASS, 16, (-90, 0, 0))
        lathe([(0.02, 0), (0.032, 0.012), (0.022, 0.03), (0.03, 0.045), (0.0, 0.06)], (0, -0.02, 0.085), BRASS, 10)
        pipe([(-0.05, -0.02, 0.1), (-0.045, -0.02, 0.16), (0, -0.02, 0.185), (0.045, -0.02, 0.16), (0.05, -0.02, 0.1)], 0.006, BRASS, 5)
        box((0.04, 0.05, 0.05), (0, -0.01, -0.1), IRON, 0.008)


def painted(half_x, half_y, side):
    """A plate of sheet iron over the boards, in the colour of who rides in it: tunnel.ts paints what is WORN. It leans as they do."""
    low, high, thick = FLOOR + 0.09, RIM - 0.07, 0.012
    for s in (-1, 1):
        rows = []
        for z in (low, (low + high) / 2, high):
            out = (wide if side else long)(z) + 0.02
            half = (half_y if side else half_x) + 0.1 * (z - low)
            line = [(-half, 0), (-half * 0.4, 0.006), (half * 0.35, 0.004), (half, 0)]
            rows.append([(s * (out + d + e), u, z) if side else (u, s * (out + d + e), z) for e in (0, thick) for u, d in (line if e else line[::-1])])
        loft(rows, WORN)
        for z in (low + 0.045, high - 0.045):
            out = (wide if side else long)(z) + 0.022 + thick
            half = (half_y if side else half_x) - 0.03
            for k in range(5 if side else 3):
                u = -half + k * half * 2 / (4 if side else 2)
                rivets([(s * out, u, z) if side else (u, s * out, z)], IRON, 0.013, (0, 90 * s, 0) if side else (-90 * s, 0, 0))


with prop("cart"):
    bounds(0.7, 1.1, 0, 1.3)
    body()
    painted(0, 0.64, True)
    painted(0.38, 0, False)
    # A bench across it with a cushion, a lever for the brake, a bar to hold on to
    plank(1.0, 0.3, 0.04, (0, -0.3, 0.9 - 0.045), paint=OAK)
    loft([[(x, y - 0.3, z) for x, y in corners(0.86 - 2 * e, 0.3 - 2 * e, 0.05)] for e, z in ((0.012, 0.878), (0, 0.892), (0, 0.915), (0.02, 0.933), (0.07, 0.94))], "leather #8c3b2c")
    with moved((0.6, 0.1, 0)):
        pipe([(0.0, 0.0, 0.42), (0.02, -0.05, 0.9), (0.045, -0.13, 1.28)], 0.013, IRON, 6)
        rod(0.02, 0.15, (0.043, -0.125, 1.24), "wood #7a4a2c", (18, 6, 0), 0.023, 8, 0.004)
        box((0.02, 0.22, 0.05), (0.0, 0.0, 0.44), IRON, 0.006)
    pipe([(-0.36, 0.62, RIM - 0.06), (-0.36, 0.6, RIM + 0.1), (0.36, 0.6, RIM + 0.1), (0.36, 0.62, RIM - 0.06)], 0.014, STEEL, 6, bend=0.06)
    for s in (-1, 1):
        rod(0.021, 0.16, (s * 0.24 - 0.08, 0.6, RIM + 0.1), "leather #2f2622", (0, 90, 0), sides=8)
    # The headlamp: a large one, on an iron of its own, with a guard of wire and a hood
    with moved((0, 0.95, RIM + 0.09), size=1.42):
        lantern()
        for k in (-0.045, 0, 0.045):
            pipe([(k, 0.09, -math.sqrt(0.1**2 - k * k)), (k, 0.112, 0), (k, 0.09, math.sqrt(0.1**2 - k * k))], 0.0035, IRON, 4, bend=0.03)
        sweep([(0.118 * math.sin(a), 0.0, 0.118 * math.cos(a)) for a in (math.radians(-80 + 20 * k) for k in range(9))], [(0.0, 0.03), (0.01, 0.105), (0.014, 0.105), (0.004, 0.03)], BRASS, up=(0, 1, 0))
    box((0.09, 0.16, 0.12), (0, 0.9, RIM - 0.02), IRON, 0.01)
    # A bell on a bracket, with a cord
    pipe([(-0.46, 0.74, RIM), (-0.47, 0.76, RIM + 0.26), (-0.4, 0.78, RIM + 0.31), (-0.33, 0.78, RIM + 0.29)], 0.011, IRON, 6, bend=0.05)
    lathe([(0.075, 0), (0.07, 0.012), (0.05, 0.045), (0.043, 0.085), (0.022, 0.105), (0.0, 0.108)], (-0.33, 0.78, RIM + 0.17), BRASS, 14)
    ball(0.017, (-0.33, 0.78, RIM + 0.165), IRON, sides=6, rows=4)
    pipe([(-0.33, 0.78, RIM + 0.16), (-0.325, 0.72, RIM + 0.08), (-0.33, 0.62, RIM + 0.02)], 0.005, "leather #8c3b2c", 4)
    # Irons that hold the plates with the number, in front and at the back (tunnel.ts hangs them)
    for s in (-1, 1):
        box((0.36, 0.018, 0.27), (0, s * (long(0.8) + 0.05), 0.8), IRON, 0.006, (-LEAN_Y * s, 0, 0))

with prop("cart-wreck"):
    bounds(0.7, 1.1, 0, 1.2)
    body({("side", 1, 3), ("side", 1, 2), ("end", -1, 3), ("side", -1, 3)})

with prop("wheels"):
    rod(0.026, 0.94, (-0.47, 0, 0), STEEL, (0, 90, 0), sides=8)
    for s in (-1, 1):
        # The flange runs inside the rail, 45 cm from the middle
        lathe([(0.15, -0.045), (0.235, -0.045), (0.235, -0.025), (0.205, -0.018), (0.2, 0.045), (0.155, 0.045), (0.15, -0.045)], (s * 0.45, 0, 0), IRON, 20, (0, 90 * s, 0))
        lathe([(0.045, -0.05), (0.05, 0.05), (0.03, 0.075), (0, 0.078)], (s * 0.45, 0, 0), IRON, 10, (0, 90 * s, 0))
        for k in range(6):
            a = math.tau * k / 6
            box((0.03, 0.036, 0.13), (s * 0.45, math.sin(a) * 0.1, math.cos(a) * 0.1), IRON, 0.006, (-math.degrees(a), 0, 0))


# ---------- the doors in the arches: one leaf from its hinge to the right, the same from both sides ----------

HALF, SPRING = 0.85, 1.55
top = lambda x: SPRING + math.sqrt(max(0.0, HALF**2 - (HALF - x) ** 2))
with prop("leaf"):
    bounds(0.87, 0.1, 0, 2.4)
    n = 5
    for k in range(n):
        x0, x1 = 0.012 + k * (HALF - 0.016) / n, 0.012 + (k + 1) * (HALF - 0.016) / n - 0.006
        high = [top(x0), top(x1)]
        row, shift = rnd.randrange(5), rnd.random()
        c, t = 0.008, 0.026
        outline = [(x0, -t + c), (x0 + c, -t), (x1 - c, -t), (x1, -t + c), (x1, t - c), (x1 - c, t), (x0 + c, t), (x0, t - c)]
        points = [(x, y, 0.02 + near(0.006)) for x, y in outline] + [(x, y, high[0] + (high[1] - high[0]) * (x - x0) / (x1 - x0) - 0.01) for x, y in outline]
        faces = [[i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i] for i in range(8)] + [list(range(8))[::-1], list(range(8, 16))]
        middle = (x0 + x1) / 2
        put(points, faces, "boards #6f7f63 uv", [[(points[p][2] + shift, 1 - ((78 + 78 * row) / 512 * 1.1 + (points[p][0] - middle) * 0.9)) for p in f] for f in faces])
    for s in (-1, 1):
        for z in (0.34, 1.42):
            # Strap hinges that end in a point
            shape = [(0.0, -0.035), (0.52, -0.024), (0.6, -0.045), (0.68, 0), (0.6, 0.045), (0.52, 0.024), (0.0, 0.035)]
            loft([[(x, s * y, z + h) for x, h in (shape if s < 0 else shape[::-1])] for y in (0.026, 0.036)], IRON)
            rivets([(x, s * 0.035, z) for x in (0.07, 0.22, 0.37, 0.5)], IRON, 0.016, (-90 * s, 0, 0))
            rod(0.022, 0.13, (0.0, 0, z - 0.065), IRON, sides=8)
        plank(0.8, 0.13, 0.03, (0.44, s * 0.04, 0.88), (90, 0, 0), "boards #64735a uv", 0.002)
        lathe([(0.045, 0), (0.045, 0.008), (0.02, 0.014)], (0.74, s * 0.055, 1.06), IRON, 10, (-90 * s, 0, 0))
        pipe([(0.74 + 0.05 * math.sin(a), s * 0.075, 1.02 - 0.05 * math.cos(a)) for a in (math.tau * k / 10 for k in range(11))], 0.009, IRON, 5)


# ---------- what blocks a track ----------

with prop("barrier"):
    for x in (-0.72, 0.72):
        for s in (-1, 1):
            plank(1.25, 0.09, 0.05, (x, s * 0.17, 0.58), (90, 90 + s * -16, 90), OLD)
        plank(0.42, 0.08, 0.04, (x, 0, 0.3), (0, 0, 90), OLD)
    for z, k in ((0.98, 0), (0.56, 1)):
        for i in range(7):
            x = -0.84 + i * 0.28
            box((0.28, 0.035, 0.2), (x, -0.135 if z > 0.7 else -0.225, z), RED if (i + k) % 2 else WHITE, 0.0)
        box((1.965, 0.02, 0.21), (0, -0.11 if z > 0.7 else -0.2, z), OLD.replace(" uv", ""), 0)
    rod(0.05, 0.03, (0, -0.12, 1.08), IRON, sides=10)

with prop("lamp-red"):
    lathe([(0.075, 0), (0.075, 0.03), (0.06, 0.04), (0.052, 0.045)], (0, 0, 0), IRON, 10)
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        rod(0.006, 0.15, (math.cos(a) * 0.066, math.sin(a) * 0.066, 0.03), IRON, sides=4)
    lathe([(0.075, 0.18), (0.07, 0.2), (0.03, 0.23), (0.028, 0.25), (0.0, 0.255)], (0, 0, 0), IRON, 10)
    pipe([(-0.06, 0, 0.2), (-0.05, 0, 0.3), (0, 0, 0.33), (0.05, 0, 0.3), (0.06, 0, 0.2)], 0.006, IRON, 5)


# ---------- timber ----------

with prop("frame"):
    bounds(4, 0.4, -0.5, 4.6)
    # High enough that they never hide an answer. Two leaning posts and a beam on them, wedged against the rock, with boards that hold back what comes down
    for s in (-1, 1):
        post(4.0, 0.15, (s * 3.62, near(0.03), -0.3), (0, -s * 4, 0))
        post(0.95, 0.09, (s * 3.42, 0, 2.95), (0, -s * 48, 0), OLD)
        box((0.3, 0.1, 0.08), (s * 3.33, 0, 3.6), "wood #a57d52", 0.02, (0, s * 14, 0))
        for z in (3.48, 3.33):
            rivets([(s * 3.32, -0.16, z)], IRON, 0.02, (90, 0, 0))
        pipe([(s * 3.27, -0.17, 3.38), (s * 3.27, -0.2, 3.4), (s * 2.99, -0.2, 3.81), (s * 2.99, -0.17, 3.83)], 0.012, IRON, 5)
    post(7.2, 0.17, (-3.6, 0, 3.86), (0, 90, 0))
    for x, h in ((-1.3, 0.3), (0.9, 0.34)):
        post(h, 0.075, (x, 0, 3.98), (near(6), near(6), 0), OLD, 6)
        box((0.34, 0.14, 0.07), (x, 0, 4.0 + h), "wood #a57d52", 0.015, (0, near(8), 0))

with prop("bent"):
    bounds(4.2, 0.4, -8.2, 0)
    # Carries the tracks over the water: 3 m from one to the next
    post(7.5, 0.17, (-3.75, 0, -0.56), (0, 90, 0))
    for x, lean in ((-3.0, 7), (-1.1, 1.5), (1.1, -1.5), (3.0, -7)):
        post(7.4, 0.16, (x - math.sin(math.radians(lean)) * 7.2, 0, -8.0), (0, lean, 0))
    for z in (-3.2, -5.8):
        half = 3.25 + (-z - 0.6) * 0.12
        plank(half * 2, 0.24, 0.09, (0, -0.2, z), (90, 0, 0), TAR, 0.02, 0.012)
    for s in (-1, 1):
        plank(7.1, 0.2, 0.07, (0, 0.2, -2.1), (90, s * 21, 0), TAR, 0.02, 0.012)


# ---------- iron ----------

with prop("column"):
    # Cast iron, fluted, 3.88 m high: from the platform to the girder
    flutes = 12
    def fluted(r, z):
        return [((r - 0.012 * (k % 2)) * math.cos(math.tau * k / (flutes * 2)), (r - 0.012 * (k % 2)) * math.sin(math.tau * k / (flutes * 2)), z) for k in range(flutes * 2)]
    lathe([(0.2, 0), (0.2, 0.1), (0.17, 0.13), (0.17, 0.42), (0.19, 0.45), (0.19, 0.49), (0.135, 0.55)], (0, 0, 0), "chipped #3f5a4c", 16)
    loft([fluted(0.13, 0.54), fluted(0.105, 3.2)], "chipped #3f5a4c")
    lathe([(0.105, 3.18), (0.14, 3.21), (0.14, 3.25), (0.11, 3.28), (0.115, 3.42), (0.17, 3.56), (0.2, 3.6), (0.2, 3.66)], (0, 0, 0), "chipped #3f5a4c", 16)
    box((0.44, 0.44, 0.05), (0, 0, 3.68), "chipped #3f5a4c", 0.01)
    for s in (-1, 1):
        sweep([(0, s * (0.12 + 0.62 * math.sin(a)), 2.95 + 0.72 * (1 - math.cos(a))) for a in (math.pi / 2 * k / 6 for k in range(7))], [(0.025, 0.03), (-0.025, 0.03), (-0.025, -0.03), (0.025, -0.03)], "chipped #3f5a4c", up=(1, 0, 0))
        pipe([(0, s * (0.2 + 0.085 * math.cos(a)), 3.42 + 0.085 * math.sin(a)) for a in (math.tau * k / 10 for k in range(11))], 0.014, "chipped #3f5a4c", 5)

with prop("shade"):
    # An enamelled lamp shade that hangs from a pipe; the bulb is in tunnel.ts
    rod(0.014, 0.5, (0, 0, 0.17), IRON, sides=6)
    lathe([(0.03, 0.2), (0.05, 0.19), (0.055, 0.1), (0.09, 0.075), (0.2, 0.0), (0.205, -0.012), (0.19, -0.004), (0.08, 0.06), (0.04, 0.07)], (0, 0, 0), "gloss #2f5a4b", 18)

# ---------- rock ----------

def cone(r, h, at, paint, seed, sides=8, rows=6, lean=0.0):
    """A stalactite, tip down: rings like candle wax."""
    random.seed(seed)
    phase = [random.uniform(0, 6.28) for _ in range(6)]
    rings = []
    for i in range(rows + 1):
        t = i / rows
        w = r * ((1 - t) ** 1.35 * 0.92 + 0.03) * (1 + 0.11 * math.sin(t * 21 + phase[0]) + 0.07 * math.sin(t * 47 + phase[1]))
        rings.append([(math.cos(a) * w * (1 + 0.2 * math.sin(a * 2 + phase[2] + t) + 0.12 * math.sin(a * 5 + phase[3] - t * 2)) + lean * t * h, math.sin(a) * w * (1 + 0.18 * math.sin(a * 3 + phase[4])), -t * h) for a in (math.tau * k / sides for k in range(sides))])
    with moved(at):
        loft(rings, paint)


with prop("stalactites"):
    for i, (x, y, r, h) in enumerate(((0, 0, 0.75, 4.6), (1.15, 0.35, 0.45, 2.9), (-0.95, -0.45, 0.5, 3.3), (0.55, -0.9, 0.3, 1.8), (-0.4, 0.95, 0.35, 2.2), (1.7, -0.5, 0.22, 1.2), (-1.7, 0.2, 0.25, 1.4))):
        cone(r, h, (x, y, 0.3), "stone #8d7f72", 20 + i)


def cliff(folder, name, arc, reach, flip=False):
    """A scanned cliff as half of a tunnel: its breadth goes along the tunnel, its height up the wall to the crown."""
    source = next(f for base in (Path.home() / "Downloads/Secure/SourceArt/CC0/polyhaven", Path.home() / "Downloads/snowline/raw/models") for f in glob.glob(f"{base}/{folder}/*.gltf"))
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=source)
    new = [o for o in bpy.data.objects if o not in before]
    rock = next(o for o in new if o.type == "MESH")
    bpy.context.view_layer.objects.active = rock
    bpy.ops.object.select_all(action="DESELECT")
    rock.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    less = rock.modifiers.new("less", "DECIMATE")
    less.ratio = 1800 / len(rock.data.polygons)
    bpy.ops.object.modifier_apply(modifier="less")
    v = [x.co.copy() for x in rock.data.vertices]
    middle = sum(v, Vector()) / len(v)
    # The plane it lies in: from its foot to its top, seen from the front
    foot, head = ([p for p in v if (p.z > middle.z) == up] for up in (False, True))
    up = (sum(head, Vector()) / len(head) - sum(foot, Vector()) / len(foot))
    up.x = 0
    up.normalize()
    out = Vector((0, -up.z, up.y)) if up.z > 0 else Vector((0, up.z, -up.y))
    flat = [((p - middle).x, (p - middle).dot(up), (p - middle).dot(out)) for p in v]
    trim = lambda i, q: sorted(p[i] for p in flat)[int(q * (len(flat) - 1))]
    x0, x1, y0, y1 = trim(0, 0.03), trim(0, 0.97), trim(1, 0.02), trim(1, 0.98)
    for vertex, (x, y, h) in zip(rock.data.vertices, flat):
        u, t = (x - x0) / (x1 - x0), (y - y0) / (y1 - y0)
        if flip:
            u, t = 1 - u, 1 - t
        px, pz, nx, nz = arc(t)
        lift = max(-0.55, min(0.5, h * reach)) * min(1, max(0, 4 * min(1 - t, 1)) + 0.15) + 0.1
        vertex.co = (px + nx * lift, (u - 0.5) * 6.5, pz + nz * lift)
    rock.data.update()
    # Its faces have to look into the tunnel
    inwards = sum(((Vector((0, f.center.y, 1.8)) - f.center).dot(f.normal) * f.area) for f in rock.data.polygons)
    if inwards < 0:
        rock.data.flip_normals()
    for f in rock.data.polygons:
        f.use_smooth = True
    rock.data.set_sharp_from_angle(angle=math.radians(50))
    for o in new:
        if o is not rock:
            bpy.data.objects.remove(o)
    rock.name = rock.data.name = name
    # The same as `bounds`
    more = bpy.data.meshes.new("bounds")
    more.from_pydata([(s * 5, s * 3.6, z) for s in (-1, 1) for z in (-1, 5.5, 5.5)], [], [(0, 1, 2), (3, 4, 5)])
    thing = bpy.data.objects.new("bounds", more)
    bpy.context.collection.objects.link(thing)
    more.materials.append(rock.data.materials[0])
    bpy.ops.object.select_all(action="DESELECT")
    thing.select_set(True)
    rock.select_set(True)
    bpy.context.view_layer.objects.active = rock
    bpy.ops.object.join()


def horseshoe(side):
    """The half of the tunnel's outline on one side: 0 at the foot, 1 at the crown. Gives x, z and the way in."""
    line = [(3.72, -0.35), (3.84, 0.4), (3.86, 1.2), (3.8, 1.9)] + [(3.8 * math.cos(a), 1.9 + 2.6 * math.sin(a)) for a in (math.pi / 2 * k / 14 for k in range(1, 15))] + [(-0.5, 4.48)]
    far = [0.0]
    for a, b in zip(line, line[1:]):
        far.append(far[-1] + math.dist(a, b))

    def at(t):
        d = min(max(t, -0.02), 1.02) * far[-1]
        i = max(1, next((k for k, f in enumerate(far) if f >= d), len(far) - 1))
        k = (d - far[i - 1]) / (far[i] - far[i - 1])
        (ax, az), (bx, bz) = line[i - 1], line[i]
        way = Vector((bx - ax, bz - az)).normalized()
        return side * (ax + (bx - ax) * k), az + (bz - az) * k, side * -way.y, way.x

    return at


cliff("rock_face_01", "rock-left", horseshoe(-1), 1.0, True)
cliff("rock_face_02", "rock-right", horseshoe(1), 1.6, True)


# ---------- where the bridge is gone: ahead, into the gap, is +y here ----------

YELLOW, BLACK = "chipped #c99a2b", "chipped #26231f"


def splinters(wide, thick, reach, at, turn=(0, 0, 0), paint=OLD, teeth=5):
    """Where a beam along +y broke: long wedges that end in points. `at` is the middle of what is left of it."""
    edges = [-0.5] + sorted(near(0.42) for _ in range(teeth - 1)) + [0.5]
    with moved(at, turn):
        for a, b in zip(edges, edges[1:]):
            long, low = reach * rnd.uniform(0.25, 1.0), rnd.uniform(-0.5, 0.2)
            x0, x1, z0, z1 = a * wide, b * wide, -thick / 2, thick / 2
            tip = ((x0 + x1) / 2 + near(0.02), long, low * thick)
            points = [(x0, -0.25, z0), (x1, -0.25, z0), (x1, -0.25, z1), (x0, -0.25, z1), (x0, long * 0.35, z0 * 0.9), (x1, long * 0.3, z0 * 0.9), (x1, long * 0.45, z1 * 0.8), (x0, long * 0.3, z1), tip]
            faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8)]
            row, shift = rnd.randrange(5), rnd.random()
            uv = [[(points[i][1] + shift, 1 - ((60 + 78 * row) / 512 * 1.1 + (points[i][0] + points[i][2]) * 0.5)) for i in f] for f in faces]
            put(points, faces, paint, uv)


def bent_rail(x, line):
    """A rail along +y whose end is torn: `line` is where it goes from there, as sideways, ahead and up."""
    outline = [(-0.052, -0.13), (0.052, -0.13), (0.052, -0.112), (0.012, -0.095), (0.012, -0.04), (0.034, -0.028), (0.032, 0.0), (-0.032, 0.0), (-0.034, -0.028), (-0.012, -0.04), (-0.012, -0.095), (-0.052, -0.112)]
    points = [Vector((x, -0.12, 0)), Vector((x, 0.02, 0))] + [Vector((x + a, b, c)) for a, b, c in line]
    smooth = []
    for i in range(len(points) - 1):
        p = [points[max(0, i - 1)], points[i], points[i + 1], points[min(len(points) - 1, i + 2)]]
        for t in (0, 0.33, 0.67):
            smooth.append(0.5 * ((2 * p[1]) + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t**3))
    sweep(smooth + [points[-1]], outline, "dull #6b5444")


with prop("torn"):
    bounds(4, 2.6, -3, 1.2)
    ways = [
        [(0.02, 0.4, 0.05), (0.1, 0.85, 0.3), (0.28, 1.2, 0.72)], [(0.0, 0.5, -0.03), (-0.06, 1.1, -0.28), (-0.1, 1.5, -0.85)],
        [(0.0, 0.3, 0.02), (-0.05, 0.7, 0.12), (-0.22, 1.05, 0.2)], [(0.02, 0.6, 0.0), (0.05, 1.3, -0.12), (0.2, 2.0, -0.5)],
        [(0.0, 0.4, -0.04), (0.02, 0.75, -0.25), (0.0, 0.95, -0.7)], [(0.0, 0.45, 0.08), (0.06, 0.8, 0.38), (0.02, 0.95, 0.86)],
    ]
    for i, line in enumerate(ways):
        bent_rail((i // 2 - 1) * 2.2 + (-0.45 if i % 2 == 0 else 0.45), line)
    for lane in (-2.2, 0, 2.2):
        # Sleepers that hang on by a nail, and what is left of others
        for k in range(2):
            y, low = 0.28 + k * 0.5 + near(0.08), -0.24 - k * 0.12 - rnd.random() * 0.1
            with moved((lane + near(0.25), y, low), (near(24), near(20), near(26))):
                side = rnd.choice((-1, 1))
                box((0.8, 0.22, 0.12), (side * 0.3, 0, 0), "boards #5a4636", 0.012)
                splinters(0.22, 0.12, 0.5, (side * -0.05, 0, 0), (0, 0, 90 * side), "boards #8f7354 uv", 4)
        for s in (-0.55, 0.5):
            splinters(0.26, 0.1, 0.7, (lane + s + near(0.1), -0.05, -0.2), (near(8), near(10), near(10)), "boards #8f7354 uv", 4)
    for x in (-3, -1.1, 1.1, 3):
        splinters(0.26, 0.36, 1.3, (x, 0, -0.45), (near(4) - 5, 0, near(6)), "boards #7d6248 uv", 6)
    # A plank that swings from its last nail
    plank(1.9, 0.2, 0.05, (2.6, 0.75, -1.1), (62, 12, 80), OLD, 0.012)
    plank(1.5, 0.2, 0.05, (-3.1, 0.5, -0.8), (48, -20, 96), OLD, 0.012)


def stripes(w, h, at, turn=(0, 0, 0), wide=0.2):
    """A board with slanting stripes, facing -y, worn by the years."""
    with moved(at, turn):
        box((w + 0.01, 0.028, h + 0.01), (0, 0.016, 0), "boards #8a6a48", 0.004)
        x, k = -w / 2 - h, 0
        while x < w / 2:
            clip = lambda v: max(-w / 2, min(w / 2, v))
            points = [(clip(x), 0, -h / 2), (clip(x + wide), 0, -h / 2), (clip(x + wide + h), 0, h / 2), (clip(x + h), 0, h / 2)]
            if points[1][0] > points[0][0] or points[2][0] > points[3][0]:
                put(points, [(0, 1, 2, 3)], BLACK if k % 2 else YELLOW)
            x, k = x + wide, k + 1


with prop("warning"):
    # Beside the tracks, on a post, with a red lamp on top (lamp-red)
    bounds(0.5, 0.3, 0, 1.9)
    plank(1.8, 0.1, 0.09, (0, 0.06, 0.9), (0, 90, 0), OLD, 0.006)
    stripes(0.78, 0.2, (0, -0.01, 1.42), (0, 5, 0))
    stripes(0.78, 0.2, (0, -0.01, 1.12), (0, -4, 0))
    rivets([(0, -0.025, 1.42), (0, -0.025, 1.12)], IRON, 0.018, (90, 0, 0))

with prop("gantry"):
    # Over all three tracks. Words go on the board, above the beam
    bounds(3.6, 0.4, -0.4, 4)
    for s in (-1, 1):
        post(3.6, 0.1, (s * 3.14, 0, -0.35), (0, near(1), 0), OLD)
        post(0.95, 0.06, (s * 3.08, 0, 2.45), (0, -s * 45, 0), OLD, 6)
        box((0.26, 0.24, 0.02), (s * 3.12, 0, 3.05), IRON, 0.006)
    post(6.7, 0.1, (-3.35, 0, 3.2), (0, 90, 0), OLD)
    for x in (-1.15, 1.15):
        plank(0.75, 0.09, 0.05, (x, 0.06, 3.55), (0, 90, 0), OLD, 0.004)
    for z in (3.42, 3.6, 3.78):
        plank(2.75, 0.17, 0.035, (near(0.03), 0.01, z), (90, near(0.6), 0), OAK, 0.005)
    stripes(1.1, 0.16, (-2.05, -0.1, 3.2), (0, 0, 0), 0.16)
    stripes(1.1, 0.16, (2.05, -0.1, 3.2), (0, 0, 0), 0.16)


# ---------- a train of ore: comes along -y here, its front at y = 0 ----------

GREENISH, ORE = "chipped #4d6a52", "stone #4e3a30"


def wheel_set(y, r=0.2):
    rod(0.03, 0.9, (-0.45, y, r), IRON, (0, 90, 0), sides=6)
    for s in (-1, 1):
        lathe([(0.0, -0.05), (r + 0.035, -0.05), (r + 0.035, -0.028), (r, -0.02), (r, 0.045), (r * 0.8, 0.045), (r * 0.72, 0.01), (0.06, 0.015), (0.05, 0.06), (0, 0.062)], (s * 0.45, y, r), RUST, 14, (0, 90 * s, 0))


with prop("loco"):
    bounds(0.9, 3.5, 0, 2.2)
    for y in (0.85, 2.35):
        wheel_set(y)
        for s in (-1, 1):
            box((0.12, 0.34, 0.2), (s * 0.6, y, 0.3), IRON, 0.02)
            for k in range(5):
                box((0.07, 0.62 - k * 0.09, 0.016), (s * 0.63, y, 0.44 + k * 0.02), RUST, 0)
    # The frame of thick plate, with a buffer beam in front
    for s in (-1, 1):
        box((0.05, 3.0, 0.34), (s * 0.64, 1.6, 0.52), "dull #4b443d", 0.01)
        rivets([(s * 0.665, 0.25 + k * 0.3, 0.64) for k in range(10)], IRON, 0.016, (0, 90 * s, 0))
    box((1.36, 0.12, 0.46), (0, 0.06, 0.5), "dull #4b443d", 0.02)
    stripes(1.34, 0.2, (0, -0.02, 0.6), (0, 0, 0), 0.17)
    for s in (-1, 1):
        lathe([(0.05, 0), (0.05, 0.1), (0.13, 0.12), (0.135, 0.14), (0.1, 0.16), (0, 0.165)], (s * 0.42, 0.0, 0.42), IRON, 14, (90, 0, 0))
    pipe([(0, 0.0, 0.36), (0, -0.12, 0.36), (0, -0.17, 0.3), (0, -0.12, 0.24)], 0.025, IRON, 6)
    # The hood, round at its top, with a grille in front and slits at the sides
    side = [(-0.56, 0.66), (-0.56, 1.22), (-0.5, 1.36), (-0.36, 1.43), (0.36, 1.43), (0.5, 1.36), (0.56, 1.22), (0.56, 0.66)]
    loft([[(x * k, y, 0.66 + (z - 0.66) * (0.5 + 0.5 * k)) for x, z in side] for y, k in ((0.16, 0.94), (0.2, 1.0), (1.95, 1.0))], GREENISH)
    for k in range(6):
        box((0.62, 0.03, 0.03), (0, 0.15, 0.74 + k * 0.062), "dull #2c2a28", 0, (30, 0, 0))
    for s in (-1, 1):
        for k in range(8):
            box((0.02, 0.1, 0.36), (s * 0.565, 0.5 + k * 0.16, 0.98), "dull #38463b", 0, (0, 0, s * 24))
        rivets([(s * 0.562, 0.3 + k * 0.32, 1.24) for k in range(6)], GREENISH, 0.013, (0, 90 * s, 0))
        pipe([(s * 0.6, 0.35, 1.1), (s * 0.64, 0.37, 1.32), (s * 0.64, 1.8, 1.32), (s * 0.6, 1.82, 1.1)], 0.014, IRON, 6, bend=0.05)
        # The lamps
        lathe([(0.03, -0.16), (0.1, -0.13), (0.165, -0.04), (0.17, 0.03), (0.195, 0.045), (0.195, 0.07), (0.17, 0.075), (0.15, 0.03), (0, -0.02)], (s * 0.31, 0.12, 1.24), BRASS, 18, (90, 0, 0))
    lathe([(0.05, 0), (0.05, 0.16), (0.075, 0.18), (0.075, 0.22), (0, 0.23)], (0.2, 0.7, 1.42), IRON, 10)
    lathe([(0.02, 0), (0.055, 0.02), (0.075, 0.08), (0.1, 0.1), (0.095, 0.105), (0, 0.09)], (-0.12, 0.42, 1.44), BRASS, 12)
    # The cab: an open roof on four irons, a seat and a wheel
    box((1.24, 0.05, 0.75), (0, 1.98, 1.0), GREENISH, 0.012)
    box((1.24, 0.05, 1.1), (0, 3.08, 1.15), GREENISH, 0.012)
    for s in (-1, 1):
        box((0.045, 1.1, 0.5), (s * 0.6, 2.53, 0.9), GREENISH, 0.01)
        for y in (2.0, 3.06):
            rod(0.024, 0.95, (s * 0.58, y, 1.05), IRON, sides=6)
    loft([[(x, y, 1.98 + 0.07 * math.cos(x / 0.72 * 1.4) + dz) for x, dz in ((-0.72, 0), (-0.4, 0), (0, 0), (0.4, 0), (0.72, 0), (0.72, 0.03), (0.4, 0.03), (0, 0.03), (-0.4, 0.03), (-0.72, 0.03))] for y in (1.78, 3.2)], "dull #6b4a3a")
    box((0.9, 0.4, 0.1), (0, 2.75, 0.95), "leather #3b2c26", 0.02)

with prop("wagon"):
    bounds(0.9, 1.35, 0, 1.9)
    for y in (-0.62, 0.62):
        wheel_set(y)
        box((1.0, 0.1, 0.12), (0, y, 0.44), IRON, 0.012)
    for x in (-0.3, 0.3):
        box((0.09, 2.5, 0.14), (x, 0, 0.42), "dull #4b443d", 0.012)
    for s in (-1, 1):
        lathe([(0.03, 0), (0.03, 0.08), (0.1, 0.1), (0.1, 0.12), (0, 0.13)], (0, s * 1.22, 0.42), IRON, 10, (-90 * s, 0, 0))
    # A tub of sheet iron with a rim, dented
    line = [(-0.66, 1.34), (-0.66, 0.95), (-0.34, 0.54), (0.34, 0.54), (0.66, 0.95), (0.66, 1.34)]
    ring_at = lambda y, k: [(x * k + near(0.012), y, 0.94 + (z - 0.94) * k + near(0.01)) for x, z in line]
    tubs = [ring_at(y, 1) for y in (-1.08, -0.4, 0.4, 1.08)]
    loft(tubs, "dull #7a4e38")
    for y in (-0.72, 0, 0.72):
        sweep([(x * 1.015, y, 0.94 + (z - 0.94) * 1.015) for x, z in line], [(0.03, 0.0), (0.03, 0.02), (-0.03, 0.02), (-0.03, 0.0)], "dull #5a3b2c", up=(0, 1, 0))
    for s in (-1, 1):
        pipe([(s * 0.67, -1.1, 1.34), (s * 0.67, 1.1, 1.34)], 0.024, RUST, 6)
        pipe([(-0.67, s * 1.1, 1.34), (0.67, s * 1.1, 1.34)], 0.024, RUST, 6)
    # The ore, heaped
    heap = lambda x, y: 1.32 + 0.3 * max(0, 1 - (x / 0.72) ** 2) * max(0, 1 - (y / 1.15) ** 2)
    n, m = 6, 9
    points = [(x, y, heap(x, y) + near(0.05) * (0 < i < n and 0 < k < m)) for i in range(n + 1) for k in range(m + 1) for x, y in [((i / n - 0.5) * 1.26, (k / m - 0.5) * 2.1)]]
    put(points, [(i * (m + 1) + k, (i + 1) * (m + 1) + k, (i + 1) * (m + 1) + k + 1, i * (m + 1) + k + 1) for i in range(n) for k in range(m)], ORE)
    for k in range(20):
        x, y, r = near(0.5), near(0.92), rnd.uniform(0.07, 0.17)
        bumps = [near(0.4) for _ in range(6)]
        ball(r, (x, y, heap(x, y) + r * 0.25), rnd.choice((ORE, "stone #6b4a38", "stone #3a3230", "stone #7d5a3c")), (1.2, 1, 0.8), 6, 3, lambda p: p * (1 + bumps[int((p.x + p.y * 2 + p.z * 3 + 6) * 1.7) % 6]), (near(90), near(90), near(90)))


# ---------- an iron trestle, 6 m of it, for the cave with the river of lava: its deck is at 0 ----------

GIRDER = "dull #5d4a40"


def girder(a, b, w, h, paint=GIRDER, up=(0, 0, 1)):
    """An I of iron from point to point."""
    t = 0.022
    sweep([a, b], [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h / 2 + t), (t / 2, -h / 2 + t), (t / 2, h / 2 - t), (w / 2, h / 2 - t), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, h / 2 - t), (-t / 2, h / 2 - t), (-t / 2, -h / 2 + t), (-w / 2, -h / 2 + t)], paint, up=up)


with prop("trestle"):
    bounds(4.4, 0.6, -10, 0)
    girder((-3.7, 0, -0.17), (3.7, 0, -0.17), 0.24, 0.34)
    legs = lambda s, z: s * (2.7 + -z * 0.13)
    for s in (-1, 1):
        girder((legs(s, 0), 0, -0.3), (legs(s, -9.6), 0, -9.6), 0.3, 0.26, up=(0, 1, 0))
        for z in (-2.9, -5.9):
            box((0.42, 0.05, 0.5), (legs(s, z), -0.16, z), GIRDER, 0.006)
            rivets([(legs(s, z) + a, -0.19, z + b) for a in (-0.14, 0.14) for b in (-0.17, 0, 0.17)], IRON, 0.02, (90, 0, 0))
        box((0.5, 0.05, 0.5), (legs(s, -0.6), -0.16, -0.55), GIRDER, 0.006)
        rivets([(legs(s, -0.6) + a, -0.19, -0.55 + b) for a in (-0.17, 0.17) for b in (-0.17, 0.17)], IRON, 0.02, (90, 0, 0))
    for z in (-2.9, -5.9):
        girder((legs(-1, z), 0, z), (legs(1, z), 0, z), 0.16, 0.18)
    for top, foot in ((-0.5, -2.9), (-2.9, -5.9), (-5.9, -9.4)):
        for s in (-1, 1):
            rod(0.026, math.dist((legs(-s, top), top), (legs(s, foot), foot)), (legs(-s, top), s * 0.05, top), RUST, (0, 180 - math.degrees(math.atan2(legs(s, foot) - legs(-s, top), top - foot)), 0), sides=6)
