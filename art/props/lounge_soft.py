# The soft things of the lounge: cloth that really fell where it lies, and the cat.
# Each is simulated or shaped with many corners, then loses most of them; what it keeps are its normals.
import math

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from shapes import bar, begin, box, curve, lathe, mesh, paint, rod, tube
import shapes

scene = bpy.context.scene


def link(name, data):
    thing = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(thing)
    return thing


def built(name, change):
    """A mesh made with bmesh."""
    data = bpy.data.meshes.new(name)
    b = bmesh.new()
    change(b)
    b.to_mesh(data)
    b.free()
    return link(name, data)


def frozen(thing, name="frozen"):
    """What an object looks like right now, with all its modifiers."""
    now = thing.evaluated_get(bpy.context.evaluated_depsgraph_get())
    data = bpy.data.meshes.new_from_object(now)
    data.transform(thing.matrix_world)
    return link(name, data)


def solid(thing, thick=0.004, rub=8.0):
    thing.modifiers.new("solid", "COLLISION")
    thing.collision.thickness_outer = thick
    thing.collision.cloth_friction = rub
    return thing


def fall(thing, frames=70, quality=7, mass=0.25, stiff=12.0, bend=0.4, pressure=None, pins=None, apart=0.005, self_=False, shrink=0.0):
    """Lets a mesh fall as cloth and returns where it ended."""
    cloth = thing.modifiers.new("cloth", "CLOTH")
    s, c = cloth.settings, cloth.collision_settings
    s.quality, s.mass, s.air_damping = quality, mass, 2.0
    s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = stiff
    s.bending_stiffness = bend
    s.shrink_min = shrink
    if pressure is not None:
        s.use_pressure, s.uniform_pressure_force = True, pressure
    if pins:
        group = thing.vertex_groups.new(name="pin")
        group.add([v.index for v in thing.data.vertices if pins(v.co)], 1, "REPLACE")
        s.vertex_group_mass = "pin"
    c.distance_min, c.use_self_collision, c.self_distance_min = apart, self_, apart
    cloth.point_cache.frame_end = frames + 1
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
    done = frozen(thing)
    scene.frame_set(1)
    bpy.data.objects.remove(thing)
    return done


def lower(thing, material, triangles, unsubdivide=0, low=None):
    """The finished prop: fewer triangles, with the normals of the many. `low` is a mesh with few of them, if you have one."""
    data = (low or thing).data.copy()
    thing.data.polygons.foreach_set("use_smooth", [True] * len(thing.data.polygons))
    if low:
        bpy.data.objects.remove(low)
        triangles = 1e9
    low = link(shapes._name, data)
    data.polygons.foreach_set("use_smooth", [True] * len(data.polygons))
    kinds = [p.material_index for p in data.polygons]
    data.materials.clear()
    for name in material if isinstance(material, list) else [material]:
        data.materials.append(paint(name))
    if isinstance(material, list):
        data.polygons.foreach_set("material_index", kinds)
    less = low.modifiers.new("less", "DECIMATE")
    if unsubdivide:
        less.decimate_type, less.iterations = "UNSUBDIV", unsubdivide
    else:
        data.calc_loop_triangles()
        less.ratio = min(1, triangles / len(data.loop_triangles))
    keep = low.modifiers.new("normals", "DATA_TRANSFER")
    keep.object, keep.use_loop_data, keep.data_types_loops, keep.loop_mapping = thing, True, {"CUSTOM_NORMAL"}, "POLYINTERP_NEAREST"
    result = frozen(low, shapes._name)
    bpy.data.objects.remove(low)
    bpy.data.objects.remove(thing)
    return result


