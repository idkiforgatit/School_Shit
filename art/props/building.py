# Parts of the school building that are more than boxes: doors, dormers, chimneys, the bell tower, the porch, lamps and drains.
# Every function builds one of them round the origin, in metres, z up, its front to -y; building.json picks them by name.
# Materials are named like the paints of the world. What ends in " uv" gets its uv here, so that bricks lie flat and slates run down.
import math

import bpy
from mathutils import Matrix, Vector

GREEN = "gloss #2f544b"
CREAM = "gloss #e4d8bf"
STONE = "stone #c3b498 uv"
BRICK = "brick #94664f uv"
SLATE = "slate #6d6e70 uv"
LEAD = "dull #8b9094"
IRON = "dull #2b302f"
BRASS = "metal #b08a45"
CLAY = "stone #a65f45"
OAK = "wood #6b4a33"
made = []


def paint(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def mesh(points, faces, material, bevel=0.0, turn=None, at=(0, 0, 0)):
    data = bpy.data.meshes.new("part")
    data.from_pydata([Vector(p) for p in points], [], faces)
    data.materials.append(paint(material))
    thing = bpy.data.objects.new("part", data)
    bpy.context.collection.objects.link(thing)
    if bevel:
        edge = thing.modifiers.new("edge", "BEVEL")
        edge.width, edge.limit_method, edge.angle_limit = bevel, "ANGLE", 0.6
    thing.matrix_world = Matrix.Translation(at) @ (turn or Matrix.Identity(4))
    made.append(thing)
    return thing


def box(at, size, material, bevel=0.0, turn=None):
    w, d, h = (v / 2 for v in size)
    points = [(x * w, y * d, z * h) for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return mesh(points, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], material, bevel, turn, at)


def slab(outline, y0, y1, material, bevel=0.0):
    """An outline of (x, z), anticlockwise seen from the front, as thick as from y0 (front) to y1."""
    n = len(outline)
    points = [(x, y, z) for y in (y0, y1) for x, z in outline]
    return mesh(points, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], material, bevel)


def lathe(profile, material, at=(0, 0, 0), sides=16, turn=None):
    """A profile of (radius, z) from the bottom up, turned round z."""
    points, faces = [], []
    for r, z in profile:
        points += [(math.cos(a) * max(r, 1e-4), math.sin(a) * max(r, 1e-4), z) for a in (2 * math.pi * k / sides + math.pi / sides for k in range(sides))]
    for i in range(len(profile) - 1):
        faces += [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for k in range(sides)]
    if profile[0][0] > 0.002:
        faces.append(tuple(range(sides - 1, -1, -1)))
    if profile[-1][0] > 0.002:
        faces.append(tuple(range((len(profile) - 1) * sides, len(profile) * sides)))
    return mesh(points, faces, material, 0, turn, at)


