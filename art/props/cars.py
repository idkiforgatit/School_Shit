# The vehicles of the town: metres, z up, nose to +x. Their wheels are props of their own, which town.ts puts under them.
# A body is two skins: the lower one goes round in columns, from the middle of the nose along the side to the middle of the
# tail, up over the shoulder to the middle; the other one, with the glass, stands on it. What lies on a skin (lights, gaps,
# handles) is cut to its shape. Neutral greys are for town.ts to paint. "far_" ones are simple, for a distance.
import math

import bpy

from make import box, lathe, loft, moved, prop, put, rod

BODY, GAP, RUBBER, PLASTIC, GLASS = "gloss #ffffff", "rubber #0e0f10", "rubber #1d1e20", "rubber #2b2d2f", "glass #1a2125"
CHROME, SILVER, LAMP, RED, AMBER = "metal #c3c8cb", "dull #aab0b3", "glass #dfe6ea", "glass #8c1a16", "glass #c9781f"
SEAT = "glass #0b0e10"  # what one makes out behind the glass

lerp = lambda a, b, k: a + (b - a) * k
mix = lambda a, b, k: tuple(p + (q - p) * k for p, q in zip(a, b))


def curve(*points):
    """A smooth line through (x, value) points, x rising."""
    slope = [(b[1] - a[1]) / (b[0] - a[0]) for a, b in zip(points, points[1:])]
    m = [slope[0], *(0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(slope, slope[1:])), slope[-1]]

    def at(x):
        x = min(max(x, points[0][0]), points[-1][0])
        i = next(i for i in range(len(slope)) if x <= points[i + 1][0])
        (x0, y0), (x1, y1) = points[i], points[i + 1]
        h, t = x1 - x0, (x - x0) / (x1 - x0)
        return y0 * (1 + 2 * t) * (1 - t) ** 2 + h * m[i] * t * (1 - t) ** 2 + y1 * t * t * (3 - 2 * t) + h * m[i + 1] * t * t * (t - 1)

    return at


class Skin:
    """A grid of points over the left half (y > 0): columns that each run upwards. The right half mirrors it."""
    def __init__(self, columns):
        self.p = columns

    def cover(self, paint):
        """paint(column, row) names what is between it and the next, or nothing."""
        spots, faces = {}, {}
        for k in (1, -1):
            for j in range(len(self.p) - 1):
                for r in range(len(self.p[0]) - 1):
                    what = paint(j, r)
                    if not what:
                        continue
                    found = spots.setdefault(what, {})
                    face = []
                    for x, y, z in (self.p[j][r], self.p[j + 1][r], self.p[j + 1][r + 1], self.p[j][r + 1])[::k]:
                        i = found.setdefault((round(x, 4), round(y * k, 4) + 0.0, round(z, 4)), len(found))
                        if i not in face:
                            face.append(i)
                    if len(face) > 2:
                        faces.setdefault(what, []).append(face)
        for what in faces:
            put(list(spots[what]), faces[what], what)

    def at(self, j, r):
        """The point at a column and a row, also between them."""
        j, r = min(max(j, 0), len(self.p) - 1.001), min(max(r, 0), len(self.p[0]) - 1.001)
        a, b = int(j), int(r)
        return mix(mix(self.p[a][b], self.p[a][b + 1], r - b), mix(self.p[a + 1][b], self.p[a + 1][b + 1], r - b), j - a)

    def off(self, j, r, out):
        """The same point, lifted off the skin."""
        a, b, c, d = self.at(j - 0.08, r), self.at(j + 0.08, r), self.at(j, r - 0.08), self.at(j, r + 0.08)
        u, v = [q - p for p, q in zip(a, b)], [q - p for p, q in zip(c, d)]
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        long = math.sqrt(sum(c * c for c in n)) or 1
        return tuple(p + q / long * out for p, q in zip(self.at(j, r), n))

    def row(self, j, z):
        """The row at which a column has a height."""
        for r in range(len(self.p[0]) - 1):
            a, b = self.at(j, r)[2], self.at(j, r + 1)[2] if r + 1 < len(self.p[0]) - 1 else self.at(j, r + 0.999)[2]
            if z <= b:
                return r + max(0, (z - a) / (b - a or 1))
        return len(self.p[0]) - 1.001


def sheet(rows, paint, sides=(1, -1)):
    """A small skin of its own from rows of points, on both sides of the car."""
    n = len(rows[0])
    faces = [(i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k) for i in range(len(rows) - 1) for k in range(n - 1)]
    for s in sides:
        put([(x, y * s, z) for row in rows for x, y, z in row], [f[::s] for f in faces], paint)


def steps(a, b):
    """From a to b by way of the whole numbers between them."""
    return [a, *range(math.floor(a) + 1, math.ceil(b)), b]


AXLES = {}  # of every body: where its wheels go, for town.ts


