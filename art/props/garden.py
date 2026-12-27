# What the CC0 collections don't have for the school garden: bicycles, shed, swings, hoop, the take-off place of the paper
# planes and so on. Metres, z up, fronts to -y. yard.json picks props out of here by name ("parts": ["^bicycle$"]).
# Materials are named like the paints of the world (see KINDS in surface.ts); what is drawn here gets a picture instead.
import math
import os
import random

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from sheet import CELLS  # what is printed in the school: sheet.jpg

shapes = {}  # by prop and material: corners, normals, faces, uv
prop, pieces = "", 0
pi, tau = math.pi, math.tau
at = lambda x=0, y=0, z=0, turn=(0, 0, 0): Matrix.Translation((x, y, z)) @ Euler(turn).to_matrix().to_4x4()


def put(paint, corners, normals, faces, where, uv):
    """`uv` is in metres, v along the grain; no two pieces get the same bit of wood. For a picture it is from 0 to 1."""
    global pieces
    pieces += 1
    if "#" in paint:
        paint += " uv"
        uv = [(u + pieces * 0.618 % 1, v + pieces * 0.381 % 1) for u, v in uv]
    v, n, f, t = shapes.setdefault(prop, {}).setdefault(paint, ([], [], [], []))
    base, turn = len(v), where.to_3x3().inverted().transposed()
    v += [where @ Vector(c) for c in corners]
    n += [(turn @ Vector(c)).normalized() for c in normals]
    f += [[base + i for i in face] for face in faces]
    t += uv


SIGNS = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]


def box(paint, size, where=Matrix(), cut=0):
    """A box, with cut edges for what you see close up. Its corners face the way of their side, so the edges look round."""
    if not isinstance(where, Matrix):
        where = at(*where)
    half = [s / 2 for s in size]
    corners = [[s * (half[i] - (0 if i == side else cut)) for i, s in enumerate(c)] for c in SIGNS for side in range(3)]
    normals = [[s if i == side else 0 for i, s in enumerate(c)] for c in SIGNS for side in range(3)]
    spot = lambda c, side: SIGNS.index(tuple(c)) * 3 + side
    faces = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        ring = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        corner = lambda s, p, q: [{a: s, b: p, c: q}[i] for i in range(3)]
        faces += [[spot(corner(s, p, q), a) for p, q in ring] for s in (-1, 1)]
        if cut:
            faces += [[spot(corner(-1, p, q), b), spot(corner(1, p, q), b), spot(corner(1, p, q), c), spot(corner(-1, p, q), c)] for p, q in ring]
    if cut:
        faces += [[spot(c, i) for i in range(3)] for c in SIGNS]
    out = []
    for f in faces:
        p, q, r = (Vector(corners[i]) for i in f[:3])
        out.append(f if (q - p).cross(r - p).dot(p + q + r) > 0 else f[::-1])
    uv = []
    for i, c in enumerate(corners):
        u, v = sorted([k for k in range(3) if k != i % 3], key=lambda k: size[k])
        uv.append((c[u], c[v]))
    put(paint, corners, normals, out, where, uv)