def pipe(points, radius, material, sides=8):
    curve = bpy.data.curves.new("pipe", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = "3D", radius, sides // 4 - 1, True
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for p, at in zip(line.points, points):
        p.co = (*at, 1)
    curve.materials.append(paint(material))
    thing = bpy.data.objects.new("pipe", curve)
    bpy.context.collection.objects.link(thing)
    made.append(thing)


def spin(degrees, axis):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def lay(data):
    """uv in metres for the paints that end in " uv": across, and up the wall or the slope."""
    while data.uv_layers:  # pipes bring their own
        data.uv_layers.remove(data.uv_layers[0])
    uv = data.uv_layers.new().data
    for face in data.polygons:
        n = face.normal
        across = Vector((0, 0, 1)).cross(n)
        across = across.normalized() if across.length > 0.2 else Vector((1, 0, 0))
        up = n.cross(across)
        for i in face.loop_indices:
            p = data.vertices[data.loops[i].vertex_index].co
            uv[i].uv = (p.dot(across), p.dot(up))


def finish(name, smooth=40):
    """Joins what was built since the last time into one thing with this name."""
    bpy.ops.object.select_all(action="DESELECT")
    for thing in made:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    whole = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    lay(whole.data)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    whole.name = name
    made.clear()


# ---------- half of a double door: glass over a panel, the same from both sides ----------

W, H, T = 0.86, 2.27, 0.046
for x in (-1, 1):
    box((x * (W / 2 - 0.05), 0, H / 2), (0.1, T, H), GREEN, 0.004)
for z, h in ((0.11, 0.22), (0.9, 0.16), (H - 0.055, 0.11)):
    box((0, 0, z), (W - 0.2, T, h), GREEN, 0.004)
box((0, 0, 0.52), (W - 0.2, 0.014, 0.6), GREEN)
for y in (-1, 1):
    s = Matrix.Identity(4) if y < 0 else spin(180, "Z")
    face = [(-0.31, 0.25), (0.31, 0.25), (0.31, 0.79), (-0.31, 0.79)]  # the raised panel, its edges sloping down
    inner = [(-0.245, 0.315), (0.245, 0.315), (0.245, 0.725), (-0.245, 0.725)]
    mesh([(x, -0.008, z) for x, z in face] + [(x, -0.02, z) for x, z in inner], [(4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)], GREEN, 0, s)
    for x in (-1, 1):  # beads round the panel and the glass
        box((x * 0.325, y * 0.022, 0.52), (0.014, 0.012, 0.6), GREEN)
        box((x * 0.324, y * 0.02, 1.575), (0.012, 0.01, 1.17), GREEN)
    for z in (0.227, 0.813, 0.987, 2.153):
        box((0, y * 0.021, z), (0.64, 0.011, 0.013), GREEN)
    box((0, y * 0.0245, 0.095), (W - 0.03, 0.004, 0.17), BRASS)
    # A pull on a plate at the side that opens
    box((0.38, y * 0.0245, 1.12), (0.06, 0.004, 0.34), BRASS)
    pipe([(0.38, y * 0.024, 1.0), (0.38, y * 0.07, 1.015), (0.38, y * 0.078, 1.05), (0.38, y * 0.078, 1.19), (0.38, y * 0.07, 1.225), (0.38, y * 0.024, 1.24)], 0.011, BRASS)
box((0, 0, 1.57), (0.022, 0.026, 1.18), GREEN)
for z in (1.37, 1.76):
    box((0, 0, z), (0.66, 0.026, 0.022), GREEN)
for z in (0.3, 1.15, 2.0):
    lathe([(0.011, -0.05), (0.011, 0.05)], BRASS, (-W / 2 - 0.004, 0, z), 8)
finish("leaf")

# ---------- a dormer: x across, its front at y = 0, the roof of the school rising behind it ----------

SLOPE = math.atan2(2.9, 6.29)
w, eaves, top, deep = 0.62, 1.0, 1.52, 3.1  # half its width, and heights over the roof at its front


def climb(y):
    return y * math.tan(SLOPE)


for x in (-1, 1):
    # Cheeks hung with slate, and lead where they meet the roof
    outline = [(0, -0.15), (deep, climb(deep) - 0.15), (deep, eaves), (0, eaves)]
    points = [(x * (w + dx), y, z) for dx in (-0.04, 0.0) for y, z in outline]
    faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 3, 7, 4)]
    mesh(points, [f if x < 0 else f[::-1] for f in faces][:2] + [faces[2]], SLATE)
    box((x * (w + 0.006), 0.02 + 1.1 * math.cos(SLOPE), climb(1.1 * math.cos(SLOPE)) + 0.05), (0.02, 2.2, 0.1), LEAD, 0, spin(math.degrees(SLOPE), "X"))
    box((x * (w + 0.075), 0.02 + 1.1 * math.cos(SLOPE), climb(1.1 * math.cos(SLOPE)) + 0.012), (0.15, 2.2, 0.012), LEAD, 0, spin(math.degrees(SLOPE), "X"))
    box((x * (w - 0.06), -0.02, eaves / 2), (0.14, 0.1, eaves + 0.04), CREAM, 0.006)
box((0, -0.02, eaves - 0.05), (2 * w - 0.2, 0.09, 0.12), CREAM, 0.005)
box((0, -0.045, 0.1), (2 * w + 0.06, 0.18, 0.05), CREAM, 0.008)
box((0, -0.06, 0.02), (2 * w + 0.1, 0.24, 0.02), LEAD, 0, spin(math.degrees(SLOPE), "X"))
box((0, 0.02, 0.5), (2 * w - 0.1, 0.02, eaves), "gloss #39474d")
for z, y in ((0.32, -0.03), (0.74, -0.015)):  # two sashes with four panes each
    for x in (-0.46, 0.0, 0.46):
        box((x, y, z), (0.022 if x == 0 else 0.05, 0.03, 0.42), CREAM)
    for dz, h in ((-0.2, 0.045), (0.2, 0.035)):
        box((0, y, z + dz), (0.96, 0.03, h), CREAM)