def car(name, near, long, wide, axles, r, shoulder, nose, tail, base, roof, eaves, cabin, panes, sill=0.19, crown=0.05, width=((-1, 0.955), (-0.4, 1), (0.4, 1), (1, 0.955)),
        front=((0, 0), (0.012, 0.3), (0.05, 0.57), (0.115, 0.77), (0.2, 0.89), (0.32, 0.955)), back=((0, 0), (0.008, 0.36), (0.025, 0.66), (0.065, 0.84), (0.14, 0.93), (0.27, 0.965)),
        section=((0, 0.93), (0.12, 0.975), (0.42, 1), (0.66, 0.992), (0.86, 0.965), (0.955, 0.93), (1, 0.87)), clad=False, skin=BODY, extra=None):
    """
    shoulder: (x, height) of the edge between the side and what is on top, tail to nose.  nose, tail: (share of the height, how far back it is there).
    base: x of the foot of the windscreen and of the back window.  roof: the same up there.  eaves: (x, height) of the roof at its edge.
    cabin: half its width at the foot and at the roof, as a share of the car's.  panes: (from, to) of the side windows, from the front, 0 to 1.
    """
    high, broad, inset = curve(*shoulder), curve(*((x * long / 2, w) for x, w in width)), curve(*section)
    nosed, tailed = curve(*nose), curve(*tail)
    reach = r + 0.05
    AXLES[name] = (axles, wide, r)
    turns = (0, 15, 38, 64, 90, 116, 142, 165, 180) if near else ()
    plan = [(long / 2 - d, f, 0) for d, f in (front if near else front[::2] + front[-1:])]
    arches = []
    for i, x in enumerate(axles[::-1]):  # the front one first
        if i:
            gap = (axles[1] - reach, axles[0] + reach)
            plan += [(lerp(*gap, k), 1, 0) for k in ((0.25, 0.5, 0.75) if near else (0.5,))]
        start = len(plan)
        plan += [(x + math.cos(math.radians(a)) * reach, 1, 0 if a in (0, 180) else r + math.sin(math.radians(a)) * reach) for a in turns] or [(x, 1, 0)]
        arches.append((x, range(start, len(plan))))
    plan += [(-long / 2 + d, f, 0) for d, f in reversed(back if near else back[::2] + back[-1:])]
    levels = [0, 0.1, 0.25, 0.42, 0.6, 0.78, 0.9, 0.965, 1] if near else [0, 0.42, 0.86, 1]
    inner = (0.66, 0.33, 0) if near else (0,)
    columns = []
    for x, f, low in plan:
        top, w = high(x), wide * f * (broad(x) if f == 1 else 1)
        n, t = max(0, 1 - (long / 2 - x) / 0.7), max(0, 1 - (x + long / 2) / 0.6)
        column = []
        for k in levels:
            z = lerp(low or sill, top, k)
            q = (z - sill) / (top - sill)
            column.append((x - n * nosed(q) + t * tailed(q), w * inset(q), z))
        ex, ey, ez = column[-1]
        columns.append(column + [(ex - (1 - g) * 0.06 * n, ey * g, ez + crown * (1 - g * g) * min(1, ey / wide * 1.15)) for g in inner])
    body = Skin(columns)
    rim = len(levels) - 1
    under = lambda j: base[1] + 0.2 < plan[j][0] < base[0] - 0.35 and base[1] + 0.2 < plan[j + 1][0] < base[0] - 0.35

    # The part with the glass
    foot, head = wide * cabin[0], wide * cabin[1]
    fractions = (0, 0.45, 0.83) if near else (0, 0.8)
    marks = [0, *(u for pane in panes for u in pane), 1]
    ribs = [("front", f) for f in fractions] + [("side", u) for u in marks] + [("back", f) for f in reversed(fractions)]
    rows = (0, 0.1, 0.5, 0.88, 0.97) if near else (0, 0.1, 0.88)
    over = ((0.95, 0.4), (0.8, 0.75), (0.42, 0.95), (0, 1)) if near else ((0.8, 0.85), (0, 1))
    eave, bow = curve(*eaves), (0.17, 0.1)
    ends = lambda k, f: (lerp(base[k], roof[k], 0), lerp(base[k], roof[k], 1), f)
    shell = []
    for what, u in ribs:
        if what == "side":
            x0, x1 = lerp(base[0] - bow[0], base[1] + bow[1] * 0.6, u), lerp(roof[0] - bow[1], roof[1] + bow[1] * 0.4, u)
            f = 1
        else:
            k, s, b = (0, -1, bow) if what == "front" else (1, 1, (bow[1] * 0.6, bow[1] * 0.4))
            x0, x1, f = base[k] + s * b[0] * u * u, roof[k] + s * b[1] * u * u, u * 0.985
        z0 = high(x0) + crown * (1 - (f * cabin[0]) ** 2) - 0.035
        z1 = eave(x1)
        rib = []
        for v in rows:
            swell = 4 * v * (1 - v)
            z = lerp(z0, z1, v)
            rib.append((lerp(x0, x1, v) + (0.025 * swell if what == "front" else 0), f * (lerp(foot, head, v) + 0.022 * swell), z))
        for g, up in over:  # up over the edge to the middle of the roof
            x = x1 + (g - 1) * (0.16 if what == "front" else -0.1 if what == "back" else 0)
            rib.append((x if what != "side" else x1, f * head * g, z1 + 0.055 * up))
        shell.append(rib)
    top = Skin(shell)
    side = len(fractions)
    glass = lambda j, k: 0 < k < len(rows) - (2 if near else 1) and (j < side - 1 or j >= len(ribs) - side or (side <= j < len(ribs) - side - 1 and (j - side) % 2 == 1))

    post = lambda j: near and side < j < len(ribs) - side - 2 and (j - side) % 2 == 0  # between two side windows

    with prop(name if near else "far_" + name):
        body.cover(lambda j, k: None if k >= rim and under(j) else PLASTIC if k < (2 if clad else 1) and near else skin)
        top.cover(lambda j, k: (GAP if near else GLASS) if glass(j, k) or (near and k == 0 and j < side) else GAP if post(j) and k < len(rows) - 2 else extra["roof"] if k >= len(rows) - 2 and "roof" in extra else skin)
        for d0, d1, z in ((0.4, 0.3, 0.012), (0.12, 0.1, sill + 0.01)):  # its own shade on the road, and what is below
            put([(long / 2 - d0, -wide * 0.8, z), (long / 2 - d0, wide * 0.8, z), (d1 - long / 2, wide * 0.8, z), (d1 - long / 2, -wide * 0.8, z)], [(0, 1, 2, 3)], "rubber #070808")
        if not near:
            for x in axles:
                for s in (1, -1):
                    for q, paint, y in ((r + 0.045, "rubber #121314", 0.004), (r * 0.66, "dull #9ba0a2", 0.012)):
                        put([(x + math.cos(math.tau * i / 8) * q, s * (wide + y), r + math.sin(math.tau * i / 8) * q) for i in range(8)], [tuple(range(8))[::-s]], paint)
            few = (len(front[::2]) + 1) / len(front)
            for c0, c1, z, h, paint in extra["lamps"]:
                if paint != CHROME and paint != SILVER:
                    band(body, c0 * few, c1 * few, z, h, paint, len(plan), False)
            return

        # ---------- what is on the glass ----------
        def pane(j0, j1, trim=0.02, paint=GLASS, r0=1, r1=3, out=0.006):
            a, b = top.at(j0, 2), top.at(j1, 2)
            m = trim / math.dist(a, b) * (j1 - j0)
            up = trim / math.dist(top.at(j0, r0), top.at(j0, r1)) * (r1 - r0)
            sheet([[top.off(j, k, out) for j in steps(j0 + m, j1 - m)] for k in steps(r0 + up, r1 - up)], paint)
        for s in (1, -1):  # over the middle in one piece
            sheet([[top.off(j, k, 0.006) for j in steps(0, side - 1.05)] for k in (1.06, 2, 2.95)], GLASS, (s,))
            sheet([[top.off(j, k, 0.006) for j in steps(len(ribs) - side + 0.05, len(ribs) - 1)] for k in (1.08, 2, 2.92)], GLASS, (s,))
        for i in range(len(panes)):
            pane(side + 1 + i * 2, side + 2 + i * 2)
            if panes[i][1] - panes[i][0] > 0.2:  # the back of a seat, with its headrest
                j = side + 1 + i * 2 + 0.62
                for a0, a1, k0, k1 in ((0, 0.26, 1.1, 1.9), (0.04, 0.2, 2.0, 2.45)):
                    sheet([[top.off(j + a + (k - 1) * 0.02, k, 0.009) for a in (a0, a1)] for k in (k0, k1)], SEAT)
        # Wipers
        for y0, y1 in ((0.06, 0.52), (-0.6, -0.14)):
            for a, b in (((y0, 1.0), (y1, 1.32)),):
                p, q = (top.off(abs(y) * 2 / 0.83 * 1.0, k, 0.02) for y, k in (a, b))
                rod_between((p[0], math.copysign(p[1], y0), p[2]), (q[0], math.copysign(q[1], y1), q[2]), 0.008, GAP)

        # ---------- wheel arches ----------
        for x, js in arches:
            lip = [body.p[j][0] for j in js]
            sheet([[(x + (p[0] - x) * s, p[1] - d, r + (p[2] - r) * s if p[2] > sill + 0.01 else p[2]) for p in lip] for d, s in ((0, 1), (0.03, 0.985), (0.3, 0.985))][::-1], "rubber #0c0d0d")
            put([(p[0], s * (wide - 0.32), p[2]) for s in (1, -1) for p in lip], [tuple(range(len(lip)))[::-1], tuple(range(len(lip), 2 * len(lip)))], "rubber #0c0d0d")
            if clad:
                sheet([[body.off(j, body.row(j, body.p[j][0][2] + h) if h else 0, 0.014 if h < 0.05 else 0.002) for j in js] for h in (0, 0.045, 0.06)], PLASTIC)

        # ---------- on the sides ----------
        first, last = arches[0][1][-1], arches[1][1][0]
        lo, hi = arches[0][1][0], arches[1][1][-1]
        xs = [plan[j][0] for j in range(lo, hi + 1)]

        def column(x):
            i = next((i for i in range(len(xs) - 1) if xs[i] >= x >= xs[i + 1]), 0)
            return lo + i + (xs[i] - x) / (xs[i] - xs[i + 1])

        def on(x, z, out=0.003):
            j = column(x)
            return body.off(j, body.row(j, z), out)

        def line(points, w=0.009, paint=GAP):
            """A gap along (x, z) points."""
            for (x0, z0), (x1, z1) in zip(points, points[1:]):
                long = math.hypot(x1 - x0, z1 - z0)
                nx, nz = -(z1 - z0) / long * w / 2, (x1 - x0) / long * w / 2
                n = max(1, round(abs(x1 - x0) / 0.3), round(abs(z1 - z0) / 0.09))  # the side is rounder upwards than along
                sheet([[on(lerp(x0, x1, i / n) + nx * s, lerp(z0, z1, i / n) + nz * s) for i in range(n + 1)] for s in (1, -1)], paint)

        doors = extra["doors"]
        low = sill + 0.1
        for k, x in enumerate(doors):
            line([(x, high(x) - 0.03), (x, low)])
        for a, b in zip(doors, doors[1:]):
            line([(a, low), (b, low)])
        for x in doors[1:]:  # handles sit at the back of each door
            z = high(x) - 0.13
            p = on(x + 0.16, z, 0)
            for s in (1, -1):
                box((0.19, 0.03, 0.03), (p[0], s * (p[1] + 0.012), p[2]), extra.get("handle", skin), 0.008)
                box((0.23, 0.004, 0.055), (p[0], s * p[1], p[2] - 0.004), GAP)
        for z, h, paint, out in extra.get("strips", ()):
            j0, j1 = first + 0.1, last - 0.1
            sheet([[body.off(j, body.row(j, zz), out if 0 < i < 3 else 0.001) for j in steps(j0, j1)] for i, zz in enumerate((z - h, z - h * 0.7, z + h * 0.7, z + h))], paint)
        flap = extra.get("flap")
        if flap:
            x, z = flap
            line([(x - 0.08, z - 0.07), (x + 0.08, z - 0.07), (x + 0.08, z + 0.07), (x - 0.08, z + 0.07), (x - 0.08, z - 0.07)], 0.006)
        # Mirrors
        p = top.at(side + 0.5, 0.9)
        for s in (1, -1) if extra.get("mirror", skin) else ():
            with moved((p[0] + 0.02, s * (p[1] + 0.13), p[2] + 0.07), (0, 0, -s * 12)):
                box((0.12, 0.2, 0.135), (0, 0, 0), extra.get("mirror", skin), 0.035)
                box((0.006, 0.16, 0.1), (-0.06, 0, 0), "glass #8d989d")
                box((0.06, 0.12, 0.03), (0.01, -s * 0.1, -0.075), GAP)

        # ---------- nose and tail ----------
        for c0, c1, z, h, paint in extra["lamps"]:
            band(body, c0, c1, z, h, paint, len(plan))
        end = len(plan) - 1
        for j0, z, s in ((0, extra["plate"][0], 1), (end, extra["plate"][1], -1)):
            x = body.at(j0, body.row(j0, z))[0]
            box((0.02, 0.54, 0.125), (x + s * 0.008, 0, z), GAP)
            box((0.006, 0.5, 0.1), (x + s * 0.02, 0, z), "gloss #ece7d6")
        # The gaps round the bonnet, and round the boot or the tailgate
        j = body_column(plan, base[0] - 0.05)
        sheet([[body.off(k, rim + d, 0.002) for k in steps(4, j)] for d in (0.08, 0.13)], GAP)
        z = extra.get("boot", 0.62)
        for a, b in ((len(plan) - 4.0, end),):
            sheet([[body.off(j, body.row(j, z + d), 0.003) for j in steps(a, b)] for d in (-0.005, 0.005)], GAP)
        a = len(plan) - 4.0
        sheet([[body.off(a + d, body.row(a, zz), 0.003) for d in (0, 0.04)] for zz in (z, (z + high(-long / 2)) / 2, high(-long / 2) - 0.02)], GAP)
        rod(0.03, 0.12, (-long / 2 + 0.1, wide * 0.55, sill + 0.03), "dull #6f7477", (0, -90, 0), sides=8) if not extra.get("quiet") else None
        for thing in extra.get("more", ()):
            thing(body, top)


