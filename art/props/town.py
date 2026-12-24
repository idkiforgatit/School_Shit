# The town: houses, shops, a church, vehicles and what stands in the street. Metres, z up, fronts to -y; town.json picks
# objects out of here by name. Everything has its own uv in metres and is painted with the surfaces of the world.
# Neutral greys are for town.ts to paint: walls, roofs, and doors with what else is painted. "far_" ones are simple, for a distance.
import math
import random

import bmesh
import bpy

WALL, ROOF, DOOR, SHADE = "brick #ffffff", "slate #ffffff", "gloss #ffffff", "gloss #9c9c9c"
TRIM, STONE, IRON, GLASS, WOOD, INSIDE = "gloss #e6dfd0", "stone #c9bda6", "dull #3b3d40", "glass #1d2629", "wood #6e4a33", "wall #8d7a62"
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


def window(s, a, w, low, high, near=True, wall=WALL, kind="sash", lintel=STONE, frame=TRIM):
    """A window in the hole (a, w, low, high): deep, with a frame, bars and a sill. From afar a pane on a board. town.ts puts a picture in each pane."""
    l, r = a - w / 2, a + w / 2
    if not near:
        s.quad(frame, l, low, r, high, 0.03)
        s.quad(GLASS, l + 0.07, low + 0.07, r - 0.07, high - 0.07, 0.05)
        half = (low + high) / 2
        s.quad(frame, *(l, half - 0.04, r, half + 0.04) if kind == "sash" else (a - 0.04, low, a + 0.04, high), 0.09)
        return
    s.reveal(wall if "rubble" not in wall else STONE, a, w, low, high, 0.13)
    g = -0.12
    s.quad(GLASS, l, low, r, high, g)
    f = 0.06
    c = -0.07
    for q in [(l, low, l + f, high), (r - f, low, r, high), (l, high - f, r, high), (l, low, r, low + f)]:
        s.quad(frame, *q, c)
    middle = (low + high) / 2
    if kind == "sash":
        s.block(frame, l, r, middle - 0.035, middle + 0.035, g, c + 0.02, "ftb")
        s.quad(frame, a - 0.016, low, a + 0.016, high, c)
    else:
        n = max(2, round(w / 0.62))
        for i in range(1, n):
            s.quad(frame, l + w * i / n - 0.035, low, l + w * i / n + 0.035, high, c)
        s.quad(frame, l, high - (high - low) * 0.3, r, high - (high - low) * 0.3 + 0.03, c)
    s.block(STONE, l - 0.07, r + 0.07, low - 0.08, low, -0.1, 0.07)
    if lintel:
        s.block(lintel, l - 0.12, r + 0.12, high, high + 0.18, 0, 0.018)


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
    s.block("metal #b08a3e", a - 0.12, a + 0.12, low + 0.9, low + 0.95, c, c + 0.035, "ftb")
    s.block("metal #b08a3e", r - 0.12, r - 0.07, low + 1.0, low + 1.1, c, c + 0.07)
    if light:
        s.block(surround, l, r, low + h, low + h + 0.07, c, c + 0.05, "ft")
        s.quad(GLASS, l, low + h + 0.07, r, top, c)
    if surround:
        for x0, x1 in [(l - 0.13, l), (r, r + 0.13)]:
            s.block(surround, x0, x1, low, top, 0, 0.05)
        s.block(surround, l - 0.18, r + 0.18, top, top + 0.16, 0, 0.09)
    if step:
        s.block(STONE, a - w * 0.7, a + w * 0.7, -DEEP, low, 0, 0.36)
        s.block(STONE, a - w * 0.9, a + w * 0.9, -DEEP, low - 0.15, 0.3, 0.7)


