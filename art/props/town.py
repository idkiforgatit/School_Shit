# The town: houses, shops, a church and what stands in the street; its vehicles are in cars.py. Metres, z up, fronts to -y; town.json picks
# objects out of here by name. Everything has its own uv in metres and is painted with the surfaces of the world.
# Neutral greys are for town.ts to paint: walls, roofs, and doors with what else is painted. "far_" ones are simple, for a distance.
import math
import random

import bmesh
import bpy

WALL, ROOF, DOOR, SHADE = "brick #ffffff", "slate #ffffff", "gloss #ffffff", "gloss #9c9c9c"
TRIM, STONE, IRON, GLASS, WOOD, INSIDE = "gloss #e6dfd0", "stone #c9bda6", "dull #3b3d40", "glass #1d2629", "wood #6e4a33", "wall #8d7a62"
RIDGE, LEAD, BRASS, BAND = "slate #b4b4b4", "dull #70767a", "metal #b08a3e", "^brick #d2d2d2"  # "^" lays bricks and boards the other way
FLOWS = "wall terrazzo brick slate stone soil asphalt grass planks boards pantiles rubble concrete paving cobbles gravel ceramic lino wallpaper corrugated".split()
DEEP = 0.6  # how far a house goes on under the ground, for slopes
paints = {}


def sub(a, b): return [p - q for p, q in zip(a, b)]
def dot(a, b): return sum(p * q for p, q in zip(a, b))
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def unit(a):
    long = math.sqrt(dot(a, a)) or 1
    return [p / long for p in a]


class Model:
    """Faces with a paint, corners anticlockwise from outside."""
    def __init__(self, name):
        self.name, self.spots, self.faces, self.uv, self.paint = name, [], [], [], []

    def face(self, paint, *points):
        n = [0, 0, 0]
        for i in range(1, len(points) - 1):
            n = [p + q for p, q in zip(n, cross(sub(points[i], points[0]), sub(points[i + 1], points[0])))]
        n = unit(n)
        side = [1, 0, 0] if abs(n[2]) > 0.97 else unit(cross([0, 0, 1], n))
        up = cross(n, side)
        uv = [(dot(p, side), dot(p, up)) for p in points]
        if paint[0] == "^":
            paint, uv = paint[1:], [(v, u) for u, v in uv]
        if paint.split()[0] not in FLOWS and max(u for u, _ in uv) - min(u for u, _ in uv) > max(v for _, v in uv) - min(v for _, v in uv):
            uv = [(v, u) for u, v in uv]  # the grain follows the long side
        start = len(self.spots)
        self.spots += points
        self.faces.append(range(start, start + len(points)))
        self.uv += uv
        self.paint.append(paint)

    def done(self, round=False):
        """`round` joins the faces and shades them as one skin, but for sharp corners."""
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.spots, [], self.faces)
        layer = mesh.uv_layers.new()
        layer.data.foreach_set("uv", [c for uv in self.uv for c in uv])
        slots = list(dict.fromkeys(self.paint))
        for paint in slots:
            if paint not in paints:
                paints[paint] = bpy.data.materials.new(paint + " uv")
            mesh.materials.append(paints[paint])
        mesh.polygons.foreach_set("material_index", [slots.index(p) for p in self.paint])
        if round:
            joined = bmesh.new()
            joined.from_mesh(mesh)
            bmesh.ops.remove_doubles(joined, verts=joined.verts, dist=0.0005)
            joined.to_mesh(mesh)
            mesh.shade_smooth()
            mesh.set_sharp_from_angle(angle=math.radians(42))
        thing = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(thing)

    def rod(self, paint, a, b, r, r2=None, sides=6, caps=True):
        r2 = r if r2 is None else r2
        way = unit(sub(b, a))
        x = unit(cross(way, [0, 0, 1] if abs(way[2]) < 0.9 else [1, 0, 0]))
        y = cross(way, x)
        ring = lambda p, r: [[p[k] + (x[k] * math.cos(t) + y[k] * math.sin(t)) * r for k in range(3)] for t in (2 * math.pi * (i + 0.5) / sides for i in range(sides))]
        low, high = ring(a, r), ring(b, r2)
        for i in range(sides):
            k = (i + 1) % sides
            self.face(paint, low[i], low[k], high[k], high[i])
        if caps:
            self.face(paint, *high)
            self.face(paint, *low[::-1])

    def side(self, x=0, y=0, angle=0, z=0):
        return Side(self, x, y, angle, z)


class Side:
    """A wall seen from outside: a runs to the right, b up, c out of it."""
    def __init__(self, model, x, y, angle, z=0):
        self.m, self.x, self.y, self.z = model, x, y, z
        self.cos, self.sin = round(math.cos(math.radians(angle)), 9), round(math.sin(math.radians(angle)), 9)

    def at(self, a, b, c=0):
        return [self.x + a * self.cos + c * self.sin, self.y + a * self.sin - c * self.cos, self.z + b]

    def poly(self, paint, *points):
        self.m.face(paint, *[self.at(*p) for p in points])

    def quad(self, paint, a0, b0, a1, b1, c=0.0):
        self.poly(paint, (a0, b0, c), (a1, b0, c), (a1, b1, c), (a0, b1, c))

    def block(self, paint, a0, a1, b0, b1, c0, c1, sides="flrtb"):
        """A box on the wall, without its back."""
        p = lambda *q: self.poly(paint, *q)
        if "f" in sides: p((a0, b0, c1), (a1, b0, c1), (a1, b1, c1), (a0, b1, c1))
        if "l" in sides: p((a0, b0, c0), (a0, b0, c1), (a0, b1, c1), (a0, b1, c0))
        if "r" in sides: p((a1, b0, c1), (a1, b0, c0), (a1, b1, c0), (a1, b1, c1))
        if "t" in sides: p((a0, b1, c1), (a1, b1, c1), (a1, b1, c0), (a0, b1, c0))
        if "b" in sides: p((a0, b0, c0), (a1, b0, c0), (a1, b0, c1), (a0, b0, c1))
        if "k" in sides: p((a1, b0, c0), (a0, b0, c0), (a0, b1, c0), (a1, b1, c0))

    def wall(self, paint, a0, a1, b0, b1, holes=()):
        """Leaves out (middle, width, low, high)."""
        edges = sorted({a0, a1, *(e for m, w, *_ in holes for e in (m - w / 2, m + w / 2) if a0 < e < a1)})
        for left, right in zip(edges, edges[1:]):
            low = b0
            for m, w, bottom, top in sorted((h[:4] for h in holes), key=lambda h: h[2]):
                if m - w / 2 < (left + right) / 2 < m + w / 2:
                    if bottom > low:
                        self.quad(paint, left, low, right, bottom)
                    low = top
            if low < b1:
                self.quad(paint, left, low, right, b1)

    def reveal(self, paint, a, w, low, high, deep):
        l, r = a - w / 2, a + w / 2
        self.poly(paint, (l, low, 0), (l, low, -deep), (l, high, -deep), (l, high, 0))
        self.poly(paint, (r, low, -deep), (r, low, 0), (r, high, 0), (r, high, -deep))
        self.poly(paint, (l, high, -deep), (r, high, -deep), (r, high, 0), (l, high, 0))


class Slope(Side):
    """A pitched roof seen from outside: a runs to the right, b up it from the eaves, c out of it. `s` is upright under the ridge, the eaves are `out` before it."""
    def __init__(self, s, out, z, pitch):
        self.m, self.s, self.out, self.z = s.m, s, out, z
        self.up, self.back = pitch / math.hypot(1, pitch), 1 / math.hypot(1, pitch)

    def at(self, a, b, c=0):
        return self.s.at(a, self.z + b * self.up + c * self.back, self.out - b * self.back + c * self.up)


def skylight(p, a, b, w=0.75, h=1.05):
    p.block(LEAD, a - w / 2 - 0.09, a + w / 2 + 0.09, b - 0.12, b + h + 0.06, 0, 0.03, "flrb")
    p.block("dull #4b4e50", a - w / 2, a + w / 2, b, b + h, 0.03, 0.09)
    p.quad(GLASS, a - w / 2 + 0.07, b + 0.08, a + w / 2 - 0.07, b + h - 0.07, 0.094)


def solar(p, a, b, across, up, w=1.0, h=1.6):
    """Panels in rows on a roof."""
    for i in range(across):
        for k in range(up):
            x, y = a + (i - across / 2) * w, b + k * h
            p.block("dull #2a2d31", x + 0.01, x + w - 0.01, y + 0.01, y + h - 0.01, 0.02, 0.1)
            for n in range(2):
                p.quad("glass #17233a", x + 0.04 + n * w * 0.47, y + 0.04, x + 0.02 + (n + 1) * w * 0.47, y + h - 0.04, 0.104)


def ridge(m, a, b, thick=0.1, wide=0.14):
    """Rounded tiles over the line where two sides of a roof meet, each a little over the next."""
    way = sub(b, a)
    n = max(1, round(math.sqrt(dot(way, way)) / 0.42))
    out = [c * wide for c in unit(cross(way, [0, 0, 1]))]
    at = lambda t, side, up: [p + q * t + o * side + (up if k == 2 else 0) for k, (p, q, o) in enumerate(zip(a, way, out))]
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        for side in (1, -1):
            p = [at(t0, side, -0.07), at(t1, side * 1.12, -0.07), at(t1, side * 0.4, thick + 0.02), at(t0, side * 0.35, thick)]
            m.face(RIDGE, *(p if side > 0 else p[::-1]))
        m.face(RIDGE, at(t0, 0.35, thick), at(t1, 0.4, thick + 0.02), at(t1, -0.4, thick + 0.02), at(t0, -0.35, thick))
    for t, turn in ((0, 1), (1, -1)):
        m.face(RIDGE, *[at(t, k * turn, up) for k, up in ((1, -0.07), (0.4, thick), (-0.4, thick), (-1, -0.07))])


def window(s, a, w, low, high, near=True, wall=WALL, kind="sash", lintel=STONE, frame=TRIM, shutters=None, flowers=False):
    """A window in the hole (a, w, low, high): deep, with a frame, bars and a sill. From afar a pane on a board. town.ts puts a picture in each pane."""
    l, r = a - w / 2, a + w / 2
    if not near:
        s.quad(frame, l, low, r, high, 0.03)
        s.quad(GLASS, l + 0.07, low + 0.07, r - 0.07, high - 0.07, 0.05)
        half = (low + high) / 2
        s.quad(frame, *(l, half - 0.04, r, half + 0.04) if kind == "sash" else (a - 0.04, low, a + 0.04, high), 0.09)
        return
    s.reveal(wall if "rubble" not in wall else STONE, a, w, low, high, 0.13)
    g, f, c = -0.12, 0.06, -0.06
    s.quad(GLASS, l, low, r, high, g)
    def bars(a0, b0, a1, b1, c, f=f):  # a frame with a depth of its own
        for q in [(a0, b0, a0 + f, b1), (a1 - f, b0, a1, b1), (a0 + f, b1 - f, a1 - f, b1), (a0 + f, b0, a1 - f, b0 + f)]:
            s.quad(frame, *q, c)
        p = [(a0 + f, b0 + f), (a1 - f, b0 + f), (a1 - f, b1 - f), (a0 + f, b1 - f)]
        for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):
            s.poly(frame, (x0, y0, c), (x1, y1, c), (x1, y1, g), (x0, y0, g))
    middle = (low + high) / 2
    if kind == "sash":  # the upper half hangs before the lower one
        bars(l, middle - 0.025, r, high, c)
        s.poly(frame, (l, middle - 0.025, g), (r, middle - 0.025, g), (r, middle - 0.025, c), (l, middle - 0.025, c))
        bars(l, low, r, middle + 0.02, c - 0.035)
        s.quad(frame, a - 0.014, low + f, a + 0.014, middle, c - 0.04)
        s.quad(frame, a - 0.014, middle, a + 0.014, high - f, c - 0.01)
    else:
        n = max(2, round(w / 0.62))
        bars(l, low, r, high, c)
        for i in range(1, n):
            s.block(frame, l + w * i / n - 0.03, l + w * i / n + 0.03, low + f, high - f, g, c, "flr")
        light = high - (high - low) * 0.3
        s.block(frame, l + f, r - f, light, light + 0.045, g, c + 0.004, "ftb")
    s.block(STONE, l - 0.07, r + 0.07, low - 0.08, low, -0.1, 0.07)
    if lintel == BAND:
        s.block(BAND, l - 0.1, r + 0.1, high, high + 0.22, 0, 0.012)
    elif lintel:
        s.block(lintel, l - 0.12, r + 0.12, high, high + 0.18, 0, 0.018)
    for k in (-1, 1) if shutters else ():
        x = a + k * (w * 0.75 + 0.03)
        s.block(shutters, x - w / 4, x + w / 4, low - 0.02, high + 0.02, 0, 0.045)
        for b0, b1 in ((low + 0.08, middle - 0.05), (middle + 0.05, high - 0.08)):
            s.block(SHADE if shutters == DOOR else shutters, x - w / 4 + 0.06, x + w / 4 - 0.06, b0, b1, 0.045, 0.062)
    if flowers:
        box = random.Random(round(a * 100) + round(low * 10))
        s.block(WOOD, l, r, low - 0.02, low + 0.17, 0.02, 0.24)
        n = round(w / 0.17)
        for i in range(n):
            x, t = l + w * (i + 0.5) / n, box.uniform(0.1, 0.2)
            p = [(x - 0.12, low + 0.15, 0.25), (x, low + 0.03 + t * 0.3, 0.33), (x + 0.12, low + 0.15, 0.25), (x + 0.02, low + 0.17 + t, 0.14)]
            s.poly("grass #4c6a34", *p)
            s.poly("grass #5b7a3c", p[2], (x, low + 0.15, 0.03), p[3])
            s.poly("grass #42602e", (x, low + 0.15, 0.03), p[0], p[3])
            u, v, q = x + box.uniform(-0.05, 0.05), low + 0.15 + t * 0.5, 0.045
            paint = box.choice(["fabric #c4473d", "fabric #d9a441", "fabric #d8d0c4", "fabric #b8557a"])
            s.poly(paint, (u - q, v, 0.27), (u, v - q, 0.27), (u + q, v, 0.27), (u, v + q, 0.23))