def body_column(plan, x):
    """The column of the side that is nearest to an x."""
    return min(range(len(plan)), key=lambda j: abs(plan[j][0] - x) + (plan[j][1] < 0.9) * 9)


def rod_between(a, b, r, paint):
    way = [q - p for p, q in zip(a, b)]
    long = math.sqrt(sum(c * c for c in way))
    n = [(0, r, 0), (0, 0, r), (0, -r, 0)]
    loft([[tuple(p + o for p, o in zip(q, m)) for m in n] for q in (a, b)], paint)


def band(body, c0, c1, z, h, paint, count, near=True):
    """Something that lies round the nose, or with columns below 0 round the tail: lights have a dark frame. Heights may be pairs, for its two ends."""
    j0, j1 = (c0, c1) if c0 >= 0 else (count - 1 + c0, count - 1 + c1)
    pair = lambda v: v if isinstance(v, tuple) else (v, v)

    def lay(j0, j1, parts, paint, out=0.007):
        rows = []
        for k in parts:
            row = []
            for j in steps(j0, j1):
                at = (j - (c0 if c0 >= 0 else count - 1 + c0)) / (c1 - c0)
                row.append(body.off(j, body.row(j, lerp(*pair(z), at) + lerp(*pair(h), at) * k), out + (0.008 if k == 0 and paint in (LAMP, RED) else 0)))
            rows.append(row)
        sheet(rows, paint)

    if not near or paint not in (LAMP, RED):
        return lay(j0, j1, (-1, 0, 1) if max(pair(h)) > 0.03 else (-1, 1), paint, 0.012 if paint in (CHROME, SILVER) or not near else 0.007)
    lay(j0, j1, (-1, 0, 1), GAP)
    trim = lambda a, b: (j0 + (j1 - j0) * a, j0 + (j1 - j0) * b)
    if paint == RED:
        lay(*trim(0.05, 0.95), (-0.84, 0, 0.84), RED, 0.01)
        lay(*trim(0.12, 0.88), (-0.12, 0.2), "glass #c9b7ae", 0.02)
    else:  # a bright line over the lamp itself
        lay(*trim(0.05, 0.95), (0.45, 0.84), "glass #f4f7f8", 0.011)
        lay(*trim(0.08, 0.5), (-0.8, 0.25), "glass #c3ccd1", 0.011)
        lay(*trim(0.55, 0.8), (-0.8, 0.25), "glass #8f9aa0", 0.011)
        lay(*trim(0.86, 0.94), (-0.8, 0.25), AMBER, 0.011)