def smooth(thing, times=4, by=0.5):
    b = bmesh.new()
    b.from_mesh(thing.data)
    for _ in range(times):
        bmesh.ops.smooth_vert(b, verts=b.verts, factor=by, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    b.to_mesh(thing.data)
    b.free()
    return thing


def cloth_grid(wide, long, nx, ny, spot):
    """A flat cloth whose uv are metres."""
    data = bpy.data.meshes.new("cloth")
    points = [spot((i / nx - 0.5) * wide, (k / ny - 0.5) * long) for k in range(ny + 1) for i in range(nx + 1)]
    faces = [(k * (nx + 1) + i, k * (nx + 1) + i + 1, (k + 1) * (nx + 1) + i + 1, (k + 1) * (nx + 1) + i) for k in range(ny) for i in range(nx)]
    data.from_pydata(points, [], faces)
    uv = data.uv_layers.new(name="UVMap")
    for loop in data.loops:
        k, i = divmod(loop.vertex_index, nx + 1)
        uv.data[loop.index].uv = (i / nx * wide, k / ny * long)
    return link("cloth", data)


def lumps(balls, voxel=0.012, soft=6):
    """One skin round many balls: (x, y, z), radius and stretch."""
    def change(b):
        for at, r, *stretch in balls:
            made = bmesh.ops.create_icosphere(b, subdivisions=3, radius=r)
            sx, sy, sz = stretch[0] if stretch else (1, 1, 1)
            for v in made["verts"]:
                v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz)) + Vector(at)
    thing = built("lumps", change)
    remesh = thing.modifiers.new("skin", "REMESH")
    remesh.mode, remesh.voxel_size = "VOXEL", voxel
    done = frozen(thing)
    bpy.data.objects.remove(thing)
    return smooth(done, soft)


# ---------- cushions, blown up from two squares ----------
def cushion(name, material, size, pressure, seed):
    begin(name)
    n = 22

    def change(b):
        def spot(i, k, side):
            u, v = i / n * 2 - 1, k / n * 2 - 1
            wide = 1 + 0.1 * (1 - v * v) - 0.06 * (u * v) ** 4  # round sides, or the air pulls them in
            tall = 1 + 0.1 * (1 - u * u) - 0.06 * (u * v) ** 4
            return (u * size / 2 * wide, side * 0.02 * (1 - max(abs(u), abs(v)) ** 4), v * size / 2 * tall)
        front = [[b.verts.new(spot(i, k, -1)) for i in range(n + 1)] for k in range(n + 1)]
        edge = lambda i, k: i in (0, n) or k in (0, n)
        back = [[front[k][i] if edge(i, k) else b.verts.new(spot(i, k, 1)) for i in range(n + 1)] for k in range(n + 1)]
        for k in range(n):
            for i in range(n):
                b.faces.new((front[k][i], front[k][i + 1], front[k + 1][i + 1], front[k + 1][i]))
                b.faces.new((back[k + 1][i], back[k + 1][i + 1], back[k][i + 1], back[k][i]))
    thing = built("cushion", change)
    scene.use_gravity = False
    done = fall(thing, 45, mass=0.15, stiff=40, bend=0.3, pressure=pressure)
    scene.use_gravity = True
    for v in done.data.vertices:  # nobody shakes them up
        v.co.y += noise.noise(v.co * 7 + Vector((seed, 0, 0))) * 0.012
    lower(done, material, 420)


cushion("cushion", "fabric #ffffff", 0.44, 3.3, 1)
cushion("cushion-knit", "knit #ffffff", 0.4, 3.9, 5)
cushion("cushion-check", "gingham #a9685a", 0.42, 3.3, 9)

# ---------- a beanbag: six panels sewn together, slumped on the floor, with a dip for whoever sits there (the pose "Beanbag") ----------
begin("beanbag")
SIDE = curve([(0.36, 0.0), (0.47, 0.006), (0.545, 0.06), (0.55, 0.15), (0.5, 0.28), (0.4, 0.41), (0.25, 0.53), (0.09, 0.6), (0.0, 0.61)], 8, False)  # radius and height, before somebody sat on it
SEAM = 0.028  # how much of a panel is its seam