def hood(s, a, low, w, out=0.8, posts=False, near=True, roof=ROOF):
    """A little roof over a door."""
    l, r = a - w / 2, a + w / 2
    s.poly(roof, (l, low, out), (r, low, out), (r, low + 0.5, 0), (l, low + 0.5, 0))
    s.poly(TRIM, (l, low - 0.12, out), (r, low - 0.12, out), (r, low, out), (l, low, out))
    s.poly(TRIM, (l, low - 0.12, 0), (l, low - 0.12, out), (l, low, out), (l, low + 0.5, 0))
    s.poly(TRIM, (r, low - 0.12, out), (r, low - 0.12, 0), (r, low + 0.5, 0), (r, low, out))
    s.poly(TRIM, (l, low - 0.12, 0), (r, low - 0.12, 0), (r, low - 0.12, out), (l, low - 0.12, out))
    if posts:
        for x in (l + 0.06, r - 0.06):
            s.block(TRIM, x - 0.05, x + 0.05, -DEEP, low - 0.1, out - 0.16, out - 0.06, "flrk" if near else "flr")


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
        if near:  # tiles over the ridge
            t0, t1 = eaves + rise + thick + d0, eaves + rise + thick + d1
            s.poly(roof, (a0, t0 - 0.05, 0.13), (a1, t1 - 0.05, 0.13), (a1, t1 + 0.07, 0), (a0, t0 + 0.07, 0))
            s.poly(roof, (a1, t1 - 0.05, -0.13), (a0, t0 - 0.05, -0.13), (a0, t0 + 0.07, 0), (a1, t1 + 0.07, 0))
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
    return s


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
    return s