def door(s, a, low, w=0.95, h=2.1, near=True, light=0.35, step=True, surround=TRIM, wall=WALL):
    l, r, top = a - w / 2, a + w / 2, low + h + light
    if not near:
        s.quad(surround, l - 0.12, low, r + 0.12, top + 0.12, 0.03)
        s.quad(DOOR, l, low, r, low + h, 0.05)
        for x0, x1 in [(l + 0.12, a - 0.06), (a + 0.06, r - 0.12)]:
            s.quad(SHADE, x0, low + 0.2, x1, low + h - 0.25, 0.07)
        return
    s.reveal(wall, a, w, low, top, 0.16)
    c = -0.14
    s.quad(SHADE, l, low, r, low + h, c)  # shows as a dark line round the door and its panels
    s.quad(DOOR, l + 0.012, low + 0.015, r - 0.012, low + h - 0.01, c + 0.004)
    for y0, y1 in [(0.18, 0.85), (1.0, 1.75)]:  # panels
        for x0, x1 in [(l + 0.1, a - 0.05), (a + 0.05, r - 0.1)]:
            s.quad(SHADE, x0 - 0.02, low + y0 - 0.02, x1 + 0.02, low + y1 + 0.02, c + 0.008)
            s.block(DOOR, x0, x1, low + y0, low + y1, c, c + 0.025)
    s.block(BRASS, a - 0.12, a + 0.12, low + 0.9, low + 0.95, c, c + 0.035, "ftb")
    s.block(BRASS, r - 0.12, r - 0.07, low + 1.0, low + 1.1, c, c + 0.07)
    s.block(BRASS, a - 0.03, a + 0.03, low + 1.38, low + 1.5, c, c + 0.045)  # a knocker
    s.block("dull #35383b", r + 0.24, r + 0.36, low + 1.72, low + 1.98, 0, 0.13)  # a lamp, and a bell
    s.quad("gloss #f3e3bd", r + 0.26, low + 1.75, r + 0.34, low + 1.93, 0.134)
    s.block(BRASS, r + 0.27, r + 0.33, low + 1.2, low + 1.3, 0, 0.02)
    if light:
        s.block(surround, l, r, low + h, low + h + 0.07, c, c + 0.05, "ft")
        s.quad(GLASS, l, low + h + 0.07, r, top, c)
    if surround:
        for x0, x1 in [(l - 0.13, l), (r, r + 0.13)]:
            s.block(surround, x0, x1, low, top, 0, 0.05)
        s.block(surround, l - 0.18, r + 0.18, top, top + 0.16, 0, 0.09)
    if step:
        for i, (wide, c0, c1) in enumerate(((0.72, -0.16, 0.42), (0.9, 0.3, 0.76))):
            top = low - 0.02 - i * 0.15
            s.block(STONE, a - w * wide, a + w * wide, top - 0.05, top, c0, c1 + 0.03, "flrtb")
            s.block("stone #b3a78f", a - w * wide + 0.03, a + w * wide - 0.03, -DEEP, top - 0.05, 0, c1, "flr")
        s.poly("fabric #4f463c", (a - 0.32, low - 0.012, 0.36), (a + 0.32, low - 0.012, 0.36), (a + 0.32, low - 0.012, 0.02), (a - 0.32, low - 0.012, 0.02))


def hood(s, a, low, w, out=0.8, posts=False, near=True, roof=ROOF):
    """A little roof over a door."""
    l, r = a - w / 2, a + w / 2
    s.poly(roof, (l, low, out), (r, low, out), (r, low + 0.5, 0), (l, low + 0.5, 0))
    s.poly(TRIM, (l, low - 0.12, out), (r, low - 0.12, out), (r, low, out), (l, low, out))
    s.poly(TRIM, (l, low - 0.12, 0), (l, low - 0.12, out), (l, low, out), (l, low + 0.5, 0))
    s.poly(TRIM, (r, low - 0.12, out), (r, low - 0.12, 0), (r, low + 0.5, 0), (r, low, out))
    s.poly(TRIM, (l, low - 0.12, 0), (r, low - 0.12, 0), (r, low - 0.12, out), (l, low - 0.12, out))
    for x in (l + 0.06, r - 0.06):
        if posts:
            s.block(TRIM, x - 0.05, x + 0.05, -DEEP, low - 0.1, out - 0.16, out - 0.06, "flrk" if near else "flr")
            if near:
                s.block(STONE, x - 0.1, x + 0.1, -DEEP, 0.12, out - 0.21, out - 0.01, "flrtk")
        elif near:  # brackets
            for k, p in ((-1, [(x - 0.03, low - 0.12, 0), (x - 0.03, low - 0.62, 0), (x - 0.03, low - 0.54, 0.09), (x - 0.03, low - 0.12, out * 0.7)]), (1, [(x + 0.03, low - 0.12, out * 0.7), (x + 0.03, low - 0.54, 0.09), (x + 0.03, low - 0.62, 0), (x + 0.03, low - 0.12, 0)])):
                s.poly(TRIM, *p)
            s.poly(TRIM, (x - 0.03, low - 0.54, 0.09), (x + 0.03, low - 0.54, 0.09), (x + 0.03, low - 0.12, out * 0.7), (x - 0.03, low - 0.12, out * 0.7))
    if near:
        s.block(LEAD, l, r, low + 0.42, low + 0.56, 0, 0.09, "ftb")


def gable(m, x, y, angle, long, deep, eaves, rise, over=0.35, ends=0.25, roof=ROOF, near=True, wall=WALL, gutter=True, sag=0.05, board=TRIM, peaks=(True, True)):
    """A roof whose ridge runs along the front of `angle`, with its gables, boards and gutters."""
    s = m.side(x, y, angle)
    h, slope, thick = deep / 2, rise / (deep / 2), 0.13
    low = eaves - over * slope
    end = [-long / 2 - ends, long / 2 + ends]
    n = 4 if near and sag else 1
    down = lambda i: -sag * math.sin(math.pi * i / n) if n > 1 else 0
    for i in range(n):
        a0, a1 = (end[0] + (end[1] - end[0]) * k / n for k in (i, i + 1))
        d0, d1 = down(i), down(i + 1)
        s.poly(roof, (a0, low + thick, h + over), (a1, low + thick, h + over), (a1, eaves + rise + thick + d1, 0), (a0, eaves + rise + thick + d0, 0))
        s.poly(roof, (a1, low + thick, -h - over), (a0, low + thick, -h - over), (a0, eaves + rise + thick + d0, 0), (a1, eaves + rise + thick + d1, 0))
        if near:
            ridge(m, s.at(a0, eaves + rise + thick + d0), s.at(a1, eaves + rise + thick + d1), 0.07 if long > 4 else 0.04, 0.14 if long > 4 else 0.09)
    for k, c in ((1, h + over), (-1, -h - over)):
        f = m.side(*s.at(0, 0, c)[:2], angle + (0 if k > 0 else 180))
        f.quad(board, -long / 2 - ends, low - 0.06, long / 2 + ends, low + thick, 0)
        if near:
            f.poly(board, (-long / 2 - ends, low - 0.04, -over), (long / 2 + ends, low - 0.04, -over), (long / 2 + ends, low - 0.04, 0), (-long / 2 - ends, low - 0.04, 0))
            if gutter:
                f.block(IRON, -long / 2 - ends, long / 2 + ends, low + 0.0, low + 0.09, 0, 0.1)
    for k, on in zip((-1, 1), peaks):  # the gables
        if not on:
            continue
        g = m.side(*s.at(k * long / 2, 0)[:2], angle + 90 * k)
        g.poly(wall, (-h, eaves, 0), (h, eaves, 0), (0, eaves + rise, 0))
        for t in (-1, 1):
            p = [(t * (h + over), low - 0.06, ends), (0, eaves + rise - 0.1, ends), (0, eaves + rise + thick, ends), (t * (h + over), low + thick, ends)]
            g.poly(board, *(p if t < 0 else p[::-1]))
            if near:
                q = [(t * (h + over), low - 0.03, 0), (0, eaves + rise - 0.03, 0), (0, eaves + rise - 0.03, ends), (t * (h + over), low - 0.03, ends)]
                g.poly(board, *(q if t < 0 else q[::-1]))
    return Slope(s, h + over, low + thick, slope), Slope(m.side(x, y, angle + 180), h + over, low + thick, slope)


def hipped(m, x, y, angle, long, deep, eaves, rise, over=0.4, roof=ROOF, near=True):
    s = m.side(x, y, angle)
    l, h, thick = long / 2 + over, deep / 2 + over, 0.12
    top = max(0.2, l - h)
    e, t = eaves + thick, eaves + rise + thick
    s.poly(roof, (-l, e, h), (l, e, h), (top, t, 0), (-top, t, 0))
    s.poly(roof, (l, e, -h), (-l, e, -h), (-top, t, 0), (top, t, 0))
    s.poly(roof, (l, e, h), (l, e, -h), (top, t, 0))
    s.poly(roof, (-l, e, -h), (-l, e, h), (-top, t, 0))
    s.poly(TRIM, (-l, eaves - 0.05, -h), (l, eaves - 0.05, -h), (l, eaves - 0.05, h), (-l, eaves - 0.05, h))
    for turn, wide, out in ((0, l, h), (90, h, l), (180, l, h), (270, h, l)):
        f = m.side(*m_at(s, turn, out), angle + turn)
        f.quad(TRIM, -wide, eaves - 0.05, wide, e, 0)
        if near:
            f.block(IRON, -wide, wide, e - 0.08, e + 0.02, 0, 0.1, "ftb")
    if near:
        ridge(m, s.at(-top, t), s.at(top, t))
        for i in (-1, 1):
            for k in (-1, 1):
                ridge(m, s.at(i * l, e, k * h), s.at(i * top, t), 0.06)
    return Slope(s, h, e, rise / h), Slope(m.side(x, y, angle + 180), h, e, rise / h)


