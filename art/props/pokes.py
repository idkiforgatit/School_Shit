# What comes out when you touch something in the lounge: the cat on its feet, a watering can, and what is at the bottom of a backpack.
import math

import bmesh
import bpy
import shapes
from mathutils import Vector, noise
from shapes import begin, lathe, mesh, paint, tube


def lumps(balls, triangles, voxel=0.0065, soft=5):
    """One skin round many balls: (x, y, z), radius and stretch."""
    b = bmesh.new()
    for at, r, *stretch in balls:
        size = Vector(stretch[0] if stretch else (1, 1, 1))
        for v in bmesh.ops.create_icosphere(b, subdivisions=3, radius=r)["verts"]:
            v.co = v.co * size + Vector(at)
    data = bpy.data.meshes.new(shapes._name)
    b.to_mesh(data)
    b.free()
    thing = bpy.data.objects.new(shapes._name, data)
    bpy.context.collection.objects.link(thing)
    skin = thing.modifiers.new("skin", "REMESH")
    skin.mode, skin.voxel_size = "VOXEL", voxel
    rub = thing.modifiers.new("soft", "SMOOTH")
    rub.iterations, rub.factor = soft, 0.5
    now = lambda: bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    many = now()
    many.calc_loop_triangles()
    thing.modifiers.new("less", "DECIMATE").ratio = min(1, triangles / len(many.loop_triangles))
    done = now()
    thing.modifiers.clear()
    thing.data = done
    done.polygons.foreach_set("use_smooth", [True] * len(done.polygons))
    return thing


# ---------- the cat on its feet, in the same ginger coat as when it is asleep (lounge_soft.py) ----------
begin("cat-up")
line = lambda a, b, r, r2, n: [(tuple(Vector(a).lerp(Vector(b), i / (n - 1))), r + (r2 - r) * i / (n - 1)) for i in range(n)]
head = Vector((0, -0.235, 0.292))
balls = line((0, -0.125, 0.198), (0, 0.13, 0.2), 0.075, 0.074, 9)  # chest to rump
balls += line((0, -0.14, 0.215), head + Vector((0, 0.03, -0.012)), 0.062, 0.05, 5)  # the neck
balls += [(tuple(head), 0.073, (1.08, 0.94, 0.9)), (tuple(head + Vector((0, -0.05, -0.021))), 0.03, (1.2, 0.95, 0.76))]
balls += [(tuple(head + Vector((s * 0.031, -0.024, -0.02))), 0.035) for s in (-1, 1)]  # cheeks
for s in (-1, 1):
    # One pair of legs is a step ahead
    f, b = -0.13 - s * 0.035, 0.125 + s * 0.035
    balls += line((s * 0.043, -0.12, 0.17), (s * 0.042, f, 0.024), 0.042, 0.023, 7) + [((s * 0.042, f - 0.014, 0.02), 0.025, (1, 1.3, 0.78))]
    balls += [((s * 0.046, 0.12, 0.17), 0.055, (0.8, 1.05, 1.25))] + line((s * 0.047, 0.13, 0.13), (s * 0.044, b + 0.012, 0.07), 0.036, 0.024, 4)
    balls += line((s * 0.044, b + 0.012, 0.07), (s * 0.044, b, 0.024), 0.024, 0.022, 4) + [((s * 0.044, b - 0.014, 0.02), 0.025, (1, 1.3, 0.78))]
tail = [Vector(p) for p in ((0, 0.185, 0.225), (0, 0.235, 0.262), (0.004, 0.262, 0.325), (0.012, 0.262, 0.39), (0.03, 0.235, 0.435), (0.05, 0.2, 0.44))]
for a, b in zip(tail, tail[1:]):
    balls += line(a, b, 0.0245, 0.0235, 5)
cat = lumps(balls, 1700)

W = 256