# The little gable
rise = top - eaves
slab([(-w - 0.02, eaves), (w + 0.02, eaves), (0, top)], -0.02, 0.03, "gloss #d8ccb2")
box((0, -0.05, eaves + 0.015), (2 * w + 0.16, 0.11, 0.05), CREAM, 0.006)
lean = math.atan2(rise, w + 0.02)
long = math.hypot(rise, w) + 0.2
for x in (-1, 1):
    tilt = spin(x * math.degrees(lean), "Y")
    middle = Vector((x * (w + 0.02) / 2, 0, eaves + rise / 2)) + tilt @ Vector((x * 0.09, 0, 0.0))
    box(middle + Vector((0, deep / 2 - 0.07, 0.045)), (long, deep + 0.14, 0.035), SLATE, 0, tilt)
    box(middle + Vector((0, -0.1, 0.0)), (long, 0.03, 0.12), CREAM, 0.005, tilt)
pipe([(0, -0.16, top + 0.1), (0, deep, top + 0.1)], 0.045, LEAD)
lathe([(0.03, 0), (0.045, 0.02), (0.02, 0.06), (0.035, 0.1), (0.03, 0.14), (0, 0.2)], LEAD, (0, -0.13, top + 0.1), 8)
finish("dormer", 25)

# ---------- a chimney that stands across the ridge ----------


def pots(xs, z):
    for i, x in enumerate(xs):
        h = (0.42, 0.55, 0.46)[i % 3]
        lathe([(0.15, 0), (0.15, 0.06), (0.125, 0.09), (0.11, h - 0.1), (0.135, h - 0.07), (0.135, h), (0.1, h), (0.09, h - 0.2), (0, h - 0.2)], CLAY, (x, 0, z), 12)


box((0, 0, 0.9), (0.98, 0.6, 1.8), BRICK)
for z, more in ((1.83, 0.05), (1.9, 0.1), (1.97, 0.15)):
    box((0, 0, z), (0.98 + more, 0.6 + more, 0.072), BRICK)