def m_at(s, turn, out):
    a, c = [(0, out), (out, 0), (0, -out), (-out, 0)][turn // 90]
    return s.at(a, 0, c)[:2]


def chimney(m, x, y, low, high, w=0.75, d=0.55, pots=2, near=True, paint=WALL, roof=None):
    """`roof` is (how high the ridge is, how steep it falls to both sides, and where it runs): lead covers the joint."""
    for angle, wide, out in ((0, w, d), (90, d, w), (180, w, d), (270, d, w)):
        s = m.side(x + math.sin(math.radians(angle)) * out / 2, y - math.cos(math.radians(angle)) * out / 2, angle)
        s.quad(paint, -wide / 2, low, wide / 2, high)
        if near:
            s.block(paint, -wide / 2 - 0.05, wide / 2 + 0.05, high - 0.32, high - 0.14, 0, 0.05, "ftb")
            s.block(paint, -wide / 2 - 0.025, wide / 2 + 0.025, high - 0.4, high - 0.32, 0, 0.025, "fb")
        if near and roof:
            top, pitch, line = roof
            ends = sorted({-wide / 2 - 0.015, wide / 2 + 0.015, *([a for a in (-(y - line), y - line) if abs(a) < wide / 2 and angle % 180 and abs(s.at(a, 0)[1] - line) < 1e-6])})
            edge = [(a, top - pitch * abs(s.at(a, 0)[1] - line)) for a in ends]
            for (a0, z0), (a1, z1) in zip(edge, edge[1:]):
                s.poly(LEAD, (a0, z0 - 0.12, 0.015), (a1, z1 - 0.12, 0.015), (a1, z1 + 0.17, 0.015), (a0, z0 + 0.17, 0.015))
    m.side(x, y - d / 2 - 0.06).block(STONE, -w / 2 - 0.06, w / 2 + 0.06, high, high + 0.08, -d - 0.12, 0, "flrtk" if near else "ft")
    for i in range(pots):
        px = x + ((i + 0.5) / pots - 0.5) * w * 0.9
        m.rod("stone #a8623f", [px, y, high + 0.05], [px, y, high + 0.45], 0.12, 0.1, 7 if near else 4, near)
        if near:
            m.rod("stone #96563a", [px, y, high + 0.39], [px, y, high + 0.47], 0.125, 0.125, 7)


def pipe(s, a, low, high, out=0.3):
    """From the gutter, `out` before the wall, down to a drain."""
    at = [s.at(a, high - 0.02, out), s.at(a, high - 0.14, out), s.at(a, high - 0.42, 0.08), s.at(a, low + 0.14, 0.08), s.at(a, low + 0.05, 0.2)]
    for p, q in zip(at, at[1:]):
        s.m.rod(IRON, p, q, 0.036, sides=5, caps=False)
    for z in (low + 0.5, (low + high) / 2, high - 0.6):
        s.block(IRON, a - 0.06, a + 0.06, z, z + 0.05, 0, 0.122, "flrtb")


def bracing(s, a, z, k, long, high, paint):
    """A slanting piece of timber, on a wall."""
    s.poly(paint, *[(a + k * u, z + v, 0.03) for u, v in ((0, 0), (0.13, 0), (long, high), (long - 0.13, high))][::k])


def holes(across, floors, w, h, sill=0.95, storey=2.75, base=0.3, skip=()):
    """Windows in rows: (middle, width, low, high) for every place in `across` on every floor."""
    return [(a, w, base + f * storey + sill - 0.05 * f, base + f * storey + sill + h) for f in range(floors) for a in across if (f, a) not in skip]


def body(m, w, d, high, front, right=(), back=(), left=(), near=True, wall=WALL, kind="sash", base=STONE, x=0, y=0, lintel=STONE, plinth=0.3, doors=(), shutters=None, flowers=False):
    """Four walls with windows. `doors` are holes in the front that something else fills."""
    for angle, wide, out, gaps in ((0, w, d, front), (90, d, w, right), (180, w, d, back), (270, d, w, left)):
        s = m.side(x + math.sin(math.radians(angle)) * out / 2, y - math.cos(math.radians(angle)) * out / 2, angle)
        cut = [*gaps, *(doors if angle == 0 else [])] if near else []
        s.wall(wall, -wide / 2, wide / 2, -DEEP, high, cut)
        if near and base:
            for l, r in spans(-wide / 2, wide / 2, doors if angle == 0 else []):
                s.block(base, l - (0.04 if l == -wide / 2 else 0), r + (0.04 if r == wide / 2 else 0), -DEEP, plinth, 0, 0.04, "flrt")
        for gap in gaps:
            window(s, *gap, near and gap[3] < high, wall, kind, lintel, TRIM, None if angle else shutters, flowers and not angle and gap[2] < 2)
            if near and gap[3] > high:  # in a gable, on its wall
                s.block(STONE, gap[0] - gap[1] / 2 - 0.07, gap[0] + gap[1] / 2 + 0.07, gap[2] - 0.08, gap[2], 0, 0.12)
                s.block(lintel or STONE, gap[0] - gap[1] / 2 - 0.1, gap[0] + gap[1] / 2 + 0.1, gap[3], gap[3] + 0.16, 0, 0.1)
    return m.side(x, y - d / 2, 0)


def spans(a, b, gaps):
    ends = [a, *(e for m, w, *_ in sorted(gaps) for e in (m - w / 2 - 0.02, m + w / 2 + 0.02)), b]
    return list(zip(ends[::2], ends[1::2]))


# ---------- houses ----------

def terrace(near):
    """One narrow house of a Victorian row, 4.8 m wide, with a bay, a passage door and a wing at the back."""
    m = Model("terrace" if near else "far_terrace")
    w, d, e = 4.8, 7.6, 5.5
    up = [(-1.05, 1.0, 3.75, 5.2), (1.2, 1.0, 3.75, 5.2)]
    gap = [(1.45, 0.92, 0.3, 2.7), (-0.85, 1.7, 0.95, 2.75)]
    f = body(m, w, d, e, up, back=[(-1.3, 1.0, 3.8, 5.1)], near=near, doors=gap)
    door(f, 1.45, 0.3, 0.92, 2.05, near)
    if near:  # the bay
        for angle, a, c, wide in ((0, -0.85, 0.62, 1.3), (-45, -1.71, 0.31, 0.88), (45, 0.01, 0.31, 0.88)):
            s = m.side(*f.at(a, 0, c)[:2], angle)
            hole = (0, wide - 0.22, 0.95, 2.7)
            s.wall(WALL, -wide / 2, wide / 2, -DEEP, 2.9, [hole])
            window(s, *hole, True)
        f.poly(ROOF, (-2.1, 2.9, 0), (-1.55, 2.9, 0.72), (-1.8, 3.4, 0))
        f.poly(ROOF, (-1.55, 2.9, 0.72), (-0.15, 2.9, 0.72), (0.1, 3.4, 0), (-1.8, 3.4, 0))
        f.poly(ROOF, (-0.15, 2.9, 0.72), (0.4, 2.9, 0), (0.1, 3.4, 0))
        f.poly(TRIM, (-2.1, 2.78, 0), (-1.55, 2.78, 0.72), (-1.55, 2.92, 0.72), (-2.1, 2.92, 0))
        f.poly(TRIM, (-1.55, 2.78, 0.72), (-0.15, 2.78, 0.72), (-0.15, 2.92, 0.72), (-1.55, 2.92, 0.72))
        f.poly(TRIM, (-0.15, 2.78, 0.72), (0.4, 2.78, 0), (0.4, 2.92, 0), (-0.15, 2.92, 0.72))
        f.block(STONE, -w / 2, w / 2, e - 0.3, e - 0.12, 0, 0.05, "ftb")
        for i in range(14):  # bricks that carry the gutter
            f.block(WALL, -w / 2 + (i + 0.3) * w / 14, -w / 2 + (i + 0.7) * w / 14, e - 0.12, e, 0, 0.09, "flr")
        f.block(BAND, 0.42, w / 2, 3.16, 3.38, 0, 0.014, "ftb")
        pipe(f, w / 2 - 0.12, 0, e, 0.34)
    else:
        f.block(WALL, -1.75, 0.05, -DEEP, 2.9, 0, 0.6, "flrt")
        window(m.side(*f.at(-0.85, 0, 0.6)[:2]), 0, 1.3, 0.95, 2.6, False)
    _, rear = gable(m, 0, 0, 0, w, d, e, 2.7, ends=0, near=near, peaks=(True, True), sag=0)
    if near:
        skylight(rear, 0.9, 1.5)
    chimney(m, -w / 2 + 0.35, 0.9, e + 1.2, e + 3.7, 0.6, 1.0, 1, near, roof=(e + 2.83, 2.7 / 3.8, 0))
    b = m.side(0, d / 2, 180)  # the wing
    if near:
        body(m, 2.4, 3.2, 2.6, [], right=[(0, 1.0, 1.0, 2.1)], back=[(0.4, 0.8, 1.1, 2.0)], x=1.0, y=d / 2 + 1.6, near=True, base=None)
        door(b, 1.0, 0.3, 0.85, 2.0, near=False)
    else:
        b.block(WALL, -2.2, 0.2, -DEEP, 2.6, 0, 3.2, "flr")
    b.poly(ROOF, (-2.35, 2.55, 3.4), (0.35, 2.55, 3.4), (0.35, 3.7, 0), (-2.35, 3.7, 0))
    for a, k in ((-2.2, -1), (0.2, 1)):
        p = [(a, 2.5, 0), (a, 2.5, 3.2), (a, 2.6, 3.2), (a, 3.65, 0)]
        b.poly(WALL, *(p if k < 0 else p[::-1]))
    m.done()


def cottage(near):
    """Low and wide, of rough stone, with windows that push up through the edge of the roof."""
    m = Model("cottage" if near else "far_cottage")
    w, d, e = 9.2, 6.2, 3.1
    front = [(-3.1, 1.3, 1.05, 2.25), (1.65, 1.3, 1.05, 2.25), (3.8, 0.7, 1.05, 2.25)]
    f = body(m, w, d, e, front, right=[(0.4, 0.9, 3.6, 4.7)], back=[(-2.6, 1.2, 1.05, 2.25), (0.4, 1.2, 1.05, 2.25)], left=[(1.2, 1.2, 1.05, 2.25), (-0.3, 0.9, 3.6, 4.7)], near=near, kind="casement", lintel=WOOD, doors=[(-0.7, 0.98, 0.25, 2.25)], base=None, shutters=DOOR, flowers=True)
    door(f, -0.7, 0.25, 0.98, 2.0, near, 0, surround=WOOD)
    gable(m, 0, 0, 0, w, d, e, 3.3, over=0.4, ends=0.2, near=near, sag=0.1, board=WOOD)
    for x in (-2.7, 1.9):  # dormers
        s = m.side(x, -d / 2 + 0.05)
        s.wall(WALL, -0.75, 0.75, 2.7, 4.35, [(0, 1.0, 3.15, 4.15)] if near else [])
        window(s, 0, 1.0, 3.15, 4.15, near, kind="casement", lintel=None)
        for k in (-1, 1):
            c = m.side(x + k * 0.75, -d / 2 + 0.05, 90 * k)
            q = [(0, 2.9, 0), (k * 1.5, 4.35, 0), (0, 4.35, 0)]
            c.poly(WALL, *(q if k > 0 else q[::-1]))
        gable(m, x, -d / 2 + 1.35, 90, 2.6, 1.5, 4.3, 0.75, over=0.18, ends=0.18, near=near, gutter=False, sag=0, board=WOOD, peaks=(True, False))
    chimney(m, w / 2 - 0.45, 0, e + 1.8, e + 4.2, 0.7, 0.9, 1, near, roof=(e + 3.43, 3.3 / 3.1, 0))
    chimney(m, -w / 2 + 0.45, 0, e + 1.8, e + 4.0, 0.7, 0.9, 1, near, roof=(e + 3.43, 3.3 / 3.1, 0))
    hood(f, -0.7, 2.55, 1.7, 0.95, True, near)
    if near:
        pipe(f, -w / 2 + 0.14, 0, e - 0.35, 0.44)
        m.rod("dull #4d5a4c", f.at(4.32, 0, 0.42), f.at(4.32, 0.95, 0.42), 0.26, 0.29, 10)  # catches the rain
        pipe(f, 4.32, 0.9, e - 0.35, 0.44)
    # The kitchen at the side, with its own low roof
    s = body(m, 2.8, 4.2, 2.2, [(0, 0.8, 1.1, 1.95)], right=[(-0.8, 0.8, 1.1, 1.95)], x=w / 2 + 1.4, y=0.6, near=near, kind="casement", lintel=WOOD, base=None)
    k = m.side(w / 2 + 2.8, 0.6, 90)
    k.poly(ROOF, (-2.3, 2.15, 0.3), (2.3, 2.15, 0.3), (2.3, 3.6, -2.8), (-2.3, 3.6, -2.8))
    k.quad(WOOD, -2.3, 2.03, 2.3, 2.15, 0.3)
    for angle, y in ((0, 0.6 - 2.1), (180, 0.6 + 2.1)):
        t = m.side(w / 2 + 1.4, y, angle)
        t.poly(WALL, *((-1.4, 2.2, 0), (1.4, 2.2, 0), (-1.4, 3.5, 0)) if angle == 0 else ((-1.4, 2.2, 0), (1.4, 2.2, 0), (1.4, 3.5, 0)))
    m.done()


def semi(near):
    """Two houses under one hipped roof, brick below and plaster above, each with a round-shouldered bay and a porch."""
    m = Model("semi" if near else "far_semi")
    w, d, e = 12.4, 7.6, 5.4
    up = "wall #ded3bd"
    gaps = [(k * 1.7, 2.0, 0.95, 2.4) for k in (-1, 1)] + [(k * 4.7, 0.98, 0.3, 2.6) for k in (-1, 1)]
    for angle, wide, out, low, high in ((0, w, d, gaps, []), (90, d, w, [(1.4, 1.0, 1.1, 2.2)], [(-1, 0.9, 3.9, 4.9)]), (180, w, d, [(-4, 1.8, 1.0, 2.3), (4, 1.8, 1.0, 2.3)], [(-4, 1.6, 3.8, 4.9), (4, 1.6, 3.8, 4.9), (0.9, 0.8, 4, 4.9), (-0.9, 0.8, 4, 4.9)]), (270, d, w, [(-1.4, 1.0, 1.1, 2.2)], [(1, 0.9, 3.9, 4.9)])):
        s = m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle)
        s.wall(WALL, -wide / 2, wide / 2, -DEEP, 2.95, low if near else [])
        s.wall(up, -wide / 2, wide / 2, 2.95, e, high if near else [])
        if near:
            s.block(STONE, -wide / 2, wide / 2, 2.88, 3.0, 0, 0.06, "ftb")
        if angle:
            for hole in low + high:
                window(s, *hole, near, WALL if hole in low else up, "casement", BAND if hole in low and near else None)
    f = m.side(0, -d / 2)
    for k in (-1, 1):
        x = k * 1.7
        # The bay goes up both floors and ends in a small gable
        for angle, a, c, wide in ((0, x, 0.7, 1.7), (-50, x - 1.15, 0.35, 0.92), (50, x + 1.15, 0.35, 0.92)):
            s = m.side(*f.at(a, 0, c)[:2], angle)
            pair = [(0, wide - 0.16, 0.95, 2.35), (0, wide - 0.16, 3.75, 5.0)]
            s.wall(WALL, -wide / 2, wide / 2, -DEEP, 2.95, pair[:1] if near else [])
            s.wall("pantiles #96604a" if near else up, -wide / 2, wide / 2, 2.95, e, pair[1:] if near else [])
            for hole in pair:
                window(s, *hole, near, WALL, "casement", None)
        gable(m, x, -d / 2 + 0.6, 90, 2.7, 3.2, e, 1.5, over=0.2, ends=0.2, near=near, wall=up, gutter=False, sag=0, peaks=(True, False))
        if near:  # painted boards in it
            g = m.side(x, -d / 2 - 0.75)
            for a, high in ((-0.8, 0.72), (-0.4, 1.1), (0, 1.36), (0.4, 1.1), (0.8, 0.72)):
                g.block("wood #4a372b", a - 0.06, a + 0.06, e + 0.1, e + high, 0, 0.03, "flr")
            g.block("wood #4a372b", -1.5, 1.5, e, e + 0.13, 0, 0.045, "ftb")
        door(f, k * 4.7, 0.3, 0.98, 2.05, near, 0.25)
        hood(f, k * 4.7, 2.75, 1.9, 0.9, False, near)
        if near:
            pipe(f, k * 6.05, 0, e, 0.42)
            f.block(BAND, k * 4.7 - 0.7, k * 4.7 + 0.7, 2.6, 2.72, 0, 0.012, "ftb")
            f.block("gloss #cfcabb", k * 5.85 - 0.16, k * 5.85 + 0.16, 0.5, 0.98, 0, 0.09)  # meters
    _, rear = hipped(m, 0, 0, 0, w, d, e, 2.9, near=near)
    if near:
        solar(rear, 2.6, 0.8, 4, 1)
        skylight(rear, -2.2, 1.6)
    chimney(m, 0, 0.4, e + 2.2, e + 4.3, 1.5, 0.6, 4, near, roof=(e + 3.02, 2.9 / 4.2, 0))
    m.done()