def bag(ups, across):
    """Rings at `ups`, from 0 to 1, and the corners of each panel at `across`."""
    turns = [(k + u) / 6 for k in range(6) for u in across]

    def spot(t, turn):
        at = t * (len(SIDE) - 1)
        k = min(int(at), len(SIDE) - 2)
        r, high = (p + (q - p) * (at - k) for p, q in zip(SIDE[k], SIDE[k + 1]))
        a, u = turn * math.tau, turn * 6 % 1
        edge = min(u, 1 - u)
        r *= 0.95 + 0.075 * min(1, edge * 3.2) ** 0.55  # full between the seams, pulled in at them
        x, y = math.cos(a) * r, math.sin(a) * r + 0.1 + 0.2 * (max(0, high) / 0.6) ** 1.4  # it leans back
        z = max(0, high) * 1.14
        dish = 0.24 + max(0, y - 0.17) * 1.15 + max(0, abs(x) - 0.2) * 0.6 - max(0, -0.24 - y) * 0.35
        press = max(0, z - dish)
        z = z - 0.5 * (z - dish + math.sqrt((z - dish) ** 2 + 0.007))
        p = Vector((x, y, max(0.0, z)))
        out = Vector((math.cos(a), math.sin(a), 0.9 if z > 0.2 else 0.0)).normalized()
        soft = noise.noise(p * 5.5) * 0.022 + noise.noise(p * 15) * 0.007
        floor = 0.011 * math.sin(a * 23 + 4 * noise.noise(p * 6)) * math.exp(-(((z - 0.07) / 0.06) ** 2))  # it folds where it spreads
        seat = 0.008 * math.sin(math.atan2(x, -0.1 - y) * 11 + 3 * noise.noise(p * 7)) * min(1, press / 0.08) * min(1, math.hypot(x, y + 0.02) / 0.2)
        slump = 0.012 * math.sin(z * 46 + 5 * noise.noise(p * 4)) * min(1, max(0, y - 0.25) / 0.15) * (z > 0.05)
        return p + out * ((soft + floor + slump) * min(1, edge * 9) * min(1, t * 8)) + Vector((0, 0, seat * min(1, edge * 9)))

    rings = [[spot(t, turn) for turn in turns] for t in ups[:-1]]
    n = len(turns)
    points = [p for ring in rings for p in ring] + [spot(1, 0)]
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rings) - 1) for i in range(n)]
    faces += [((len(rings) - 1) * n + i, (len(rings) - 1) * n + (i + 1) % n, len(points) - 1) for i in range(n)]
    data = bpy.data.meshes.new("bag")
    data.from_pydata(points, [], faces)
    data.polygons.foreach_set("material_index", [int(i % len(across) in (0, len(across) - 1)) for i in range(len(faces))])
    return link("bag", data)


few = bag([0, 0.07, 0.15, 0.24, 0.33, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.96, 1], [0, SEAM, 0.28, 0.5, 0.72, 1 - SEAM])
lower(bag([i / 90 for i in range(91)], [0, SEAM] + [SEAM + (1 - 2 * SEAM) * i / 26 for i in range(1, 26)] + [1 - SEAM]), ["fabric #ffffff", "fabric #c4c4c4"], 0, low=few)
tube([(-0.02, 0.44, 0.54), (-0.045, 0.47, 0.605), (0.0, 0.48, 0.625), (0.045, 0.47, 0.605), (0.02, 0.44, 0.54)], 0.011, "fabric #e6e6e6", 6, round_=2)

# ---------- a blanket that fell over the arm of the sofa ----------
begin("throw")
import glob
import os

folder = os.path.expanduser("~/Downloads/Secure/SourceArt/CC0/polyhaven/sofa_02")
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=glob.glob(folder + "/*.gltf")[0])
sofa = [o for o in bpy.data.objects if o not in before]
for part in list(sofa):
    if part.type == "MESH":
        body = frozen(part, "sofa")
        body.data.transform(Matrix.Scale(1.1, 4))
        lowest = min(v.co.z for v in body.data.vertices)
        solid(body, 0.006, 40)
        body["sofa"] = 1
for part in sofa:
    bpy.data.objects.remove(part)
high = 0.95
blanket = cloth_grid(0.95, 1.35, 40, 56, lambda x, y: (0.72 + y * 0.93, 0.08 + x + y * 0.22, high + y * 0.12 + 0.02 * math.sin(x * 9)))
done = fall(blanket, 95, mass=0.35, stiff=10, bend=0.25, apart=0.007, self_=True)
for part in [o for o in bpy.data.objects if o.get("sofa")]:
    bpy.data.objects.remove(part)
smooth(done, 1, 0.3)
thick = done.modifiers.new("thick", "SOLIDIFY")
thick.thickness, thick.offset = 0.009, 1
whole = frozen(done)
bpy.data.objects.remove(done)
for face in whole.data.polygons:
    face.material_index = 0
lower(whole, "knit #c7a25a uv", 1300)