def ginger(p, n):
    wave = noise.noise(p * 14) * 0.9 + noise.noise(p * 40) * 0.25
    q = p - head
    ups = p.y > 0.2 and p.z > 0.2
    legs = p.z < 0.13
    along = p.z * 95 if legs else (p.y + p.z) * 62 if ups else p.y * 62
    stripe = 0.5 + 0.5 * math.sin(along + wave * 1.9)
    base = Vector((0.60, 0.27, 0.085)).lerp(Vector((0.33, 0.115, 0.03)), max(0, min(1, (stripe - 0.6) * 4)) * (0.6 if legs else 1))
    if q.length < 0.1 and p.y < -0.19:  # the face: an M over the eyes
        m = 0.5 + 0.5 * math.sin(q.x * 250 + noise.noise(p * 30) * 1.5)
        base = Vector((0.60, 0.27, 0.085)).lerp(Vector((0.36, 0.13, 0.04)), max(0, (m - 0.6) * 2.5) * (1 if q.z > 0.018 else 0))
    k = 1 - max(0, (p - (head + Vector((0, -0.066, -0.032)))).length - 0.028) / 0.012  # muzzle
    k = max(k, min(1, (0.045 - p.z) / 0.012), 1 - max(0, (p - Vector((0, -0.19, 0.18))).length - 0.045) / 0.02)  # paws, chest
    k = max(k, 1 if ups and p.y < 0.236 and p.z > 0.4 else 0, min(1, (-n.z - 0.45) * 3) if not legs else 0)  # the end of its tail, belly
    base = base.lerp(Vector((0.88, 0.82, 0.72)), max(0, min(1, k + wave * 0.3 * (0 < k < 1))))
    return base * (1 + noise.noise(Vector((p.x * 160, p.y * 160, p.z * 420))) * 0.16 + noise.noise(p * 330) * 0.1)


for s in (-1, 1):  # ears, hollow in front
    foot = head + Vector((s * 0.043, 0.004, 0.049))
    spots = [tuple(foot + Vector((s * u, -v, w))) for u, v, w in ((-0.03, 0.01, 0.011), (0.03, 0.01, -0.012), (0.012, 0, 0.062), (0, -0.022, -0.002), (0, -0.004, 0.014))]
    faces = [(0, 4, 2), (4, 1, 2), (1, 3, 2), (3, 0, 2)]
    data = bpy.data.meshes.new("ear")
    data.from_pydata(spots, [], faces if s < 0 else [f[::-1] for f in faces])
    ear = bpy.data.objects.new("ear", data)
    bpy.context.collection.objects.link(ear)
    ear.select_set(True)
cat.select_set(True)
bpy.context.view_layer.objects.active = cat
bpy.ops.object.join()
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.012)
bpy.ops.object.mode_set(mode="OBJECT")
# Each pixel gets the colour of the place on the cat that it covers
pixels = [0.6, 0.35, 0.15, 1.0] * (W * W)
data = cat.data
data.calc_loop_triangles()
uv = data.uv_layers.active.data
for t in data.loop_triangles:
    q = [Vector(uv[i].uv) * W for i in t.loops]
    p = [data.vertices[i].co for i in t.vertices]
    n = [data.vertices[i].normal for i in t.vertices]
    area = (q[1] - q[0]).cross(q[2] - q[0])
    if abs(area) < 1e-6:
        continue
    for y in range(max(0, int(min(v.y for v in q)) - 2), min(W, int(max(v.y for v in q)) + 3)):
        for x in range(max(0, int(min(v.x for v in q)) - 2), min(W, int(max(v.x for v in q)) + 3)):
            at = Vector((x + 0.5, y + 0.5))
            u, v = (q[1] - at).cross(q[2] - at) / area, (q[2] - at).cross(q[0] - at) / area
            if min(u, v, 1 - u - v) > -0.3:
                w = 1 - u - v
                c = ginger(p[0] * u + p[1] * v + p[2] * w, (n[0] * u + n[1] * v + n[2] * w).normalized())
                pixels[(y * W + x) * 4 : (y * W + x) * 4 + 3] = [max(0, min(1, e)) ** (1 / 2.2) for e in c]