def villa(near):
    """Tall, plain and even, with a door between pillars: where the doctor lives."""
    m = Model("villa" if near else "far_villa")
    w, d, e = 10.4, 8.2, 6.3
    across = (-3.5, 0, 3.5)
    front = holes(across, 2, 1.1, 1.75, 0.9, 3.05, 0.4, [(0, 0)])
    f = body(m, w, d, e, front, right=holes((-2, 2), 2, 1.0, 1.6, 0.9, 3.05, 0.4), back=holes((-3.3, -0.4, 2.8), 2, 1.1, 1.6, 0.9, 3.05, 0.4), left=holes((-2, 2), 2, 1.0, 1.6, 0.9, 3.05, 0.4), near=near, doors=[(0, 1.1, 0.4, 3.0)], plinth=0.4, shutters=DOOR)
    door(f, 0, 0.4, 1.1, 2.15, near, 0.45)
    if near:
        for k in (-1, 1):
            m.rod(TRIM, f.at(k * 0.92, 0.3, 0.6), f.at(k * 0.92, 2.9, 0.6), 0.12, 0.1, 10, False)
            for z0, z1, wide in ((-DEEP, 0.22, 0.2), (0.22, 0.32, 0.15), (2.78, 2.95, 0.15)):
                f.block(TRIM if z0 > 0 else STONE, k * 0.92 - wide, k * 0.92 + wide, z0, z1, 0.6 - wide, 0.6 + wide, "flrtbk")
            for z0 in range(12):  # long and short stones at the corners
                long = 0.42 if z0 % 2 else 0.28
                s = (k * w / 2 - (long if k > 0 else 0), k * w / 2 + (long if k < 0 else 0))
                f.block(STONE, s[0], s[1], 0.45 + z0 * 0.48, 0.88 + z0 * 0.48, 0, 0.03, "flrt")
        f.block(TRIM, -1.15, 1.15, 2.95, 3.22, 0, 0.8)
        f.block(TRIM, -1.24, 1.24, 3.22, 3.32, 0, 0.9)
        for angle, wide, out in ((0, w, d), (90, d, w), (180, w, d), (270, d, w)):  # a cornice all round
            s = m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle)
            s.block(STONE, -wide / 2 - 0.05, wide / 2 + 0.05, e - 0.36, e - 0.2, 0, 0.05, "ftb")
            s.block(STONE, -wide / 2 - 0.14, wide / 2 + 0.14, e - 0.2, e, 0, 0.14, "ftb")
            s.block(STONE, -wide / 2 - 0.03, wide / 2 + 0.03, 3.32, 3.44, 0, 0.03, "ftb")
        pipe(f, 1.72, 0, e, 0.46)
    else:
        f.block(TRIM, -1.15, 1.15, 2.95, 3.3, 0, 0.75)
    hipped(m, 0, 0, 0, w, d, e, 2.4, over=0.45, near=near)
    for k in (-1, 1):
        chimney(m, k * (w / 2 - 0.5), 0.3, e + 0.2, e + 3.3, 0.6, 1.4, 2, near)
    # A glass garden room at the back
    b = m.side(-1.4, d / 2, 180)
    b.block(TRIM, -1.8, 1.8, -DEEP, 0.7, 0, 2.6, "flr")
    for s, wide in ((m.side(-1.4, d / 2 + 2.6, 180), 3.6), (m.side(-1.4 + 1.8, d / 2 + 1.3, 90), 2.6), (m.side(-1.4 - 1.8, d / 2 + 1.3, 270), 2.6)):
        s.quad(GLASS, -wide / 2, 0.7, wide / 2, 2.3)
        for i in range(5 if near else 2):
            a = (i / (4 if near else 1) - 0.5) * (wide - 0.08)
            s.quad(TRIM, a - 0.04, 0.7, a + 0.04, 2.3, 0.02)
        s.quad(TRIM, -wide / 2, 2.2, wide / 2, 2.34, 0.025)
    b.poly(GLASS, (-1.85, 2.3, 2.65), (1.85, 2.3, 2.65), (1.85, 3.0, 0), (-1.85, 3.0, 0))
    m.done()


def timber(near):
    """Black beams and white plaster, its gable to the street and the upper floor pushed out over it."""
    m = Model("timber" if near else "far_timber")
    w, d, e = 6.4, 9.0, 5.1
    beam, out = "wood #4a372b", 0.4
    low, high = [(1.4, 1.7, 1.0, 2.15)], [(-1.5, 1.2, 3.55, 4.7), (1.5, 1.2, 3.55, 4.7)]
    f = body(m, w, d, 2.7, low, right=[(1.5, 1.1, 1.0, 2.1)], back=[(1.4, 1.4, 1.0, 2.1)], left=[(-1.8, 1.1, 1.0, 2.1), (2, 1.1, 1.0, 2.1)], near=near, kind="casement", lintel=beam, doors=[(-1.4, 1.0, 0.25, 2.3)], flowers=True)
    door(f, -1.4, 0.25, 1.0, 2.05, near, 0, surround=beam)
    plaster = "wall #ffffff"
    for angle, wide, far, gaps in ((0, w, d + out * 2, high), (90, d + out, w, [(-1, 1.1, 3.6, 4.6)]), (180, w, d, [(0, 1.4, 3.6, 4.7)]), (270, d + out, w, [(1, 1.1, 3.6, 4.6)])):
        shift = -out / 2 if angle in (90, 270) else 0
        s = m.side(math.sin(math.radians(angle)) * far / 2, -math.cos(math.radians(angle)) * far / 2 + shift, angle)
        s.wall(plaster, -wide / 2, wide / 2, 2.6, e, gaps if near else [])
        for gap in gaps:
            window(s, *gap, near, plaster, "casement", None, beam)
        posts = [-wide / 2 + 0.1, wide / 2 - 0.1, *([0] if angle == 0 else [-2.6, 0.6, 2.4] if angle == 90 else [2.6, -0.6, -2.4] if angle == 270 else [-1.6, 1.6])]
        for a in posts:
            s.block(beam, a - 0.1, a + 0.1, 2.6, e, 0, 0.035, "flr" if near else "f")
        for z in (2.6, 3.32, e - 0.16):
            s.block(beam, -wide / 2, wide / 2, z, z + 0.18, 0, 0.045 if z > 2.6 else 0.1, "ftb" if near else "f")
        if near:
            for a, k in ((-wide / 2 + 0.2, 1), (wide / 2 - 0.2, -1)):
                bracing(s, a, 3.5, k, 0.78, e - 3.66, beam)
    f.block(beam, -w / 2, w / 2, 2.42, 2.62, 0, out, "ftb")
    if near:
        for i in range(8):  # the ends of the floor beams
            f.block("wood #5b4536", (i - 3.5) * 0.84 - 0.08, (i - 3.5) * 0.84 + 0.08, 2.44, 2.6, out, out + 0.07)
        for a in (-w / 2 + 0.12, -0.45, w / 2 - 0.12):
            f.poly(beam, (a - 0.07, 1.9, 0), (a + 0.07, 1.9, 0), (a + 0.07, 2.42, out - 0.02), (a - 0.07, 2.42, out - 0.02))
            for k, p in ((1, [(a + 0.07, 1.9, 0), (a + 0.07, 2.42, 0), (a + 0.07, 2.42, out - 0.02)]), (-1, [(a - 0.07, 1.9, 0), (a - 0.07, 2.42, out - 0.02), (a - 0.07, 2.42, 0)])):
                f.poly(beam, *p)
    gable(m, 0, -out / 2, 90, d + out, w, e, 3.5, over=0.35, ends=0.4, near=near, wall=plaster, sag=0.08, board=beam)
    g = m.side(0, -d / 2 - out)
    for a, b, a1, b1 in ((-0.1, e, 0.1, e + 3.1), (-2, e + 1.1, 2, e + 1.28), (-1.75, e, -1.57, e + 1.2), (1.57, e, 1.75, e + 1.2)):
        g.quad(beam, a, b, a1, b1, 0.03)
    window(m.side(0, -d / 2 - out - 0.01), 0, 0.8, e + 0.3, e + 1.0, False, frame=beam)
    if near:
        for k in (-1, 1):
            bracing(g, k * 0.1, e + 1.28, k, 1.0, 1.1, beam)
        side = m.side(-w / 2, 2.0, 270)
        side.block("brick #8f5a48", -0.75, 0.75, -DEEP, 3.4, 0, 0.45, "flr")  # the hearth, outside
        side.poly("brick #8f5a48", (-0.75, 3.4, 0.45), (0.75, 3.4, 0.45), (0.45, 4.3, 0), (-0.45, 4.3, 0))
        for k in (-1, 1):
            side.poly("brick #8f5a48", *[(k * 0.75, 3.4, 0), (k * 0.75, 3.4, 0.45), (k * 0.45, 4.3, 0)][::-k])
    chimney(m, -0.9, 1.6, e + 2.0, e + 4.6, 0.8, 0.8, 2, near, "brick #8f5a48")
    m.done()


def boarded(near):
    """A wooden house with a veranda along its front."""
    m = Model("boarded" if near else "far_boarded")
    w, d, e = 8.4, 7.0, 3.2
    f = body(m, w, d, e, [(-2.7, 1.2, 0.95, 2.45), (2.6, 1.2, 0.95, 2.45), (1.1, 1.2, 0.95, 2.45)], right=[(-1.6, 1.0, 1, 2.3), (1.5, 1.0, 1, 2.3), (0, 1.1, 4.0, 5.2)], back=[(-2.4, 1.2, 1, 2.3), (1.8, 1.8, 1, 2.3)], left=[(0.5, 1.0, 1, 2.3), (0, 1.1, 4.0, 5.2)], near=near, lintel=TRIM, doors=[(-0.8, 0.95, 0.35, 2.45)])
    door(f, -0.8, 0.35, 0.95, 2.1, near, 0, step=False)
    gable(m, 0, 0, 0, w, d, e, 3.4, near=near)
    f.block("planks #8a7f70", -w / 2, w / 2, -DEEP, 0.35, 0, 1.7, "flrt")
    f.poly(ROOF, (-w / 2 - 0.2, 2.6, 1.95), (w / 2 + 0.2, 2.6, 1.95), (w / 2 + 0.2, 3.25, 0), (-w / 2 - 0.2, 3.25, 0))
    f.poly(TRIM, (-w / 2 - 0.2, 2.45, 0), (w / 2 + 0.2, 2.45, 0), (w / 2 + 0.2, 2.45, 1.95), (-w / 2 - 0.2, 2.45, 1.95))
    f.block(TRIM, -w / 2 - 0.2, w / 2 + 0.2, 2.42, 2.62, 1.8, 1.95, "fbk")
    for i in range(6):
        a = (i / 5 - 0.5) * (w - 0.2)
        f.block(TRIM, a - 0.06, a + 0.06, 0.35, 2.45, 1.52, 1.64, "flrk" if near else "f")
        if near and i < 5 and i != 2:
            b = (w - 0.2) / 5
            f.block(TRIM, a, a + b, 1.12, 1.2, 1.55, 1.62, "ftbk")
            for j in range(1, 7):
                f.quad(TRIM, a + b * j / 7 - 0.02, 0.4, a + b * j / 7 + 0.02, 1.12, 1.58)
    f.block(STONE, -1.4, -0.2, -DEEP, 0.18, 1.7, 2.1)
    if near:
        for k in (-1, 1):  # corners, a rail at the steps, a vent under the ridge
            f.block(TRIM, k * w / 2 - 0.12, k * w / 2 + 0.12, 0.35, e, 0, 0.03, "flr")
            for z in (0, d):
                m.side(k * w / 2, z - d / 2, 90 * k).block(TRIM, -0.12, 0.12, 0, e, 0, 0.03, "flr")
            s = m.side(k * w / 2, 0, 90 * k)
            s.block(TRIM, -0.32, 0.32, e + 2.2, e + 2.75, 0, 0.04)
            for i in range(4):
                s.block("gloss #b9b3a4", -0.26, 0.26, e + 2.26 + i * 0.12, e + 2.33 + i * 0.12, 0.04, 0.07, "ftb")
            s.block(TRIM, -d / 2, d / 2, e - 0.02, e + 0.14, 0, 0.03, "ftb")
        f.block("dull #3a3d40", 3.35, 3.65, 1.75, 2.1, 0, 0.14)
        m.rod("wood #6b4c36", f.at(-3.4, 0.35, 0.8), f.at(-3.4, 0.7, 0.8), 0.2, 0.26, 9)  # a tub with a little tree
        for z, q in ((0.68, 0.34), (1.0, 0.24)):
            m.rod("grass #4c6a34", f.at(-3.4, z, 0.8), f.at(-3.4, z + 0.5, 0.8), q, 0.05, 8)
    s = m.side(1.8, -d / 2 + 1.0)  # a dormer
    s.wall(WALL, -0.8, 0.8, 3.6, 5.2, [(0, 1.0, 4.05, 5.0)] if near else [])
    window(s, 0, 1.0, 4.05, 5.0, near, lintel=None)
    for k in (-1, 1):
        m.side(1.8 + k * 0.8, -d / 2 + 2.2, 90 * k).quad(WALL, -1.2, 3.6, 1.2, 5.2)
    gable(m, 1.8, -d / 2 + 2.2, 90, 2.4, 1.6, 5.15, 0.8, over=0.2, ends=0.2, near=near, gutter=False, sag=0, peaks=(True, False))
    chimney(m, -2.2, 0.8, e + 2.2, e + 4.4, 0.7, 0.7, 1, near, "brick #8f5a48", roof=(e + 3.53, 3.4 / 3.5, 0))
    m.done()