box((0, 0, 2.05), (1.2, 0.82, 0.09), STONE, 0.015)
box((0, 0, 1.46), (1.03, 0.65, 0.06), STONE, 0.01)
mesh([(x * 0.52, y * 0.33, 2.09) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(x * 0.42, y * 0.18, 2.17) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
     [(4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)], "stone #8f8a7e")
pots((-0.3, 0, 0.3), 2.12)
for y in (-1, 1):  # lead, stepped where the slope falls away
    for i in range(3):
        for x in (-1, 1):
            box((x * 0.495, y * (0.05 + i * 0.1), 0.98 - i * 0.05), (0.012, 0.1, 0.2), LEAD)
    box((0, y * 0.306, 0.86), (1.0, 0.012, 0.18), LEAD)
finish("chimney", 25)

# ---------- the bell tower ----------

box((0, 0, 1.12), (2, 2, 2.24), BRICK)
for x in (-1, 1):
    for y in (-1, 1):
        for i in range(8):  # stones at the corners, long and short by turns
            a, b = ((0.36, 0.22), (0.22, 0.36))[i % 2]
            box((x * (1.02 - a / 2), y * (1.02 - b / 2), 0.14 + i * 0.28), (a, b, 0.265), STONE, 0.012)
box((0, 0, 2.2), (2.12, 2.12, 0.1), STONE, 0.02)
box((0, 0, 2.3), (2.3, 2.3, 0.11), STONE, 0.03)
box((0, 0, 2.385), (2.1, 2.1, 0.07), LEAD, 0.01)
z0, z1, half = 2.4, 3.66, 0.84
for x in (-1, 1):
    for y in (-1, 1):
        box((x * half, y * half, (z0 + z1) / 2), (0.19, 0.19, z1 - z0), CREAM, 0.012)
        box((x * half, y * half, z0 + 0.09), (0.25, 0.25, 0.18), CREAM, 0.012)
        box((x * half, y * half, z1 - 0.2), (0.24, 0.24, 0.05), CREAM, 0.012)
for turn in range(4):
    r = spin(90 * turn, "Z")
    arch = [(-half + 0.08, z1)] + [(-(half - 0.09) * math.cos(a), z1 - 0.5 + 0.42 * math.sin(a)) for a in (math.pi * k / 12 for k in range(13))] + [(half - 0.08, z1)]
    slab(arch[::-1], -half - 0.03, -half + 0.03, CREAM).matrix_world = r
    box(r @ Vector((0, -half, z0 + 0.36)), (2 * half, 0.07, 0.06), CREAM, 0.008, r)
    for k in range(7):
        lathe([(0.022, 0), (0.03, 0.05), (0.018, 0.12), (0.034, 0.22), (0.022, 0.32)], CREAM, r @ Vector(((k - 3) * 0.2, -half, z0 + 0.02)), 6)
# The bell on its oak beam, with a wheel and a rope
bell = [(0.0, 0.56), (0.1, 0.55), (0.17, 0.5), (0.2, 0.4), (0.225, 0.25), (0.28, 0.12), (0.37, 0.02), (0.4, 0)]
lathe([(0.3, 0.0), *bell[::-1]], BRASS, (0, 0, z0 + 0.3), 20)
lathe([(0.0, -0.07), (0.05, -0.05), (0.05, 0.0), (0.015, 0.04), (0.012, 0.2)], IRON, (0, 0, z0 + 0.32), 8)
box((0, 0, z0 + 0.95), (1.7, 0.16, 0.2), OAK, 0.02)
for x in (-0.12, 0.12):
    box((x, 0, z0 + 0.93), (0.035, 0.18, 0.24), IRON)
wheel = [(0.52, 0.42 * math.cos(a), z0 + 0.8 + 0.42 * math.sin(a)) for a in (math.pi * 2 * k / 20 for k in range(21))]
pipe(wheel, 0.02, OAK, 4)
for k in range(3):
    box((0.52, 0, z0 + 0.8), (0.03, 0.82, 0.04), OAK, 0, spin(60 * k, "X"))
box((0, 0, z1 + 0.05), (2.02, 2.02, 0.1), CREAM, 0.015)
box((0, 0, z1 + 0.14), (2.24, 2.24, 0.1), CREAM, 0.03)
for turn in range(4):
    r = spin(90 * turn, "Z")
    for k in range(8):
        box(r @ Vector(((k - 3.5) * 0.26, -1.03, z1 + 0.05)), (0.09, 0.12, 0.08), CREAM, 0, r)
    # A roof that gets flatter towards its edge, with lead on the corners
    ring = [(1.26, z1 + 0.18), (0.94, z1 + 0.46), (0.03, z1 + 2.0)]
    for (r0, h0), (r1, h1) in zip(ring, ring[1:]):
        mesh([(-r0, -r0, h0), (r0, -r0, h0), (r1, -r1, h1), (-r1, -r1, h1)], [(0, 1, 2, 3)], SLATE, 0, r)
    pipe([r @ Vector((a, -a, h + 0.01)) for a, h in ring], 0.03, LEAD)
box((0, 0, z1 + 0.175), (2.5, 2.5, 0.02), CREAM)
# On top a paper plane shows where the wind comes from
tip = z1 + 1.95
lathe([(0.09, 0), (0.1, 0.05), (0.05, 0.1), (0.03, 0.16), (0.07, 0.22), (0.07, 0.27), (0.02, 0.33), (0.012, 0.9)], LEAD, (0, 0, tip), 10)
for a, b in ((-0.3, 0), (0.3, 0), (0, -0.3), (0, 0.3)):
    pipe([(0, 0, tip + 0.5), (a, b, tip + 0.5)], 0.01, IRON, 4)
nose, tail, h = (-0.42, 0, tip + 0.92), 0.36, tip + 0.9
for y in (-1, 1):
    wing = [nose, (tail, y * 0.24, h + 0.1), (tail, y * 0.03, h + 0.03), (tail - 0.02, 0, h - 0.16)]
    for f in ((0, 1, 2), (0, 2, 3)):
        mesh([wing[i] for i in f], [(0, 1, 2), (2, 1, 0)], BRASS)
finish("belfry", 30)

# ---------- the porch: two columns and the beam with the name on it, in front of a wall at y = 0 ----------

for x in (-2, 2):
    box((x, -0.06, 1.48), (0.62, 0.12, 2.96), BRICK)
    for z, h in ((0.21, 0.42), (2.88, 0.16)):
        box((x, -0.07, z), (0.68, 0.16, h), STONE, 0.012)
    box((x, -0.34, 0.09), (0.5, 0.5, 0.18), STONE, 0.012)
    shaft = [(0.235, 0.18), (0.245, 0.21), (0.235, 0.25), (0.2, 0.265), (0.195, 0.285), (0.215, 0.305), (0.205, 0.335), (0.18, 0.35)]
    shaft += [(0.178 - 0.032 * t ** 1.7, 0.36 + 2.2 * t) for t in (k / 6 for k in range(7))]
    shaft += [(0.17, 2.575), (0.172, 2.6), (0.15, 2.615), (0.15, 2.68), (0.2, 2.75), (0.2, 2.77)]
    lathe(shaft, "stone #c9baa0", (x, -0.34, 0), 20)
    box((x, -0.34, 2.815), (0.46, 0.46, 0.09), STONE, 0.012)
box((0, -0.29, 2.95), (4.62, 0.52, 0.17), STONE, 0.012)
box((0, -0.27, 3.4), (4.56, 0.48, 0.76), STONE)
box((0, -0.29, 3.055), (4.68, 0.56, 0.04), STONE, 0.012)
for k in range(33):
    box(((k - 16) * 0.144, -0.545, 3.745), (0.075, 0.07, 0.07), STONE)
box((0, -0.32, 3.8), (4.86, 0.64, 0.05), STONE, 0.012)
box((0, -0.36, 3.87), (5.02, 0.76, 0.1), STONE, 0.03)
box((0, -0.36, 3.93), (5.0, 0.74, 0.02), LEAD)
finish("porch", 30)

# ---------- the gable over the porch, as deep as to the main roof ----------

g, base, peak, back = 2.35, 0.0, 1.95, 3.6
slab([(-g, base), (g, base), (0, peak)], 0, 0.3, BRICK)
lean = math.atan2(peak - base, g)
long = math.hypot(peak - base, g)
for x in (-1, 1):
    tilt = spin(x * math.degrees(lean), "Y")
    middle = Vector((x * g / 2, 0, (peak + base) / 2))
    out = tilt @ Vector((0, 0, 1))
    run = tilt @ Vector((x, 0, 0))
    box(middle + out * 0.06 + run * 0.12 + Vector((0, 0.13, 0)), (long + 0.2, 0.44, 0.12), STONE, 0.015, tilt)  # coping
    box(middle + out * 0.02 + run * 0.2 + Vector((0, 0.3 + back / 2, 0)), (long + 0.4, back, 0.06), SLATE, 0, tilt)
    box((x * (g + 0.12), 0.14, base + 0.03), (0.42, 0.5, 0.26), STONE, 0.02)  # what the coping rests on
box((0, 0.13, peak + 0.13), (0.36, 0.46, 0.3), STONE, 0.02, None)
lathe([(0.13, 0), (0.15, 0.04), (0.06, 0.09), (0.1, 0.16), (0.13, 0.25), (0.1, 0.34), (0, 0.39)], STONE, (0, 0.13, peak + 0.27), 14)
for k in range(6):  # ridge tiles, each a little over the next
    lathe([(0.115, 0), (0.115, 0.52), (0.125, 0.52), (0.125, 0.58)], CLAY, (0, 0.36 + k * 0.56, peak + 0.02), 10, spin(-90, "X"))
# The stone round the clock
for k in range(16):
    a0, a1 = (2 * math.pi * (k + e) / 16 for e in (0.03, 0.97))
    r1 = 0.66 if k % 4 == 0 else 0.61
    ring = [(math.cos(a) * r, 0.72 + math.sin(a) * r) for r, a in ((0.45, a0), (r1, a0), (r1, a1), (0.45, a1))]
    slab(ring, -0.05, 0.02, STONE, 0.008)
finish("gable", 25)

# ---------- small things ----------

# A drain: hopper, pipe with collars, and the shoe it runs out of. Its back is at y = 0
pipe([(0, -0.1, 3.3), (0, -0.1, 0.16), (0, -0.13, 0.09), (0, -0.2, 0.05)], 0.042, IRON)
for z in (3.0, 2.05, 1.1, 0.24):
    lathe([(0.055, 0), (0.055, 0.07)], IRON, (0, -0.1, z), 10)
    box((0, -0.03, z + 0.035), (0.2, 0.05, 0.05), IRON, 0.005)
front = [(-0.16, 3.62), (-0.16, 3.5), (-0.06, 3.28), (0.06, 3.28), (0.16, 3.5), (0.16, 3.62)]
slab(front, -0.24, 0, IRON, 0.008)
box((0, -0.125, 3.63), (0.37, 0.28, 0.035), IRON, 0.008)
finish("drain")

# The metal of a school lamp: its glass is drawn by shell.ts, where it glows
lathe([(0.075, -0.05), (0.08, -0.03), (0.07, 0)], BRASS, (0, 0, 0), 14)
pipe([(0, 0, -0.02), (0, 0, -0.52)], 0.011, BRASS)
lathe([(0.098, -0.64), (0.105, -0.6), (0.1, -0.58), (0.06, -0.555), (0.025, -0.5), (0.02, -0.46), (0.012, -0.44)], BRASS, (0, 0, 0), 16)
finish("school-lamp", 50)

# An enamel shade
lathe([(0.05, -0.03), (0.055, -0.015), (0.045, 0)], IRON, (0, 0, 0), 12)
pipe([(0, 0, -0.02), (0, 0, -0.72)], 0.006, "rubber #26221f", 4)
lathe([(0.05, -0.84), (0.055, -0.8), (0.05, -0.72), (0.02, -0.69), (0.008, -0.66)], BRASS, (0, 0, 0), 12)
bowl = [(0.255, -1.02), (0.262, -1.015), (0.25, -0.98), (0.2, -0.9), (0.12, -0.845), (0.05, -0.83)]
lathe(bowl, GREEN, (0, 0, 0), 24)
inside = [(r - 0.004, z - 0.004) for r, z in bowl[1:]]
points, faces, n = [], [], 24
for r, z in inside:
    points += [(math.cos(2 * math.pi * k / n) * r, math.sin(2 * math.pi * k / n) * r, z) for k in range(n)]
for i in range(len(inside) - 1):
    faces += [((i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n, i * n + k) for k in range(n)]
mesh(points, faces, "gloss #f1ead8")
finish("shade", 50)

# A lantern on an iron arm, its back at y = 0; the light inside is drawn by shell.ts
box((0, -0.012, 0.0), (0.09, 0.024, 0.34), IRON, 0.008)
pipe([(0, -0.02, 0.1), (0, -0.12, 0.2), (0, -0.24, 0.22), (0, -0.27, 0.16)], 0.011, IRON)
pipe([(0, -0.02, -0.08), (0, -0.1, -0.02), (0, -0.16, 0.1), (0, -0.2, 0.2)], 0.008, IRON)
low, high = -0.24, 0.06
for x in (-1, 1):
    for y in (-1, 1):
        pipe([(x * 0.066, -0.27 + y * 0.066, low), (x * 0.1, -0.27 + y * 0.1, high)], 0.007, IRON, 4)
box((0, -0.27, low - 0.01), (0.155, 0.155, 0.022), IRON, 0.004)
box((0, -0.27, high + 0.008), (0.235, 0.235, 0.018), IRON, 0.004)
lathe([(0.15, 0), (0.05, 0.075), (0.045, 0.1), (0.055, 0.105), (0.02, 0.13), (0, 0.15)], IRON, (0, -0.27, high + 0.016), 4)
finish("lantern")

# Plaster leaves round the place where a lamp hangs
lathe([(0.05, -0.05), (0.09, -0.045), (0.12, -0.03), (0.3, -0.022), (0.33, -0.035), (0.37, -0.03), (0.39, -0.012), (0.4, 0)], "paint #ece4d2", (0, 0, 0), 28)
for k in range(12):
    a = 2 * math.pi * k / 12
    leaf = [(0.1, 0), (0.17, -0.045), (0.24, -0.045), (0.3, 0), (0.24, 0.045), (0.17, 0.045)]
    points = [(math.cos(a) * r - math.sin(a) * s, math.sin(a) * r + math.cos(a) * s, -0.024) for r, s in leaf] + [(math.cos(a) * 0.2, math.sin(a) * 0.2, -0.052)]
    mesh(points, [((i + 1) % 6, i, 6) for i in range(6)], "paint #ece4d2")
finish("rose", 50)