# ---------- a jumper that somebody threw over the back of the settee ----------
begin("jumper")
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=glob.glob(folder.replace("sofa_02", "Sofa_01") + "/*.gltf")[0])
settee = [o for o in bpy.data.objects if o not in before]
low, wide = 9, []
for part in list(settee):
    if part.type == "MESH":
        body = solid(frozen(part, "sofa"), 0.006, 40)
        body["sofa"] = 1
        low = min(low, *(v.co.z for v in body.data.vertices))
        wide += [v.co.copy() for v in body.data.vertices]
for part in settee:
    bpy.data.objects.remove(part)
top = max(v.z for v in wide)
ridge = [v.y for v in wide if v.z > top - 0.05]
back = sum(ridge) / len(ridge)
wool = cloth_grid(1.26, 0.64, 60, 26, lambda x, y: (0.12 + x * 0.96 - y * 0.26, back + 0.02 + y * 0.96 + x * 0.26, top + 0.06 + 0.012 * math.sin(x * 14)))
b = bmesh.new()  # a T: the body and two sleeves
b.from_mesh(wool.data)
b.faces.ensure_lookup_table()
bmesh.ops.delete(b, geom=[f for i, f in enumerate(b.faces) if abs(i % 60 - 29.5) > 12.5 and i // 60 < 19], context="FACES")
b.to_mesh(wool.data)
b.free()
done = fall(wool, 90, mass=0.35, stiff=10, bend=0.3, apart=0.008, self_=True)
for part in [o for o in bpy.data.objects if o.get("sofa")]:
    bpy.data.objects.remove(part)
smooth(done, 1, 0.3)
thick = done.modifiers.new("thick", "SOLIDIFY")
thick.thickness, thick.offset = 0.016, 1
whole = frozen(done)
bpy.data.objects.remove(done)
for face in whole.data.polygons:
    face.material_index = 0
spots = [v.co for v in whole.data.vertices]
middle = lambda all_, i: (min(v[i] for v in all_) + max(v[i] for v in all_)) / 2
print("jumper from the foot of the settee:", *(round(v, 3) for v in (middle(spots, 0) - middle(wide, 0), min(v.z for v in spots) - low, -(middle(spots, 1) - middle(wide, 1)))))
lower(whole, "knit #ffffff uv", 650)

# ---------- coats on a hook, with their backs to the wall ----------
def coat(name, cloth, long, wide, hood, seed):
    begin(name)
    rows, around = 11, 26

    def side(t):
        """Half as wide as the coat is there, half as deep, and how deep its folds are."""
        shoulder = min(1, t / 0.17) ** 0.55
        return (0.05 + (wide - 0.05) * shoulder * (1 + 0.16 * t), 0.045 + 0.03 * shoulder + 0.012 * t, 0.02 + 0.15 * t)

    points, faces = [], []
    for k in range(rows + 1):
        t = (k / rows) ** 1.25
        half, deep, fold = side(t)
        for i in range(around):
            a = i / around * math.tau
            r = 1 + fold * (math.sin(a * 6 + seed + t * 0.8) * 0.55 + math.sin(a * 11 + seed * 2.3) * 0.3)
            x, y = math.cos(a), math.sin(a)
            points.append((math.copysign(abs(x) ** 0.75, x) * half * r + 0.012 * math.sin(t * 4 + seed), min(0.045, y * deep * r - 0.012), -0.05 - t * long + 0.012 * t * math.sin(a * 3 + seed)))
    for k in range(rows):
        for i in range(around):
            a, b = k * around + i, k * around + (i + 1) % around
            faces.append((a, a + around, b + around, b))
    faces += [tuple(range(around)), tuple((rows + 1) * around - 1 - i for i in range(around))]
    mesh(points, faces, cloth, smooth=70)
    for s in (-1, 1):  # the sleeves hang down at the sides
        x = wide * 0.9
        arm = [(s * x * 0.6, -0.015, -0.135), (s * (x + 0.005), -0.02, -0.185), (s * (x + 0.045), -0.025, -0.28), (s * (x + 0.05), -0.035, -0.42), (s * (x + 0.035 + 0.01 * seed % 0.02), -0.05, -0.58), (s * (x + 0.02), -0.055, -0.64)]
        tube(arm, [0.05, 0.062, 0.058, 0.062, 0.05, 0.054, 0.046, 0.052, 0.047, 0.05], cloth, 9, round_=2, flat=0.72)
    front = -0.075
    tube([(0.006, front + 0.022, -0.1), (0.012, front - 0.012, -0.25), (0.0, front - 0.02, -0.05 - long * 0.6), (0.01, front - 0.026, -0.05 - long * 0.97)], 0.0045, "metal #b9b2a0" if hood else "fabric #b0b0b0", 4)
    if hood:
        tube([(-0.06, 0.0, -0.06), (-0.105, -0.035, -0.115), (-0.07, -0.075, -0.17), (0.0, -0.088, -0.195), (0.07, -0.075, -0.17), (0.105, -0.035, -0.115), (0.06, 0.0, -0.06)], 0.04, cloth, 7, round_=2, flat=0.8)
        for s in (-1, 1):
            tube([(s * 0.03, -0.1, -0.22), (s * 0.034, -0.102, -0.33)], 0.003, "fabric #f3f3f3", 4)
    else:  # a collar, and buttons
        for s in (-1, 1):
            mesh([(0, -0.052, -0.055), (s * 0.055, -0.045, -0.05), (s * 0.095, -0.07, -0.135), (s * 0.035, -0.084, -0.17)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], cloth)
        for i in range(4):
            rod(0.011, 0.008, "gloss #4a3527", (0.03, front - 0.02 - i * 0.003, -0.23 - i * long * 0.17), "y", sides=8)
    for s in (-1, 1):
        box((0.085, 0.012, 0.02), cloth, (s * 0.1, front - 0.012, -0.05 - long * 0.62), 0.004, turn=(0, s * 14, 0))
    tube([(-0.02, 0.0, -0.055), (0.0, -0.005, -0.012), (0.02, 0.0, -0.055)], 0.004, "fabric #d8d8d8", 4)


coat("coat", "fabric #ffffff", 0.86, 0.19, False, 2)
coat("jacket", "fabric #ffffff", 0.6, 0.185, True, 5)

# ---------- a school bag ----------
begin("backpack")


def pack(size, at, shape, material, triangles, sag=0.0, seed=0):
    def change(b):
        bmesh.ops.create_icosphere(b, subdivisions=5, radius=1)
        for v in b.verts:
            low, high = 0, 2
            for _ in range(18):
                s = (low + high) / 2
                if sum(abs(c * s) ** p for c, p in zip(v.co, shape)) > 1:
                    high = s
                else:
                    low = s
            q = v.co * low
            q = Vector((q.x * size[0] / 2, q.y * size[1] / 2, q.z * size[2] / 2))
            q += Vector((1, 0.7, 0.4)) * noise.noise(q * 9 + Vector((seed, 0, 0))) * sag
            v.co = q + Vector(at)
    return lower(built("pack", change), material, triangles)


pack((0.31, 0.19, 0.44), (0, 0, 0.225), (5, 4, 4.5), "fabric #ffffff", 330, 0.018, 1)
pack((0.24, 0.09, 0.2), (0, -0.095, 0.15), (5, 3, 5), "fabric #f0f0f0", 160, 0.012, 4)
tube([(-0.157, 0.01, 0.12), (-0.155, -0.045, 0.33), (-0.1, -0.07, 0.425), (0, -0.075, 0.44), (0.1, -0.07, 0.425), (0.155, -0.045, 0.33), (0.157, 0.01, 0.12)], 0.0045, "rubber #3a3a3a", 5, round_=2)
tube([(-0.11, -0.128, 0.225), (0, -0.142, 0.232), (0.11, -0.128, 0.225)], 0.004, "rubber #3a3a3a", 5, round_=2)
box((0.008, 0.006, 0.03), "metal #c4c8ca", (0.1, -0.139, 0.212), 0.002)
tube([(-0.04, 0.07, 0.43), (-0.035, 0.07, 0.49), (0.035, 0.07, 0.49), (0.04, 0.07, 0.43)], 0.009, "fabric #8a8a8a", 6, round_=2)
for s in (-1, 1):
    tube([(s * 0.06, 0.085, 0.42), (s * 0.085, 0.13, 0.36), (s * 0.1, 0.14, 0.2), (s * 0.11, 0.09, 0.05)], 0.022, "fabric #c8c8c8", 6, round_=2, flat=0.35)

# ---------- the cat, curled up asleep with its tail over its paws ----------
begin("cat")
ring = lambda a, r, z: (math.cos(a) * r, math.sin(a) * r * 0.88, z)
balls = [((0.0, 0.0, 0.06), 0.11, (1.1, 1, 0.75))]  # what lies inside the curl: a hollow, not a hole
for i in range(15):  # the back, from the rump round to the shoulders
    t = i / 14
    thick = 0.1 + 0.006 * math.sin(math.pi * t) - 0.012 * t
    balls.append((ring(math.radians(-32 + t * 238), 0.118, thick * 0.98), thick))
balls += [((0.125, -0.05, 0.088), 0.094, (1, 0.95, 1)), ((0.07, -0.16, 0.03), 0.03, (1.7, 0.9, 0.8))]  # a thigh and its foot
balls += [((-0.13, -0.03, 0.112), 0.082), ((-0.1, -0.085, 0.11), 0.074)]  # a shoulder, and the neck
# The head lies on the paws, in front (-y)
head = Vector((-0.05, -0.162, 0.118))
FACE, ACROSS = Vector((0.34, -0.94, 0)), Vector((0.94, 0.34, 0))
balls.append((tuple(head), 0.083, (1.06, 0.95, 0.9)))
balls.append((tuple(head + FACE * 0.056 - Vector((0, 0, 0.024))), 0.034, (1.2, 0.95, 0.76)))
balls += [(tuple(head + ACROSS * s * 0.036 + FACE * 0.026 - Vector((0, 0, 0.022))), 0.04) for s in (-1, 1)]  # cheeks
for x, y in ((-0.1, 0), (-0.045, -0.022)):  # paws
    balls += [((x + t * 0.03, -0.185 + y - t * 0.03, 0.028), 0.028, (1.05, 1.25, 0.85)) for t in (0, 0.5, 1)]
for i in range(22):  # the tail comes round the front
    t = i / 21
    balls.append((ring(math.radians(-18 - t * 92), 0.232 + 0.014 * math.sin(t * 3), 0.033 + 0.016 * t * t), 0.031 - 0.007 * t))
joined = lumps(balls, 0.0065, 4)

# Its coat: ginger stripes across the body, white muzzle, chest and paws
W = 512


def ginger(p, n):
    a = math.atan2(p.y / 0.86, p.x)
    r = math.hypot(p.x, p.y / 0.86)
    near = (p - head).length
    lie = max(0, min(1, (p.z - 0.075) / 0.03)) * max(0, min(1, (r - 0.06) / 0.03))  # stripes only run over its back
    wave = noise.noise(p * 14) * 0.9 + noise.noise(p * 40) * 0.25
    stripe = 0.5 + 0.5 * math.sin(a * 15 + wave * 2.2)
    base = Vector((0.60, 0.27, 0.085)).lerp(Vector((0.33, 0.115, 0.03)), max(0, min(1, (stripe - 0.6) * 4)) * lie)
    base = base.lerp(Vector((0.76, 0.46, 0.2)), max(0, min(1, 0.55 - n.z * 1.1)))
    tail = r > 0.195 and p.z < 0.085 and -118 < math.degrees(a) < -8
    if tail:
        base = Vector((0.60, 0.27, 0.085)).lerp(Vector((0.33, 0.115, 0.03)), max(0, min(1, (math.sin(a * 24) - 0.1) * 3)))
    if near < 0.1:  # the face: an M over the eyes
        q = p - head
        line = 0.5 + 0.5 * math.sin(q.dot(ACROSS) * 220 + noise.noise(p * 30) * 1.5)
        base = Vector((0.60, 0.27, 0.085)).lerp(Vector((0.36, 0.13, 0.04)), max(0, (line - 0.6) * 2.5) * (1 if q.z > 0.012 else 0))
    white = Vector((0.88, 0.82, 0.72))
    k = 0
    k = max(k, 1 - max(0, (p - (head + FACE * 0.076 - Vector((0, 0, 0.036)))).length - 0.026) / 0.01)
    if p.x < 0 and p.y < -0.17 and p.z < 0.06 and not tail:  # paws
        k = max(k, min(1, (0.06 - p.z) / 0.01))
    if tail and math.degrees(a) < -98:
        k = 1
    if p.z > head.z + 0.066 and near < 0.16 and p.y < -0.1 and n.dot(FACE) > 0.35:  # inside its ears
        return Vector((0.62, 0.3, 0.22))
    base = base.lerp(white, max(0, min(1, k + wave * 0.3 * (0 < k < 1))))
    hair = noise.noise(Vector((p.x * 160 + p.z * 40, p.y * 160 + p.z * 40, p.z * 420))) * 0.16 + noise.noise(p * 330) * 0.1
    return base * (1 + hair)


low = lower(joined, "fur", 1450)
low.data.materials.clear()
for o in bpy.context.selected_objects:
    o.select_set(False)
for s in (-1, 1):  # ears that stand up: hollow in front, round behind
    foot = head + ACROSS * s * 0.047 + Vector((0, 0, 0.056)) - FACE * 0.004
    spots = [foot + ACROSS * s * u + FACE * v + Vector((0, 0, w)) for u, v, w in ((-0.034, 0.012, 0.012), (0.034, 0.012, -0.014), (0.014, 0, 0.07), (0, -0.024, -0.002), (0, -0.004, 0.016))]
    faces = [(0, 4, 2), (4, 1, 2), (1, 3, 2), (3, 0, 2)]
    data = bpy.data.meshes.new("ear")
    data.from_pydata(spots, [], faces if s < 0 else [f[::-1] for f in faces])
    link("ear", data).select_set(True)
low.select_set(True)
bpy.context.view_layer.objects.active = low
bpy.ops.object.join()
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.012)
bpy.ops.object.mode_set(mode="OBJECT")
# Each pixel gets the colour of the place on the cat that it covers
pixels = [0.6, 0.35, 0.15, 1.0] * (W * W)
data = low.data
data.calc_loop_triangles()
uv = data.uv_layers.active.data
tri_normals = [v.normal for v in data.vertices]
to_srgb = lambda c: max(0, min(1, c)) ** (1 / 2.2)
for t in data.loop_triangles:
    q = [Vector(uv[i].uv) * W for i in t.loops]
    p = [data.vertices[i].co for i in t.vertices]
    n = [tri_normals[i] for i in t.vertices]
    area = (q[1] - q[0]).cross(q[2] - q[0])
    if abs(area) < 1e-6:
        continue
    for y in range(max(0, int(min(v.y for v in q)) - 2), min(W, int(max(v.y for v in q)) + 3)):
        for x in range(max(0, int(min(v.x for v in q)) - 2), min(W, int(max(v.x for v in q)) + 3)):
            at = Vector((x + 0.5, y + 0.5))
            u = (q[1] - at).cross(q[2] - at) / area
            v = (q[2] - at).cross(q[0] - at) / area
            w = 1 - u - v
            if min(u, v, w) < -0.25:
                continue
            c = ginger(p[0] * u + p[1] * v + p[2] * w, (n[0] * u + n[1] * v + n[2] * w).normalized())
            i = (y * W + x) * 4
            pixels[i:i + 3] = [to_srgb(e) for e in c]
image = bpy.data.images.new("fur", W, W)
image.pixels = pixels
image.pack()
fur = bpy.data.materials.new("fur")
fur.use_nodes = True
nodes = fur.node_tree
shader = next(n for n in nodes.nodes if n.type == "BSDF_PRINCIPLED")
shader.inputs["Roughness"].default_value = 0.95
shader.inputs["Metallic"].default_value = 0
picture = nodes.nodes.new("ShaderNodeTexImage")
picture.image = image
nodes.links.new(picture.outputs["Color"], shader.inputs["Base Color"])
data.materials.append(fur)
# Closed eyes and a nose, on the face
def on_face(across, up, out=0.0012):
    start = head + FACE * 0.2 + ACROSS * across + Vector((0, 0, up))
    hit, at, *_ = low.ray_cast(start, -FACE)
    return at + FACE * out


for s in (-1, 1):
    tube([on_face(s * 0.031 + d, 0.012 - 0.007 * (1 - (d / 0.014) ** 2)) for d in (-0.014, -0.007, 0, 0.007, 0.014)], 0.0021, "paint #2a1711", 5)
nose = [on_face(-0.011, -0.012, 0.005), on_face(0.011, -0.012, 0.005), on_face(0, -0.025, 0.006)]
mesh(nose, [(0, 2, 1)], "gloss #b5695c")
mesh(nose, [(0, 1, 2)], "gloss #b5695c")
for o in [o for o in bpy.data.objects if o.name.startswith(("ground", "frozen", "lumps", "pack", "wall"))]:
    bpy.data.objects.remove(o)