def walls(w, d):
    """The four sides of a box: which way each looks, how wide it is and how far it stands from the middle."""
    return (0, w, d), (90, d, w), (180, w, d), (270, d, w)


def glazing(s, a, w, low, high, parts=2, near=True, frame="dull #2f3336", wall="wall #ffffff"):
    """One large sheet of glass behind thin dark bars."""
    l, r = a - w / 2, a + w / 2
    deep = 0.16 if near else -0.05
    if near:
        s.reveal(wall, a, w, low, high, deep)
        s.block("dull #4a4e51", l - 0.03, r + 0.03, low - 0.05, low, -0.14, 0.05)
    s.quad(GLASS, l, low, r, high, -deep + 0.01)
    for a0, a1 in [(l, l + 0.06), *((l + w * i / parts - 0.035, l + w * i / parts + 0.035) for i in range(1, parts)), (r - 0.06, r)]:
        s.block(frame, a0, a1, low, high, -deep + 0.01, -deep + 0.07, "flr" if near else "f")
    for b0, b1 in ((low, low + 0.06), (high - 0.06, high)):
        s.block(frame, l, r, b0, b1, -deep + 0.01, -deep + 0.075, "ftb" if near else "f")


def flat(m, x, y, w, d, z, near=True, over=0.12, edge="dull #3b3f42", top="gravel #8f8a7e"):
    """A roof without a slope, with a rim of metal."""
    for angle, wide, out in walls(w, d):
        s = m.side(x + math.sin(math.radians(angle)) * out / 2, y - math.cos(math.radians(angle)) * out / 2, angle)
        s.block(edge, -wide / 2 - over, wide / 2 + over, z - 0.12, z + 0.16, -0.2 if near else 0, over, "ftbk" if near else "ftb")
    t = m.side(x, y - d / 2)
    lie = 0.04 if near else 0.15
    t.poly(top, (-w / 2, z + lie, 0), (w / 2, z + lie, 0), (w / 2, z + lie, -d), (-w / 2, z + lie, -d))


def shutter(s, a, w, high, near=True, paint="gloss #d3cfc3"):
    """The door of a garage."""
    if not near:
        return s.quad(paint, a - w / 2, 0, a + w / 2, high, 0.03)
    s.reveal(WALL, a, w, 0, high, 0.14)
    s.quad("gloss #8d8a80", a - w / 2, 0, a + w / 2, high, -0.13)
    n = 5
    for i in range(n):
        b0, b1 = high * i / n + 0.012, high * (i + 1) / n - 0.012
        s.block(paint, a - w / 2 + 0.02, a + w / 2 - 0.02, b0, b1, -0.13, -0.1, "ftb")
        for k in range(4):
            q = a - w / 2 + 0.1 + k * (w - 0.14) / 4
            s.block(paint, q, q + (w - 0.14) / 4 - 0.06, b0 + 0.07, b1 - 0.07, -0.1, -0.088, "ftb")
    s.block("dull #3a3d40", a - 0.1, a + 0.1, 0.72, 0.76, -0.1, -0.06)


def detached(near):
    """From thirty years ago: a gable in front, a porch on posts, a dormer, and a garage at its side."""
    m = Model("detached" if near else "far_detached")
    w, d, e = 8.6, 7.4, 5.1
    pale = "wall #ded3bd"
    f = body(m, w, d, e, [(2.75, 1.5, 1.05, 2.3), (0.95, 0.9, 3.75, 4.8), (2.9, 1.3, 3.75, 4.8)], right=[(1.6, 0.8, 3.8, 4.7)], back=[(-2.4, 2.4, 0.2, 2.25), (1.9, 1.5, 1.1, 2.25), (-2.4, 1.4, 3.75, 4.8), (0, 0.7, 3.9, 4.8), (2.4, 1.4, 3.75, 4.8)], left=[(-1.6, 0.8, 1.2, 2.2), (1.4, 0.8, 3.8, 4.7)], near=near, kind="casement", lintel=BAND if near else None, doors=[(0.95, 0.98, 0.25, 2.55)])
    door(f, 0.95, 0.25, 0.98, 2.05, near, 0.25, surround=TRIM)
    # What stands forward
    x, wide, out = -2.35, 3.7, 1.1
    y = -d / 2 - out
    s = m.side(x, y)
    low, high = (0, 2.2, 0.85, 2.35), (0, 1.8, 3.7, 4.85)
    s.wall(WALL, -wide / 2, wide / 2, -DEEP, 2.95, [low] if near else [])
    s.wall(pale, -wide / 2, wide / 2, 2.95, e, [high] if near else [])
    window(s, *low, near, WALL, "casement", BAND if near else None)
    window(s, *high, near, pale, "casement", None)
    s.block(STONE, -wide / 2 - 0.05, wide / 2 + 0.05, 2.88, 3.02, 0, 0.05, "flrtb")
    for k in (-1, 1):
        t = m.side(x + k * wide / 2, -d / 2 - out / 2, 90 * k)
        t.quad(WALL, -out / 2, -DEEP, out / 2, 2.95)
        t.quad(pale, -out / 2, 2.95, out / 2, e)
        if near:
            t.block(STONE, -out / 2, out / 2, 2.88, 3.02, 0, 0.05, "ftb")
    front, rear = gable(m, 0, 0, 0, w, d, e, 3.0, near=near, sag=0)
    gable(m, x, -3.1, 90, 3.4 + 0.4, wide, e, 1.9, over=0.3, ends=0.3, near=near, wall=pale, gutter=False, sag=0, peaks=(True, False))
    # The dormer
    q = m.side(2.5, -d / 2 + 0.95)
    q.wall(pale, -0.7, 0.7, 5.4, 7.0, [(0, 0.95, 6.0, 6.85)] if near else [])
    window(q, 0, 0.95, 6.0, 6.85, near, pale, "casement", None)
    for k in (-1, 1):
        m.side(2.5 + k * 0.7, -d / 2 + 2.05, 90 * k).quad(LEAD, -1.1, 5.4, 1.1, 7.0)
    gable(m, 2.5, -d / 2 + 2.1, 90, 2.3, 1.4, 6.95, 0.7, over=0.16, ends=0.18, near=near, wall=pale, gutter=False, sag=0, peaks=(True, False))
    hood(f, 0.95, 2.6, 2.7, 1.45, True, near)
    # The garage
    gx, gy, gw, gd = w / 2 + 1.6, 0.3, 3.2, 5.8
    g = m.side(gx, gy - gd / 2)
    g.wall(WALL, -gw / 2, gw / 2, -DEEP, 2.45, [(0, 2.35, 0, 2.05)] if near else [])
    g.quad("concrete #9c978c", -1.175, -DEEP, 1.175, 0, 0.01)
    shutter(g, 0, 2.35, 2.05, near)
    m.side(gx + gw / 2, gy, 90).quad(WALL, -gd / 2, -DEEP, gd / 2, 2.45)
    m.side(gx, gy + gd / 2, 180).quad(WALL, -gw / 2, -DEEP, gw / 2, 2.45)
    gable(m, gx, gy, 90, gd, gw, 2.45, 1.5, over=0.22, ends=0.2, near=near, gutter=near, sag=0)
    if near:
        g.block(BAND, -1.3, 1.3, 2.05, 2.27, 0, 0.012, "ftb")
        solar(rear, -1.6, 0.9, 5, 2)
        skylight(front, 0.75, 2.6, 0.6, 0.9)
        pipe(f, w / 2 - 0.12, 2.9, e, 0.34)
        pipe(f, -w / 2 + 0.12, 0, e, 0.34)
        m.side(-w / 2, 1.2, 270).block("gloss #cfcabb", -0.16, 0.16, 0.5, 0.98, 0, 0.09)
    chimney(m, -w / 2 + 0.5, 1.0, e + 1.6, e + 4.0, 0.65, 0.65, 1, near, roof=(e + 3.13, 3.0 / 3.7, 0))
    m.done()


def modern(near):
    """New: white below, a wooden box pushed out over it, flat roofs and a lot of glass."""
    m = Model("modern" if near else "far_modern")
    white, clad, dark = "wall #ffffff", "planks #8b6a4b", "dull #2f3336"
    w, d, h = 10.6, 7.6, 3.0
    f = m.side(0, -d / 2)
    big, door_, gate = (-3.2, 3.2, 0.3, 2.6), (0.35, 1.15, 0.2, 2.45), (3.35, 2.9, 0.0, 2.25)
    for angle, wide, out in walls(w, d):
        s = m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle)
        gaps = {0: [big, door_, gate], 90: [], 180: [(2.6, 4.2, 0.2, 2.5), (-2.4, 1.4, 1.1, 2.4)], 270: [(1.2, 2.2, 1.4, 2.3)]}[angle]
        s.wall(white, -wide / 2, wide / 2, -DEEP, h, gaps if near else [])
        for gap in gaps if angle else gaps[:1]:
            glazing(s, *gap, 3 if gap[1] > 3 else 2, near)
        s.block("stone #8b867b", -wide / 2, wide / 2, -DEEP, 0.12, 0, 0.02, "ft") if angle else None
    # The door, wood with a strip of glass beside it
    a, wide, low, high = door_
    if near:
        f.reveal(dark, a, wide, low, high, 0.3)
        f.quad(DOOR, a - wide / 2, low, a + wide / 2 - 0.3, high, -0.28)
        for i in range(5):
            f.block(DOOR, a - wide / 2 + 0.03, a + wide / 2 - 0.33, low + 0.03 + i * 0.44, low + 0.44 + i * 0.44, -0.28, -0.255, "ftb")
        m.rod("metal #b9bcbd", f.at(a + 0.12, low + 0.5, -0.2), f.at(a + 0.12, low + 1.7, -0.2), 0.02, sides=6)
        f.quad(GLASS, a + wide / 2 - 0.25, low + 0.05, a + wide / 2 - 0.05, high - 0.05, -0.27)
        f.quad(dark, a + wide / 2 - 0.3, low, a + wide / 2, high, -0.28)
        for i, (c, top) in enumerate(((1.0, 0.2), (1.5, 0.08))):
            f.block("concrete #aaa59a", a - 0.9 - i * 0.2, a + 0.9 + i * 0.2, -DEEP, top, -0.28 if i == 0 else 0, c, "flrt")
        f.block("dull #35383b", a + 0.85, a + 0.97, 1.7, 1.95, 0, 0.12)
        f.quad("gloss #f3e3bd", a + 0.87, 1.72, a + 0.95, 1.76, 0.121)
    else:
        f.quad(DOOR, a - wide / 2, low, a + wide / 2, high, 0.03)
    shutter(f, gate[0], gate[1], gate[3], near, "gloss #4a4f52")
    flat(m, 0, 0, w, d, h, near)
    # Upstairs
    x, y, uw, ud, top = -1.3, -0.35, 7.4, 7.7, 5.85
    for angle, wide, out in walls(uw, ud):
        s = m.side(x + math.sin(math.radians(angle)) * out / 2, y - math.cos(math.radians(angle)) * out / 2, angle)
        gaps = {0: [(-1.7, 3.0, 3.55, 5.4), (1.9, 1.7, 3.55, 5.4)], 90: [(1.9, 1.9, 3.2, 5.35)], 180: [(-1.8, 1.5, 4.0, 5.3), (1.6, 2.4, 4.0, 5.3)], 270: [(-1.5, 0.7, 3.6, 5.4), (1.5, 0.7, 3.6, 5.4)]}[angle]
        s.wall(clad, -wide / 2, wide / 2, h - 0.12, top, gaps if near else [])
        for gap in gaps:
            glazing(s, *gap, 1 if gap[1] < 1 else 2, near, wall=dark)
    under = m.side(x, -d / 2)
    under.poly("wall #e2dccd", (-uw / 2, h - 0.12, 0), (uw / 2, h - 0.12, 0), (uw / 2, h - 0.12, 0.4), (-uw / 2, h - 0.12, 0.4))
    flat(m, x, y, uw, ud, top, near)
    # A place to sit on the lower roof
    g = m.side(w / 2 - 0.1, 0, 90)
    g.block("gloss #a9b7b6", -d / 2 + 0.1, d / 2 - 0.1, h + 0.2, h + 1.05, -0.05, 0, "ftk")
    for y0, angle in ((-d / 2 + 0.1, 0), (d / 2 - 0.1, 180)):
        g = m.side(3.8, y0, angle)
        g.block("gloss #a9b7b6", -1.4, 1.4, h + 0.2, h + 1.05, -0.05, 0, "ftk")
    if near:
        for y0 in (-d / 2 + 0.12, -1.2, 1.2, d / 2 - 0.12):
            m.rod(dark, [w / 2 - 0.12, y0, h], [w / 2 - 0.12, y0, h + 1.12], 0.025, sides=5)
        m.side(w / 2 - 0.12, 0, 90).block(dark, -d / 2 + 0.1, d / 2 - 0.1, h + 1.05, h + 1.11, -0.06, 0.02, "ftbk")
        roof = Slope(m.side(x, y + 1.5), 1.9, top + 0.1, 0.27)
        solar(roof, 0, 0, 5, 1)
        for k in (-1, 1):  # what holds them up at the back
            m.side(x + k * 2.4, y + 1.2, 180).quad("dull #2a2d31", -0.05, top, 0.05, top + 0.5)
        t = m.side(x, y + 1.17, 180)
        t.quad("dull #2a2d31", -2.5, top + 0.02, 2.5, top + 0.55)
        pipe(f, 5.0, 0, h, 0.12)
    else:
        m.side(x, y).block("glass #17233a", -2.5, 2.5, top + 0.15, top + 0.4, -1.6, 0, "ft")
    m.done()


