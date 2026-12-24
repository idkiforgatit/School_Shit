# Tools for the props that Blender builds: metres, z up, front to -y. A prop is everything made inside `with prop("name")`.
# Materials are named like the paints of the world (see KINDS in surface.ts); what is printed is called like its cell in sheet.py.
import math
import os
from contextlib import contextmanager

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from sheet import CELLS, SIDE

parts = []  # of the prop that is being made: points, faces, paint, uv for each corner
materials = {}


def material(name):
    if name not in materials:
        m = materials[name] = bpy.data.materials.new(name)
        if name in CELLS:
            m.use_nodes = True
            picture = m.node_tree.nodes.new("ShaderNodeTexImage")
            picture.image = cut(name)
            shader = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            shader.inputs["Roughness"].default_value = 0.85
            m.node_tree.links.new(picture.outputs["Color"], shader.inputs["Base Color"])
    return materials[name]


def cut(cell):
    """A cell of the sheet as a square picture, at its lower left: props.py treats every picture as a square."""
    global sheet
    if sheet is None:
        image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sheet.jpg"))
        sheet = np.empty(SIDE * SIDE * 4, np.float32)
        image.pixels.foreach_get(sheet)
        sheet = sheet.reshape(SIDE, SIDE, 4)
    x, y, w, h = CELLS[cell]
    side = max(w, h)
    piece = np.pad(sheet[SIDE - y - h : SIDE - y, x : x + w], ((0, side - h), (0, side - w), (0, 0)), "edge")
    out = bpy.data.images.new(cell, side, side)
    out.pixels.foreach_set(piece.ravel())
    out.pack()
    return out


sheet = None


@contextmanager
def prop(name):
    parts.clear()
    yield
    points, faces, which, corners, paints = [], [], [], [], []
    for p, f, paint, uv in parts:
        if paint not in paints:
            paints.append(paint)
        faces += [[i + len(points) for i in face] for face in f]
        which += [paints.index(paint)] * len(f)
        corners += [c for face in uv for c in face] if uv else [(0, 0)] * sum(map(len, f))
        points += p
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    for paint in paints:
        mesh.materials.append(material(paint))
    mesh.polygons.foreach_set("material_index", which)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    mesh.uv_layers.new().data.foreach_set("uv", [v for c in corners for v in c])
    mesh.set_sharp_from_angle(angle=math.radians(75))
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    thing.modifiers.new("edges", "WEIGHTED_NORMAL").keep_sharp = True  # cut edges look round


stack = [Matrix()]


@contextmanager
def moved(at=(0, 0, 0), turn=(0, 0, 0), size=1.0):
    """Everything made inside is turned (degrees, round x, y, z) and moved."""
    s = size if isinstance(size, tuple) else (size,) * 3
    stack.append(stack[-1] @ Matrix.Translation(at) @ Euler([math.radians(a) for a in turn]).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1)))
    yield
    stack.pop()


def put(points, faces, paint, uv=None):
    parts.append(([tuple(stack[-1] @ Vector(p)) for p in points], [list(f) for f in faces], paint, uv))


def box(size, at, paint, edge=0, turn=(0, 0, 0)):
    """`edge` is how much is cut off its edges. Under half a centimetre nobody sees it, and it costs three times the download."""
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    bmesh.ops.scale(b, vec=size, verts=b.verts)
    if edge >= 0.005:
        bmesh.ops.bevel(b, geom=b.edges[:], offset=min(edge, min(size) * 0.45), segments=1, affect="EDGES")
    b.verts.index_update()
    with moved(at, turn):
        put([v.co[:] for v in b.verts], [[v.index for v in f.verts] for f in b.faces], paint)
    b.free()


def loft(rings, paint, caps=(True, True), closed=True):
    """A skin over rings that have the same number of points."""
    n = len(rings[0])
    points = [tuple(p) for r in rings for p in r]
    faces = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rings) - 1) for k in range(n if closed else n - 1)]
    if closed:
        faces += [tuple(range(n))[::-1]] * caps[0] + [tuple(range((len(rings) - 1) * n, len(rings) * n))] * caps[1]
        inside = sum(Vector(points[f[0]]).cross(Vector(points[f[i]])).dot(Vector(points[f[i + 1]])) for f in faces for i in range(1, len(f) - 1))
        if inside < 0:
            faces = [f[::-1] for f in faces]
    put(points, faces, paint)


def lathe(profile, at, paint, sides=16, turn=(0, 0, 0)):
    """Radius and height pairs from below to above, turned round z. A profile that comes back down inside makes a vessel."""
    with moved(at, turn):
        loft([[(r * math.cos(a), r * math.sin(a), z) for a in (math.tau * k / sides for k in range(sides))] for r, z in ((max(r, 0.0004), z) for r, z in profile)], paint)