def m_at(s, turn, out):
    a, c = [(0, out), (out, 0), (0, -out), (-out, 0)][turn // 90]
    return s.at(a, 0, c)[:2]


def chimney(m, x, y, low, high, w=0.75, d=0.55, pots=2, near=True, paint=WALL):
    for angle, wide, out in ((0, w, d), (90, d, w), (180, w, d), (270, d, w)):
        s = m.side(x + math.sin(math.radians(angle)) * out / 2, y - math.cos(math.radians(angle)) * out / 2, angle)
        s.quad(paint, -wide / 2, low, wide / 2, high)
        if near:
            s.block(paint, -wide / 2 - 0.05, wide / 2 + 0.05, high - 0.32, high - 0.14, 0, 0.05, "ftb")
    m.side(x, y - d / 2 - 0.06).block(STONE, -w / 2 - 0.06, w / 2 + 0.06, high, high + 0.08, -d - 0.12, 0, "flrtk" if near else "ft")
    for i in range(pots):
        px = x + ((i + 0.5) / pots - 0.5) * w * 0.9
        m.rod("stone #a8623f", [px, y, high + 0.05], [px, y, high + 0.45], 0.12, 0.1, 6 if near else 4, near)


def pipe(s, a, low, high):
    s.block(IRON, a - 0.04, a + 0.04, low, high, 0, 0.08, "flr")


def holes(across, floors, w, h, sill=0.95, storey=2.75, base=0.3, skip=()):
    """Windows in rows: (middle, width, low, high) for every place in `across` on every floor."""
    return [(a, w, base + f * storey + sill - 0.05 * f, base + f * storey + sill + h) for f in range(floors) for a in across if (f, a) not in skip]


def body(m, w, d, high, front, right=(), back=(), left=(), near=True, wall=WALL, kind="sash", base=STONE, x=0, y=0, lintel=STONE, plinth=0.3, doors=()):
    """Four walls with windows. `doors` are holes in the front that something else fills."""
    for angle, wide, out, gaps in ((0, w, d, front), (90, d, w, right), (180, w, d, back), (270, d, w, left)):
        s = m.side(x + math.sin(math.radians(angle)) * out / 2, y - math.cos(math.radians(angle)) * out / 2, angle)
        cut = [*gaps, *(doors if angle == 0 else [])] if near else []
        s.wall(wall, -wide / 2, wide / 2, -DEEP, high, cut)
        if near and base:
            for l, r in spans(-wide / 2, wide / 2, doors if angle == 0 else []):
                s.block(base, l - (0.04 if l == -wide / 2 else 0), r + (0.04 if r == wide / 2 else 0), -DEEP, plinth, 0, 0.04, "flrt")
        for gap in gaps:
            window(s, *gap, near and gap[3] < high, wall, kind, lintel)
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
        pipe(f, w / 2 - 0.12, 0, e)
    else:
        f.block(WALL, -1.75, 0.05, -DEEP, 2.9, 0, 0.6, "flrt")
        window(m.side(*f.at(-0.85, 0, 0.6)[:2]), 0, 1.3, 0.95, 2.6, False)
    gable(m, 0, 0, 0, w, d, e, 2.7, ends=0, near=near, peaks=(True, True), sag=0)
    chimney(m, -w / 2 + 0.35, 0.9, e + 1.2, e + 3.7, 0.6, 1.0, 1, near)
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
    front = [(-3.1, 1.3, 1.05, 2.25), (2.0, 1.3, 1.05, 2.25), (3.7, 0.7, 1.05, 2.25)]
    f = body(m, w, d, e, front, right=[(0.4, 0.9, 3.6, 4.7)], back=[(-2.6, 1.2, 1.05, 2.25), (0.4, 1.2, 1.05, 2.25)], near=near, kind="casement", lintel=WOOD, doors=[(-0.7, 0.98, 0.25, 2.25)], base=None)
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
    chimney(m, w / 2 - 0.45, 0, e + 1.8, e + 4.2, 0.7, 0.9, 1, near)
    chimney(m, -w / 2 + 0.45, 0, e + 1.8, e + 4.0, 0.7, 0.9, 1, near)
    hood(f, -0.7, 2.55, 1.7, 0.95, True, near)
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
                window(s, *hole, near, WALL if hole in low else up, "casement", None)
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
        door(f, k * 4.7, 0.3, 0.98, 2.05, near, 0.25)
        hood(f, k * 4.7, 2.75, 1.9, 0.9, False, near)
        if near:
            pipe(f, k * 6.05, 0, e)
    hipped(m, 0, 0, 0, w, d, e, 2.9, near=near)
    chimney(m, 0, 0.4, e + 2.2, e + 4.3, 1.5, 0.6, 4, near)
    m.done()


def villa(near):
    """Tall, plain and even, with a door between pillars: where the doctor lives."""
    m = Model("villa" if near else "far_villa")
    w, d, e = 10.4, 8.2, 6.3
    across = (-3.5, 0, 3.5)
    front = holes(across, 2, 1.1, 1.75, 0.9, 3.05, 0.4, [(0, 0)])
    f = body(m, w, d, e, front, right=holes((-2, 2), 2, 1.0, 1.6, 0.9, 3.05, 0.4), back=holes((-3.3, -0.4, 2.8), 2, 1.1, 1.6, 0.9, 3.05, 0.4), near=near, doors=[(0, 1.1, 0.4, 3.0)], plinth=0.4)
    door(f, 0, 0.4, 1.1, 2.15, near, 0.45)
    if near:
        for k in (-1, 1):
            m.rod(TRIM, f.at(k * 0.85, 0.4, 0.55), f.at(k * 0.85, 2.95, 0.55), 0.11, 0.09, 8, False)
            for z0 in range(12):  # long and short stones at the corners
                long = 0.42 if z0 % 2 else 0.28
                s = (k * w / 2 - (long if k > 0 else 0), k * w / 2 + (long if k < 0 else 0))
                f.block(STONE, s[0], s[1], 0.45 + z0 * 0.48, 0.88 + z0 * 0.48, 0, 0.03, "flrt")
        f.block(TRIM, -1.15, 1.15, 2.95, 3.3, 0, 0.75)
        f.block(STONE, -w / 2, w / 2, e - 0.35, e, 0, 0.12, "ftb")
        pipe(f, 1.75, 0.4, e)
    else:
        f.block(TRIM, -1.15, 1.15, 2.95, 3.3, 0, 0.75)
    hipped(m, 0, 0, 0, w, d, e, 2.4, over=0.45, near=near)
    for k in (-1, 1):
        chimney(m, k * (w / 2 - 0.5), 0.3, e + 0.2, e + 3.3, 0.6, 1.4, 1, near)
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
    f = body(m, w, d, 2.7, low, right=[(1.5, 1.1, 1.0, 2.1)], back=[(1.4, 1.4, 1.0, 2.1)], left=[(-1.8, 1.1, 1.0, 2.1), (2, 1.1, 1.0, 2.1)], near=near, kind="casement", lintel=beam, doors=[(-1.4, 1.0, 0.25, 2.3)])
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
    f.block(beam, -w / 2, w / 2, 2.42, 2.62, 0, out, "ftb")
    gable(m, 0, -out / 2, 90, d + out, w, e, 3.5, over=0.35, ends=0.4, near=near, wall=plaster, sag=0.08, board=beam)
    g = m.side(0, -d / 2 - out)
    for a, b, a1, b1 in ((-0.1, e, 0.1, e + 3.1), (-2, e + 1.1, 2, e + 1.28), (-1.75, e, -1.57, e + 1.2), (1.57, e, 1.75, e + 1.2)):
        g.quad(beam, a, b, a1, b1, 0.03)
    window(m.side(0, -d / 2 - out - 0.01), 0, 0.8, e + 0.3, e + 1.0, False, frame=beam)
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
    s = m.side(1.8, -d / 2 + 1.0)  # a dormer
    s.wall(WALL, -0.8, 0.8, 3.6, 5.2, [(0, 1.0, 4.05, 5.0)] if near else [])
    window(s, 0, 1.0, 4.05, 5.0, near, lintel=None)
    for k in (-1, 1):
        m.side(1.8 + k * 0.8, -d / 2 + 2.2, 90 * k).quad(WALL, -1.2, 3.6, 1.2, 5.2)
    gable(m, 1.8, -d / 2 + 2.2, 90, 2.4, 1.6, 5.15, 0.8, over=0.2, ends=0.2, near=near, gutter=False, sag=0, peaks=(True, False))
    chimney(m, -2.2, 0.8, e + 2.2, e + 4.4, 0.7, 0.7, 1, near, "brick #8f5a48")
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


# ---------- on wheels ----------

def wheel(m, x, y, r, wide, out, hub="dull #b9bcbd"):
    m.rod("rubber #232325", [x, y, r], [x, y + wide * out, r], r, sides=12)
    m.rod(hub, [x, y + wide * out, r], [x, y + (wide + 0.015) * out, r], r * 0.62, r * 0.5, 10)


def shell(m, rows, paint):
    """A body from slices along x. Every slice goes round from the left sill over the top to the right one: half (y, z) points, mirrored.
    paint(i, k, half) names what is between slice i and i + 1, points k and k + 1."""
    full = [[[x, -y, z] for y, z in half] + [[x, y, z] for y, z in reversed(half)] for x, half in rows]
    for i, (a, b) in enumerate(zip(full, full[1:])):
        n = len(a)
        for k in range(n - 1):
            side = min(k, n - 2 - k)
            p = paint(i, side)
            if p:
                q = [a[k], b[k], b[k + 1], a[k + 1]]
                if len({tuple(round(c, 4) for c in s) for s in q}) > 2:
                    m.face(p, *[s for j, s in enumerate(q) if s != q[j - 1]])


def car(name, body, cabin, axles, doors, r=0.31, hub="dull #b9bcbd", extra=None, near=True):
    """body: rows of x, sill, deck and half the width, tail to nose along +x. cabin: x at the foot and at the roof, both ends, and the height of the roof."""
    m = Model(name if near else "far_" + name)
    if not near:
        body = body[::3] + body[-1:]
    skin = [(x, [(w * 0.9, sill), (w * 0.985, sill + 0.05), (w, sill + (deck - sill) * 0.45), (w * 0.985, deck - 0.09), (w * 0.93, deck - 0.015), (w * 0.8, deck + 0.015), (w * 0.4, deck + 0.04)]) for x, sill, deck, w in body]
    shell(m, skin, lambda i, side: DOOR)
    for (x, half), front in ((skin[0], False), (skin[-1], True)):
        ring = [[x, -y, z] for y, z in half] + [[x, y, z] for y, z in reversed(half)]
        m.face(DOOR, *(ring[::-1] if front else ring))
    w = max(row[3] for row in body)
    deck_at = lambda x: next(a[2] + (b[2] - a[2]) * (x - a[0]) / (b[0] - a[0]) for a, b in zip(body, body[1:]) if a[0] <= x <= b[0]) + 0.0
    x0, x1, x2, x3, top = cabin  # foot of the back window, roof, foot of the windscreen
    z0, z3 = deck_at(x0) - 0.02, deck_at(x3) - 0.02
    low, high = w * 0.9, w * 0.74
    foot = [[x0, -low, z0], [x3, -low, z3], [x3, low, z3], [x0, low, z0]]
    eave = [[x1, -high, top - 0.07], [x2, -high, top - 0.07], [x2, high, top - 0.07], [x1, high, top - 0.07]]
    roof = [[x1 + 0.12, -high * 0.84, top], [x2 - 0.14, -high * 0.84, top], [x2 - 0.14, high * 0.84, top], [x1 + 0.12, high * 0.84, top]]
    panes = {0: doors, 1: [(0.06, 0.94)], 2: [(1 - b, 1 - a) for a, b in reversed(doors)], 3: [(0.08, 0.92)]}
    mix = lambda a, b, k: [p + (q - p) * k for p, q in zip(a, b)]
    for i in range(4):
        k = (i + 1) % 4
        m.face(DOOR, foot[i], foot[k], eave[k], eave[i])
        m.face(DOOR, eave[i], eave[k], roof[k], roof[i])
        n = unit(cross(sub(foot[k], foot[i]), sub(eave[i], foot[i])))
        at = lambda u, v, out=0.006: [p + q * out for p, q in zip(mix(mix(foot[i], foot[k], u), mix(eave[i], eave[k], u), v), n)]
        for u0, u1 in panes[i]:  # black rubber, and the glass in it
            if near:
                m.face("rubber #1c1c1e", at(u0 - 0.012, 0.09), at(u1 + 0.012, 0.09), at(u1 + 0.012, 0.95), at(u0 - 0.012, 0.95))
            m.face(GLASS, at(u0, 0.13, 0.012), at(u1, 0.13, 0.012), at(u1, 0.91, 0.012), at(u0, 0.91, 0.012))
    m.face(DOOR, *roof)
    back, front = body[0][0], body[-1][0]
    m.face("rubber #161617", [back + 0.1, w * 0.88, 0.21], [front - 0.1, w * 0.88, 0.21], [front - 0.1, -w * 0.88, 0.21], [back + 0.1, -w * 0.88, 0.21])
    m.face("rubber #050505", [back + 0.6, -w * 0.75, 0.05], [front - 0.6, -w * 0.75, 0.05], [front - 0.6, w * 0.75, 0.05], [back + 0.6, w * 0.75, 0.05])  # its own shade
    for x in axles:
        for k in (-1, 1):
            s = m.side(x, k * (w + 0.003), 0 if k < 0 else 180)
            arch = lambda q, c: [(math.cos(math.pi * i / 10) * q, 0.24 + math.sin(math.pi * i / 10) * (q + 0.07), c) for i in range(11)]
            if not near:
                s.poly("rubber #232325", *[(math.cos(math.pi * i / 4) * r, r + math.sin(math.pi * i / 4) * r, 0.02) for i in range(8)])
                continue
            s.poly(DOOR, *arch(r + 0.1, 0.004))
            s.poly("rubber #141415", *arch(r + 0.055, 0.012))
            wheel(m, x, k * (w - 0.16), r, 0.19, k, hub)
    if not near:
        m.done(round=True)
        return
    for k in (-1, 1):
        s = m.side(0, k * (w + 0.001), 0 if k < 0 else 180)
        for a in (x0 + 0.45, (x0 + x3) / 2 - 0.05, x3 - 0.12):  # gaps round the doors
            s.quad("rubber #242426", k * -a - 0.006, 0.34, k * -a + 0.006, deck_at(a) - 0.1, 0.002)
        for a in ((x0 + x3) / 2 - 0.2, x0 + 0.65):
            s.block("dull #a9acad", k * -a - 0.08, k * -a + 0.08, deck_at(a) - 0.2, deck_at(a) - 0.17, 0, 0.02, "flrtb")
        s.quad("rubber #2a2a2c", -front * 0.62, 0.23, -back * 0.55, 0.29, 0.004) if k > 0 else s.quad("rubber #2a2a2c", back * 0.55, 0.23, front * 0.62, 0.29, 0.004)
        m.side(x3 - 0.28, k * (w + 0.05), 90).block(DOOR, -0.045, 0.045, z3 + 0.03, z3 + 0.13, -0.07, 0.07, "flrtbk")
    for x, angle, sill, deck, half in ((front, 90, *body[-1][1:]), (back, 270, *body[0][1:])):
        s = m.side(x, 0, angle)
        mid = sill + (deck - sill) * 0.62
        s.block("rubber #2c2d2f", -half * 1.04, half * 1.04, sill - 0.02, sill + 0.13, -0.16, 0.055)
        for k in (-1, 1):
            a = k * half * 0.76
            s.block("dull #c4c6c6" if angle == 90 else "gloss #7d241d", a - half * 0.2, a + half * 0.2, mid - 0.07, mid + 0.08, -0.04, 0.022)
            s.quad("gloss #f1ecdd" if angle == 90 else "gloss #a8402f", a - half * 0.17, mid - 0.05, a + half * 0.17, mid + 0.06, 0.026)
        if angle == 90:
            s.quad("rubber #1d1d1f", -half * 0.5, mid - 0.05, half * 0.5, mid + 0.06, 0.012)
            for i in range(3):
                s.quad("dull #a9acad", -half * 0.5, mid - 0.035 + i * 0.035, half * 0.5, mid - 0.027 + i * 0.035, 0.016)
        s.quad("gloss #efe8d4" if angle == 90 else "gloss #d9b63e", -0.24, sill + 0.01, 0.24, sill + 0.11, 0.06)
    if extra:
        extra(m, w)
    m.done(round=True)


def cars(near):
    car("hatch", [(-1.86, 0.34, 0.78, 0.72), (-1.8, 0.27, 0.88, 0.79), (-1.55, 0.22, 0.93, 0.83), (-0.6, 0.2, 0.93, 0.84), (0.75, 0.2, 0.91, 0.84), (1.3, 0.22, 0.85, 0.83), (1.68, 0.25, 0.77, 0.79), (1.84, 0.3, 0.68, 0.72), (1.9, 0.36, 0.6, 0.62)],
        (-1.72, -1.2, 0.2, 0.95, 1.43), (-1.2, 1.2), [(0.16, 0.5), (0.54, 0.83)], near=near)
    car("estate", [(-2.24, 0.34, 0.82, 0.74), (-2.18, 0.27, 0.9, 0.81), (-1.9, 0.22, 0.93, 0.84), (-0.6, 0.2, 0.93, 0.85), (0.9, 0.2, 0.92, 0.85), (1.6, 0.22, 0.87, 0.84), (2.0, 0.26, 0.79, 0.8), (2.16, 0.31, 0.7, 0.73), (2.22, 0.36, 0.62, 0.64)],
        (-2.12, -1.86, 0.35, 1.08, 1.45), (-1.35, 1.38), [(0.07, 0.34), (0.38, 0.62), (0.655, 0.86)], near=near)
    # An old round one with a boot at both ends
    car("beetle", [(-1.95, 0.4, 0.6, 0.5), (-1.88, 0.32, 0.72, 0.62), (-1.6, 0.26, 0.88, 0.73), (-1.1, 0.24, 0.96, 0.77), (0.0, 0.24, 0.95, 0.78), (0.8, 0.24, 0.92, 0.77), (1.3, 0.27, 0.84, 0.72), (1.65, 0.32, 0.72, 0.62), (1.78, 0.38, 0.6, 0.5)],
        (-1.35, -0.72, 0.18, 0.68, 1.46), (-1.18, 1.16), [(0.2, 0.52), (0.56, 0.86)], 0.32, "dull #d8d2c2", near=near)

    if not near:
        return

    def cargo(m, w):
        for angle, y in ((0, -w), (180, w)):
            s = m.side(-0.98, y, angle)
            words(m, "Crumb & Co.", s, 0, 1.2, 0.012, 0.42, "gloss #7a3b2c", "georgiab")
            s.quad("gloss #7a3b2c", -1.3, 0.72, 1.3, 0.76, 0.01)
    van = [(-2.45, 0.38, 1.95, 0.86), (-2.4, 0.3, 2.02, 0.9), (0.55, 0.26, 2.04, 0.92), (0.72, 0.26, 1.98, 0.92), (0.76, 0.26, 1.08, 0.92), (1.6, 0.26, 1.04, 0.91), (2.1, 0.29, 0.93, 0.87), (2.32, 0.34, 0.8, 0.79), (2.38, 0.4, 0.7, 0.7)]
    car("van", van, (0.77, 0.77, 1.08, 1.64, 1.99), (-1.6, 1.5), [(0.12, 0.72)], 0.33, "dull #d8d2c2", cargo)


def bus():
    """The school bus: nose to -x, like the one before it."""
    m = Model("bus")
    yellow, black = "gloss #d69a22", "gloss #242426"
    w, low, waist, top = 1.15, 0.55, 1.62, 2.72
    half = [(w, low), (w, waist), (w * 0.985, 2.38), (w * 0.9, 2.62), (w * 0.62, top), (0.02, top + 0.05)]
    shell(m, [(x, half) for x in (-2.7, 4.4)], lambda i, side: None if side == 1 else "gloss #ece5d3" if side > 2 else yellow)
    for x, angle in ((-2.7, 270), (4.4, 90)):
        s = m.side(x, 0, angle)
        s.poly(yellow, *[(y, z, 0) for y, z in half], *[(-y, z, 0) for y, z in reversed(half)])
    n = 8
    for angle, y in ((0, -w), (180, w)):
        s = m.side(0.85, y, angle)
        wide = 7.1 / n
        gaps = [((i - (n - 1) / 2) * wide, wide - 0.1, 1.72, 2.3) for i in range(n)]
        s.wall(yellow, -3.55, 3.55, waist, 2.38, gaps)
        for a, gw, b0, b1 in gaps:
            s.quad(GLASS, a - gw / 2, b0, a + gw / 2, b1, -0.05)
            s.reveal(black, a, gw, b0, b1, 0.05)
            s.quad(black, a - gw / 2, 2.0, a + gw / 2, 2.03, -0.03)
        for z in (0.78, 1.18, 1.5):
            s.block(black, -3.55, 3.55, z, z + 0.05, 0, 0.025, "ftb")
        words(m, "SCHOOL BUS", s, 0.6 if angle == 0 else -0.6, 1.36, 0.012, 0.24, black, "bahnschrift")
    # The bonnet
    nose = [(0.98, low), (1.0, 1.05), (0.88, 1.32), (0.4, 1.42)]
    tip = [(0.86, low), (0.88, 0.98), (0.76, 1.2), (0.34, 1.28)]
    shell(m, [(-4.25, tip), (-4.1, nose), (-2.7, [(1.02, low), (1.05, 1.2), (0.94, 1.48), (0.4, 1.6)])], lambda i, side: yellow)
    s = m.side(-4.25, 0, 270)
    s.poly(yellow, *[(y, z, 0) for y, z in tip], *[(-y, z, 0) for y, z in reversed(tip)])
    s.block(black, -0.42, 0.42, 0.72, 1.12, 0, 0.02)
    for i in range(5):
        s.block("dull #8c8f90", -0.38, 0.38, 0.76 + i * 0.07, 0.785 + i * 0.07, 0.02, 0.035, "ftb")
    for k in (-1, 1):
        s.block("gloss #efe8d4", k * 0.63 - 0.11, k * 0.63 + 0.11, 0.86, 1.06, 0, 0.03)
        for x, r in ((-3.45, 0.47), (2.4, 0.47)):
            a = m.side(x, k * (1.03 if x < 0 else w + 0.002), 0 if k < 0 else 180)
            a.poly("rubber #161617", *[(math.cos(math.pi * i / 8) * 0.6, 0.5 + math.sin(math.pi * i / 8) * 0.5, 0.006) for i in range(9)])
            wheel(m, x, k * (0.86 if x < 0 else 0.98), r, 0.2, k, "dull #c9b27a")
        m.rod(black, [-3.0, k * 1.02, 1.4], [-3.35, k * 1.42, 1.75], 0.02, sides=4, caps=False)
        m.side(-3.33, k * 1.42, 90).block(black, -0.1, 0.1, 1.6, 1.98, -0.04, 0.02, "flrtbk")
        for x, angle in ((-2.7, 270), (4.4, 90)):
            m.side(x, k * 0.72, angle).block("gloss #a8402f", -0.09, 0.09, 2.48, 2.62, 0, 0.04)
    for x, angle, y0, y1 in ((-2.7, 270, 1.66, 2.36), (4.4, 90, 1.72, 2.3)):  # screens
        s = m.side(x, 0, angle)
        for a0, a1 in ((-0.98, -0.03), (0.03, 0.98)):
            s.quad(GLASS, a0, y0, a1, y1, 0.012)
    back = m.side(4.4, 0, 90)
    back.block(black, -1.1, 1.1, 0.5, 0.7, -0.1, 0.12)
    back.quad(black, -0.42, 0.8, -0.39, 1.65, 0.01)
    back.quad(black, 0.39, 0.8, 0.42, 1.65, 0.01)
    for k in (-1, 1):
        back.block("gloss #8f2a22", k * 0.85 - 0.12, k * 0.85 + 0.12, 1.0, 1.24, 0, 0.03)
    m.side(-4.25, 0, 270).block(black, -1.0, 1.0, 0.45, 0.66, -0.1, 0.12)
    d = m.side(-2.1, w, 180)  # the door is on the pavement's side
    d.quad(black, -0.42, 0.6, 0.42, 2.4, 0.03)
    for a in (-0.2, 0.2):
        d.quad(GLASS, a - 0.17, 0.75, a + 0.17, 2.3, 0.036)
    for z, p in ((0.5, "rubber #161617"), (0.05, "rubber #050505")):
        m.face(p, *([[-4.1, 1.05, z], [4.3, 1.05, z], [4.3, -1.05, z], [-4.1, -1.05, z]] if z > 0.1 else [[-4, -0.85, z], [4.2, -0.85, z], [4.2, 0.85, z], [-4, 0.85, z]]))
    m.done(round=True)


for near in (True, False):
    for build in (terrace, cottage, semi, villa, timber, boarded):
        build(near)
    cars(near)
cream = "gloss #ead9b0"
shop("bakery", "Crumb & Co. Bakery", cream, "gloss #7a3b2c", ("fabric #a4513b", "fabric #e4d8bf"), font="georgiab")
shop("books", "SECOND PAGE BOOKS", cream, "gloss #27474a", None, 6.8, 3, True)
shop("grocer", "Greengrocer", "gloss #3b4a2c", "gloss #d8caa6", ("fabric #4f6b4c", "fabric #e4d8bf"), 6.4, font="georgiab")
shop("post", "POST OFFICE", cream, "gloss #8d2f28", None, 5.6, 3)
inn()
church()
for build in (shed, greenhouse, garage, postbox, shelter, telephone, bridge, reeds, bus, trampoline, pool, parasol, hive):
    build()