def flats(near):
    """A small block of six, with balconies on both sides of the stairs."""
    m = Model("flats" if near else "far_flats")
    w, d, storey = 14.4, 8.6, 2.8
    e = 3 * storey + 0.35
    pale = "wall #d9d0be"
    f = m.side(0, -d / 2)
    levels = [0.3 + k * storey for k in range(3)]
    for angle, wide, out in walls(w, d):
        s = m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle)
        if angle == 0:
            rooms = [g for z in levels for k in (-1, 1) for g in ((k * 5.9, 1.2, z + 0.95, z + 2.25), (k * 3.2, 2.2, z + 0.05, z + 2.25))]
            s.wall(WALL, -wide / 2, -1.5, -DEEP, e, rooms if near else [])
            s.wall(WALL, 1.5, wide / 2, -DEEP, e, rooms if near else [])
            for gap in rooms:
                window(s, *gap, near, WALL, "casement", (BAND if near else None) if gap[1] < 2 else None)
        else:
            across = {90: (-2.2, 1.6), 180: (-5.6, -2.6, 2.6, 5.6), 270: (-1.6, 2.2)}[angle]
            rooms = [(a, 1.2 if angle == 180 else 0.9, z + 0.95, z + 2.25) for z in levels for a in across]
            s.wall(WALL, -wide / 2, wide / 2, -DEEP, e, rooms if near else [])
            for gap in rooms:
                window(s, *gap, near, WALL, "casement", BAND if near else None)
        if near:
            s.block(STONE, -wide / 2 - 0.04, wide / 2 + 0.04, -DEEP, 0.3, 0, 0.04, "flrt")
            for z in levels[1:]:
                for l, r in ((-wide / 2, -1.5), (1.5, wide / 2)) if angle == 0 else ((-wide / 2, wide / 2),):
                    s.block(BAND, l, r, z - 0.16, z + 0.02, 0, 0.02, "ftb")
    # The stairs stand forward a little, in plaster, with a tall window
    s = m.side(0, -d / 2 - 0.5)
    tall = [(0, 1.5, 3.35, 5.45), (0, 1.5, 5.75, 7.9)]
    s.wall(pale, -1.5, 1.5, -DEEP, e, [*tall, (0, 1.7, 0.15, 2.45)] if near else [])
    for k in (-1, 1):
        m.side(k * 1.5, -d / 2 - 0.25, 90 * k).quad(pale, -0.25, -DEEP, 0.25, e)
    for gap in tall:
        glazing(s, *gap, 2, near)
    if near:
        s.reveal(pale, 0, 1.7, 0.15, 2.45, 0.35)
        s.quad(DOOR, -0.85, 0.15, 0.85, 2.45, -0.33)
        for k in (-1, 1):
            s.quad(GLASS, k * 0.42 - 0.29, 0.95, k * 0.42 + 0.29, 2.2, -0.32)
            s.block("metal #b9bcbd", k * 0.09 - 0.02, k * 0.09 + 0.02, 0.9, 1.6, -0.33, -0.26)
        s.block("dull #8e9396", 1.02, 1.3, 1.2, 1.65, 0, 0.04)  # bells
        for i in range(6):
            s.quad("gloss #e9e4d6", 1.06 + (i % 2) * 0.12, 1.25 + i // 2 * 0.13, 1.15 + (i % 2) * 0.12, 1.33 + i // 2 * 0.13, 0.045)
        s.block("concrete #aaa59a", -1.3, 1.3, -DEEP, 0.15, -0.33, 1.3, "flrt")
    else:
        s.quad(DOOR, -0.8, 0.15, 0.8, 2.4, 0.03)
    s.block("dull #3b3f42", -1.4, 1.4, 2.6, 2.78, 0, 1.3)
    # Balconies
    for z in levels[1:]:
        for k in (-1, 1):
            a = k * 3.2
            f.block("concrete #b1aca0", a - 1.4, a + 1.4, z - 0.18, z, 0, 1.35, "flrtb")
            f.block(DOOR, a - 1.38, a + 1.38, z + 0.1, z + 0.92, 1.27, 1.32, "flrtbk")
            for q in (-1, 1):
                p = m.side(a + q * 1.38, -d / 2 - 0.64, 90 * q)
                p.block(DOOR, -0.64, 0.62, z + 0.1, z + 0.92, -0.05, 0, "ftbk")
                if near:
                    p.block(IRON, -0.68, 0.64, z + 0.98, z + 1.04, -0.06, 0.01, "ftbk")
                    for c in (-0.66, 0.0):
                        p.block(IRON, c, c + 0.05, z, z + 0.98, -0.05, 0, "flrk")
            if near:
                f.block(IRON, a - 1.4, a + 1.4, z + 0.98, z + 1.04, 1.26, 1.34, "ftbk")
                box = random.Random(round(z * 7 + k))
                for i in range(3):  # what grows there
                    x, tall_ = a - 0.9 + i * box.uniform(0.5, 0.8), box.uniform(0.35, 0.8)
                    m.rod("stone #a8623f", f.at(x, z, 1.0), f.at(x, z + 0.28, 1.0), 0.11, 0.15, 7)
                    m.rod(box.choice(["grass #4c6a34", "grass #5b7a3c"]), f.at(x, z + 0.24, 1.0), f.at(x, z + 0.24 + tall_, 1.0), 0.24, 0.06, 6)
    front, rear = hipped(m, 0, 0, 0, w, d, e, 2.3, over=0.45, near=near)
    if near:
        for k in (-1, 1):
            pipe(f, k * 7.02, 0, e, 0.46)
            pipe(f, k * 1.62, 0, e, 0.46)
            skylight(front, k * 1.1, 2.6)
        solar(rear, 0, 1.0, 7, 2)
    m.done()


def words(m, text, s, a, b, c, size, paint, font="ROCKB"):
    """Letters on a sign, `size` high, their middle at a, b."""
    curve = bpy.data.curves.new("words", "FONT")
    curve.body, curve.align_x, curve.align_y, curve.size, curve.resolution_u = text, "CENTER", "CENTER", size, 2
    curve.font = bpy.data.fonts.load(f"C:/Windows/Fonts/{font}.ttf", check_existing=True)
    thing = bpy.data.objects.new("words", curve)
    bpy.context.collection.objects.link(thing)
    mesh = thing.to_mesh()
    for p in mesh.polygons:
        s.poly(paint, *[(a + mesh.vertices[i].co.x, b + mesh.vertices[i].co.y, c) for i in p.vertices])
    bpy.data.objects.remove(thing)


def shop(name, title, ink, colour, awning, w=6.0, floors=2, gabled=False, font="ROCKB"):
    """A shop with a flat over it: a window full of things under an awning, a sign, and stairs up to the flat behind the second door."""
    m = Model(name)
    d, e = 8.4, 0.2 + 3.2 + (floors - 1) * 2.7
    n = 3 if w > 6.5 else 2
    up = [((i - (n - 1) / 2) * w / n, 1.1, 3.4 + k * 2.7 + 0.75, 3.4 + k * 2.7 + 2.2) for i in range(n) for k in range(floors - 1)]
    for angle, wide, out, gaps in ((90, d, w, []), (180, w, d, [(-1.4, 1.0, 4.1, 5.3), (1.4, 1.0, 1.2, 2.2), (1.4, 1.0, 4.1, 5.3)]), (270, d, w, [])):
        s = m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle)
        s.wall(WALL, -wide / 2, wide / 2, -DEEP, e, gaps)
        for gap in gaps:
            window(s, *gap)
    door(m.side(0, d / 2, 180), -1.5, 0.15, 0.9, 2.0, False)
    f = m.side(0, -d / 2)
    f.wall(WALL, -w / 2, w / 2, 3.2, e, up)
    for gap in up:
        window(f, *gap)
    l, r = -w / 2 + 0.22, w / 2 - 0.22
    for a0, a1 in ((-w / 2, l), (r, w / 2)):  # pilasters
        f.block(colour, a0, a1, -DEEP, 3.0, -0.1, 0.1, "flrt")
        f.block(colour, a0 - 0.03, a1 + 0.03, 2.8, 3.32, 0, 0.18)
    f.block(colour, l, r, 2.62, 3.2, 0, 0.12, "ftb")
    f.block(TRIM, -w / 2, w / 2, 3.2, 3.3, 0, 0.24, "ftb")
    words(m, title, f, 0, 2.9, 0.125, 0.4, ink, font)
    split = r - 1.15  # the door is to the right of the window
    f.block(colour, l, split, -DEEP, 0.55, -0.1, 0.04, "frt")
    f.block(colour, split, split + 0.1, 0.2, 2.62, -0.9, 0.04, "flr")
    # The window: a box, and what they sell on its back wall, for which town.ts has the picture
    deep = 0.4
    f.quad("wallpaper #c9a877", l, 0.55, split, 2.62, -deep)
    f.poly("wood #a47a52", (l, 0.55, 0), (split, 0.55, 0), (split, 0.55, -deep), (l, 0.55, -deep))
    f.poly("paint #e8dcc2", (l, 2.62, -deep), (split, 2.62, -deep), (split, 2.62, 0), (l, 2.62, 0))
    f.poly("wall #b89a6e", (l, 0.55, 0), (l, 0.55, -deep), (l, 2.62, -deep), (l, 2.62, 0))
    for i in range(1, 3):
        a = l + (split - l) * i / 3
        f.block(colour, a - 0.03, a + 0.03, 0.55, 2.62, -0.04, 0.02, "flr")
    f.block(colour, l, split, 2.1, 2.16, -0.04, 0.02, "ftb")
    # The door, set back
    f.quad(DOOR, split + 0.1, 0.2, r, 2.62, -0.9)
    f.quad(GLASS, split + 0.24, 0.95, r - 0.14, 2.1, -0.88)
    f.quad(GLASS, split + 0.2, 2.25, r - 0.1, 2.56, -0.88)
    f.poly("paint #e8dcc2", (split, 2.62, -0.9), (r, 2.62, -0.9), (r, 2.62, 0), (split, 2.62, 0))
    f.poly(STONE, (split, 0.2, 0.1), (r, 0.2, 0.1), (r, 0.2, -0.9), (split, 0.2, -0.9))
    f.block(STONE, split, r, -DEEP, 0.2, 0, 0.1, "f")
    f.poly(colour, (r, 0.2, -0.9), (r, 0.2, 0), (r, 2.62, 0), (r, 2.62, -0.9))
    if awning:
        n, out = 14, 1.25
        for i in range(n):
            a0, a1 = l - 0.05 + (split - l + 0.25) * i / n, l - 0.05 + (split - l + 0.25) * (i + 1) / n
            p = awning[i % 2]
            f.poly(p, (a0, 2.2, out), (a1, 2.2, out), (a1, 2.68, 0.12), (a0, 2.68, 0.12))
            f.poly(p, (a1, 2.18, out), (a0, 2.18, out), (a0, 2.66, 0.12), (a1, 2.66, 0.12))
            f.poly(p, (a0, 2.2, out), (a0 + 0.04, 2.02, out), (a1 - 0.04, 2.02, out), (a1, 2.2, out))
    if gabled:
        gable(m, 0, 0, 90, d, w, e, 3.0, over=0.2, ends=0.15)
        window(m.side(0, -d / 2 - 0.01), 0, 0.9, e + 0.5, e + 1.5, False)
    else:
        gable(m, 0, 0, 0, w, d, e, 2.6, ends=0, over=0.25, sag=0)
    chimney(m, -w / 2 + 0.4, 1.0, e + 1.0, e + 3.7, 0.7, 0.9, 2)
    pipe(f, w / 2 - 0.09, 3.3, e)
    m.done()