def rod(r, h, at, paint, turn=(0, 0, 0), top=None, sides=12, edge=0.0):
    """Stands on `at` before it is turned."""
    top = r if top is None else top
    lathe([(r - edge, 0), (r, edge), (top, h - edge), (top - edge, h)] if edge else [(r, 0), (top, h)], at, paint, sides, turn)


def rounded(points, bend, steps=2):
    """The corners of a line cut round."""
    p = [Vector(q) for q in points]
    out = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        u, v = a - b, c - b
        r = min(bend, u.length * 0.45, v.length * 0.45)
        u, v = b + u.normalized() * r, b + v.normalized() * r
        out += [(1 - t) ** 2 * u + 2 * t * (1 - t) * b + t * t * v for t in (i / steps for i in range(steps + 1))]
    return out + [p[-1]]


def sweep(points, outline, paint, caps=(True, True), size=lambda t: 1.0, up=(0, 0, 1)):
    """An outline (pairs across and up) along a line; `size` is how large it is on the way, 0 to 1."""
    p = [Vector(q) for q in points]
    rings = []
    side = None
    for i, q in enumerate(p):
        way = ((p[min(i + 1, len(p) - 1)] - q).normalized() + (q - p[max(i - 1, 0)]).normalized()).normalized()
        if side is None:
            side = way.cross(Vector(up))
            side = (side if side.length > 0.05 else way.cross(Vector((0, 1, 0)))).normalized()
        side = (side - way * side.dot(way)).normalized()
        high = side.cross(way)
        k = size(i / max(1, len(p) - 1))
        rings.append([q + side * a * k + high * b * k for a, b in outline])
    loft(rings, paint, caps)


ring = lambda r, sides=8, flat=1.0: [(r * math.cos(math.tau * k / sides), r * flat * math.sin(math.tau * k / sides)) for k in range(sides)]


def pipe(points, r, paint, sides=8, bend=0.0, size=lambda t: 1.0):
    sweep(rounded(points, bend) if bend else points, ring(r, sides), paint, size=size)


def corners(w, d, r, steps=3):
    """The outline of a rectangle with round corners."""
    out = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        out += [(sx * (w / 2 - r) + r * math.cos(math.radians(a + 90 * k / steps)), sy * (d / 2 - r) + r * math.sin(math.radians(a + 90 * k / steps))) for k in range(steps + 1)]
    return out


def plate(w, d, h, at, paint, r=0.03, edge=0.003, turn=(0, 0, 0), steps=2):
    """A board with round corners; `at` is the middle of its underside."""
    with moved(at, turn):
        loft([[(x, y, z) for x, y in corners(w - 2 * e, d - 2 * e, max(r - e, 0.001), steps)] for e, z in ((edge, 0), (0, edge), (0, h - edge), (edge, h))], paint)


def ball(r, at, paint, size=(1, 1, 1), sides=12, rows=7, bump=None, turn=(0, 0, 0)):
    """`bump` may move each point of the unit ball."""
    points = [Vector((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), -math.cos(a))) for a in (math.pi * (0.02 + 0.96 * i / rows) for i in range(rows + 1)) for b in (math.tau * k / sides for k in range(sides))]
    points = [Vector(bump(p)) if bump else p for p in points]
    rings = [[(p.x * r * size[0], p.y * r * size[1], p.z * r * size[2]) for p in points[i * sides : (i + 1) * sides]] for i in range(rows + 1)]
    with moved(at, turn):
        loft(rings, paint)


def on(cell, u, v):
    """Where a point of a cell, from its lower left, is on the picture that `cut` makes."""
    _, _, w, h = CELLS[cell]
    return u * w / max(w, h), v * h / max(w, h)


def card(cell, w, h, at, turn=(0, 0, 0), curl=0.0, bow=0.0, n=(1, 1), spot=None):
    """A sheet of paper with a cell of sheet.jpg on it, facing -y. `curl` lifts its lower corners, `bow` its middle."""
    nx, ny = n if n != (1, 1) or not (curl or bow) else (4, 4)
    points, uv = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny
            out = bow * 4 * u * (1 - u) + curl * (1 - v) ** 3 * (0.35 + 1.3 * abs(u - 0.4)) ** 2
            points.append(spot(u, v) if spot else ((u - 0.5) * w, -out, (v - 0.5) * h))
            uv.append(on(cell, u, v))
    faces = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    with moved(at, turn):
        put(points, faces, cell, [[uv[c] for c in f] for f in faces])


def frame(w, h, at, paint, wide=0.03, deep=0.02, edge=0.004):
    """A frame round a picture of w by h, its back at `at`."""
    x, y, z = at
    for s in (-1, 1):
        box((w + wide * 2, deep, wide), (x, y - deep / 2, z + s * (h + wide) / 2), paint, edge)
        box((wide, deep, h), (x + s * (w + wide) / 2, y - deep / 2, z), paint, edge)