def tube(paint, points, radius, sides=8, squash=(1, 1), caps=True, closed=False, where=Matrix()):
    """A pipe along points. `radius` may be a list, `squash` makes it flat."""
    points = [Vector(p) for p in points]
    n = len(points)
    radii = radius if isinstance(radius, list) else [radius] * n
    ways = [((points[(i + 1) % n] if closed or i < n - 1 else points[i]) - (points[i - 1] if closed or i else points[i])).normalized() for i in range(n)]
    side = ways[0].cross(Vector((0, 0, 1)) if abs(ways[0].z) < 0.9 else Vector((1, 0, 0))).normalized()
    corners, normals, faces, uv, long = [], [], [], [], 0
    for i in range(n):
        long += (points[i] - points[i - 1]).length if i else 0
        side = (side - ways[i] * side.dot(ways[i])).normalized()
        up = side.cross(ways[i])
        for k in range(sides):
            a = tau * k / sides
            out = side * math.cos(a) * squash[0] + up * math.sin(a) * squash[1]
            corners.append(points[i] + out * radii[i])
            uv.append((a * max(radii), long))
            normals.append((side * math.cos(a) / squash[0] + up * math.sin(a) / squash[1]).normalized())
    for i in range(n if closed else n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            c, d = ((i + 1) % n) * sides + k, ((i + 1) % n) * sides + (k + 1) % sides
            faces.append([a, c, d, b])
    if caps and not closed:
        for i, way in ((0, -1), (n - 1, 1)):
            ring = list(range(i * sides, (i + 1) * sides))
            base = len(corners)
            corners += [corners[k] for k in ring]
            normals += [ways[i] * way] * sides
            uv += [uv[k] for k in ring]
            faces.append([base + k for k in (range(sides) if way < 0 else reversed(range(sides)))])
    put(paint, corners, normals, faces, where, uv)


def ring(paint, radius, thick, where=Matrix(), around=24, sides=6, squash=(1, 1), part=(0, 1)):
    """A hoop in the plane of x and z, or `part` of one."""
    whole = part == (0, 1)
    count = around if whole else around + 1
    a = [tau * (part[0] + (part[1] - part[0]) * i / around) for i in range(count)]
    tube(paint, [(math.cos(k) * radius, 0, math.sin(k) * radius) for k in a], thick, sides, squash, closed=whole, where=where)


def lathe(paint, profile, where=Matrix(), sides=16):
    """Turns a profile of (radius, height) round z. Corners of more than 40 degrees stay sharp."""
    if not isinstance(where, Matrix):
        where = at(*where)
    slope = []
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        slope.append(Vector((z1 - z0, r0 - r1)).normalized())
    corners, normals, faces, uv = [], [], [], []
    for i, n in enumerate(slope):
        for j, other in ((i, i - 1), (i + 1, i + 1)):
            m = n
            if 0 <= other < len(slope) and n.dot(slope[other]) > 0.76:
                m = (n + slope[other]).normalized()
            for k in range(sides):
                a = tau * k / sides
                corners.append((math.cos(a) * profile[j][0], math.sin(a) * profile[j][0], profile[j][1]))
                normals.append((math.cos(a) * m.x, math.sin(a) * m.x, m.y))
                uv.append((a * max(r for r, _ in profile), profile[j][1]) if abs(n.x) > 0.5 else corners[-1][:2])
        base = i * sides * 2
        for k in range(sides):
            q = (k + 1) % sides
            faces.append([base + k, base + q, base + sides + q, base + sides + k])
    put(paint, corners, normals, faces, where, uv)


def slab(paint, outline, low, high, where=Matrix()):
    """A flat piece with any convex outline, counted anticlockwise."""
    n = len(outline)
    corners = [(x, y, z) for z in (high, low) for x, y in outline]
    normals = [(0, 0, 1)] * n + [(0, 0, -1)] * n
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    turned = np.ptp([x for x, _ in outline]) > np.ptp([y for _, y in outline])
    uv = [(y, x) if turned else (x, y) for x, y, _ in corners]
    for i in range(n):
        (ax, ay), (bx, by) = outline[i], outline[(i + 1) % n]
        out = Vector((by - ay, ax - bx, 0)).normalized()
        base = len(corners)
        corners += [(ax, ay, low), (bx, by, low), (bx, by, high), (ax, ay, high)]
        normals += [out] * 4
        faces.append([base, base + 1, base + 2, base + 3])
        long = math.hypot(bx - ax, by - ay)
        uv += [(low, 0), (low, long), (high, long), (high, 0)]
    put(paint, corners, normals, faces, where, uv)


def cloth(paint, corners, faces, where=Matrix(), both=True):
    """Loose triangles that you see from both sides."""
    for f in faces:
        p = [Vector(corners[i]) for i in f]
        n = (p[1] - p[0]).cross(p[2] - p[0]).normalized()
        put(paint, p, [n] * len(p), [list(range(len(p)))], where, [(q[0], q[1] + q[2]) for q in p])
        if both:
            put(paint, p, [-n] * len(p), [list(range(len(p)))[::-1]], where, [(q[0], q[1] + q[2]) for q in p])


def mound(paint, wide, deep, z, high, seed, across=8, along=5):
    """Loose earth in a frame."""
    r = random.Random(seed)
    spots = [Vector(((i / across - 0.5) * wide, (k / along - 0.5) * deep, z + high * (math.sin(pi * i / across) * math.sin(pi * k / along)) ** 0.5 * r.uniform(0.6, 1.1))) for k in range(along + 1) for i in range(across + 1)]
    faces = [[k * (across + 1) + i, k * (across + 1) + i + 1, (k + 1) * (across + 1) + i + 1, (k + 1) * (across + 1) + i] for k in range(along) for i in range(across)]
    normals = [Vector() for _ in spots]
    for f in faces:
        n = (spots[f[1]] - spots[f[0]]).cross(spots[f[3]] - spots[f[0]])
        for i in f:
            normals[i] += n
    put(paint, spots, normals, faces, Matrix(), [q[:2] for q in spots])


# ---------- drawing by hand ----------

arc = lambda x, y, r, a, b, n=14, tall=1: [(x + r * math.cos(math.radians(a + (b - a) * i / n)), y + tall * r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]
# Letters as strokes of a brush, 0.9 high; how wide they are comes last
LETTERS = {
    "P": ([[(0, 0), (0.01, 0.9)], [(0, 0.88)] + arc(0.2, 0.67, 0.22, 80, -85) + [(0.01, 0.44)]], 0.46), "a": ([arc(0.22, 0.23, 0.22, 40, 390), [(0.45, 0.47), (0.44, 0.06), (0.5, 0)]], 0.52),
    "p": ([[(0, 0.47), (0.01, -0.36)], arc(0.23, 0.23, 0.22, 170, -170)], 0.5), "e": ([[(0.03, 0.24), (0.43, 0.27)] + arc(0.23, 0.23, 0.22, 15, 315)], 0.48),
    "r": ([[(0, 0.47), (0.01, 0)], [(0.01, 0.27)] + arc(0.18, 0.28, 0.17, 160, 45)], 0.33), "l": ([[(0, 0.92), (0.01, 0.1), (0.09, 0)]], 0.16),
    "n": ([[(0, 0.47), (0.01, 0)], [(0.01, 0.24)] + arc(0.2, 0.26, 0.19, 170, 0) + [(0.4, 0)]], 0.48), "s": ([arc(0.17, 0.35, 0.13, 40, 250, 9) + arc(0.18, 0.12, 0.14, 80, -150, 9)], 0.38),
    "b": ([[(0, 0.92), (0.01, 0)], arc(0.23, 0.23, 0.22, 170, -170)], 0.5), "c": ([arc(0.22, 0.23, 0.22, 45, 315)], 0.44), "x": ([[(0, 0.46), (0.36, 0)], [(0.36, 0.46), (0, 0)]], 0.44),
    "+": ([[(0, 0.3), (0.36, 0.3)], [(0.18, 0.48), (0.18, 0.12)]], 0.5), "=": ([[(0, 0.4), (0.36, 0.4)], [(0, 0.2), (0.36, 0.2)]], 0.5), " ": ([], 0.3),
    "1": ([[(0.02, 0.7), (0.2, 0.9), (0.2, 0)]], 0.34), "2": ([arc(0.25, 0.64, 0.24, 165, -35) + [(0.02, 0.02), (0.5, 0.03)]], 0.6), "3": ([arc(0.22, 0.67, 0.21, 150, -80) + arc(0.22, 0.24, 0.25, 80, -150)], 0.56),
    "4": ([[(0.4, 0), (0.38, 0.9), (0.02, 0.3), (0.55, 0.3)]], 0.62), "5": ([[(0.46, 0.9), (0.08, 0.88), (0.06, 0.52)] + arc(0.22, 0.29, 0.27, 115, -145)], 0.56), "6": ([[(0.4, 0.9), (0.12, 0.55)] + arc(0.25, 0.25, 0.24, 160, 510)], 0.56),
    "7": ([[(0, 0.88), (0.5, 0.9), (0.16, 0)]], 0.54), "8": ([arc(0.25, 0.68, 0.19, -90, 270), arc(0.25, 0.24, 0.24, 90, 450)], 0.56), "9": ([arc(0.25, 0.66, 0.23, 0, 360) + [(0.36, 0)]], 0.56),
}


printed = None


class Sheet:
    """A picture to draw on, in metres from its lower left corner."""

    def __init__(self, wide, high, dots, ground=None, seed=1):
        self.size, self.dots, self.r = (wide, high), dots, np.random.default_rng(seed)
        w, h = int(wide * dots), int(high * dots)
        self.y, self.x = (np.mgrid[:h, :w] + 0.5) / dots
        self.a = np.zeros((h, w, 4), np.float32)
        if ground:
            self.a[:] = (*self.rgb(ground), 1)
        coarse = lambda n: np.kron(self.r.random((h // n + 1, w // n + 1)), np.ones((n, n)))[:h, :w]
        self.grain = 0.5 * self.r.random((h, w)) + 0.3 * coarse(2) + 0.2 * coarse(5)

    rgb = staticmethod(lambda c: [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])

    def line(self, points, color, thick, dry=0.0):
        """`dry` 0 is wet paint, 1 is chalk that only stays on the grain."""
        near = np.full(self.x.shape, 9.0)
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            wx, wy = bx - ax, by - ay
            t = np.clip(((self.x - ax) * wx + (self.y - ay) * wy) / max(wx * wx + wy * wy, 1e-9), 0, 1)
            near = np.minimum(near, np.hypot(self.x - ax - wx * t, self.y - ay - wy * t))
        self.lay(np.clip((thick / 2 - near) * self.dots + 0.5, 0, 1), color, dry)

    def lay(self, k, color, dry=0.0):
        k = k * np.clip((self.grain - dry * 0.52) * 9 + 0.5, 0, 1) if dry else k
        k = k[..., None]
        self.a[..., :3] = np.where(self.a[..., 3:] > 0, self.a[..., :3] * (1 - k) + np.array(self.rgb(color)) * k, self.rgb(color))
        self.a[..., 3] = np.maximum(self.a[..., 3], k[..., 0])

    def area(self, x, y, w, h, color, dry=0.0):
        self.lay(((self.x > x) & (self.x < x + w) & (self.y > y) & (self.y < y + h)).astype(float), color, dry)

    def write(self, text, x, y, high, color, thick, dry=0.0, lean=0.0):
        r = random.Random(text)
        for c in text:
            strokes, wide = LETTERS[c]
            up, turn = r.uniform(-0.03, 0.03) * high, r.uniform(-0.05, 0.05) + lean
            for s in strokes:
                self.line([(x + (px * math.cos(turn) + py * math.sin(turn)) * high, y + up + (py * math.cos(turn) - px * math.sin(turn)) * high) for px, py in s], color, thick, dry)
            x += (wide + 0.1) * high

    def pin(self, name, x, y, high, turn=0.0, torn=False):
        """Something printed, by its middle, with a drawing pin and its shadow. `torn`: most of it is gone."""
        global printed
        if printed is None:
            image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sheet.jpg"))
            printed = np.empty(image.size[0] * image.size[1] * 4, np.float32)
            image.pixels.foreach_get(printed)
            printed = printed.reshape(image.size[1], image.size[0], 4)[::-1, :, :3]
        left, top, w, h = CELLS[name]
        wide = high * w / h
        for dx, dy in ((0.006, -0.008), (0, 0)):
            px, py = self.x - x - dx, self.y - y - dy
            u, v = (px * math.cos(turn) + py * math.sin(turn)) / wide + 0.5, 0.5 - (py * math.cos(turn) - px * math.sin(turn)) / high
            on = (u > 0) & (u < 1) & (v > 0) & (v < (0.3 + 0.16 * np.sin(u * 5) + 0.05 * np.sin(u * 31) if torn else 1))
            if dy:
                self.lay(on * 0.55, "#4a3826")
            else:
                self.a[on, :3] = printed[(top + v[on] * (h - 1)).astype(int), (left + u[on] * (w - 1)).astype(int)]
        self.line([(x + math.sin(turn) * -high * 0.45, y + math.cos(turn) * high * 0.45)] * 2, random.Random(name).choice(["#a83c2e", "#e3c04a", "#3f6f8c"]), 0.018)

    def done(self, name):
        """A material that shows it. What nothing was drawn on is cut out."""
        h, w = self.a.shape[:2]
        image = bpy.data.images.new(name, w, h, alpha=True)
        image.pixels.foreach_set(self.a.astype(np.float32).ravel())
        image.pack()
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        tex, end = nodes.new("ShaderNodeTexImage"), next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        tex.image = image
        links.new(tex.outputs[0], end.inputs["Base Color"])
        end.inputs["Roughness"].default_value = 0.85
        if self.a[..., 3].min() < 0.5:
            links.new(tex.outputs[1], end.inputs["Alpha"])
        return name


def show(sheet, wide, high, where):
    """The picture, facing up before it is turned."""
    put(sheet, [(-wide / 2, -high / 2, 0), (wide / 2, -high / 2, 0), (wide / 2, high / 2, 0), (-wide / 2, high / 2, 0)], [(0, 0, 1)] * 4, [[0, 1, 2, 3]], where, [(0, 0), (1, 0), (1, 1), (0, 1)])


UPRIGHT = (pi / 2, 0, 0)  # turns what lies on the floor so that it faces -y
IRON, STEEL, RUBBER, WOOD, GREY = "dull #35332f", "metal #a9adab", "rubber #2b2927", "wood #8a6848", "wood #85776a"
CREAM, TEAL, CORAL, MUSTARD = "#e6dcc6", "#41696a", "#b5573f", "#c08a35"


# ---------- bicycles ----------

def bicycle(paint, low=False, basket=False):
    """Its front to +x."""
    r, back, front, crank = 0.335, Vector((-0.52, 0, 0.335)), Vector((0.54, 0, 0.335)), Vector((-0.07, 0, 0.29))
    for hub in (back, front):
        w = Matrix.Translation(hub)
        ring(RUBBER, r - 0.02, 0.02, w, 22, 5)
        ring(STEEL, r - 0.043, 0.011, w, 22, 3)
        tube(STEEL, [(0, -0.05, 0), (0, 0.05, 0)], 0.018, 7, where=w)
        for i in range(14):
            a = i * tau / 14
            tube(STEEL, [(0, 0.022 * (-1) ** i, 0), (math.cos(a) * (r - 0.045), 0, math.sin(a) * (r - 0.045))], 0.0022, 3, caps=False, where=w)
        ring(paint, r + 0.022, 0.026, w, 12, 5, (1, 0.35), (0.06, 0.5) if hub is back else (0.04, 0.4))
    seat, head, neck = Vector((-0.235, 0, 0.77)), Vector((0.33, 0, 0.86)), Vector((0.365, 0, 0.72))
    tube(paint, [crank, seat], 0.017)
    tube(paint, [crank, neck], 0.02)
    tube(paint, [crank + Vector((-0.05, 0, 0.17)), neck + Vector((-0.012, 0, 0.05))] if low else [seat + Vector((0.01, 0, -0.03)), head - Vector((-0.006, 0, 0.03))], 0.016)
    tube(paint, [neck + (neck - head) * 0.1, head + (head - neck) * 0.12], 0.022)
    for s in (-0.055, 0.055):
        side = Vector((0, s, 0))
        tube(paint, [crank + side * 0.6, back + side], 0.01, 6)
        tube(paint, [seat + side * 0.4, back + side], 0.009, 6)
        tube(paint, [neck + side * 0.7, neck + side + Vector((0.03, 0, -0.09)), front + side + Vector((-0.035, 0, 0.1)), front + side], 0.011, 6)
        # Crank and pedal, one up and one down
        pedal = crank + Vector((0.12 * (1 if s > 0 else -1), s * 1.5, 0.1 * (1 if s > 0 else -1)))
        tube(STEEL, [crank + side, crank + side * 1.4, pedal], 0.009, 5)
        box(RUBBER, (0.09, 0.07, 0.02), pedal + side * 0.7)
    lathe(STEEL, [(0, 0), (0.09, 0), (0.09, 0.006), (0, 0.006)], Matrix.Translation(crank + Vector((0, -0.05, 0))) @ at(turn=UPRIGHT), 16)
    slab(paint, [(-0.5, -0.05), (-0.05, -0.1), (0.1, -0.05), (0.12, 0.05), (0, 0.12), (-0.5, 0.05)], 0, 0.012, Matrix.Translation(crank + Vector((0, -0.058, 0.01))) @ at(turn=UPRIGHT))
    tube(STEEL, [seat, seat + Vector((-0.045, 0, 0.13))], 0.013, 6)
    top = seat + Vector((-0.05, 0, 0.155))
    tube("leather #6b4630" if basket else "leather #2c2826", [top + Vector((0.17, 0, 0.005)), top + Vector((0.08, 0, 0.005)), top + Vector((-0.02, 0, 0)), top + Vector((-0.09, 0, 0.012)), top + Vector((-0.125, 0, 0.018))], [0.016, 0.026, 0.06, 0.08, 0.06], 8, (1, 0.36))
    # The bar, bent back to the hands
    stem = head + Vector((-0.02, 0, 0.12))
    tube(STEEL, [head, stem], 0.012, 6)
    for s in (-1, 1):
        tube(STEEL, [stem, stem + Vector((0.05, s * 0.1, 0.03)), stem + Vector((0.02, s * 0.22, 0.06)), stem + Vector((-0.12, s * 0.27, 0.05))], 0.011, 6)
        tube("rubber #4a3428" if basket else RUBBER, [stem + Vector((-0.06, s * 0.255, 0.053)), stem + Vector((-0.18, s * 0.285, 0.045))], 0.016, 6)
    lathe(STEEL, [(0, 0), (0.03, 0.01), (0.042, 0.06), (0.036, 0.062), (0, 0.055)], Matrix.Translation(head + Vector((0.05, 0, 0.02))) @ at(turn=(0, pi / 2, 0)), 10)
    if basket:
        wicker, middle = "knit #a3814f", front + Vector((0.02, 0, 0.62))
        for x, y, w, d in ((0, 0.14, 0.27, 0.012), (0, -0.14, 0.27, 0.012), (0.13, 0, 0.012, 0.28), (-0.13, 0, 0.012, 0.28)):
            box(wicker, (w, d, 0.2), at(middle.x + x, y, middle.z, (y * 0.9, x * 0.9, 0)))
        box(wicker, (0.24, 0.26, 0.012), middle - Vector((0, 0, 0.095)))
        tube(wicker, [middle + Vector((x, y, 0.1)) for x, y in ((0.145, 0.15), (-0.145, 0.15), (-0.145, -0.15), (0.145, -0.15))], 0.011, 5, closed=True)
    else:  # a carrier over the back wheel
        for y in (-0.05, 0, 0.05):
            tube(STEEL, [(-0.74, y, 0.72), (-0.3, y, 0.72)], 0.006, 4)
        for y in (-0.055, 0.055):
            tube(STEEL, [(-0.52, y, 0.335), (-0.66, y, 0.72)], 0.006, 4)


prop = "bicycle"
bicycle("gloss " + TEAL, low=True, basket=True)
prop = "bicycle-red"
bicycle("gloss #8e3b30")

prop = "bike-stand"
for x in (-0.9, 0, 0.9):
    tube("dull #7e8584", [(x, -0.34, 0), (x, -0.34, 0.62), (x, -0.29, 0.73), (x, -0.2, 0.77), (x, 0.2, 0.77), (x, 0.29, 0.73), (x, 0.34, 0.62), (x, 0.34, 0)], 0.024, 8)
    for y in (-0.34, 0.34):
        lathe("dull #7e8584", [(0.06, 0), (0.06, 0.008), (0.03, 0.016)], (x, y, 0), 10)

# ---------- the kitchen garden ----------

prop = "wheelbarrow"  # its wheel to +x
GREEN = "chipped #51664f"
low = [(-0.3, -0.2, 0.33), (0.2, -0.17, 0.33), (0.2, 0.17, 0.33), (-0.3, 0.2, 0.33)]
high = [(-0.42, -0.31, 0.55), (0.46, -0.27, 0.6), (0.46, 0.27, 0.6), (-0.42, 0.31, 0.55)]
cloth(GREEN, low + high, [[3, 2, 1, 0]] + [[i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4] for i in range(4)])
tube(GREEN, high, 0.012, 6, closed=True)
mound("soil #4a382a", 0.72, 0.46, 0.5, 0.1, 3, 6, 4)
ring(RUBBER, 0.16, 0.035, at(0.52, 0, 0.195), 18, 7)
lathe("dull #7d6a4a", [(0, -0.02), (0.13, -0.02), (0.13, 0.02), (0, 0.02)], at(0.52, 0, 0.195, UPRIGHT), 14)
for s in (-1, 1):
    tube(STEEL, [(0.52, s * 0.06, 0.195), (0.3, s * 0.13, 0.31), (-0.3, s * 0.21, 0.31), (-0.6, s * 0.26, 0.42), (-0.86, s * 0.27, 0.48)], 0.016, 7)
    tube(RUBBER, [(-0.76, s * 0.267, 0.457), (-0.88, s * 0.27, 0.485)], 0.021, 7)
    tube(STEEL, [(-0.12, s * 0.2, 0.3), (-0.2, s * 0.24, 0.02), (-0.34, s * 0.24, 0.02), (-0.34, s * 0.2, 0.3)], 0.013, 6)

prop = "watering-can"  # its spout to +x
ZINC = "metal #8d9694"
lathe(ZINC, [(0, 0.004), (0.105, 0.004), (0.11, 0), (0.114, 0.012), (0.106, 0.02), (0.1, 0.23), (0.106, 0.237), (0.1, 0.244), (0.07, 0.262), (0, 0.262)], sides=18)
tube(ZINC, [(0.09, 0, 0.05), (0.2, 0, 0.14), (0.3, 0, 0.28)], [0.026, 0.018, 0.012], 8)
lathe(ZINC, [(0.012, -0.03), (0.042, 0.02), (0.04, 0.03), (0, 0.034)], at(0.31, 0, 0.295, (0, 0.62, 0)), 12)
tube(ZINC, [(-0.1, 0, 0.05), (-0.19, 0, 0.1), (-0.2, 0, 0.24), (-0.1, 0, 0.36), (0.02, 0, 0.36), (0.07, 0, 0.255)], 0.009, 6)

prop = "raised-bed"
for z in (0.09, 0.265):
    for s in (-1, 1):
        box(GREY, (2.42, 0.04, 0.165), (0.01 * s, s * 0.53, z))
        box("wood #90806c", (0.04, 1.02, 0.165), (s * 1.17, 0, z))
for x in (-1.12, 0, 1.12):
    for y in (-0.475, 0.475):
        box(GREY, (0.07, 0.07, 0.4), (x, y, 0.2))
mound("soil #4a382a", 2.3, 1.02, 0.27, 0.07, 1, 12, 6)

prop = "shed"  # its door to -y, a window to +x
W, D, EAVE, RIDGE = 2.1, 1.7, 1.86, 2.42
r = random.Random(5)
tone = lambda: "wood " + r.choice(["#75695b", "#7b6e5e", "#6e6153"])
rows = 13
for i in range(rows):  # boards that lap over each other
    z = 0.09 + (i + 0.5) * (EAVE - 0.06) / rows
    for s in (-1, 1):
        box(tone(), (0.018, D, 0.158), at(s * (W / 2 + 0.004), 0, z, (0, s * 0.09, 0)))
        if s > 0:
            box(tone(), (W, 0.018, 0.158), at(0, D / 2 + 0.004, z, (-0.09, 0, 0)))
        else:
            for x in (-1, 1):
                box(tone(), (W / 2 - 0.43, 0.018, 0.158), at(x * (W / 4 + 0.215), -D / 2 - 0.004, z, (0.09, 0, 0)))
for s in (-1, 1):
    slab("wood #75695b", [(-W / 2, 0), (W / 2, 0), (0, RIDGE - EAVE)], -0.02, 0.012, at(0, s * D / 2, EAVE, UPRIGHT))
    for y in (-1, 1):
        box("wood #5f564b", (0.07, 0.07, EAVE), (s * W / 2, y * D / 2, EAVE / 2))
    tilt = math.atan2(RIDGE - EAVE, W / 2)
    long = math.hypot(RIDGE - EAVE, W / 2) + 0.17
    box("asphalt #57544f", (long, D + 0.34, 0.03), at(s * (long / 2 - 0.02) * math.cos(tilt), 0, RIDGE + 0.05 - (long / 2 - 0.02) * math.sin(tilt), (0, s * tilt, 0)), 0.006)
    for y in (-1, 1):
        box("wood #5f564b", (long, 0.025, 0.11), at(s * (long / 2 - 0.01) * math.cos(tilt), y * (D / 2 + 0.15), RIDGE + 0.01 - (long / 2 - 0.01) * math.sin(tilt), (0, s * tilt, 0)))
for i in range(6):  # the door, a bit open
    box("chipped #4c6257", (0.128, 0.022, 1.74), (-0.3265 + i * 0.1306, -D / 2 - 0.02, 0.94))
for z in (0.35, 1.5):
    box("chipped #4c6257", (0.74, 0.02, 0.1), (0, -D / 2 - 0.04, z))
    box(IRON, (0.34, 0.006, 0.035), (-0.22, -D / 2 - 0.053, z))
box("chipped #4c6257", (1.27, 0.02, 0.09), at(0, -D / 2 - 0.04, 0.925, (0, -1.08, 0)))
for s in (-1, 1):
    box("wood #5f564b", (0.06, 0.05, 1.84), (s * 0.43, -D / 2 - 0.015, 0.92))
box("wood #5f564b", (0.98, 0.05, 0.07), (0, -D / 2 - 0.015, 1.85))
box(STEEL, (0.02, 0.02, 0.12), (0.33, -D / 2 - 0.055, 0.98))
box("glass #46565a", (0.02, 0.66, 0.5), (W / 2 + 0.015, 0, 1.32))
for y in (-0.35, 0, 0.35):
    box("gloss " + CREAM, (0.045, 0.05 if y else 0.025, 0.58), (W / 2 + 0.022, y, 1.32))
for z in (1.05, 1.32, 1.59):
    box("gloss " + CREAM, (0.045, 0.72, 0.05 if z != 1.32 else 0.025), (W / 2 + 0.022, 0, z))
box("gloss " + CREAM, (0.1, 0.8, 0.03), (W / 2 + 0.05, 0, 1.02))

prop = "tools"  # leaning on a wall behind them, at y 0
for x, lean, kind in ((-0.28, 0.03, "spade"), (0, -0.02, "fork"), (0.3, 0.05, "rake")):
    w = at(x, -0.3, 0, (-0.2, lean, 0))
    tube("wood #a07c52", [(0, 0, 0.3 if kind != "rake" else 0.03), (0, 0, 1.12 if kind != "rake" else 1.55)], 0.016, 7, where=w)
    if kind == "rake":
        box(IRON, (0.36, 0.025, 0.02), w @ at(0, 0, 0.05))
        for i in range(9):
            box(IRON, (0.008, 0.07, 0.008), w @ at(-0.17 + i * 0.0425, -0.04, 0.045))
        continue
    box("wood #a07c52", (0.13, 0.03, 0.03), w @ at(0, 0, 1.13), 0.008)
    if kind == "spade":
        slab("metal #77797a", [(-0.09, 0), (-0.05, -0.03), (0.05, -0.03), (0.09, 0), (0.095, 0.28), (-0.095, 0.28)], 0, 0.006, w @ at(0, 0, 0.03, UPRIGHT))
        tube(IRON, [(0, 0, 0.28), (0, 0, 0.46)], 0.02, 7, where=w)
    else:
        for i in range(4):
            tube("metal #77797a", [(-0.09 + i * 0.06, 0, 0.29), (-0.085 + i * 0.057, 0, 0)], [0.007, 0.004], 4, where=w)
        box("metal #77797a", (0.2, 0.012, 0.03), w @ at(0, 0, 0.29))

prop = "cold-frame"  # its low side to -y
slope = math.atan2(0.18, 0.72)
box(GREY, (1.24, 0.03, 0.24), (0, -0.36, 0.12))
box(GREY, (1.24, 0.03, 0.42), (0, 0.36, 0.21))
for s in (-1, 1):
    slab(GREY, [(-0.36, 0), (0.36, 0), (0.36, 0.42), (-0.36, 0.24)], -0.015, 0.015, at(s * 0.6, 0, 0, (pi / 2, 0, pi / 2)))
mound("soil #4a382a", 1.16, 0.68, 0.1, 0.04, 2, 5, 3)
for x, up in ((-0.31, 0), (0.31, 0.35)):  # two lids, one propped open
    w = at(x, 0.37, 0.435) @ at(turn=(slope - up, 0, 0))
    for y in (-0.02, -0.4, -0.76):
        box("gloss " + CREAM, (0.6, 0.045, 0.03), w @ at(0, y, 0))
    for q in (-0.28, 0, 0.28):
        box("gloss " + CREAM, (0.045 if q else 0.02, 0.74, 0.03), w @ at(q, -0.39, 0))
    box("glass #6d8078", (0.56, 0.74, 0.006), w @ at(0, -0.39, 0))

prop = "compost"
for z in (0.08, 0.26, 0.44, 0.62):
    for s in (-1, 1):
        box(GREY, (1.0, 0.022, 0.12), (0, s * 0.46, z))
        box("wood #90806c", (0.022, 0.94, 0.12), (s * 0.48, 0, z))
for x in (-0.45, 0.45):
    for y in (-0.43, 0.43):
        box(GREY, (0.06, 0.06, 0.74), (x, y, 0.37))
mound("soil #54432c", 0.92, 0.88, 0.45, 0.2, 9, 6, 6)

# ---------- places to sit ----------

prop = "tree-bench"  # eight sides round a trunk, its seat 0.43 high
r = random.Random(8)
eight = lambda radius, i: (math.cos((i + 0.5) * tau / 8) * radius, math.sin((i + 0.5) * tau / 8) * radius)
for i in range(8):
    for inner in (0.93, 1.09, 1.25):  # to the corners, mitred
        a, b, gap = eight(inner, i), eight(inner, i + 1), 0.006
        c, d = eight(inner + 0.146, i + 1), eight(inner + 0.146, i)
        along = (Vector(b) - Vector(a)).normalized() * gap
        slab("wood " + r.choice(["#8d745a", "#84705a", "#937a5c"]), [Vector(p) + along * s for p, s in ((d, 1), (c, -1), (b, -1), (a, 1))], 0.395, 0.43)
    turn = (i + 0.5) * tau / 8
    way = at(turn=(0, 0, turn))
    box(GREY, (0.44, 0.06, 0.07), way @ at(1.13, 0, 0.36))
    box(GREY, (0.07, 0.07, 0.36), way @ at(1.29, 0, 0.18))
    box(GREY, (0.06, 0.07, 0.84), way @ at(0.9, 0, 0.42, (0, -0.09, 0)))
    flat = at(turn=(0, 0, i * tau / 8 + tau / 8))
    for z, out in ((0.6, 0.855), (0.76, 0.84)):  # the back
        box("wood #8d745a", (0.026, 2 * out * math.tan(tau / 16) + 0.03, 0.115), flat @ at(out, 0, z, (0, -0.09, 0)))

prop = "log-bench"
half = [(0.17 * math.cos(a), 0.17 * math.sin(a)) for a in np.linspace(pi, tau, 8)]
n = len(half)
corners = [(x, y, z) for x in (-0.85, 0.85) for y, z in half]
normals = [(0, y, z) for _ in (0, 1) for y, z in half]
put("bark #7a6552", corners, normals, [[i, i + n, i + n + 1, i + 1][::-1] for i in range(n - 1)], at(0, 0, 0.41), [(math.atan2(z, y) * 0.17, x) for x, y, z in corners])
box("wood #a58a66", (1.7, 0.335, 0.02), (0, 0, 0.408), 0.008)
for s in (-1, 1):
    slab("wood #b0946c", half, 0, 0.004, at(s * 0.85, 0, 0.41, (pi / 2, 0, s * pi / 2)))
    lathe("bark #7a6552", [(0.17, 0), (0.155, 0.1), (0.15, 0.27)], (s * 0.55, 0.0, 0), 12)

# ---------- playing ----------

prop = "swing-frame"  # its beam 2.5 high along x
PAINT = "chipped " + TEAL
tube(PAINT, [(-1.92, 0, 2.5), (1.92, 0, 2.5)], 0.045, 12)
for s in (-1, 1):
    for q in (-1, 1):
        tube(PAINT, [(s * 1.75, 0, 2.5), (s * 1.75, q * 0.93, 0)], 0.036, 10)
        lathe("concrete #a49f94", [(0.15, -0.02), (0.13, 0.03), (0, 0.035)], (s * 1.75, q * 0.93, 0), 10)
    tube(PAINT, [(s * 1.75, -0.5, 1.15), (s * 1.75, 0.5, 1.15)], 0.024, 8)
    ring("dull #5e6462", 0.05, 0.012, at(s * 1.75, 0, 2.5, (0, 0, pi / 2)), 12, 5)
for x in (-0.8, 0.8):  # over SWINGS, 1.6 apart
    for q in (-0.24, 0.24):
        ring("dull #5e6462", 0.05, 0.01, at(x + q, 0, 2.5, (0, 0, pi / 2)), 10, 5)

prop = "swing"
LONG, LINKS = 2.1, 26
for s in (-1, 1):
    for i in range(LINKS):
        z, h, w = -0.05 - (i + 0.5) * (LONG - 0.1) / LINKS, 0.044, 0.013
        loop = [(-w, 0, h * 0.9), (w, 0, h * 0.9), (w, 0, -h * 0.9), (-w, 0, -h * 0.9)]
        tube("metal #868b89", loop, 0.0045, 3, closed=True, where=at(s * 0.24, 0, z, (0, 0, pi / 2 if i % 2 else 0)))
    box("dull #5e6462", (0.03, 0.2, 0.012), (s * 0.24, 0, -LONG - 0.026))
box("wood #9a7650", (0.58, 0.24, 0.036), (0, 0, -LONG), 0.012)
box("dull #5e6462", (0.5, 0.012, 0.012), (0, 0, 0), 0)  # keeps the origin at the beam

prop = "hoop"  # the pole at y 0.45, the board at -0.4, the ring at -0.7 and 2.7 high
POLE = "dull #4a5350"
lathe("concrete #a49f94", [(0.3, -0.02), (0.28, 0.05), (0, 0.055)], (0, 0.45, 0), 14)
lathe(POLE, [(0.16, 0.05), (0.16, 0.065), (0.07, 0.07), (0.066, 3.2), (0.05, 3.24), (0, 3.245)], (0, 0.45, 0), 14)
for z in (2.72, 3.3):
    for x in (-0.28, 0.28):
        tube(POLE, [(x * 0.2, 0.42, z - 0.12), (x, -0.36, z)], 0.02, 7)
box("chipped #ded6c4", (1.7, 0.045, 1.1), (0, -0.4, 3.05), 0.01)
for z in (2.49, 3.61):
    box(POLE, (1.76, 0.06, 0.035), (0, -0.4, z))
for s in (-1, 1):
    box(POLE, (0.035, 0.06, 1.14), (s * 0.865, -0.4, 3.05))
    box("chipped " + CORAL, (0.045, 0.006, 0.42), (s * 0.29, -0.425, 3))
for z in (2.79, 3.21):
    box("chipped " + CORAL, (0.62, 0.006, 0.045), (0, -0.425, z))
RED = "chipped #b4502f"
ring(RED, 0.24, 0.011, at(0, -0.7, 2.7, (pi / 2, 0, 0)), 28, 7)
box(RED, (0.16, 0.05, 0.12), (0, -0.44, 2.68), 0.01)
for s in (-1, 1):
    tube(RED, [(s * 0.06, -0.45, 2.64), (s * 0.13, -0.51, 2.69)], 0.008, 5)
rows = [(2.69, 0.236), (2.6, 0.205), (2.51, 0.17), (2.42, 0.145), (2.34, 0.13)]
r = random.Random(2)
for i in range(4):  # a net of diamonds
    for k in range(12):
        for s in (-1, 1):
            spots = [(math.cos(a) * rows[j][1], -0.7 + math.sin(a) * rows[j][1], rows[j][0]) for j, a in ((i, (k + i / 2) * tau / 12), (i + 1, (k + i / 2 + s / 2) * tau / 12))]
            if i < 3 or r.random() < 0.8:  # it is old
                tube("fabric #ddd4c1", spots, 0.0048, 3, caps=False)

chalk = Sheet(1.75, 5.15, 125, seed=4)
WHITE, PINK, YELLOW, BLUE = "#ece7dc", "#d99aa0", "#dcc27a", "#9db9cf"
box_ = 0.6
r = random.Random(12)
for n, (x, row, color) in enumerate([(0, 0, WHITE), (0, 1, PINK), (0, 2, WHITE), (-1, 3, YELLOW), (1, 3, WHITE), (0, 4, BLUE), (-1, 5, WHITE), (1, 5, PINK)]):
    x0, y0 = 0.875 + x * box_ / 2 - box_ / 2, 0.08 + row * box_
    c = [(x0 + r.gauss(0, 0.012), y0 + r.gauss(0, 0.012)), (x0 + box_ + r.gauss(0, 0.012), y0 + r.gauss(0, 0.012)), (x0 + box_ + r.gauss(0, 0.012), y0 + box_ + r.gauss(0, 0.012)), (x0 + r.gauss(0, 0.012), y0 + box_ + r.gauss(0, 0.012))]
    for _ in (0, 1):
        chalk.line([(px + r.gauss(0, 0.008), py + r.gauss(0, 0.008)) for px, py in c + c[:1]], color, 0.026, 0.75)
    if n in (1, 5):
        for k in range(9):  # scribbled in
            chalk.line([(x0 + 0.04, y0 + 0.05 + k * 0.06), (x0 + 0.55, y0 + 0.09 + k * 0.055)], color, 0.02, 1)
    chalk.write(str(n + 1), x0 + 0.2, y0 + 0.13, 0.38, WHITE if n % 3 else YELLOW, 0.036, 0.7)
chalk.line([(0.27, 3.7)] + arc(0.875, 3.72, 0.62, 180, 0, 16) + [(0.27, 3.7)], WHITE, 0.028, 0.72)
chalk.write("9", 0.76, 3.82, 0.36, BLUE, 0.036, 0.7)
chalk.line(arc(0.875, 4.75, 0.13, 0, 360, 14), YELLOW, 0.024, 0.75)  # a sun over it
for k in range(8):
    a = k * tau / 8
    chalk.line([(0.875 + math.cos(a) * 0.18, 4.75 + math.sin(a) * 0.18), (0.875 + math.cos(a) * 0.28, 4.75 + math.sin(a) * 0.28)], YELLOW, 0.022, 0.8)
prop = "hopscotch"
show(chalk.done("hopscotch"), 1.75, 5.15, Matrix())

sums = Sheet(2.2, 1.3, 125, seed=6)
sums.line([(0.15, 0.15), (0.95, 0.15), (0.15, 0.95), (0.15, 0.15)], WHITE, 0.028, 0.75)
sums.line([(0.15, 0.27), (0.27, 0.27), (0.27, 0.15)], WHITE, 0.018, 0.75)
sums.write("a", 0.02, 0.45, 0.17, PINK, 0.022, 0.7)
sums.write("b", 0.48, -0.0, 0.14, YELLOW, 0.022, 0.7)
sums.write("c", 0.62, 0.6, 0.17, BLUE, 0.022, 0.7)
x = 0.72
for c, color in (("a", PINK), ("+", WHITE), ("b", YELLOW), ("=", WHITE), ("c", BLUE)):
    sums.write(c, x, 0.88, 0.32, color, 0.028, 0.72)
    if c in "abc":
        sums.write("2", x + 0.17, 1.07, 0.15, color, 0.02, 0.7)
    x += 0.29
prop = "chalk-sum"
show(sums.done("chalk-sum"), 2.2, 1.3, Matrix())

# ---------- the take-off place ----------

prop = "platform"  # you stand on it, so it is only 28 mm high; the ramp is at its -y
r = random.Random(3)
for i in range(6):
    y = -0.3875 + i * 0.155
    box("wood " + r.choice(["#8f7a60", "#86725b", "#97805f"]), (1.9 + r.uniform(-0.03, 0.03), 0.146, 0.05), (r.uniform(-0.01, 0.01), y, 0.003 + r.uniform(-0.001, 0)), 0.005)
for s in (-1, 1):  # where to put your feet, and which way to throw
    foot = [(s * 0.12 + 0.042 * math.cos(a) * (1.1 if math.sin(a) < 0 else 0.85), 0.22 - 0.125 * math.sin(a)) for a in np.linspace(0, tau, 11)[:-1]]
    slab("chipped " + MUSTARD, foot[::-1], 0.0275, 0.0285)
slab("chipped " + CREAM, [(-0.045, 0), (-0.045, -0.2), (0.045, -0.2), (0.045, 0)], 0.0275, 0.0285)
slab("chipped " + CREAM, [(-0.16, -0.2), (0, -0.42), (0.16, -0.2)], 0.0275, 0.0285)

SKY, INK = "#4c8fd0", "#33485c"
STICKS = ["#b39668", "#a98b5f", "#9d8259", "#bda274", "#94805f", "#a59676"]  # new wood and old, whatever there was


def bolt(where):
    """The head of a coach bolt, facing up before it is turned."""
    lathe("dull #77736b", [(0.02, 0), (0.018, 0.007), (0, 0.012)], where, 6)


def flat(paint, outline, where):
    """Paint on wood: it only has an upper side."""
    put(paint, [(x, y, 0) for x, y in outline], [(0, 0, 1)] * len(outline), [list(range(len(outline)))], where, list(outline))


prop = "pallet"  # its long side along x
r = random.Random(5)
old = lambda: "wood " + r.choice(["#a08a68", "#94805f", "#a89472", "#8b7858", "#9c8b72"])
for y, wide in ((-0.345, 0.11), (-0.18, 0.098), (0, 0.13), (0.175, 0.098), (0.345, 0.11)):
    box(old(), (1.2, wide, 0.022), at(0, y + r.uniform(-0.008, 0.008), 0.133, (0, 0, r.uniform(-0.012, 0.012))))
for x in (-0.53, 0, 0.53):
    box(old(), (0.1, 0.8, 0.02), (x, 0, 0.01))
    for y in (-0.33, 0, 0.33):  # blocks: there are twenty pallets, so only the four sides one can see
        q = at(x + r.uniform(-0.006, 0.006), y, 0.071)
        for turn, wide, far in ((0, 0.1, 0.065), (pi / 2, 0.13, 0.05), (pi, 0.1, 0.065), (-pi / 2, 0.13, 0.05)):
            flat(old(), [(-wide / 2, -0.051), (wide / 2, -0.051), (wide / 2, 0.051), (-wide / 2, 0.051)], q @ at(turn=(0, 0, turn)) @ at(0, -far, 0, UPRIGHT))

# A ramp of scrap wood. It rises to +y; what lies on it is laid out flat, x across and y up the slope from its lower end
prop = "launch-ramp"
WIDE, DEEP, LOW, HIGH = 3.6, 3.5, 0.09, 1.33
lean, SLOPE = math.atan2(HIGH - LOW, DEEP), math.hypot(HIGH - LOW, DEEP)
up = at(0, -DEEP / 2, LOW, (lean, 0, 0))
floor = lambda y: LOW + (y + DEEP / 2) * (HIGH - LOW) / DEEP  # how high the top of its boards is
r = random.Random(8)
beams = [-1.72, -0.6, 0.6, 1.72]
for x in beams:
    box("wood " + r.choice(STICKS), (0.05, SLOPE - 0.3, 0.14), up @ at(x, SLOPE / 2 + 0.14, -0.1))
box("wood #94805f", (3.56, 0.07, 0.05), up @ at(0, 0.06, -0.055))
rows = 25
step = SLOPE / rows
GOLD, BLUE = "chipped #dca032", "chipped " + SKY
for i in range(rows):
    y = (i + 0.5) * step
    cuts = [-WIDE / 2 + r.uniform(-0.025, 0.02), WIDE / 2 + r.uniform(-0.02, 0.025)]
    if i % 3:
        cuts.insert(1, beams[1 + i % 2])  # two shorter boards that meet on a beam
    lift = r.uniform(-0.0025, 0.0025)
    for a, b in zip(cuts, cuts[1:]):
        box("wood " + r.choice(STICKS), (b - a - 0.004, step - r.uniform(0.006, 0.013), 0.03), up @ at((a + b) / 2, y, -0.015 + lift, (0, r.uniform(-0.002, 0.002), 0)))
    half = step / 2 - 0.009
    for s, paint in ((-1, GOLD), (1, BLUE)):  # a lane for each of you
        a, b = sorted((s * (0.89 + r.uniform(-0.008, 0.008)), s * (1.51 + r.uniform(-0.008, 0.008))))
        flat(paint, [(a, y - half), (b, y - half), (b, y + half), (a, y + half)], up @ at(0, 0, 0.004))
    for x in {beams[0], beams[3], *cuts[1:-1]}:  # nails
        for k in (0.03 if i % 2 else -0.03,):
            flat("dull #4b4238", [(x - 0.007, y + k - 0.007), (x + 0.007, y + k - 0.007), (x + 0.007, y + k + 0.007), (x - 0.007, y + k + 0.007)], up @ at(0, 0, 0.0045))
for k in range(4):  # arrows up the middle
    y = 0.62 + k * 0.78
    for s in (-1, 1):
        arrow = [(0, y + 0.24), (0, y + 0.42), (s * 0.36, y + 0.12), (s * 0.36, y - 0.06)]
        flat("chipped " + CREAM, arrow if s < 0 else arrow[::-1], up @ at(0, 0, 0.0055))
for s in (-1, 1):  # a kerb in two colours, so that nobody rolls off
    for i in range(6):
        box("chipped " + ("#c4553a" if (i + (s > 0)) % 2 else "#efe6d2"), (0.055, SLOPE / 6 - 0.006, 0.09), up @ at(s * 1.79, (i + 0.5) * SLOPE / 6, 0.045))
for n, x in (("1", -1.2), ("2", 1.2)):
    curve = bpy.data.curves.new("number", "FONT")
    curve.body, curve.align_x, curve.size, curve.resolution_u = n, "CENTER", 0.72, 3
    curve.font = bpy.data.fonts.load("C:/Windows/Fonts/ROCKB.TTF", check_existing=True)
    words = bpy.data.objects.new("number", curve)
    mesh = words.to_mesh()
    for p in mesh.polygons:
        flat("chipped #f3ead6", [mesh.vertices[i].co[:2] for i in p.vertices], up @ at(x, 0.1, 0.0065))
    words.to_mesh_clear()
# What holds it up: the pallets are props of their own, under a beam on each stack; here are its legs and braces
for y in (1.2, 0.02):
    box("wood " + r.choice(STICKS), (3.6, 0.1, 0.09), (0, y, floor(y) - 0.22))
for s in (-1, 1):
    for y in (1.66, 0.12):
        high = floor(y) - 0.02
        box("wood #8b7a62", (0.09, 0.09, high), (s * 1.79, y, high / 2), 0.008)
        bolt(at(s * 1.835, y, high - 0.1, (0, s * pi / 2, 0)))
    a, b = Vector((s * 1.85, -0.9, 0.1)), Vector((s * 1.85, 1.62, 0.98))
    box("wood " + r.choice(STICKS), (0.03, (b - a).length, 0.09), at(*((a + b) / 2), (math.atan2(b.z - a.z, b.y - a.y), 0, 0)))
    bolt(at(s * 1.866, 1.6, 0.965, (0, s * pi / 2, 0)))
    bolt(at(s * 1.866, 0.12, 0.455, (0, s * pi / 2, 0)))
    box("wood " + r.choice(STICKS), (3.62, 0.03, 0.09), at(0, 1.72 + s * 0.016, 0.62, (0, s * 0.24, 0)))  # a cross at the back
box("chipped #efe6d2", (WIDE + 0.06, 0.03, 0.2), at(0, DEEP / 2 + 0.02, HIGH - 0.115), 0.006)
for i in range(8):  # stripes along its upper edge
    x = -1.62 + i * 0.46
    q = at(0, DEEP / 2 + 0.0355, HIGH - 0.115, (pi / 2, 0, pi))
    flat("chipped #c4553a", [(x - 0.17, -0.09), (x + 0.02, -0.09), (x + 0.19, 0.09), (x, 0.09)], q)
# Stands for the two big planes: a groove for the keel, and a fork under the nose
for s in (-1, 1):
    for k in (-1, 1):
        box("wood #a98b5f", (0.035, 1.0, 0.07), up @ at(s * 1.2 + k * 0.05, 1.6, 0.036))
        box("wood #94805f", (0.04, 0.05, 0.44), up @ at(s * 1.2 + k * 0.075, 2.62, 0.21, (0, k * 0.16, 0)))
    box("wood #94805f", (0.26, 0.05, 0.05), up @ at(s * 1.2, 2.62, 0.03))

prop = "paint-pots"  # and a brush, left there by whoever painted it
for x, y, paint in ((-0.1, 0, "gloss #dca032"), (0.12, 0.05, "gloss " + SKY)):
    lathe("metal #9ea09c", [(0.068, 0), (0.066, 0.13), (0.071, 0.136), (0.06, 0.14), (0.058, 0.118)], (x, y, 0), 10)
    lathe(paint, [(0.06, 0.12), (0, 0.12)], (x, y, 0), 10)
    flat(paint, [(-0.03, 0.03), (0.0, 0.035), (0.02, 0.1), (-0.02, 0.13)], at(x, y - 0.0672, 0, UPRIGHT))
q = at(-0.1, 0, 0.142, (0, 0.08, 0.5))
box("wood #b5542f", (0.16, 0.022, 0.012), q @ at(0.06, 0, 0.004))
box("metal #b9b4a6", (0.035, 0.045, 0.014), q @ at(-0.035, 0, 0.004))
box("fabric #dca032", (0.05, 0.042, 0.012), q @ at(-0.075, 0, 0.003))

prop = "launch-gate"  # over the lower end of the ramp: a board that can be read from both sides
r = random.Random(12)
for s in (-1, 1):
    box("wood #7d6b54", (0.11, 0.11, 3.26), at(s * 1.95, 0, 1.6, (0, s * -0.006, 0)), 0.012)
    box("wood #8f7a5c", (0.07, 0.06, 0.62), at(s * 1.74, 0, 2.93, (0, s * 0.8, 0)), 0.006)
    for z in (2.76, 3.1):
        bolt(at(s * 1.95, -0.056, z, UPRIGHT))
    for k in range(2):  # stones at its foot
        a = k * 2.4 + s
        lathe("rubble #8d877b", [(0.11, -0.03), (0.09, 0.06), (0.04, 0.09), (0, 0.09)], at(s * 1.95 + math.cos(a) * 0.12, math.sin(a) * 0.12, 0, (0, 0, a)), 7)
box("wood #8b7657", (4.3, 0.09, 0.13), at(0, 0, 3.2, (0, 0.004, 0)), 0.01)
BOARD = (2.75, 0.96)
for i in range(4):  # its planks
    box("wood #3f6266", (BOARD[0] + r.uniform(-0.03, 0.03), 0.034, 0.236), (r.uniform(-0.01, 0.01), 0, 2.19 + 0.12 + i * 0.24), 0.006)
for s in (-1, 1):
    box("wood #7d6b54", (0.07, 0.03, 1.02), (s * 1.12, 0.034, 2.68), 0.005)  # what holds the planks together, and it to the beam
    for z in (2.31, 2.55, 2.79, 3.03):
        bolt(at(s * 1.12, -0.0175, z, UPRIGHT))
LETTERS |= {"F": ([[(0, 0), (0.01, 0.9), (0.46, 0.92)], [(0.01, 0.48), (0.38, 0.5)]], 0.46), "y": ([[(0, 0.47), (0.2, 0.02)], [(0.42, 0.47), (0.1, -0.34)]], 0.4), "!": ([[(0.03, 0.92), (0.02, 0.28)], [(0.02, 0.03), (0.025, 0.035)]], 0.12)}
board = Sheet(*BOARD, 190, "#3d6468", 2)
board.lay(np.clip(board.grain * 1.6 - 1.05, 0, 1), "#6b8789")
for i in range(1, 4):  # the gaps between the planks show through the paint
    board.line([(0, i * 0.24), (BOARD[0], i * 0.24 + 0.002)], "#22383c", 0.012)
board.write("Fly!", 0.2, 0.28, 0.66, "#f6ecd4", 0.115, 0.1)
board.write("paper planes", 1.12, 0.1, 0.16, "#efb740", 0.029, 0.1)
for i, (a, b, c) in enumerate(((1.22, 0.52, 0.26), (1.32, 0.39, 0.3), (1.2, 0.33, 0.1))):  # it goes that fast
    board.line([(a, b), (a + c, b + c * 0.55)], "#efb740", 0.03, 0.15)
board = board.done("launch-board")
for side in (0, pi):
    show(board, *BOARD, at(0, 0, 2.67, (0, 0, side)) @ at(0, -0.0185 if not side else -0.0515, 0, UPRIGHT))
# A plane sawn out of plywood that flies off the board
SAWN = [("#f7f0df", [(0.86, 0.5), (-0.74, 0.22), (-0.24, -0.02)]), ("#a9bdc6", [(0.86, 0.5), (-0.24, -0.02), (-0.2, -0.42)]), ("#e9dfc8", [(0.86, 0.5), (-0.08, -0.13), (0.24, -0.5)])]
for q, size in ((at(0.62, -0.03, 2.86, UPRIGHT), 1), (at(turn=(0, 0, pi)) @ at(0.66, -0.055, 2.7, UPRIGHT), 0.84)):  # the one at the back stays on its board
    for i, (paint, outline) in enumerate(SAWN):
        middle = [sum(p[k] for p in outline) / 3 for k in (0, 1)]
        grown = [tuple(p[k] + (p[k] - middle[k]) / math.dist(p, middle) * 0.075 for k in (0, 1)) for p in outline]
        for edge, wood, low in ((grown, "wood " + INK, 0), (outline, "chipped " + paint, 0.012)):
            slab(wood, [(x * size, y * size) for x, y in edge], low + i * 0.002, low + i * 0.002 + 0.012, q)


def big_plane(name, sheet, few=False):
    """A dart of 1.9 m, folded from a sheet as large as a door, nose to +y, its wings at 0. The picture lies on it as seen from above."""
    global prop
    prop = name
    LONG, SPAN, KEEL, TAIL = 1.9, 0.81, 0.36, -0.86
    along = lambda v: TAIL + LONG * (1 - v)  # v runs from the nose to the tail, u from the fold to the tip

    def skin(points, across, turn, uv, both=0.006):
        """A sheet of paper through rows of points, with its other side and its edges."""
        rows = len(points) // across
        faces = [[a, a + 1, a + across + 1, a + across] for k in range(rows - 1) for a in range(k * across, k * across + across - 1)]
        points = [Vector(p) for p in points]
        normals = [Vector() for _ in points]
        for f in faces:
            n = (points[f[2]] - points[f[0]]).cross(points[f[3]] - points[f[1]])
            for i in f:
                normals[i] += n.normalized() * max(n.length, 1e-5) ** 0.5
        normals = [n.normalized() * turn for n in normals]
        front = faces if turn > 0 else [f[::-1] for f in faces]
        put(sheet, points, normals, front, Matrix(), uv)
        under = [p - n * both for p, n in zip(points, normals)]
        put(sheet, under, [-n for n in normals], [f[::-1] for f in front], Matrix(), uv)
        edge = [k * across + across - 1 for k in range(rows)] + [(rows - 1) * across + i for i in range(across - 1)][::-1]
        for a, b in zip(edge, edge[1:]):
            out = (points[b] - points[a]).cross(normals[a]).normalized() * (1 if turn > 0 else -1)
            put(sheet, [points[a], points[b], under[b], under[a]], [out] * 4, [[0, 1, 2, 3] if (points[b] - points[a]).cross(under[b] - points[a]).dot(out) > 0 else [3, 2, 1, 0]], Matrix(), [uv[a], uv[b], uv[b], uv[a]])

    flat_uv = lambda x, y: (0.5 + x / 1.7, (y - TAIL + 0.02) / 1.95)
    VS = [0, 0.2, 0.5, 0.76, 1] if few else [0, 0.1, 0.25, 0.42, 0.6, 0.74, 0.87, 1]
    US = [0, 0.5, 1] if few else [0, 0.28, 0.56, 0.84, 1]
    for s in (-1, 1):
        # The wing: a little hollow, its trailing edge bent up, soft at the tips
        fold = lambda v: 0.012 + 0.05 * v
        rise = lambda u, v: v * (0.13 * u + 0.022 * math.sin(pi * u)) + 0.03 * u * max(0, v - 0.7) ** 2 / 0.09 - 0.012 * math.sin(v * 5 + s) * u
        wing = lambda u, v: (s * (fold(v) + u * (SPAN * v + 0.006 - 0.05 * v)), along(v), rise(u, v))
        spots = [wing(u, v) for v in VS for u in US]
        skin(spots, len(US), -s, [flat_uv(x, y) for x, y, _ in spots])
        # The corner folded in on top of it, which ends in a straight edge
        spots = [(x, y, z + 0.009) for x, y, z in (wing(u, v) for v in ((0.05, 0.36, 0.64) if few else (0.05, 0.2, 0.36, 0.52, 0.64)) for u in ((0, 0.5, 0.965) if few else (0, 0.4, 0.8, 0.965)))]
        skin(spots, 3 if few else 4, -s, [flat_uv(x, y + 0.1) for x, y, _ in spots])
        # Half of the body: the paper goes down to the keel, and the two halves stand open a little
        spots = [(s * (fold(v) * (1 - d) + 0.004 * d + 0.016 * math.sin(pi * d) * v), along(v) + 0.07 * d * v, -KEEL * d * (0.04 + 0.96 * v)) for v in VS for d in (0, 0.5, 1)]
        skin(spots, 3, s, [flat_uv(s * (0.03 - z), y) for _, y, z in spots], 0.004)
        # The tip of the wing, folded up
        spots = []
        for v in (0.7, 0.85, 1):
            x, y, z = wing(1, v)
            high = 0.2 * (v - 0.68) / 0.32
            spots += [(x, y, z), (x + s * high * 0.18, y - high * 0.12, z + high)]
        skin(spots, 2, -s, [flat_uv(s * (abs(x) - 0.05 - (z - 0.13) * 0.8), y) for x, y, z in spots])


def paper(name, ground, seed, squared, stripe=None):
    """Paper from an exercise book, as large as a door, with somebody's sums on it."""
    p = Sheet(1.7, 1.95, 180, ground, seed)
    p.lay(np.clip(p.grain * 0.5 - 0.1, 0, 0.35), "#d8cdb4")
    every = 0.075 if squared else 0.088
    for i in range(1, int(1.95 / every) + 1):
        p.line([(0, i * every), (1.7, i * every)], "#86a9cb", 0.0085)
    if squared:
        for i in range(1, int(1.7 / every) + 1):
            p.line([(i * every, 0), (i * every, 1.95)], "#86a9cb", 0.0085)
    else:
        p.line([(1.12, 0), (1.12, 1.95)], "#cf7f78", 0.01)
    for text, x, y in (("3x + 5 = 26", 0.2, 0.42), ("x = 7", 0.34, 0.24), ("a2 + b2 = c2", 0.96, 0.33)) if not squared else (("7 + 8 = 15", 0.28, 0.4), ("12 x 12 = 144", 0.94, 0.24)):
        p.write(text, x, y, 0.1, "#3e4c78", 0.013)
    if stripe:
        for x in (-0.01, 1.7 - 0.27):
            p.area(x, 0, 0.28, 1.95, stripe, 0.06)
        for x in (0.31, 1.7 - 0.35):
            p.area(x, 0, 0.04, 1.95, stripe, 0.06)
    for x in (0.85 - 0.06, 0.85 + 0.06):  # where it was folded
        p.line([(x, 0), (0.85, 1.93)], "#c9bfa8", 0.008)
    return p.done(name)


big_plane("plane-yellow", paper("paper-yellow", "#f7f1e2", 31, False, "#eda91f"))
big_plane("plane-blue", paper("paper-blue", "#f7f1e2", 32, True, "#3f8fdc"))
big_plane("plane-plain", paper("paper-plain", "#f9f4e8", 33, False), True)  # also the ones in the air (planes.ts)


def paper_plane(where, paint, band=None):
    nose = (0, -0.18, 0)
    for s in (-1, 1):
        cloth(paint, [nose, (s * 0.125, 0.13, 0.024), (s * 0.012, 0.13, 0)], [[0, 1, 2]], where)
        cloth(paint, [nose, (s * 0.012, 0.13, 0), (0, 0.12, -0.056)], [[0, 1, 2]], where)
        if band:
            cloth(band, [(s * 0.082, 0.03, 0.0175), (s * 0.127, 0.134, 0.0265), (s * 0.09, 0.134, 0.02)], [[0, 1, 2]], where)


prop = "paper-plane"
paper_plane(at(0, 0, 0.056), "paper #efe8d8", "paper " + MUSTARD)

prop = "plane-crate"  # open at the top and full
for z in (0.06, 0.18, 0.3):
    for s in (-1, 1):
        box("wood #a98f68", (0.66, 0.014, 0.095), (0, s * 0.22, z))
        box("wood #9d8460", (0.014, 0.43, 0.095), (s * 0.323, 0, z))
for x in (-0.305, 0.305):
    for y in (-0.202, 0.202):
        box("wood #8f7756", (0.024, 0.024, 0.35), (x, y, 0.175))
box("wood #6d5a42", (0.62, 0.4, 0.02), (0, 0, 0.1))
r = random.Random(21)
for i in range(17):
    turn = (r.uniform(-1.9, -0.7), r.uniform(-0.5, 0.5), r.uniform(-0.6, 0.6) + (pi if i % 3 == 0 else 0))
    where = at((i % 6 - 2.5) * 0.1 + r.uniform(-0.02, 0.02), (i // 6 - 1) * 0.12 + r.uniform(-0.02, 0.02), 0.3 + r.uniform(-0.02, 0.09)) @ Euler(turn).to_matrix().to_4x4()
    paper_plane(where, r.choice(["paper #efe8d8", "paper #efe8d8", "paper #e4d9ae", "paper #bfd0d6", "paper #e2b9a4"]), r.choice([None, "paper " + MUSTARD, "paper #4c7f9e"]))

prop = "windsock"  # blown to +x
tube("gloss #e2dac8", [(0, 0, 0), (0, 0, 3.3)], [0.032, 0.022], 9)
for z in (0.6, 1.4, 2.2):
    tube("gloss " + CORAL, [(0, 0, z), (0, 0, z + 0.4)], [0.0325, 0.0305], 9, caps=False)
lathe("metal #a8823e", [(0, 0), (0.045, 0.03), (0.045, 0.06), (0, 0.09)], (0, 0, 3.29), 10)
spots, radii = [], []
for i in range(13):
    t = i / 12
    spots.append(Vector((0.1 + t * 1.15, 0.05 * math.sin(t * 5), 3.2 - t * t * 0.38 + 0.02 * math.sin(t * 9))))
    radii.append(0.16 - 0.085 * t + 0.008 * math.sin(i * 2.6))
for i in range(6):
    for thin in (0, -0.004):  # the cloth has an inside
        a = spots[i * 2:i * 2 + 3]
        b = [v + thin for v in radii[i * 2:i * 2 + 3]]
        tube("fabric " + ("#c4603f" if i % 2 == 0 else "#e4dac5"), a if not thin else a[::-1], b if not thin else b[::-1], 12, caps=False)
ring("dull #5e6462", 0.162, 0.007, at(0.1, 0, 3.2, (0, 0, pi / 2)), 16, 5)
tube("dull #5e6462", [(0, 0, 3.36), (0.1, 0, 3.36)], 0.008, 5)
tube("dull #5e6462", [(0, 0, 3.04), (0.1, 0, 3.04)], 0.008, 5)

papers = Sheet(1.16, 0.72, 560, "#8a6a47", 3)
papers.lay(np.clip(papers.grain * 1.4 - 0.9, 0, 1), "#a98c63")
for name, x, y, high, turn in (("football", 0.15, 0.53, 0.33, 0.03), ("play", 0.42, 0.54, 0.31, -0.02), ("cat", 0.68, 0.5, 0.31, 0.05), ("fair", 0.99, 0.52, 0.34, -0.03), ("hours", 0.2, 0.17, 0.22, -0.02), ("band", 0.73, 0.19, 0.3, 0.02), ("menu", 1.0, 0.17, 0.27, -0.05)):
    papers.pin(name, x, y, high, turn)
papers.pin("chess", 0.49, 0.2, 0.3, 0.08, torn=True)
prop = "noticeboard"
for s in (-1, 1):
    box(WOOD, (0.09, 0.09, 2.0), (s * 0.68, 0.02, 1.0))
box("wood #47676a", (1.3, 0.03, 0.84), (0, 0.03, 1.36))
for text, z, size in (("Welcome to", 1.6, 0.13), ("Studyland", 1.4, 0.21), ("please shut the gate, the cat is quick", 1.14, 0.05)):  # on its back
    curve = bpy.data.curves.new("words", "FONT")
    curve.body, curve.align_x, curve.align_y, curve.size, curve.resolution_u = text, "CENTER", "CENTER", size, 2
    curve.font = bpy.data.fonts.load("C:/Windows/Fonts/ROCKB.TTF", check_existing=True)
    words = bpy.data.objects.new("words", curve)
    mesh = words.to_mesh()
    for p in mesh.polygons:
        spots = [mesh.vertices[i].co.copy() for i in p.vertices]
        put("gloss " + ("#d9a441" if size > 0.2 else CREAM), spots, [(0, 0, 1)] * len(spots), [list(range(len(spots)))], at(0, 0.0465, z, (pi / 2, 0, pi)), [(q.x, q.y) for q in spots])
    words.to_mesh_clear()
show(papers.done("papers"), 1.18, 0.74, at(0, 0.0, 1.36, UPRIGHT))
for z in (0.95, 1.77):
    box(WOOD, (1.3, 0.07, 0.06), (0, 0.005, z))
for s in (-1, 1):
    box(WOOD, (0.06, 0.07, 0.8), (s * 0.62, 0.005, 1.36))
    box("slate #6a6f6e", (1.72, 0.3, 0.035), at(0, s * 0.125, 2.03, (-s * 0.5, 0, 0)))

prop = "picnic-table"  # out in the rain for years; people sit 66 cm from its middle
r = random.Random(17)
grey = lambda: "wood " + r.choice(["#a3988a", "#978c7d", "#8d8375", "#9c8f7c", "#a89f92"])
for i in range(6):
    box(grey(), (2.02 + r.uniform(-0.015, 0.015), 0.124, 0.036), at(r.uniform(-0.01, 0.01), (i - 2.5) * 0.131, 0.735 + r.uniform(-0.002, 0.002), (r.uniform(-0.01, 0.01), 0, 0)), 0.006)
for s in (-1, 1):
    for i in (0, 1):
        box(grey(), (2.02 + r.uniform(-0.015, 0.015), 0.118, 0.036), at(r.uniform(-0.01, 0.01), s * (0.6 + i * 0.125), 0.435 + r.uniform(-0.002, 0.002)), 0.006)
    x = s * 0.7
    box(grey(), (0.045, 0.76, 0.07), (x, 0, 0.682))
    box(grey(), (0.045, 1.46, 0.09), (x, 0, 0.372))
    for y in (-1, 1):
        box(grey(), (0.045, 0.09, 0.76), at(x + s * 0.045, y * 0.485, 0.3555, (y * 0.5, 0, 0)))
        for q in ((y * 0.35, 0.6), (y * 0.475, 0.372)):  # a bolt through each joint
            tube("dull #6f6a63", [(x + s * 0.066, q[0], q[1]), (x + s * 0.076, q[0], q[1])], 0.012, 6)
    box(grey(), (0.62, 0.07, 0.036), at(s * 0.4, 0, 0.53, (0, s * 0.62, 0)))

prop = "table-lunch"  # somebody's lunch, left for a moment
for x, y, turn, low in ((-0.52, 0.02, 0.3, "gloss " + TEAL),):
    q = at(x, y, 0, (0, 0, turn))
    box(low, (0.22, 0.16, 0.012), q @ at(0, 0, 0.006))
    for s in (-1, 1):
        box(low, (0.22, 0.008, 0.06), q @ at(0, s * 0.076, 0.03))
        box(low, (0.008, 0.16, 0.06), q @ at(s * 0.106, 0, 0.03))
    box(low, (0.22, 0.012, 0.16), q @ at(0, 0.115, 0.085, (-0.35, 0, 0)))
    for i, lean in ((0, 0.08), (1, -0.1)):  # a sandwich in halves
        p = q @ at(-0.05 + i * 0.09, 0.0, 0.012, (0, 0, lean + i * pi))
        for z, paint, grow in ((0, "paper #c99b5f", 0), (0.014, "paint #7d9a4a", 0.004), (0.018, "paint #c8553f", 0), (0.024, "paper #c99b5f", 0)):
            slab(paint, [(-0.045 - grow, -0.045), (0.045 + grow, -0.045), (-0.045 - grow, 0.045 + grow)], z, z + 0.013, p)
lathe("gloss #a5382c", [(0, 0), (0.024, 0.004), (0.038, 0.03), (0.034, 0.056), (0.012, 0.066), (0, 0.06)], (-0.3, 0.13, 0), 12)
tube("wood #4a372b", [(-0.3, 0.13, 0.06), (-0.294, 0.13, 0.08)], 0.002, 4)
box("gloss #d9a441", (0.055, 0.04, 0.105), at(-0.26, -0.1, 0.0525, (0, 0, 0.5)))
tube("gloss #efe6d2", [(-0.262, -0.092, 0.1), (-0.258, -0.09, 0.15), (-0.24, -0.085, 0.165)], 0.0025, 5)
r = random.Random(41)  # a bag of crisps, and what has come out of it
for face in (0, 1):
    spots = [((i / 4 - 0.5) * 0.17, (k / 3 - 0.5) * 0.13, 0.004 + (0.034 if face else 0) * math.sin(pi * i / 4) ** 0.5 * (0.6 + 0.4 * k / 3) + r.uniform(0, 0.007)) for k in range(4) for i in range(5)]
    cloth("gloss #7d3b46", spots, [[k * 5 + i, k * 5 + i + 1, k * 5 + i + 6, k * 5 + i + 5] for k in range(3) for i in range(4)], at(0.1, 0.05, 0, (0, 0, -0.5)), both=False)
for i in range(16):
    a, d = r.uniform(-0.2, 1.4), r.uniform(0.02, 0.16)
    slab("paint #d9b052", [(math.cos(t) * r.uniform(0.012, 0.018), math.sin(t) * 0.014) for t in (0, 1.1, 2.2, 3.4, 4.5, 5.4)], 0, 0.002, at(0.14 + math.cos(a) * d, 0.1 + math.sin(a) * d * 0.6, 0.003, (r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), a)))
box("leather #59455f", (0.24, 0.18, 0.03), at(0.55, -0.06, 0.015, (0, 0, 0.3)), 0.003)
box("leather #b0604a", (0.22, 0.16, 0.024), at(0.55, -0.06, 0.042, (0, 0, -0.1)), 0.003)

prop = "table-game"  # draughts, and a jacket over the edge
draughts = Sheet(0.34, 0.34, 500, "#6a4630", 9)
for i in range(8):
    for k in range(8):
        if (i + k) % 2:
            draughts.area(0.01 + i * 0.04, 0.01 + k * 0.04, 0.04, 0.04, "#d8c39a")
box("wood #5b3d28", (0.36, 0.36, 0.018), at(-0.05, 0, 0.009, (0, 0, 0.1)), 0.002)
show(draughts.done("draughts"), 0.34, 0.34, at(-0.05, 0, 0.0186, (0, 0, 0.1)))
for i, k, color in ((0, 0, 1), (2, 0, 1), (4, 0, 1), (1, 1, 1), (5, 1, 1), (3, 3, 1), (7, 1, 1), (4, 4, 0), (1, 7, 0), (3, 7, 0), (7, 7, 0), (2, 6, 0), (6, 6, 0)):
    lathe("gloss " + ("#e6dcc6" if color else "#a5382c"), [(0.015, 0), (0.015, 0.007), (0, 0.007)], at(-0.05, 0, 0.019, (0, 0, 0.1)) @ at((i - 3.5) * 0.04, (k - 3.5) * 0.04, 0), 10)
for i, z in ((0, 0), (1, 0.008), (2, 0.016)):
    lathe("gloss #a5382c", [(0.015, z), (0.015, z + 0.007), (0, z + 0.007)], (0.2, 0.1 + i * 0.002, 0), 10)
lathe("ceramic #41696a", [(0, 0.005), (0.03, 0), (0.036, 0.085), (0.031, 0.085), (0.028, 0.07), (0, 0.07)], (-0.36, 0.12, 0), 12)
ring("ceramic #41696a", 0.022, 0.005, at(-0.4, 0.12, 0.045), 10, 5, part=(0.2, 0.8))
r = random.Random(43)
n, rows = 9, 9
drop = [(0.02, 0.012), (-0.08, 0.018), (-0.17, 0.02), (-0.255, 0.015), (-0.3, -0.03), (-0.315, -0.1), (-0.32, -0.18), (-0.325, -0.26), (-0.33, -0.33)]  # over the edge of the table, y and z
spots = [(0.52 + (i / (n - 1) - 0.5) * (0.42 + 0.1 * k / rows) + 0.012 * math.sin(k * 1.3), y - (0.03 * abs(math.sin(i * 1.4 + 0.4)) * max(0, k - 3) / 5), z + (0.014 * math.sin(i * 1.7 + k) ** 2 if k < 4 else 0) + 0.02 * math.sin(i * 0.9) * (k == rows - 1)) for k, (y, z) in enumerate(drop) for i in range(n)]
cloth("knit #3f5b66", spots, [[k * n + i, (k + 1) * n + i, (k + 1) * n + i + 1, k * n + i + 1] for k in range(rows - 1) for i in range(n - 1)])

prop = "light-pole"  # a rough post for the string lights
r = random.Random(17)
tube("wood #7d6750", [(r.gauss(0, 0.012) * (i > 0), r.gauss(0, 0.012) * (i > 0), i * 0.6 - 0.05) for i in range(7)], [0.072, 0.066, 0.063, 0.06, 0.057, 0.054, 0.05], 10)
lathe("dull #5e6462", [(0.062, 3.4), (0.066, 3.41), (0.066, 3.44), (0.062, 3.45)], sides=10)
ring("dull #5e6462", 0.022, 0.005, at(0.075, 0, 3.43), 9, 4)
for i in range(3):
    a = i * tau / 3 + 0.4
    lathe("rubble #8d877b", [(0.12, -0.03), (0.1, 0.06), (0.04, 0.1), (0, 0.1)], at(math.cos(a) * 0.12, math.sin(a) * 0.12, 0, (r.uniform(-0.2, 0.2), 0, i)), 7)


for name, paints in shapes.items():
    mesh = bpy.data.meshes.new(name)
    corners, normals, faces, uvs, which = [], [], [], [], []
    for slot, (paint, (v, n, f, t)) in enumerate(paints.items()):
        mesh.materials.append(bpy.data.materials.get(paint) or bpy.data.materials.new(paint))
        faces += [[len(corners) + i for i in face] for face in f]
        which += [slot] * len(f)
        corners, normals, uvs = corners + v, normals + n, uvs + t
    mesh.from_pydata(corners, [], faces)
    mesh.polygons.foreach_set("material_index", which)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    layer = mesh.uv_layers.new(name="UVMap")
    for loop in mesh.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    mesh.normals_split_custom_set_from_vertices(normals)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