# ---------- wheels ----------

def turned(profile, paint, sides=16):
    """An open skin round an axle, from [(radius, height), ...]: it faces out on the way up and in on the way down. loft() would guess, and gets a rim inside out."""
    points = [(q * math.cos(a), q * math.sin(a), z) for q, z in profile for a in (math.tau * k / sides for k in range(sides))]
    put(points, [(i + k, i + (k + 1) % sides, i + sides + (k + 1) % sides, i + sides + k) for i in range(0, len(points) - sides, sides) for k in range(sides)], paint)


def tyre(r, w, rim):
    """Lies on its inner side, its outer side up."""
    disc = lambda q, z, n: [(q * math.cos(math.tau * k / n), q * math.sin(math.tau * k / n), z) for k in range(n)]
    put(disc(r, 0, 16), [tuple(range(16))[::-1]], "rubber #17181a")
    turned([(r, 0), (r, w - 0.03), (r - 0.018, w - 0.004), (r * 0.7, w + 0.004)], "rubber #202123")
    turned([(r * 0.7, w + 0.004), (r * 0.65, w - 0.004), (r * 0.62, w - 0.07)], rim)
    put(disc(r * 0.62, w - 0.07, 16), [tuple(range(16))], "dull #1c1e20")


def wheels():
    lie = lambda r: moved((0, 0, r), (90, 0, 0))
    ring = lambda q, z, a: (q * math.cos(a), q * math.sin(a), z)
    with prop("wheel"), lie(0.32):  # five spokes, each split in two
        paint = "dull #82888b"
        tyre(0.32, 0.2, paint)
        for i in range(5):
            for s in (-1, 1):
                a = math.tau * (i + 0.25) / 5
                c, d = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
                at = lambda q, y, z: (c[0] * q + d[0] * y, c[1] * q + d[1] * y, z)
                (q0, q1), (y0, y1) = (0.04, 0.212), (s * 0.02, s * 0.048)
                p = [at(q0, y0 - 0.013, 0.175), at(q0, y0 + 0.013, 0.175), at(q1, y1 + 0.013, 0.19), at(q1, y1 - 0.013, 0.19), at(q0, y0 - 0.016, 0.14), at(q0, y0 + 0.016, 0.14), at(q1, y1 + 0.017, 0.14), at(q1, y1 - 0.017, 0.14)]
                put(p, [(0, 3, 2, 1), (0, 4, 7, 3), (1, 2, 6, 5)], paint)
        lathe([(0.062, 0.14), (0.056, 0.178), (0.025, 0.186)], (0, 0, 0), paint, 7)
    with prop("wheel-cover"), lie(0.31):  # a steel one with a cover: slots round a dish
        paint = "dull #7d8386"
        tyre(0.31, 0.19, paint)
        n = 9
        for i in range(n):
            a, b = math.tau * i / n, math.tau * (i + 0.66) / n
            put([ring(0.09, 0.172, a), ring(0.09, 0.172, b), ring(0.2, 0.186, b), ring(0.2, 0.186, a), ring(0.2, 0.14, b), ring(0.09, 0.14, b), ring(0.2, 0.14, a), ring(0.09, 0.14, a)], [(0, 3, 2, 1), (1, 2, 4, 5), (0, 7, 6, 3)], paint)
        lathe([(0.11, 0.15), (0.1, 0.176), (0.05, 0.19)], (0, 0, 0), paint, 9)


