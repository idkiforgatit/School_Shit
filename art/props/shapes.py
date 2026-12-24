# Shapes for props that are built, not scanned: metres, z up, front to -y. Paints are those of the world (surface.ts).
import math

import bpy
from mathutils import Matrix, Vector

_name = "thing"


def begin(name):
    """Everything until the next `begin` belongs to this prop."""
    global _name
    _name = name


def paint(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def mesh(points, faces, material, at=(0, 0, 0), turn=(0, 0, 0), smooth=40, bevel=0.0, steps=1, rims=None):
    """A mesh with soft edges. `rims` is the paint of the faces from `rims[1]` on."""
    data = bpy.data.meshes.new(_name)
    data.from_pydata([tuple(p) for p in points], [], faces)
    data.materials.append(paint(material))
    if rims:
        data.materials.append(paint(rims[0]))
        for face in data.polygons[rims[1]:]:
            face.material_index = 1
    data.update()
    thing = bpy.data.objects.new(_name, data)
    bpy.context.collection.objects.link(thing)
    thing.location = at
    thing.rotation_euler = [math.radians(a) for a in turn]
    if bevel:
        edge = thing.modifiers.new("edge", "BEVEL")
        edge.width, edge.segments, edge.limit_method, edge.angle_limit, edge.harden_normals = bevel, steps, "ANGLE", math.radians(35), False
    bpy.context.view_layer.objects.active = thing
    for other in bpy.context.selected_objects:
        other.select_set(False)
    thing.select_set(True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(smooth))
    return thing


def box(size, material, at, bevel=0.006, steps=1, turn=(0, 0, 0), top=1.0, smooth=40):
    """A box round `at`. `top` makes its upper end that much narrower."""
    w, d, h = (s / 2 for s in size)
    points = [(x * w * (top if z > 0 else 1), y * d * (top if z > 0 else 1), z * h) for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh(points, faces, material, at, turn, smooth, min(bevel, min(size) * 0.45), steps)


def lathe(profile, material, at=(0, 0, 0), sides=16, turn=(0, 0, 0), smooth=40, squash=1.0):
    """Turns a line of (radius, height) round z. Radius 0 closes it."""
    points, faces, rings = [], [], []
    for r, h in profile:
        if r < 1e-5:
            rings.append([len(points)])
            points.append((0, 0, h))
        else:
            rings.append(list(range(len(points), len(points) + sides)))
            points += [(math.cos(i / sides * math.tau) * r, math.sin(i / sides * math.tau) * r * squash, h) for i in range(sides)]
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            k = (i + 1) % sides
            quad = [a[i % len(a)], a[k % len(a)], b[k % len(b)], b[i % len(b)]]
            quad = [v for n, v in enumerate(quad) if v not in quad[:n]]
            if len(quad) > 2:
                faces.append(quad)
    return mesh(points, faces, material, at, turn, smooth)


def rod(radius, long, material, at, axis="z", top=None, sides=8, turn=None):
    """A round bar with its middle at `at`."""
    turn = turn or {"z": (0, 0, 0), "x": (0, 90, 0), "y": (90, 0, 0)}[axis]
    return lathe([(0, -long / 2), (radius, -long / 2), (radius if top is None else top, long / 2), (0, long / 2)], material, at, sides, turn)


def bar(a, b, radius, material, top=None, sides=8):
    """A round bar from one point to another."""
    a, b = Vector(a), Vector(b)
    turn = [math.degrees(v) for v in (b - a).to_track_quat("Z", "Y").to_euler()]
    return rod(radius, (b - a).length, material, (a + b) / 2, top=top, sides=sides, turn=turn)


def slab(outline, thick, material, at=(0, 0, 0), turn=(0, 0, 0), bevel=0.0, rim=None, steps=1, smooth=40):
    """A flat piece cut to an outline of (x, z), `thick` along y. `rim` is another paint for its edge."""
    n = len(outline)
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, [*outline[1:], outline[0]])) < 0:
        outline = outline[::-1]
    points = [(x, y, z) for y in (-thick / 2, thick / 2) for x, z in outline]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i + n, (i + 1) % n + n, (i + 1) % n, i) for i in range(n)]
    return mesh(points, faces, material, at, turn, smooth, bevel, steps, rim and (rim, 2))


def tube(points, radius, material, sides=8, at=(0, 0, 0), closed=False, round_=0, flat=1.0):
    """A pipe through points. `radius` may be a list, `round_` puts that many points between two."""
    points = [Vector(p) for p in points]
    if round_:
        n, out = len(points), []
        for i in range(n if closed else n - 1):
            p = [points[(i + k) % n] if closed else points[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2)]
            for s in range(round_):
                t = s / round_
                out.append(0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3))
        points = out if closed else [*out, points[-1]]
    n = len(points)
    radii = [radius[min(int(i / max(n - 1, 1) * len(radius)), len(radius) - 1)] for i in range(n)] if isinstance(radius, list) else [radius] * n
    spots, faces, side = [], [], None
    for i, p in enumerate(points):
        way = (points[(i + 1) % n] - points[i - 1]) if closed or 0 < i < n - 1 else (points[1] - points[0] if i == 0 else points[-1] - points[-2])
        way.normalize()
        side = (Vector((0, 0, 1)) if abs(way.z) < 0.9 else Vector((1, 0, 0))).cross(way) if side is None else side - way * side.dot(way)
        side.normalize()
        up = way.cross(side)
        spots += [p + (side * math.cos(a) + up * math.sin(a) * flat) * radii[i] for a in (k / sides * math.tau for k in range(sides))]
    for i in range(n if closed else n - 1):
        for k in range(sides):
            a, b = i * sides, (i + 1) % n * sides
            faces.append((a + k, a + (k + 1) % sides, b + (k + 1) % sides, b + k))
    if not closed:
        faces += [tuple(range(sides - 1, -1, -1)), tuple(range((n - 1) * sides, n * sides))]
    return mesh(spots, faces, material, at, smooth=60)


def curve(points, steps=6, closed=True):
    """More points between points, so that an outline is round."""
    n, out = len(points), []
    for i in range(n if closed else n - 1):
        p = [points[(i + k) % n] if closed else points[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2)]
        for s in range(steps):
            t = s / steps
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(*p)))
    return out if closed else [*out, points[-1]]