def inn():
    """The Owl, on the corner, with tables outside and a board on an iron arm."""
    m = Model("inn")
    w, d, e = 11.0, 8.0, 5.9
    low = [(-3.9, 1.7, 1.1, 2.5), (-1.6, 1.7, 1.1, 2.5), (3.7, 1.9, 1.1, 2.5)]
    f = body(m, w, d, 3.1, low, right=[(-1.8, 1.4, 1.1, 2.5), (1.6, 1.4, 1.1, 2.5)], back=[(-2.6, 1.2, 1.1, 2.2), (2.6, 1.2, 1.1, 2.2)], left=[(0, 1.4, 1.1, 2.5)], doors=[(1.3, 1.1, 0.25, 2.65)], kind="casement", lintel=None, plinth=0.8, wall="wall #ffffff", base="planks #4d4a40")
    door(f, 1.3, 0.25, 1.1, 2.1, True, 0.3)
    for angle, wide, out, gaps in ((0, w, d, [(a, 1.1, 3.8, 5.2) for a in (-4.2, -1.8, 1.3, 4.0)]), (90, d, w, [(-1.8, 1.0, 3.8, 5.1), (1.6, 1.0, 3.8, 5.1)]), (180, w, d, [(-3, 1.0, 3.9, 5.1), (0, 1.0, 3.9, 5.1), (3, 1.0, 3.9, 5.1)]), (270, d, w, [(0, 1.0, 3.8, 5.1)])):
        s = m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle)
        s.wall("wall #ffffff", -wide / 2, wide / 2, 3.1, e, gaps)
        for gap in gaps:
            window(s, *gap, True, "wall #ffffff", "sash", None)
        s.block(DOOR, -wide / 2, wide / 2, 2.85, 3.25, 0, 0.07, "ftb")
    words(m, "THE OWL", f, -2.7, 3.05, 0.08, 0.36, "gloss #d9b566")
    hood(f, 1.3, 2.85, 2.0, 1.0, True)
    gable(m, 0, 0, 0, w, d, e, 3.2)
    for x in (-3.6, 3.9):
        chimney(m, x, 0.5, e + 2.0, e + 4.4, 1.1, 0.7, 3, True, "brick #8f5a48")
    # The board
    m.rod(IRON, f.at(-5.2, 4.6), f.at(-5.2, 4.6, 1.2), 0.03, sides=4)
    for angle in (90, 270):
        s = m.side(*f.at(-5.2 + (0.03 if angle == 90 else -0.03), 0, 0.75)[:2], angle)
        s.quad("gloss #2f4a42", -0.42, 3.5, 0.42, 4.5)
    m.done()


def lancet(s, a, low, w, h, near=True, louvres=False):
    """A window with a pointed top, in a stone surround."""
    arch = [(-0.5, 0.62), (-0.36, 0.84), (0, 1), (0.36, 0.84), (0.5, 0.62)]
    ring = lambda k, c: [(a - w / 2 * k, low - (k - 1) * 0.3, c), (a + w / 2 * k, low - (k - 1) * 0.3, c), *[(a + x * w * k, low + y * h + (k - 1) * 0.35, c) for x, y in reversed(arch)]]
    s.poly("stone #b3a893", *ring(1.45, 0.04))
    s.poly("wood #4a4640" if louvres else "glass #2c3438", *ring(1, 0.055))
    s.quad("stone #b3a893", a - 0.035, low, a + 0.035, low + h * 0.9, 0.075)
    if louvres:
        for i in range(5):
            s.block("wood #5f5a52", a - w / 2, a + w / 2, low + h * (0.08 + i * 0.12), low + h * (0.12 + i * 0.12), 0.05, 0.12, "ftb")
    else:
        for i in range(1, 4):
            s.quad("stone #b3a893", a - w / 2, low + h * i * 0.18, a + w / 2, low + h * i * 0.18 + 0.03, 0.07)


def church():
    m = Model("church")
    wall, dressed = "rubble #a99f8c", "stone #bdb29c"
    w, d, e = 9.0, 17.0, 6.2  # the nave runs away from the street, the tower stands before it
    for k in (-1, 1):
        s = m.side(k * w / 2, 3, 90 * k)
        s.quad(wall, -d / 2, -DEEP, d / 2, e)
        s.block(dressed, -d / 2, d / 2, -DEEP, 0.5, 0, 0.1, "flrt")
        for i in range(5):
            a = (i - 2) * 3.4
            lancet(s, a, 2.0, 1.1, 3.0)
            if i < 4:  # buttresses
                b = a + 1.7
                s.block(wall, b - 0.3, b + 0.3, -DEEP, 3.2, 0, 1.0, "flr")
                s.block(wall, b - 0.3, b + 0.3, 3.2, 4.9, 0, 0.55, "flr")
                for z, c0, c1 in ((3.2, 1.0, 0.55), (4.9, 0.55, 0)):
                    s.poly(dressed, (b - 0.3, z, c0), (b + 0.3, z, c0), (b + 0.3, z + 0.7, c1), (b - 0.3, z + 0.7, c1))
                    s.poly(wall, (b - 0.3, z, c1), (b - 0.3, z, c0), (b - 0.3, z + 0.7, c1))
                    s.poly(wall, (b + 0.3, z, c0), (b + 0.3, z, c1), (b + 0.3, z + 0.7, c1))
    for y, angle in ((3 - d / 2, 0), (3 + d / 2, 180)):
        m.side(0, y, angle).quad(wall, -w / 2, -DEEP, w / 2, e)
    lancet(m.side(0, 3 + d / 2, 180), 0, 2.2, 2.6, 5.2)
    gable(m, 0, 3, 90, d, w, e, 5.2, over=0.35, ends=0.15, wall=wall, board=dressed, sag=0)
    t = 5.2
    y = 3 - d / 2 - t / 2 + 0.4
    for angle in (0, 90, 180, 270):
        out = (math.sin(math.radians(angle)), -math.cos(math.radians(angle)))
        s = m.side(out[0] * t / 2, y + out[1] * t / 2, angle)
        s.quad(wall, -t / 2, -DEEP, t / 2, 15.5)
        for z, c in ((0.6, 0.14), (6.4, 0.12), (10.6, 0.12), (15.3, 0.2)):
            s.block(dressed, -t / 2 - c, t / 2 + c, z - 0.12, z + 0.12, 0, c, "ftb")
        for k in (-1, 1):
            for z0, z1, c in ((-DEEP, 6.2, 0.75), (6.2, 10.4, 0.45)):
                s.block(wall, k * (t / 2 - 0.4) - 0.4, k * (t / 2 - 0.4) + 0.4, z0, z1, 0, c, "flr")
                s.poly(dressed, *[(k * (t / 2 - 0.4) + a, b, o) for a, b, o in ((-0.4, z1, c), (0.4, z1, c), (0.4, z1 + 0.5, 0), (-0.4, z1 + 0.5, 0))])
        for k in (-1, 1):
            lancet(s, k * 0.95, 11.2, 1.0, 3.4, louvres=True)
        for i in range(4):  # battlements
            a = (i / 3 - 0.5) * (t - 0.55)
            s.block(dressed, a - 0.42, a + 0.42, 15.4, 16.6, -0.35, 0.14, "flrtk")
        s.block(dressed, -t / 2, t / 2, 15.4, 15.95, -0.3, 0.12, "ftk")
        if angle != 180:  # clocks
            for r, c, p in ((0.95, 0.06, "gloss #27313d"), (0.8, 0.075, "gloss #e9e0c8")):
                s.poly(p, *[(math.cos(i * math.pi / 8) * r, 8.6 + math.sin(i * math.pi / 8) * r, c) for i in range(16)])
            s.poly("dull #22262b", (-0.04, 8.55, 0.09), (0.04, 8.55, 0.09), (0.03, 9.25, 0.09), (-0.03, 9.25, 0.09))
            s.poly("dull #22262b", (0, 8.56, 0.09), (0.45, 8.36, 0.09), (0.47, 8.43, 0.09), (0.02, 8.64, 0.09))
    for i in range(8):  # a low spire
        p = lambda r, z, k: [math.cos((k + 0.5) * math.pi / 4) * r, y + math.sin((k + 0.5) * math.pi / 4) * r, z]
        m.face("slate #6d7678", p(2.45, 15.7, i), p(2.45, 15.7, i + 1), p(0.05, 22.4, i + 1), p(0.05, 22.4, i))
    m.rod("metal #b89545", [0, y, 22.3], [0, y, 23.5], 0.04, sides=4)
    m.side(0, y - 0.05).block("metal #b89545", -0.4, 0.4, 23.1, 23.18, 0, 0.06, "flrtbk")
    f = m.side(0, y - t / 2)  # the west door
    lancet(f, 0, 0.3, 1.9, 3.4)
    f.quad("wood #4c3a2c", -0.93, 0.3, 0.93, 2.5, 0.09)
    f.block("dull #2b2a2a", -0.9, 0.9, 0.8, 0.86, 0.09, 0.1, "f")
    f.block("dull #2b2a2a", -0.9, 0.9, 1.9, 1.96, 0.09, 0.1, "f")
    f.block(dressed, -1.6, 1.6, -DEEP, 0.3, 0, 1.4)
    # The chancel at the far end
    for angle, x, y0, wide in ((90, 3.0, 13.6, 4.4), (180, 0, 15.8, 6.0), (270, -3.0, 13.6, 4.4)):
        s = m.side(x, y0, angle)
        s.quad(wall, -wide / 2, -DEEP, wide / 2, 4.6)
        lancet(s, 0, 1.8, 1.0, 2.4)
    gable(m, 0, 13.6, 90, 4.4, 6.0, 4.6, 3.4, over=0.3, ends=0.15, wall=wall, board=dressed, sag=0)
    m.done()


# ---------- in gardens and streets ----------

def shed():
    m = Model("shed")
    for angle, wide, out in ((0, 2.4, 1.8), (90, 1.8, 2.4), (180, 2.4, 1.8), (270, 1.8, 2.4)):
        m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle).quad("boards #ffffff", -wide / 2, -0.3, wide / 2, 1.95)
    f = m.side(0, -0.9)
    f.block("planks #7d6a52", -0.95, -0.1, 0.05, 1.85, 0, 0.04)
    f.block("dull #2b2a2a", -0.25, -0.18, 0.9, 1.0, 0.04, 0.08)
    window(f, 0.6, 0.7, 1.0, 1.6, False)
    gable(m, 0, 0, 0, 2.4, 1.8, 1.95, 0.6, over=0.15, ends=0.1, roof="rubber #55524c", near=False, wall="boards #ffffff", board="wood #6a5846")
    m.done()


def greenhouse():
    m = Model("greenhouse")
    w, d, e = 2.6, 1.9, 1.5
    for angle, wide, out in ((0, w, d), (90, d, w), (180, w, d), (270, d, w)):
        s = m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle)
        s.quad("brick #8f5a48", -wide / 2, -0.3, wide / 2, 0.45)
        s.quad("glass #6f8076", -wide / 2, 0.45, wide / 2, e)
        for i in range(5):
            a = (i / 4 - 0.5) * wide
            s.quad(TRIM, a - 0.025, 0.45, a + 0.025, e, 0.015)
        s.quad(TRIM, -wide / 2, e - 0.06, wide / 2, e, 0.02)
        if angle in (90, 270):
            s.poly("glass #6f8076", (-d / 2, e, 0), (d / 2, e, 0), (0, e + 0.7, 0))
        else:
            s.poly("glass #6f8076", (-w / 2, e, 0), (w / 2, e, 0), (w / 2, e + 0.7, -d / 2), (-w / 2, e + 0.7, -d / 2))
            for i in range(5):
                a = (i / 4 - 0.5) * w
                s.poly(TRIM, (a - 0.025, e + 0.01, 0), (a + 0.025, e + 0.01, 0), (a + 0.025, e + 0.72, -d / 2), (a - 0.025, e + 0.72, -d / 2))
    m.done()