# ---------- kinds ----------

def rails(body, top, x0, x1):
    """Along the edges of a roof."""
    for s in (1, -1):
        a = [(x, y * s, z) for x, y, z in (top.at(j, 5) for j in (x0, (x0 + x1) / 2, x1))]
        a = [(x, y, z + 0.06) for x, y, z in a]
        for p, q in zip(a, a[1:]):
            rod_between(p, q, 0.016, SILVER)
        for x, y, z in a:
            box((0.09, 0.03, 0.07), (x, y, z - 0.035), GAP)


def fin(x, z):
    return lambda body, top: loft([[(x - 0.09, -0.02, z), (x - 0.09, 0.02, z), (x + 0.09, 0.006, z), (x + 0.09, -0.006, z)], [(x - 0.09, -0.006, z + 0.06), (x - 0.09, 0.006, z + 0.06), (x - 0.04, 0.004, z + 0.05), (x - 0.04, -0.004, z + 0.05)]], BODY)


FACE = ((0, 0.05), (0.22, 0.0), (0.5, 0.012), (0.75, 0.05), (0.92, 0.11), (1, 0.2))
REAR = ((0, 0.06), (0.25, 0.0), (0.45, 0.01), (0.55, 0.04), (0.85, 0.06), (1, 0.12))


def lettering(text, x, z, y, size, paint, font):
    """Words on both sides."""
    curve = bpy.data.curves.new("words", "FONT")
    curve.body, curve.align_x, curve.align_y, curve.size, curve.resolution_u = text, "CENTER", "CENTER", size, 1
    curve.font = bpy.data.fonts.load(f"C:/Windows/Fonts/{font}.ttf", check_existing=True)
    thing = bpy.data.objects.new("words", curve)
    bpy.context.collection.objects.link(thing)
    mesh = thing.to_mesh()
    for s in (1, -1):
        put([(x - s * v.co.x, s * y(z + v.co.y), z + v.co.y) for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons], paint)
    bpy.data.objects.remove(thing)