image = bpy.data.images.new("fur", W, W)
image.pixels = pixels
image.pack()
fur = bpy.data.materials.new("fur")
fur.use_nodes = True
shader = next(n for n in fur.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
shader.inputs["Roughness"].default_value = 0.95
picture = fur.node_tree.nodes.new("ShaderNodeTexImage")
picture.image = image
fur.node_tree.links.new(picture.outputs["Color"], shader.inputs["Base Color"])
data.materials.clear()
data.materials.append(fur)


def on_face(x, up, out):
    hit, at, *_ = cat.ray_cast(head + Vector((x, -0.2, up)), Vector((0, 1, 0)))
    return at + Vector((0, -out, 0))


for s in (-1, 1):  # eyes with a slit
    at = on_face(s * 0.029, 0.013, -0.0035)
    lathe([(0, 0), (0.0115, 0), (0.0095, 0.0045), (0.005, 0.0068), (0, 0.0075)], "gloss #7f9a3f", at, 10, (90, 0, s * 14))
    lathe([(0, 0.0055), (0.0068, 0.0066), (0, 0.0086)], "gloss #17110d", at, 8, (90, 0, s * 14))
nose = [tuple(on_face(x, z, 0.003)) for x, z in ((-0.009, -0.013), (0.009, -0.013), (0, -0.0235))]
mesh(nose, [(0, 2, 1), (0, 1, 2)], "gloss #b5695c")

# ---------- a watering can of enamelled steel, its rose to the front ----------
begin("watering-can")
GREEN, STEEL = "gloss #3f6a58", "metal #a9a294"
lathe([(0, 0.004), (0.078, 0.004), (0.084, 0), (0.088, 0.006), (0.088, 0.012), (0.084, 0.018), (0.082, 0.13), (0.086, 0.136), (0.086, 0.142), (0.081, 0.146), (0.077, 0.142), (0.077, 0.02), (0, 0.02)], GREEN, sides=26)
lathe([(0, 0.112), (0.077, 0.112)], "glass #6f8f93", sides=20)
tube([(0, -0.074, 0.03), (0, -0.12, 0.062), (0, -0.165, 0.12), (0, -0.21, 0.186)], [0.018, 0.0155, 0.013, 0.0115], GREEN, 10, round_=3)
lathe([(0.0115, -0.012), (0.014, 0.004), (0.034, 0.03), (0.036, 0.036), (0.032, 0.041), (0, 0.043)], STEEL, (0, -0.214, 0.192), 16, (50, 0, 0))
tube([(0, -0.07, 0.142), (0, -0.05, 0.192), (0, 0.0, 0.214), (0, 0.056, 0.196), (0, 0.108, 0.142), (0, 0.112, 0.085), (0, 0.078, 0.045)], 0.0075, GREEN, 8, round_=4)
tube([(0, -0.122, 0.07), (0, -0.1, 0.1), (0, -0.078, 0.128)], 0.004, STEEL, 6)

# ---------- a rubber duck ----------
begin("duck")
YELLOW, BEAK = "gloss #edb72c", "gloss #d8622a"
body = lumps([((0, 0.004, 0.034), 0.036, (1, 1.25, 0.95)), ((0, 0.045, 0.05), 0.018, (1, 1.2, 0.8)), ((0, 0.062, 0.062), 0.009), ((0, -0.022, 0.05), 0.024), ((0, -0.024, 0.086), 0.0265)]
             + [((s * 0.03, 0.012, 0.042), 0.018, (0.6, 1.35, 0.8)) for s in (-1, 1)], 900, 0.0026, 4)
body.data.materials.clear()
body.data.materials.append(paint(YELLOW))
beak = lumps([((0, -0.052, 0.0815), 0.011, (1.15, 1.1, 0.5)), ((0, -0.06, 0.084), 0.0085, (1.25, 0.9, 0.36))], 160, 0.0015, 3)
beak.data.materials.clear()
beak.data.materials.append(paint(BEAK))
for s in (-1, 1):
    lathe([(0, 0), (0.0036, 0), (0.0026, 0.002), (0, 0.0026)], "gloss #1b1613", (s * 0.0125, -0.0465, 0.0945), 8, (90, 0, s * 26))

# ---------- a sock that has been in there since last year ----------
begin("sock")
WOOL, BAND = "knit #d9d0ba", "knit #a8433a"
leg = [(0.0, 0.05, 0.215), (0.002, 0.05, 0.19), (0.004, 0.05, 0.17), (0.006, 0.049, 0.15), (0.007, 0.047, 0.13), (0.007, 0.046, 0.1), (0.005, 0.044, 0.07)]
foot = [(0.005, 0.044, 0.07), (0.003, 0.034, 0.042), (0.0, 0.01, 0.026), (0, -0.025, 0.021), (0.002, -0.06, 0.02), (0.005, -0.09, 0.019)]
tube(leg[:2], 0.032, WOOL, 12, flat=0.5)
tube(leg[1:3], 0.0315, BAND, 12, flat=0.5)
tube(leg[2:4], 0.031, WOOL, 12, flat=0.5)
tube(leg[3:5], 0.0305, BAND, 12, flat=0.5)
tube(leg[4:], 0.03, WOOL, 12, flat=0.5)
tube(foot, 0.03, WOOL, 12, round_=3, flat=0.62)
tube([(0.005, -0.088, 0.019), (0.006, -0.106, 0.019), (0.007, -0.117, 0.018), (0.007, -0.123, 0.017)], [0.0302, 0.027, 0.019, 0.008], BAND, 12, flat=0.62)