def garage():
    m = Model("garage")
    w, d = 3.1, 5.6
    for angle, wide, out in ((90, d, w), (180, w, d), (270, d, w)):
        m.side(math.sin(math.radians(angle)) * out / 2, -math.cos(math.radians(angle)) * out / 2, angle).quad(WALL, -wide / 2, -DEEP, wide / 2, 2.4)
    f = m.side(0, -d / 2)
    f.wall(WALL, -w / 2, w / 2, -DEEP, 2.4, [(0, 2.4, 0, 2.05)])
    f.reveal(WALL, 0, 2.4, 0, 2.05, 0.15)
    f.quad(DOOR, -1.2, 0, 1.2, 2.05, -0.14)
    for i in range(4):
        f.block(DOOR, -1.1, 1.1, 0.08 + i * 0.5, 0.5 + i * 0.5, -0.14, -0.11, "ftb")
    gable(m, 0, 0, 90, d, w, 2.4, 1.3, over=0.2, ends=0.15, near=False)
    m.done()


def ring(m, paint, r, z, thick, sides=16, round=5):
    """A tube that lies in a circle."""
    at = lambda i, k: [math.cos(math.tau * i / sides) * (r + math.cos(math.tau * k / round) * thick), math.sin(math.tau * i / sides) * (r + math.cos(math.tau * k / round) * thick), z + math.sin(math.tau * k / round) * thick]
    for i in range(sides):
        for k in range(round):
            m.face(paint, at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1))


def disc(r, z, sides=16): return [[math.cos(math.tau * i / sides) * r, math.sin(math.tau * i / sides) * r, z] for i in range(sides)]


def trampoline():
    m = Model("trampoline")
    r, z = 1.55, 0.72
    m.face("rubber #26282a", *disc(r - 0.25, z))
    m.face("rubber #1a1b1c", *disc(r, z - 0.05)[::-1])
    a, b, c = disc(r - 0.27, z + 0.02), disc(r + 0.04, z + 0.05), disc(r + 0.06, z - 0.07)
    for i in range(16):
        k = (i + 1) % 16
        m.face("gloss #3f6f86", a[i], b[i], b[k], a[k])
        m.face("gloss #3f6f86", b[i], c[i], c[k], b[k])
    for x, y, _ in disc(r - 0.05, 0, 6):
        m.rod("dull #8f9698", [x, y, -0.05], [x, y, z], 0.03, sides=5, caps=False)
    m.done(round=True)


def pool():
    m = Model("pool")
    for z, paint in ((0.1, "gloss #c9b04a"), (0.27, "gloss #5a93a3")):
        ring(m, paint, 0.95, z, 0.11)
    m.face("glass #6f9fa6", *disc(0.93, 0.24))
    m.rod("gloss #b5573f", [0.3, 0.1, 0.28], [0.36, 0.14, 0.4], 0.09, 0.03, 8)
    m.done(round=True)


def parasol():
    """A round garden table under a parasol."""
    m = Model("parasol")
    m.rod(TRIM, [0, 0, 0.7], [0, 0, 0.74], 0.55, sides=16)
    m.rod("dull #8f9698", [0, 0, 0], [0, 0, 2.45], 0.022, sides=6, caps=False)
    m.rod("concrete #8d8a82", [0, 0, 0], [0, 0, 0.1], 0.24, 0.2, 10)
    rim = disc(1.35, 1.98, 8)
    for i in range(8):
        a, b, p = rim[i], rim[(i + 1) % 8], ("fabric #b5573f", "fabric #e4d8bf")[i % 2]
        m.face(p, a, b, [0, 0, 2.42])
        m.face(p, b, a, [0, 0, 2.4])
        m.face(p, [*a[:2], 1.84], [*b[:2], 1.84], b, a)
        m.face(p, [*b[:2], 1.84], [*a[:2], 1.84], a, b)
    for x, y in ((0.2, -0.2), (-0.25, 0.1)):
        m.rod("gloss #5a93a3", [x, y, 0.74], [x, y, 0.86], 0.035, 0.04, 8)
    m.done()


def hive():
    m = Model("hive")
    for x in (-0.18, 0.18):
        for y in (-0.18, 0.18):
            m.rod(WOOD, [x, y, -0.05], [x, y, 0.3], 0.025, sides=4, caps=False)
    for i, (paint, w) in enumerate((("planks #d9d2bf", 0.25), ("planks #a9b7b0", 0.24), ("planks #d9d2bf", 0.24))):
        for angle in (0, 90, 180, 270):
            m.side(math.sin(math.radians(angle)) * w, -math.cos(math.radians(angle)) * w, angle).quad(paint, -w, 0.28 + i * 0.24, w, 0.51 + i * 0.24)
    for angle in (0, 90, 180, 270):
        m.side(math.sin(math.radians(angle)) * 0.29, -math.cos(math.radians(angle)) * 0.29, angle).poly("metal #a9adab", (-0.29, 0.97, 0), (0.29, 0.97, 0), (0.24, 1.05, -0.05), (-0.24, 1.05, -0.05))
    m.face("metal #a9adab", [-0.24, -0.24, 1.05], [0.24, -0.24, 1.05], [0.24, 0.24, 1.05], [-0.24, 0.24, 1.05])
    m.side(0, -0.25).block(WOOD, -0.16, 0.16, 0.27, 0.31, 0, 0.08)
    m.done()


def postbox():
    m = Model("postbox")
    red = "gloss #a63226"
    m.rod("gloss #26282b", [0, 0, 0], [0, 0, 0.14], 0.25, sides=12)
    m.rod(red, [0, 0, 0.14], [0, 0, 1.36], 0.22, sides=12, caps=False)
    m.rod(red, [0, 0, 1.36], [0, 0, 1.46], 0.27, sides=12)
    m.rod(red, [0, 0, 1.46], [0, 0, 1.58], 0.24, 0.06, 12)
    s = m.side(0, -0.215)
    s.block("gloss #17181a", -0.13, 0.13, 1.17, 1.22, 0, 0.02)
    s.quad("paper #efe8d8", -0.08, 0.88, 0.08, 1.08, 0.012)
    m.done()


def shelter():
    """The bus stop: a bench under a roof, open to the street, and the pole with its sign."""
    m = Model("shelter")
    frame = "gloss #2f4a42"
    w, d = 3.6, 1.4
    for x in (-w / 2, 0, w / 2):
        for y in (-d / 2 + 0.1, d / 2):
            m.rod(frame, [x, y, 0], [x, y, 2.3], 0.045, sides=6, caps=False)
    b = m.side(0, d / 2 - 0.02)
    b.quad("glass #7e8f8c", -w / 2, 0.55, w / 2, 2.1)
    m.side(0, d / 2 + 0.02, 180).quad("glass #7e8f8c", -w / 2, 0.55, w / 2, 2.1)
    for z in (0.5, 2.08):
        m.side(0, d / 2 - 0.05).block(frame, -w / 2, w / 2, z, z + 0.07, -0.1, 0, "ftbk")
    b.quad("paper #e6dcc4", 0.6, 1.0, 1.2, 1.85, 0.02)
    b.quad("paint #b5583f", 0.66, 1.45, 1.14, 1.78, 0.025)
    for y in (-0.05, 0.14, 0.33):
        m.side(0, y).block("wood #8a6a48", -1.5, 1.5, 0.44, 0.48, -0.15, 0, "flrtbk")
    for x in (-1.2, 1.2):
        m.side(x, 0).block("dull #3b3d40", -0.03, 0.03, 0, 0.44, -0.4, 0, "flrk")
    gable(m, 0, 0.05, 0, w + 0.1, d + 0.2, 2.3, 0.42, over=0.15, ends=0.12, near=False, roof="slate #5e6a70", board=frame, wall=frame)
    m.rod("dull #55585a", [w / 2 + 0.7, -d / 2, 0], [w / 2 + 0.7, -d / 2, 2.75], 0.035, sides=6)
    for angle in (0, 180):
        s = m.side(w / 2 + 0.7, -d / 2 + (-0.05 if angle == 0 else 0.05), angle)
        s.quad("gloss #a63226", -0.26, 2.2, 0.26, 2.75)
        words(m, "BUS", s, 0, 2.58, 0.008, 0.2, "gloss #efe6d2")
        words(m, "STOP", s, 0, 2.36, 0.008, 0.16, "gloss #efe6d2")
        s.quad("paper #efe6d2", -0.17, 1.2, 0.17, 1.75, 0.0)
    m.done()


def telephone():
    m = Model("telephone")
    red = "gloss #a63226"
    w = 0.9
    for angle in (0, 90, 180, 270):
        s = m.side(math.sin(math.radians(angle)) * w / 2, -math.cos(math.radians(angle)) * w / 2, angle)
        s.wall(red, -w / 2, w / 2, 0, 2.35, [(0, 0.62, 0.3, 2.0)])
        s.quad("glass #6f8076", -0.31, 0.3, 0.31, 2.0, -0.05)
        for i in range(1, 8):
            s.quad(red, -0.31, 0.3 + i * 0.2125 - 0.012, 0.31, 0.3 + i * 0.2125 + 0.012, -0.04)
        for a in (-0.17, 0.17):
            s.quad(red, a - 0.012, 0.3, a + 0.012, 2.0, -0.04)
        s.block("gloss #efe6d2", -0.33, 0.33, 2.08, 2.24, 0, 0.02)
        s.block(red, -w / 2 - 0.03, w / 2 + 0.03, 2.3, 2.38, 0, 0.03, "ftb")
        s.poly(red, (-w / 2, 2.38, 0), (w / 2, 2.38, 0), (0.12, 2.56, -w / 2 + 0.1), (-0.12, 2.56, -w / 2 + 0.1))
    m.done()


def bridge():
    """An old stone bridge, 6.4 m wide, 15 m long along y, with one round arch."""
    m = Model("bridge")
    wall, top = "rubble #a2977f", "stone #b9ae98"
    n, long, high = 12, 15.0, 1.9
    way = lambda y: 0.05 + (high - 0.55) * max(0, 1 - (2 * y / long) ** 2) * 0.75
    arch = lambda y: -0.4 + 1.35 * math.sqrt(max(0, 1 - (y / 4.2) ** 2)) if abs(y) < 4.2 else -0.6
    for i in range(n):
        y0, y1 = (-long / 2 + long * k / n for k in (i, i + 1))
        for k in (-1, 1):
            for out, paint in ((3.2, wall), (2.85, wall)):
                p = [[k * out, y0, arch(y0) if out > 3 else way(y0)], [k * out, y1, arch(y1) if out > 3 else way(y1)], [k * out, y1, way(y1) + 0.95], [k * out, y0, way(y0) + 0.95]]
                m.face(paint, *(p if (k > 0) == (out > 3) else p[::-1]))
            c = [[k * 2.8, y0, way(y0) + 0.95], [k * 3.26, y0, way(y0) + 0.95], [k * 3.26, y1, way(y1) + 0.95], [k * 2.8, y1, way(y1) + 0.95]]
            m.face(top, *([[x, y, z + 0.1] for x, y, z in (c if k > 0 else c[::-1])]))
            m.face(top, *[p for p in ([c[1], c[2], [*c[2][:2], c[2][2] + 0.1], [*c[1][:2], c[1][2] + 0.1]] if k > 0 else [c[2], c[1], [*c[1][:2], c[1][2] + 0.1], [*c[2][:2], c[2][2] + 0.1]])])
        m.face("cobbles #7d766b", [-2.85, y0, way(y0)], [2.85, y0, way(y0)], [2.85, y1, way(y1)], [-2.85, y1, way(y1)])
        if abs((y0 + y1) / 2) < 4.2:
            m.face(wall, [-3.2, y1, arch(y1)], [3.2, y1, arch(y1)], [3.2, y0, arch(y0)], [-3.2, y0, arch(y0)])
    m.done()


def reeds():
    m = Model("reeds")
    r = random.Random(3)
    for i in range(16):
        a, d = r.random() * 6.28, r.random() ** 0.6 * 0.5
        x, y, high, turn = math.cos(a) * d, math.sin(a) * d, 0.9 + r.random() * 0.8, r.random() * 3.14
        lean = [math.cos(a) * 0.25 * r.random(), math.sin(a) * 0.25 * r.random()]
        dx, dy = math.cos(turn) * 0.035, math.sin(turn) * 0.035
        paint = r.choice(["paint #6f7a43", "paint #8a8a50", "paint #5f6d3c"])
        p = [[x - dx, y - dy, -0.1], [x + dx, y + dy, -0.1], [x + lean[0], y + lean[1], high]]
        m.face(paint, *p)
        m.face(paint, *p[::-1])
        if i % 4 == 0:
            m.rod("leather #6a4a30", [x + lean[0], y + lean[1], high - 0.05], [x + lean[0] * 1.1, y + lean[1] * 1.1, high + 0.2], 0.035, sides=4)
    m.done()


for near in (True, False):
    for build in (terrace, cottage, semi, villa, timber, boarded, detached, modern, flats):
        build(near)
cream = "gloss #ead9b0"
shop("bakery", "Crumb & Co. Bakery", cream, "gloss #7a3b2c", ("fabric #a4513b", "fabric #e4d8bf"), font="georgiab")
shop("books", "SECOND PAGE BOOKS", cream, "gloss #27474a", None, 6.8, 3, True)
shop("grocer", "Greengrocer", "gloss #3b4a2c", "gloss #d8caa6", ("fabric #4f6b4c", "fabric #e4d8bf"), 6.4, font="georgiab")
shop("post", "POST OFFICE", cream, "gloss #8d2f28", None, 5.6, 3)
inn()
church()
for build in (shed, greenhouse, garage, postbox, shelter, telephone, bridge, reeds, trampoline, pool, parasol, hive):
    build()