def cars(near):
    car("hatch", near, 4.05, 0.885, (-1.27, 1.29), 0.31,
        shoulder=((-2.03, 0.9), (-1.2, 0.955), (0, 0.93), (0.95, 0.89), (1.6, 0.81), (2.03, 0.72)), nose=FACE, tail=REAR,
        base=(1.12, -1.9), roof=(0.2, -1.5), eaves=((-1.6, 1.33), (-0.9, 1.4), (-0.1, 1.42), (0.3, 1.39)), cabin=(0.87, 0.665), panes=((0.1, 0.4), (0.44, 0.72), (0.75, 0.86)),
        extra={"doors": [0.92, -0.18, -1.02], "flap": (-1.62, 0.8), "plate": (0.42, 0.74), "boot": 0.56, "lamps": [
            (2.2, 5.6, (0.625, 0.69), (0.045, 0.06), LAMP), (0, 2.1, 0.62, 0.022, GAP), (0, 3.2, 0.33, 0.07, GAP), (3.5, 4.4, 0.35, 0.035, GAP), (-5.2, -2.5, (0.8, 0.78), (0.09, 0.06), RED), (-3.4, 0, 0.27, 0.05, GAP)],
            "more": [fin(-1.25, 1.44)]})
    car("saloon", near, 4.62, 0.91, (-1.4, 1.42), 0.325,
        shoulder=((-2.31, 0.93), (-1.5, 0.96), (0, 0.925), (1.0, 0.885), (1.8, 0.8), (2.31, 0.71)), nose=FACE, tail=((0, 0.09), (0.25, 0.01), (0.6, 0.0), (0.9, 0.02), (1, 0.07)),
        base=(1.2, -1.72), roof=(0.18, -1.0), eaves=((-1.1, 1.33), (-0.6, 1.375), (-0.1, 1.385), (0.3, 1.355)), cabin=(0.86, 0.64), panes=((0.1, 0.4), (0.435, 0.7), (0.725, 0.82)),
        extra={"doors": [1.0, -0.15, -1.08], "flap": (-1.75, 0.82), "plate": (0.4, 0.6), "boot": 0.5, "handle": CHROME, "strips": [(0.33, 0.018, CHROME, 0.008)], "lamps": [
            (2.5, 5.5, (0.61, 0.67), (0.04, 0.045), LAMP), (0, 2.3, 0.57, 0.085, GAP), (0, 2.25, 0.52, 0.006, CHROME), (0, 2.25, 0.56, 0.006, CHROME), (0, 2.25, 0.6, 0.006, CHROME), (0, 3.6, 0.3, 0.05, GAP), (-5.1, -2.2, 0.79, (0.07, 0.045), RED), (-3.2, 0, 0.27, 0.05, GAP)],
            "more": [fin(-0.85, 1.41)]})
    car("estate", near, 4.66, 0.9, (-1.38, 1.44), 0.32,
        shoulder=((-2.33, 0.9), (-1.4, 0.94), (0, 0.925), (1.05, 0.89), (1.8, 0.81), (2.33, 0.73)), nose=FACE, tail=REAR,
        base=(1.24, -2.24), roof=(0.3, -1.98), eaves=((-2.05, 1.38), (-1.2, 1.42), (-0.1, 1.42), (0.4, 1.39)), cabin=(0.87, 0.69), panes=((0.085, 0.33), (0.36, 0.58), (0.61, 0.9)),
        extra={"doors": [1.02, -0.12, -1.02], "flap": (-1.78, 0.78), "plate": (0.42, 0.76), "boot": 0.56, "strips": [(0.5, 0.03, PLASTIC, 0.012)], "lamps": [
            (2.3, 5.3, (0.62, 0.68), 0.055, LAMP), (0, 2.1, 0.62, 0.05, GAP), (0, 2.05, 0.62, 0.008, SILVER), (0, 3.4, 0.33, 0.06, GAP), (-4.6, -3.0, 0.77, 0.11, RED), (-3.4, 0, 0.27, 0.05, GAP)],
            "more": [lambda body, top: rails(body, top, 3.9, 9.4)]})
    car("suv", near, 4.4, 0.94, (-1.3, 1.36), 0.365, sill=0.27, crown=0.06, clad=True,
        shoulder=((-2.2, 1.04), (-1.3, 1.08), (0, 1.06), (0.95, 1.03), (1.7, 0.98), (2.2, 0.9)), nose=((0, 0.09), (0.2, 0.02), (0.45, 0.0), (0.8, 0.02), (0.94, 0.07), (1, 0.17)), tail=REAR,
        base=(1.16, -2.08), roof=(0.36, -1.72), eaves=((-1.8, 1.57), (-1.0, 1.61), (0.0, 1.62), (0.45, 1.59)), cabin=(0.88, 0.71), panes=((0.09, 0.38), (0.42, 0.68), (0.72, 0.86)),
        extra={"doors": [0.94, -0.16, -0.98], "flap": (-1.62, 0.92), "plate": (0.5, 0.86), "boot": 0.66, "mirror": GAP, "lamps": [
            (2.2, 5.3, (0.79, 0.83), (0.045, 0.05), LAMP), (0, 2.0, 0.745, 0.095, GAP), (0, 1.9, 0.715, 0.012, SILVER), (0, 1.9, 0.775, 0.012, SILVER), (0, 3.4, 0.42, 0.06, GAP), (0, 2.4, 0.33, 0.03, SILVER), (-5.0, -2.6, 0.95, 0.07, RED), (-3.4, 0, 0.4, 0.06, PLASTIC), (-2.2, 0, 0.33, 0.025, SILVER)],
            "more": [lambda body, top: rails(body, top, 3.9, 8.6)]})
    # A small electric one for town: short, upright, two doors, its roof in another colour
    pale = "gloss #ece9e0"
    car("city", near, 3.42, 0.81, (-1.13, 1.17), 0.3, crown=0.05,
        shoulder=((-1.71, 0.94), (-1.0, 0.97), (0, 0.94), (0.85, 0.92), (1.35, 0.86), (1.71, 0.78)), nose=((0, 0.06), (0.25, 0.0), (0.6, 0.0), (0.85, 0.04), (1, 0.13)), tail=REAR,
        base=(1.24, -1.6), roof=(0.5, -1.34), eaves=((-1.4, 1.42), (-0.8, 1.48), (0.1, 1.49), (0.6, 1.45)), cabin=(0.87, 0.72), panes=((0.11, 0.53), (0.58, 0.85)),
        front=((0, 0), (0.02, 0.3), (0.07, 0.57), (0.14, 0.77), (0.2, 0.88), (0.24, 0.94)), back=((0, 0), (0.012, 0.36), (0.04, 0.66), (0.09, 0.84), (0.16, 0.92), (0.22, 0.955)),
        extra={"doors": [0.86, -0.42], "plate": (0.42, 0.6), "boot": 0.5, "quiet": True, "roof": pale, "mirror": pale, "strips": [(0.3, 0.05, PLASTIC, 0.014)], "lamps": [
            (2.5, 4.7, 0.67, 0.07, LAMP), (0, 2.45, 0.67, 0.014, GAP), (0, 3.0, 0.34, 0.06, GAP), (-4.4, -2.7, 0.76, 0.075, RED), (-2.6, 0, 0.76, 0.02, GAP), (-3.2, 0, 0.28, 0.05, GAP)]})
    if not near:
        return
    upright = ((0, 0.96), (0.1, 0.985), (0.4, 1), (0.8, 1), (1, 0.985))
    brand = "gloss #7a3b2c"

    def bakery(body, top):
        half = lambda z: top.at(5.5, top.row(5.5, z))[1] + 0.012
        lettering("Crumb & Co.", -1.0, 1.52, half, 0.42, brand, "georgiab")
        box((0.55, 0.5, 0.06), (-0.9, 0, 2.13), PLASTIC, 0.015)  # a vent in the roof

    car("van", near, 5.2, 0.96, (-1.62, 1.72), 0.33, sill=0.24, crown=0.03, section=upright,
        shoulder=((-2.6, 1.14), (0, 1.14), (1.3, 1.12), (2.0, 1.02), (2.6, 0.84)), nose=((0, 0.08), (0.2, 0.0), (0.5, 0.01), (0.8, 0.06), (0.93, 0.13), (1, 0.22)), tail=((0, 0.05), (0.1, 0.0), (1, 0.0)),
        base=(1.95, -2.585), roof=(1.02, -2.5), eaves=((-2.6, 2.02), (-1.5, 2.06), (0.6, 2.06), (1.1, 1.98)), cabin=(0.985, 0.88), panes=((0.1, 0.27),),
        back=((0, 0), (0.0, 0.4), (0.005, 0.7), (0.02, 0.93), (0.06, 0.985), (0.2, 1)),
        extra={"doors": [1.5, 0.42], "plate": (0.45, 0.62), "boot": 0.42, "strips": [(0.42, 0.045, PLASTIC, 0.015), (0.9, 0.018, brand, 0.004)], "mirror": GAP, "lamps": [
            (2.3, 5.2, (0.72, 0.78), (0.06, 0.07), LAMP), (0, 2.1, 0.69, 0.07, GAP), (0, 2.05, 0.69, 0.01, SILVER), (0, 3.6, 0.4, 0.09, PLASTIC), (-2.9, -2.2, 0.95, 0.16, RED), (-3.4, 0, 0.36, 0.07, PLASTIC)],
            "more": [bakery]})

    # The school bus, with its engine in front
    black, yellow = "gloss #242426", "gloss #d69a22"

    def school(body, top):
        lettering("SCHOOL BUS", -0.55, 1.25, lambda z: body.at(16, body.row(16, z))[1] + 0.012, 0.4, black, "arialbd")
        for s in (1, -1):
            for x, y, z in ((2.3, 0.72, 2.75), (-4.2, 0.72, 2.7)):  # warning lights over the windows
                box((0.12, 0.24, 0.17), (x, s * y, z), black, 0.03)
                rod(0.06, 0.03, (x + (0.05 if x > 0 else -0.05), s * y, z), "glass #b8321f", (0, 90 if x > 0 else -90, 0), sides=10)
            rod_between((3.55, s * 0.95, 1.3), (3.6, s * 1.3, 1.75), 0.02, black)  # big mirrors on arms
            box((0.06, 0.22, 0.36), (3.6, s * 1.32, 1.9), black, 0.025)
            box((0.006, 0.18, 0.31), (3.567, s * 1.32, 1.9), "glass #8d989d")
        for x in (-2.8, 0.2):
            box((0.7, 0.6, 0.08), (x, 0, 2.74), "gloss #dcd5c2", 0.02)  # hatches
        # The door, on the right behind the front wheel
        for x in (2.03, 1.62):
            box((0.36, 0.03, 1.75), (x, -1.155, 1.45), black, 0.01)
            for z, h in ((1.82, 0.78), (1.0, 0.66)):
                box((0.27, 0.02, h), (x, -1.168, z), GLASS)

    car("bus", near, 8.7, 1.15, (-2.5, 3.0), 0.48, sill=0.5, crown=0.04, section=upright, skin=yellow, width=((-1, 1), (0.45, 1), (0.6, 0.97), (1, 0.9)),
        shoulder=((-4.35, 1.62), (2.3, 1.62), (3.0, 1.5), (4.0, 1.36), (4.35, 1.24)), nose=((0, 0.05), (0.2, 0.0), (0.7, 0.03), (0.92, 0.1), (1, 0.2)), tail=((0, 0.0), (1, 0.0)),
        base=(2.75, -4.33), roof=(2.42, -4.24), eaves=((-4.3, 2.6), (-3, 2.66), (1.8, 2.66), (2.5, 2.6)), cabin=(0.985, 0.9), panes=tuple((0.02 + i * 0.108, 0.115 + i * 0.108) for i in range(9)),
        back=((0, 0), (0.0, 0.4), (0.01, 0.7), (0.05, 0.92), (0.12, 0.98), (0.25, 1)),
        extra={"doors": [], "plate": (0.62, 0.85), "boot": 0.75, "quiet": True, "mirror": None, "roof": "gloss #ece5d3", "strips": [(0.8, 0.025, black, 0.012), (1.0, 0.025, black, 0.012), (1.52, 0.025, black, 0.012)], "lamps": [
            (2.5, 4.5, 0.98, 0.1, LAMP), (0, 2.2, 0.98, 0.16, GAP), *((0, 2.1, 0.87 + i * 0.055, 0.01, SILVER) for i in range(5)), (0, 4.6, 0.6, 0.09, black), (-3.2, -2.2, 1.15, 0.12, RED), (-3.9, 0, 0.6, 0.09, black)],
            "more": [school]})


wheels()
for near in (True, False):
    cars(near)
