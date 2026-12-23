"""Builds the low-poly person and its animations, and writes public/models/person.glb.

  blender -b --factory-startup -P art/person.py            (writes the model)
  blender -b --factory-startup -P art/person.py -- shots/  (also renders pictures to check it)

Metres, Z up, facing -Y, standing on the origin. The app picks the parts a look needs
(Tee or Hoodie, one Hair_*) and colours them by material name, so one file dresses everybody.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "person.glb"
FORWARD, UP, RIGHT = Vector((0, -1, 0)), Vector((0, 0, 1)), Vector((1, 0, 0))
FPS = 24

COLORS = {
    "Skin": "#c98a63", "Hair": "#3a231c", "Top": "#efb13c", "Trim": "#cf9630", "Pants": "#3d4f7a", "Cuff": "#5d6f9c",
    "Shoe": "#e2654f", "Sole": "#fbf6ec", "Dark": "#24161a", "Iris": "#5b3622", "Lip": "#9c4a40", "White": "#ffffff", "Cap": "#e2654f",
}

# Joints. Left is +X (the person's own left).
HIPS, WAIST, CHEST, NECK, HEAD = (Vector((0, 0, z)) for z in (0.88, 1.0, 1.15, 1.37, 1.43))
CHIN = 1.405
HEAD_SCALE = 1.14  # a little big, so faces still read at phone size
SHOULDER, ARM_DIR = Vector((0.168, 0.005, 1.318)), Vector((1, 0, -1.15)).normalized()
UPPER_ARM, FORE_ARM, HAND = 0.265, 0.235, 0.16
HIP, KNEE, ANKLE = Vector((0.090, 0, 0.86)), Vector((0.100, -0.004, 0.47)), Vector((0.102, 0.012, 0.085))


def H(x, y, z):
    """A point on the head, measured from the chin, before the head is scaled up."""
    return Vector((x * HEAD_SCALE, 0.01 + (y - 0.01) * HEAD_SCALE, CHIN + z * HEAD_SCALE))


def srgb(code):
    c = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1]


def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_backface_culling = True  # as in the app, so a part facing the wrong way shows here too
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = srgb(COLORS[name])
    bsdf.inputs["Roughness"].default_value = 0.85
    return m


class Shape:
    """Collects vertices with bone weights, and faces with a material name."""

    def __init__(self):
        self.verts, self.weights, self.faces, self.mats = [], [], [], []

    def add(self, points, faces, mat, weights):
        start = len(self.verts)
        self.verts += [Vector(p) for p in points]
        self.weights += [weights] * len(points) if isinstance(weights, dict) else weights
        self.faces += [[start + i for i in f] for f in faces]
        self.mats += [mat] * len(faces)

    def loft(self, rings, mat, weights, closed=False):
        """Skins a list of rings (equal point counts). `weights` may be one per ring. `closed` joins the ends."""
        n, count = len(rings[0]), len(rings)
        faces = [[r * n + i, r * n + (i + 1) % n, (r + 1) % count * n + (i + 1) % n, (r + 1) % count * n + i]
                 for r in range(count if closed else count - 1) for i in range(n)]
        if not closed:
            faces += [list(reversed(range(n))), [(count - 1) * n + i for i in range(n)]]
        per_point = weights if isinstance(weights, dict) else [w for w in weights for _ in range(n)]
        self.add([p for ring in rings for p in ring], faces, mat, per_point)

    def tube(self, rows, mat="Skin", n=12, sub=3, square=1.0):
        """A smooth tube through `rows` of (center, half width along u, front, back, weights[, u, v])."""
        rows = [r if len(r) == 7 else (*r, RIGHT, -FORWARD) for r in rows]
        rings, weights = [], []
        for i in range(len(rows) - 1):
            a, b, c, d = rows[max(i - 1, 0)], rows[i], rows[i + 1], rows[min(i + 2, len(rows) - 1)]
            for j in range(sub if i < len(rows) - 2 else sub + 1):
                k = j / sub
                curve = lambda f: spline(f(a), f(b), f(c), f(d), k)
                u, v = (b[m].lerp(c[m], k).normalized() for m in (5, 6))
                rings.append(oval(curve(lambda r: Vector(r[0])), *(curve(lambda r, m=m: r[m]) for m in (1, 2, 3)), n, square, u, v))
                weights.append(mix(b[4], c[4], k))
        self.loft(rings, mat, weights)

    def blob(self, center, radii, mat, weights, n=10, rows=6):
        """An egg shape."""
        c, (a, b, h) = Vector(center), radii
        self.loft([oval(c - UP * h * math.cos(t), a * math.sin(t), b * math.sin(t), b * math.sin(t), n, 1)
                   for t in (math.pi * (i + 0.35) / (rows - 0.3) for i in range(rows))], mat, weights)

    def object(self, name, fix=True):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        names = sorted(set(self.mats))
        for m in names:
            mesh.materials.append(material(m))
        mesh.polygons.foreach_set("material_index", [names.index(m) for m in self.mats])
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(ob)
        if fix:
            select(ob)
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.mesh.normals_make_consistent(inside=False)
            bpy.ops.object.mode_set(mode="OBJECT")
        return ob

    def fused(self, name, voxel, faces, smooth=4):
        """All parts melted into one clean surface of about `faces` quads, with the weights carried over."""
        ob = self.object(name)
        remesh = ob.modifiers.new("Melt", "REMESH")
        remesh.mode, remesh.voxel_size = "VOXEL", voxel
        soft = ob.modifiers.new("Soften", "SMOOTH")
        soft.factor, soft.iterations = 0.5, smooth
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        ob.modifiers.clear()
        ob.data = mesh
        select(ob)
        bpy.ops.object.quadriflow_remesh(mode="FACES", target_faces=faces, seed=1)
        ob.data.materials.clear()
        ob.data.materials.append(material(self.mats[0]))
        near = KDTree(len(self.verts))
        for i, v in enumerate(self.verts):
            near.insert(v, i)
        near.balance()
        out = Shape()
        for v in ob.data.vertices:
            found = [(self.weights[i], 1 / (d + 0.004) ** 2) for _, i, d in near.find_n(v.co, 10)]
            total = sum(k for _, k in found)
            w = {}
            for bones, k in found:
                for bone, value in bones.items():
                    w[bone] = w.get(bone, 0) + value * k / total
            out.weights.append(w)
        out.verts = [v.co.copy() for v in ob.data.vertices]
        out.faces = [list(p.vertices) for p in ob.data.polygons]
        out.mats = [self.mats[0]] * len(out.faces)
        bpy.data.objects.remove(ob)
        return out

    def merge(self, other):
        start = len(self.verts)
        self.verts += other.verts
        self.weights += other.weights
        self.faces += [[start + i for i in f] for f in other.faces]
        self.mats += other.mats
        return self

    def build(self, name, arm, sharp=38, fix=True):
        """The finished mesh on the skeleton. Edges sharper than `sharp` degrees stay crisp, the rest shades softly."""
        ob = self.object(name, fix)
        for i, w in enumerate(self.weights):
            top = sorted(w.items(), key=lambda kv: -kv[1])[:4]
            total = sum(v for _, v in top)
            for bone, value in top:
                if value / total > 0.01:
                    (ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)).add([i], value / total, "REPLACE")
        ob.data.shade_smooth()
        ob.data.set_sharp_from_angle(angle=math.radians(sharp))
        ob.parent = arm
        ob.modifiers.new("Armature", "ARMATURE").object = arm
        return ob


def select(ob):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


def spline(a, b, c, d, k):
    return b + (c - a) * (0.5 * k) + (a * 2 - b * 5 + c * 4 - d) * (0.5 * k * k) + (b * 3 - a - c * 3 + d) * (0.5 * k ** 3)


def mix(a, b, k):
    return {bone: a.get(bone, 0) * (1 - k) + b.get(bone, 0) * k for bone in {*a, *b}}


def oval(center, a, front, back, n=12, square=0.85, u=RIGHT, v=-FORWARD):
    """A ring of points: `a` half width along u, `front`/`back` half depth along -v/+v."""
    out = []
    for i in range(n):
        t = 2 * math.pi * (i + 0.5) / n
        c, s = math.cos(t), math.sin(t)
        c, s = math.copysign(abs(c) ** square, c), math.copysign(abs(s) ** square, s)
        out.append(Vector(center) + u * a * c + v * (back if s > 0 else front) * s)
    return out


# ---------------------------------------------------------------- head

def build_head(arm):
    on_head = {"head": 1}
    s = Shape()
    egg = lambda c, r, **kw: s.blob(H(*c), [v * HEAD_SCALE for v in r], "Skin", on_head, **kw)
    egg((0, 0.008, 0.185), (0.112, 0.122, 0.118), n=18, rows=11)
    s.tube([(H(0, 0, z), a * HEAD_SCALE, f * HEAD_SCALE, b * HEAD_SCALE, on_head) for z, a, f, b in [
        (0.002, 0.034, 0.090, -0.034), (0.022, 0.064, 0.106, 0.020), (0.058, 0.090, 0.113, 0.080),
        (0.108, 0.106, 0.115, 0.112), (0.165, 0.112, 0.113, 0.122)]], n=18, square=0.92)
    egg((0, -0.086, 0.014), (0.028, 0.020, 0.015))
    s.tube([(H(0, y, z), r * HEAD_SCALE, d * HEAD_SCALE, d * HEAD_SCALE, on_head) for y, z, r, d in
            [(-0.102, 0.158, 0.007, 0.012), (-0.111, 0.128, 0.009, 0.014), (-0.119, 0.106, 0.012, 0.015), (-0.112, 0.094, 0.010, 0.010)]], n=8)
    egg((0, -0.129, 0.104), (0.0135, 0.0125, 0.0115))
    for side in (-1, 1):
        egg((side * 0.054, -0.064, 0.084), (0.040, 0.034, 0.034))
        egg((side * 0.0125, -0.118, 0.099), (0.0095, 0.011, 0.008))
        egg((side * 0.114, 0.012, 0.134), (0.012, 0.021, 0.034))
        egg((side * 0.112, 0.004, 0.108), (0.010, 0.011, 0.012))
    s.tube([(Vector((0, y, z)), a, a, a * 1.06, w) for z, a, y, w in [
        (1.315, 0.072, 0.014, {"chest": 1}), (1.355, 0.058, 0.012, {"chest": 0.6, "neck": 0.4}),
        (1.395, 0.054, 0.012, {"neck": 1}), (1.46, 0.056, 0.012, on_head)]], n=14)
    head = s.fused("Head", 0.0062, 980, 6)
    skin = BVHTree.FromPolygons(head.verts, head.faces)
    head.build("Head", arm, 60)

    # The features are thin patches that follow the skin
    face = Shape()

    def on_face(x, z, lift):
        p = H(x, 0, z)
        hit = skin.ray_cast(Vector((p.x, -1, p.z)), Vector((0, 1, 0)))[0]
        return hit + FORWARD * lift

    def patch(points, faces, mat, bones, lift):
        flat = []
        for f in faces:  # turned so they face forward
            area = sum(points[a][0] * points[b][1] - points[b][0] * points[a][1] for a, b in zip(f, [*f[1:], f[0]]))
            flat.append(f if area > 0 else f[::-1])
        face.add([on_face(x, z, lift) for x, z in points], flat, mat, bones)

    def disc(cx, cz, w, h, mat, lift, n=14, bones=None):
        points = [(cx, cz)] + [(cx + w * k * math.cos(t), cz + h * k * math.sin(t))
                               for k in (0.55, 1) for t in (2 * math.pi * i / n for i in range(n))]
        faces = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
        faces += [[1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n] for i in range(n)]
        patch(points, faces, mat, bones or {"eyes": 1}, lift)

    def stroke(line, mat, lift, bones):
        """A line of (x, z, half thickness)."""
        n = len(line)
        points = [(x, z + t) for x, z, t in line] + [(x, z - t) for x, z, t in line]
        patch(points, [[i, i + 1, n + i + 1, n + i] for i in range(n - 1)], mat, bones, lift)

    for side in (-1, 1):
        cx, cz = side * 0.0455, 0.139
        disc(cx, cz, 0.0185, 0.0185, "White", 0.0016)
        disc(cx - side * 0.0022, cz - 0.0004, 0.0138, 0.0158, "Iris", 0.0026)
        disc(cx - side * 0.0022, cz - 0.0004, 0.0092, 0.0112, "Dark", 0.0034)
        disc(cx + 0.0028, cz + 0.0060, 0.0040, 0.0045, "White", 0.0044, 8)
        lid = [(cx + side * 0.0205 * math.cos(t), cz + 0.0200 * math.sin(t), 0.0010 + 0.0022 * math.sin(max(0, min(1, k * 1.15)) * math.pi * 0.62))
               for k, t in ((k, math.radians(168 - 160 * k)) for k in (i / 8 for i in range(9)))]
        stroke(lid + [(cx + side * 0.0245, cz + 0.0062, 0.0006)], "Dark", 0.0040, {"eyes": 1})
        stroke([(side * x, z, t) for x, z, t in
                [(0.024, 0.1745, 0.0026), (0.034, 0.1790, 0.0040), (0.047, 0.1812, 0.0040), (0.060, 0.1785, 0.0030), (0.071, 0.1725, 0.0010)]],
               "Hair", 0.0040, on_head)
    stroke([(x, 0.0525 + 0.0105 * (abs(x) / 0.027) ** 2, 0.0008 + 0.0030 * (1 - (abs(x) / 0.0275) ** 2)) for x in
            (i * 0.0045 for i in range(-6, 7))], "Lip", 0.0022, on_head)
    face.build("Face", arm, 180, fix=False)


# ---------------------------------------------------------------- hair

SKULL, SKULL_R = Vector((0, 0.008, 0.185)), Vector((0.112, 0.122, 0.118))


def scalp(phi, theta, lift):
    """A point over the skull. phi: 0 front, 90 their left, 180 back. theta: 0 crown, 90 ear height."""
    p, t = math.radians(phi), math.radians(theta)
    r = SKULL_R + Vector((lift, lift, lift))
    return SKULL + Vector((r.x * math.sin(t) * math.sin(p), -r.y * math.sin(t) * math.cos(p), r.z * math.cos(t)))


def table(rows):
    def at(phi):
        a = abs((phi + 180) % 360 - 180)
        for (a0, v0), (a1, v1) in zip(rows, rows[1:]):
            if a <= a1:
                return v0 + (v1 - v0) * (a - a0) / (a1 - a0)
        return rows[-1][1]
    return at


HAIRLINE = table([(0, 56), (28, 58), (46, 68), (58, 92), (68, 104), (78, 98), (88, 84), (102, 90), (118, 112), (180, 122)])


def shell(s, thick, line=HAIRLINE, n=26, rows=7):
    """The hair close to the head. It thins out at the hairline, so it grows out of the skin."""
    rings = []
    for r in range(rows + 1):
        k = 0.06 + 0.94 * r / rows
        rings.append([H(*scalp(360 * i / n, line(360 * i / n) * k, 0.001 + thick * (1 - k ** 5))) for i in range(n)])
    faces = [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i] for r in range(rows) for i in range(n)]
    s.add([p for ring in rings for p in ring], [list(reversed(range(n))), *faces], "Hair", {"head": 1})


def strand(s, points, width, thick, tip=0.10, mat="Hair"):
    """A chunky lock through `points` (from the chin, unscaled): narrow at the root, full, then a tip."""
    pts, count = [Vector(p) for p in points], 9
    path = []
    for i in range(count):
        t = i / (count - 1) * (len(pts) - 1)
        j = min(int(t), len(pts) - 2)
        path.append(spline(pts[max(j - 1, 0)], pts[j], pts[j + 1], pts[min(j + 2, len(pts) - 1)], t - j))
    rings = []
    for i, p in enumerate(path):
        k = i / (count - 1)
        ahead = (path[min(i + 1, count - 1)] - path[max(i - 1, 0)]).normalized()
        out = p - (SKULL if p.z > SKULL.z else Vector((0, 0.01, p.z)))
        out = (out - ahead * out.dot(ahead)).normalized()
        side = ahead.cross(out)
        size = (0.5 + 0.5 * min(1, k / 0.3)) * (1 - (1 - tip) * max(0, (k - 0.45) / 0.55) ** 1.5)
        w, h = width * size, thick * size
        rings.append([H(*(p + side * w * a + out * h * b)) for a, b in ((-1, 0), (-0.55, 0.72), (0.1, 1), (0.7, 0.6), (1, 0), (0, -0.55))])
    s.loft(rings, mat, {"head": 1})


def build_hair(arm):
    rnd = random.Random(7)
    jig = lambda v: rnd.uniform(-v, v)
    over = lambda *rows: [scalp(*r) for r in rows]

    def sides(s, start=82, end=278, gap=17, up=6, thick=0.014):
        """Short locks combed down the sides and back."""
        for i in range(int((end - start) / gap) + 1):
            phi = start + i * gap + jig(3)
            low = HAIRLINE(phi)
            strand(s, over((phi - 8, 26, 0.012), (phi - 3, 50, 0.020), (phi, low * 0.80, 0.016), (phi + jig(5), low + up + jig(4), 0.004)), 0.024, thick)

    short = Shape()
    shell(short, 0.016)
    sides(short)
    for phi in range(-62, 63, 18):  # combed forward and to one side, into a fringe
        a = phi + jig(4)
        strand(short, over((a * 0.5 + 24, 10, 0.020), (a * 0.9 + 16, 30, 0.036), (a + 6, 50, 0.034), (a - 8, 66 + abs(phi) * 0.16 + jig(4), 0.012)), 0.027, 0.020)
    for phi in (-75, -20, 40, 100, 165, 225):  # volume on top
        strand(short, over((phi + 60, 6, 0.016), (phi + 25, 16, 0.036), (phi, 30, 0.036), (phi - 14, 44, 0.018)), 0.028, 0.020)
    short.build("Hair_short", arm)

    long = Shape()
    shell(long, 0.018)
    for side in (-1, 1):
        # two locks frame the face, from a parting a little off the middle
        strand(long, [*over((side * 14 + 10, 14, 0.012), (side * 34, 40, 0.026), (side * 56, 66, 0.026)),
                      (side * 0.128, -0.062, 0.115), (side * 0.124, -0.070, 0.030), (side * 0.098, -0.106, -0.060)], 0.026, 0.017)
        strand(long, [*over((side * 30 + 8, 10, 0.012), (side * 58, 36, 0.026), (side * 76, 70, 0.026)),
                      (side * 0.140, -0.028, 0.100), (side * 0.140, -0.030, 0.000), (side * 0.116, -0.092, -0.105)], 0.032, 0.019)
    for i in range(11):  # and the rest falls down the back
        phi = 82 + i * 19.6
        out = math.radians(phi)
        x, y = math.sin(out), -math.cos(out)
        end = -0.030 - 0.115 * max(0, y) ** 0.7 + jig(0.012)
        strand(long, [*over((phi, 10, 0.012), (phi, 42, 0.024), (phi, 78, 0.024)),
                      (x * 0.142, 0.012 + y * 0.138, 0.080), (x * 0.140, 0.016 + y * 0.140, end * 0.45 + 0.02), (x * 0.122, 0.020 + y * 0.122, end)], 0.036, 0.020, 0.22)
    long.build("Hair_long", arm)

    bun = Shape()
    shell(bun, 0.013)
    for i in range(20):  # everything is pulled up to the knot
        phi = i * 18
        low = HAIRLINE(phi)
        strand(bun, over((phi, low * 0.97, 0.001), (phi, low * 0.72, 0.012), (phi + 3, low * 0.42, 0.013), (phi + 8, 12, 0.012)), 0.020, 0.008, 0.5)
    knot = Vector((0, 0.030, 0.345))
    bun.blob(H(*knot), [v * HEAD_SCALE for v in (0.044, 0.044, 0.038)], "Hair", {"head": 1}, 12, 7)
    for i in range(3):  # wound strands
        a = math.radians(i * 60)
        u, v = Vector((math.cos(a), math.sin(a), 0.45)).normalized(), Vector((-math.sin(a), math.cos(a), 0.25)).normalized()
        ring = []
        for j in range(16):
            t = 2 * math.pi * j / 16
            out = u * math.cos(t) + v * math.sin(t)
            size = 0.013 + 0.003 * math.sin(t * 2 + i)
            ring.append([H(*(knot + out * (0.041 + size * math.cos(q)) + u.cross(v) * size * 1.15 * math.sin(q))) for q in (2 * math.pi * m / 6 for m in range(6))])
        bun.loft(ring, "Hair", {"head": 1}, closed=True)
    for side in (-1, 1):
        strand(bun, [*over((side * 40, 60, 0.004), (side * 56, 76, 0.012)), (side * 0.118, -0.062, 0.105), (side * 0.106, -0.072, 0.058)], 0.009, 0.007)
    bun.build("Hair_bun", arm)

    cap = Shape()
    shell(cap, 0.012)
    sides(cap, 100, 260, 16, 9, 0.013)
    for side in (-1, 1):
        strand(cap, over((side * 62, 60, 0.008), (side * 66, 84, 0.012), (side * 68, 112, 0.004)), 0.018, 0.010)
    for phi in (-34, -12, 12):
        strand(cap, over((phi + 10, 44, 0.010), (phi + 2, 58, 0.020), (phi - 10, 74, 0.010)), 0.022, 0.012)
    crown = [(0.206, 0.137, 0.140, 0.150), (0.236, 0.138, 0.141, 0.151), (0.276, 0.130, 0.130, 0.143), (0.312, 0.104, 0.102, 0.116), (0.334, 0.064, 0.062, 0.074), (0.342, 0.016, 0.016, 0.020)]
    n = 24
    rings = [oval(H(0, 0.006, h), a * HEAD_SCALE, f * HEAD_SCALE, b * HEAD_SCALE, n, 0.95) for h, a, f, b in crown]
    for ring in rings[1:-1]:  # six panels with a seam between them
        for i in range(0, n, 4):
            ring[i] = ring[i].lerp(H(0, 0.006, 0.2), 0.022)
    cap.loft(rings, "Cap", {"head": 1})
    cap.blob(H(0, 0.006, 0.344), [0.013, 0.013, 0.008], "Cap", {"head": 1}, 8, 4)
    band = [oval(H(0, 0.006, h), 0.140 * HEAD_SCALE, 0.143 * HEAD_SCALE, 0.153 * HEAD_SCALE, n, 0.95) for h in (0.202, 0.214)]
    cap.loft(band, "Cap", {"head": 1})
    wide, deep = 12, 4  # the brim bends down at the sides
    grid = lambda drop: [H(0.132 * math.sin(a) * (1 + 0.02 * v), 0.006 - 0.136 * math.cos(a) - 0.098 * v * math.cos(a) ** 0.8,
                           0.212 - 0.026 * math.sin(a) ** 2 - 0.022 * v - drop)
                         for v in (j / deep for j in range(deep + 1)) for a in (math.radians(-68 + 136 * i / wide) for i in range(wide + 1))]
    w, low = wide + 1, (wide + 1) * (deep + 1)
    faces = []
    for j in range(deep):
        for i in range(wide):
            q = [j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i]
            faces += [q, [low + v for v in reversed(q)]]
    edge = [j * w for j in range(deep + 1)] + [deep * w + i for i in range(1, w)] + [j * w + wide for j in range(deep - 1, -1, -1)] + list(range(wide - 1, 0, -1))
    faces += [[a, b, low + b, low + a] for a, b in zip(edge, [*edge[1:], edge[0]])]
    cap.add(grid(0) + grid(0.007), faces, "Cap", {"head": 1})
    cap.build("Hair_cap", arm)


# ---------------------------------------------------------------- arms and hands

def arm_frame(side):
    d = (ARM_DIR * Vector((side, 1, 1))).normalized()
    return SHOULDER * Vector((side, 1, 1)), d, FORWARD.cross(d) * side  # shoulder, down the arm, away from the body


def build_arms(arm):
    bare, hands = Shape(), Shape()
    for side, tag in ((1, "L"), (-1, "R")):
        upper, fore, hand = {f"upperArm{tag}": 1}, {f"foreArm{tag}": 1}, {f"hand{tag}": 1}
        shoulder, d, away = arm_frame(side)
        palm = -away
        ring = lambda t, wide, deep, w, f=0: (shoulder + d * t + FORWARD * f, wide, deep, deep, w, FORWARD, palm)
        end = UPPER_ARM + FORE_ARM
        wrist = [ring(0.440, 0.0290, 0.0270, fore), ring(0.482, 0.0235, 0.0205, mix(fore, hand, 0.25)), ring(end + 0.010, 0.0260, 0.0190, mix(fore, hand, 0.75)),
                 ring(end + 0.038, 0.0370, 0.0185, hand, 0.002), ring(end + 0.068, 0.0405, 0.0170, hand, 0.002), ring(end + 0.090, 0.0375, 0.0125, hand, 0.001)]
        hands.tube(wrist, n=10, sub=2, square=0.85)
        bare.tube([ring(0.080, 0.042, 0.042, upper), ring(0.150, 0.043, 0.043, upper), ring(0.225, 0.037, 0.037, mix(upper, fore, 0.12)), ring(0.268, 0.0355, 0.0355, mix(upper, fore, 0.5)),
                   ring(0.315, 0.0385, 0.0385, mix(upper, fore, 0.92)), ring(0.385, 0.0345, 0.0340, fore), *wrist], n=10, sub=2, square=0.92)
        base = shoulder + d * end
        for s in (bare, hands):
            for i, length in enumerate((0.056, 0.070, 0.075, 0.067)):  # little finger to first finger
                p = base + d * 0.078 + FORWARD * (-0.0300 + i * 0.0204)
                rows, bend = [(p, 0.0102, 0.0108, 0.0108, hand, FORWARD, palm)], 0
                for part, more in ((0.42, 10), (0.33, 20), (0.25, 18)):  # relaxed, curling to the palm
                    bend += more
                    a = math.radians(bend)
                    p = p + (d * math.cos(a) + palm * math.sin(a) + FORWARD * (i - 1.5) * 0.05) * length * part
                    size = 0.0100 - 0.0009 * len(rows)
                    rows.append((p, size, size, size, hand, FORWARD, (palm * math.cos(a) - d * math.sin(a)).normalized()))
                s.tube(rows, n=6, sub=1)
            p = base + d * 0.018 + FORWARD * 0.018 + palm * 0.004
            rows = [(p, 0.0150, 0.0150, 0.0150, hand, d, palm)]
            for step, size in (((0.62, 0.74, 0.20), 0.0135), ((0.80, 0.52, 0.26), 0.0115), ((0.92, 0.28, 0.24), 0.0085)):
                p = p + (d * step[0] + FORWARD * step[1] + palm * step[2]) * 0.028
                rows.append((p, size, size, size, hand, d, palm))
            s.tube(rows, n=6, sub=1)
    bare.build("Arms", arm, 60)
    hands.build("Hands", arm, 60)


# ---------------------------------------------------------------- clothes

def band(s, center, u, v, a, front, back, height, mat, weights, puff=0.004, n=20):
    """A ribbed edge: a short tube, a little thicker in the middle."""
    along = u.cross(v).normalized()
    s.loft([oval(Vector(center) + along * height * k, a + puff * p, front + puff * p, back + puff * p, n, 0.92, u, v)
            for k, p in ((-0.5, -0.8), (-0.42, 0.6), (0, 1), (0.42, 0.6), (0.5, -0.8))], mat, weights)


def rim(s, points, thick, mat, weights):
    """A round cord through a closed loop of points."""
    n, rings = len(points), []
    middle = sum(points, Vector()) / n
    for p in points:
        out = Vector((p.x - middle.x, p.y - middle.y, 0)).normalized()
        rings.append([p + (out * math.cos(q) + UP * math.sin(q)) * thick for q in (2 * math.pi * i / 6 for i in range(6))])
    s.loft(rings, mat, weights, closed=True)


HEM, WAISTED, BELLY = {"hips": 1}, {"hips": 0.35, "spine": 0.65}, {"spine": 0.75, "chest": 0.25}


def torso(s, wide, rows):
    s.tube([(Vector((0, 0.006, z)), a + wide, f + wide, b + wide, w) for z, a, f, b, w in rows], "Top", 20, 3, 0.88)


def build_tee(arm):
    s, chest = Shape(), {"chest": 1}
    torso(s, 0, [
        (0.842, 0.180, 0.118, 0.128, HEM), (0.900, 0.177, 0.116, 0.125, mix(HEM, WAISTED, 0.25)), (0.985, 0.162, 0.108, 0.108, WAISTED),
        (1.085, 0.162, 0.113, 0.104, BELLY), (1.180, 0.174, 0.121, 0.112, chest), (1.255, 0.178, 0.114, 0.116, chest),
        (1.315, 0.158, 0.092, 0.104, chest), (1.358, 0.112, 0.070, 0.086, chest), (1.382, 0.074, 0.060, 0.074, {"chest": 0.8, "neck": 0.2})])
    trim = Shape()
    for side, tag in ((1, "L"), (-1, "R")):
        upper = {f"upperArm{tag}": 1}
        shoulder, d, away = arm_frame(side)
        flat = Vector((side, 0, -0.35)).normalized()
        across = lambda k: FORWARD.cross(flat.lerp(d, k).normalized()) * side
        s.tube([(Vector((side * 0.085, 0.004, 1.310)), 0.050, 0.052, 0.052, chest, FORWARD, -across(0)),
                (Vector((side * 0.138, 0.004, 1.306)), 0.060, 0.058, 0.058, mix(chest, upper, 0.25), FORWARD, -across(0.3)),
                (shoulder + d * 0.030, 0.066, 0.060, 0.060, mix(chest, upper, 0.7), FORWARD, -across(0.8)),
                (shoulder + d * 0.095, 0.066, 0.060, 0.060, upper, FORWARD, -away),
                (shoulder + d * 0.178, 0.069, 0.062, 0.062, upper, FORWARD, -away)], "Top", 14)
        band(trim, shoulder + d * 0.176, FORWARD, -away, 0.066, 0.059, 0.059, 0.016, "Trim", upper)
    tee = s.fused("Tee", 0.0085, 640, 4)
    band(trim, (0, 0.006, 0.846), RIGHT, -FORWARD, 0.177, 0.115, 0.125, 0.018, "Trim", HEM, n=24)
    rim(trim, [Vector((0.072 * math.cos(t), 0.010 + (0.071 if math.sin(t) > 0 else 0.063) * math.sin(t), 1.380 + 0.012 * math.sin(t)))
               for t in (2 * math.pi * i / 20 for i in range(20))], 0.0095, "Trim", {"chest": 0.8, "neck": 0.2})
    tee.merge(trim).build("Tee", arm)


def build_hoodie(arm):
    s, chest = Shape(), {"chest": 1}
    torso(s, 0.008, [
        (0.866, 0.164, 0.106, 0.116, HEM), (0.892, 0.182, 0.122, 0.130, HEM), (0.930, 0.184, 0.124, 0.130, mix(HEM, WAISTED, 0.5)), (1.000, 0.170, 0.116, 0.114, WAISTED),
        (1.090, 0.168, 0.118, 0.108, BELLY), (1.180, 0.178, 0.124, 0.114, chest), (1.255, 0.180, 0.116, 0.118, chest),
        (1.315, 0.160, 0.094, 0.106, chest), (1.360, 0.114, 0.074, 0.090, chest), (1.386, 0.080, 0.064, 0.080, {"chest": 0.8, "neck": 0.2})])
    extra = Shape()
    for side, tag in ((1, "L"), (-1, "R")):
        upper, fore = {f"upperArm{tag}": 1}, {f"foreArm{tag}": 1}
        shoulder, d, away = arm_frame(side)
        flat = Vector((side, 0, -0.35)).normalized()
        across = lambda k: FORWARD.cross(flat.lerp(d, k).normalized()) * side
        end = UPPER_ARM + FORE_ARM
        s.tube([(Vector((side * 0.085, 0.004, 1.308)), 0.056, 0.058, 0.058, chest, FORWARD, -across(0)),
                (Vector((side * 0.138, 0.004, 1.304)), 0.066, 0.063, 0.063, mix(chest, upper, 0.25), FORWARD, -across(0.3)),
                (shoulder + d * 0.030, 0.071, 0.065, 0.065, mix(chest, upper, 0.7), FORWARD, -across(0.8)),
                (shoulder + d * 0.110, 0.066, 0.062, 0.062, upper, FORWARD, -away), (shoulder + d * 0.200, 0.060, 0.058, 0.058, mix(upper, fore, 0.08), FORWARD, -away),
                (shoulder + d * 0.265, 0.058, 0.055, 0.055, mix(upper, fore, 0.5), FORWARD, -away), (shoulder + d * 0.330, 0.058, 0.055, 0.055, mix(upper, fore, 0.94), FORWARD, -away),
                (shoulder + d * 0.410, 0.055, 0.052, 0.052, fore, FORWARD, -away), (shoulder + d * (end - 0.052), 0.056, 0.053, 0.053, fore, FORWARD, -away),
                (shoulder + d * (end - 0.030), 0.040, 0.038, 0.038, fore, FORWARD, -away)], "Top", 14)
        band(extra, shoulder + d * (end - 0.014), FORWARD, -away, 0.034, 0.031, 0.031, 0.042, "Trim", mix(fore, {f"hand{tag}": 1}, 0.15), 0.005, 16)
        cord = [Vector((side * x, y, z)) for x, y, z in [(0.040, -0.074, 1.368), (0.043, -0.098, 1.338), (0.045, -0.117, 1.290), (0.046, -0.1265, 1.235)]]
        extra.tube([(p, 0.0042, 0.0042, 0.0042, chest) for p in cord], "White", 6)
        extra.blob(cord[-1], (0.0065, 0.0065, 0.011), "White", chest, 6, 4)
    # the hood lies folded on the back, and its edge runs round the neck to the front
    path = []
    for i in range(15):
        t = math.radians(-74 + i * (328 / 14))
        x, y = math.cos(t), math.sin(t)
        back = max(0, y)
        size = (0.021 + 0.030 * back ** 1.3) * (0.7 if i in (0, 14) else 1)
        center = Vector((x * (0.088 + 0.016 * back), 0.008 + y * (0.070 + 0.056 * back), 1.374 - 0.012 * (1 - y) + 0.010 * back))
        path.append((center, size * 1.15, size, size, {"chest": 0.85, "neck": 0.15}, UP, Vector((x, y, 0)).normalized()))
    s.tube(path, "Top", 10, 2)
    s.blob((0, 0.128, 1.300), (0.078, 0.034, 0.070), "Top", chest, 14, 8)
    hoodie = s.fused("Hoodie", 0.0085, 900, 3)
    band(extra, (0, 0.006, 0.858), RIGHT, -FORWARD, 0.170, 0.112, 0.122, 0.052, "Trim", HEM, 0.006, 24)
    skin = BVHTree.FromPolygons(hoodie.verts, hoodie.faces)
    # the pocket follows the belly
    rows = [(0.905, 0.112), (0.930, 0.118), (0.960, 0.106), (0.995, 0.086), (1.022, 0.074)]
    grid = []
    for lift in (0.010, -0.010):
        for z, half in rows:
            for i in range(7):
                x = half * (i / 3 - 1)
                hit = skin.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
                grid.append(hit + FORWARD * (lift if 0 < i < 6 else min(lift, 0.004)))
    quads = [[r * 7 + i, r * 7 + i + 1, (r + 1) * 7 + i + 1, (r + 1) * 7 + i] for r in range(4) for i in range(6)]
    ring = [*range(7), *(r * 7 + 6 for r in range(1, 5)), *range(33, 27, -1), *(r * 7 for r in range(3, 0, -1))]
    extra.add(grid, quads + [[35 + i for i in reversed(q)] for q in quads] + [[a, 35 + a, 35 + b, b] for a, b in zip(ring, [*ring[1:], ring[0]])],
              "Trim", [mix(HEM, WAISTED, (z - 0.89) / 0.13) for _ in (0, 1) for z, _ in rows for _ in range(7)])
    hoodie.merge(extra).build("Hoodie", arm)


def build_jeans(arm):
    s, extra = Shape(), Shape()
    s.tube([(Vector((0, 0.005, z)), a, f, b, HEM) for z, a, f, b in [
        (0.955, 0.132, 0.086, 0.088), (0.900, 0.150, 0.098, 0.106), (0.850, 0.160, 0.102, 0.118), (0.800, 0.150, 0.094, 0.112), (0.770, 0.105, 0.064, 0.080)]], "Pants", 18, 3, 0.9)
    for side, tag in ((1, "L"), (-1, "R")):
        flip = Vector((side, 1, 1))
        thigh, shin = {f"thigh{tag}": 1}, {f"shin{tag}": 1}
        hip, knee, ankle = (p * flip for p in (HIP, KNEE, ANKLE))
        at = lambda k: hip.lerp(knee, k) if k < 1 else knee.lerp(ankle, k - 1)
        s.tube([(at(k), r, r * f, r * b, w) for k, r, f, b, w in [
            (-0.06, 0.072, 1.0, 1.1, HEM), (0.08, 0.080, 1.05, 1.2, mix(HEM, thigh, 0.5)), (0.24, 0.079, 1.06, 1.12, mix(HEM, thigh, 0.92)), (0.55, 0.074, 1.02, 1.02, thigh),
            (0.86, 0.066, 1.0, 1.0, mix(thigh, shin, 0.12)), (1.00, 0.064, 1.04, 1.0, mix(thigh, shin, 0.5)), (1.14, 0.064, 1.0, 1.06, mix(thigh, shin, 0.9)),
            (1.42, 0.066, 0.98, 1.16, shin), (1.72, 0.065, 1.0, 1.12, shin), (1.92, 0.067, 1.04, 1.10, shin)]], "Pants", 14)
        band(extra, at(1.88) + Vector((0, 0.003, 0)), RIGHT, -FORWARD, 0.066, 0.069, 0.073, 0.034, "Cuff", shin, 0.005, 16)
    jeans = s.fused("Jeans", 0.0085, 700, 4)
    skin = BVHTree.FromPolygons(jeans.verts, jeans.faces)
    for side in (-1, 1):  # back pockets
        outline = [(-0.034, 0.868), (0.034, 0.868), (0.032, 0.812), (0, 0.798), (-0.032, 0.812)]
        out, low = [], []
        for x, z in outline:
            hit = skin.ray_cast(Vector((side * 0.078 + x, 1, z)), Vector((0, -1, 0)))[0]
            out.append(hit - FORWARD * 0.005)
            low.append(hit + FORWARD * 0.006)
        extra.add(low + out, [[5, 6, 7, 8, 9], [4, 3, 2, 1, 0]] + [[i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i] for i in range(5)], "Cuff", HEM)
    jeans.merge(extra).build("Jeans", arm)


def build_shoes(arm):
    shoes = Shape()
    # heel to toe: y, half width, height of the shoe there
    slices = [(0.082, 0.026, 0.066), (0.066, 0.036, 0.092), (0.030, 0.040, 0.104), (-0.010, 0.040, 0.098), (-0.050, 0.043, 0.080),
              (-0.095, 0.048, 0.062), (-0.135, 0.047, 0.052), (-0.162, 0.038, 0.044), (-0.176, 0.024, 0.036)]
    for side, tag in ((1, "L"), (-1, "R")):
        bones = {f"foot{tag}": 1}
        bend = lambda y: ANKLE.x * side + side * max(0, -y) * 0.11
        s = Shape()
        arch = lambda y, w, h, grow=1.0: [Vector((bend(y) + w * grow * math.copysign(abs(math.cos(t)) ** 0.7, math.cos(t)), y, 0.020 + (h - 0.020) * grow * max(0, math.sin(t)) ** 0.75 - (0.006 if math.sin(t) < 0 else 0)))
                                         for t in (2 * math.pi * (i + 0.5) / 16 for i in range(16))]
        s.loft([arch(*c) for c in slices], "Shoe", bones)
        s.tube([(Vector((ANKLE.x * side, 0.018, z)), a, a * 1.12, a * 1.1, bones) for z, a in ((0.050, 0.040), (0.090, 0.043), (0.118, 0.045))], "Shoe", 14)
        shoes.merge(s.fused("Shoe", 0.0048, 210, 2))
        outline = [(bend(y) + k * w * 1.13, y * 1.045 - 0.001) for k in (1, -1) for y, w, _ in (slices if k > 0 else slices[::-1])]
        shoes.loft([[Vector((bend(0) + (x - bend(0)) * g, y * g, z)) for x, y in outline] for z, g in ((0.0, 0.94), (0.006, 1.0), (0.024, 1.01), (0.030, 0.97))], "Sole", bones)
        toe = [arch(y, w, h, 1.05) for y, w, h in ((-0.128, 0.0475, 0.053), (-0.150, 0.043, 0.048), (-0.170, 0.031, 0.040), (-0.180, 0.018, 0.030))]
        shoes.loft(toe, "Sole", bones)
        for y, h in ((-0.036, 0.091), (-0.056, 0.082), (-0.076, 0.0735)):  # laces
            across = [Vector((bend(y) + x, y, h - abs(x) ** 2 * 6)) for x in (-0.026, -0.010, 0.010, 0.026)]
            shoes.tube([(p, 0.0048, 0.0048, 0.0048, bones, FORWARD, UP) for p in across], "Sole", 6, 1)
        for y in (0.004, -0.026):  # stripes on the outside
            q = [Vector((bend(y) + side * dx, y + dy, z)) for dy, z, dx in ((0.008, 0.030, 0.0435), (-0.008, 0.030, 0.0440), (-0.022, 0.066, 0.0400), (-0.006, 0.066, 0.0395))]
            shoes.add(q + [p - RIGHT * side * 0.012 for p in q], [[0, 1, 2, 3], [7, 6, 5, 4], *([i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4))], "Sole", bones)
    shoes.build("Shoes", arm, 42)


# ---------------------------------------------------------------- skeleton and poses

def build_skeleton():
    data = bpy.data.armatures.new("Skeleton")
    arm = bpy.data.objects.new("Person", data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(name, head, tail, parent=None):
        b = data.edit_bones.new(name)
        b.head, b.tail = head, tail
        b.parent = data.edit_bones[parent] if parent else None

    bone("hips", HIPS, WAIST)
    bone("spine", WAIST, CHEST, "hips")
    bone("chest", CHEST, NECK, "spine")
    bone("neck", NECK, HEAD, "chest")
    bone("head", HEAD, HEAD + UP * 0.25, "neck")
    eyes = Vector((0, -0.10, CHIN + 0.139 * HEAD_SCALE))
    bone("eyes", eyes, eyes + UP * 0.05, "head")
    for side, tag in ((1, "L"), (-1, "R")):
        flip = Vector((side, 1, 1))
        shoulder, d = SHOULDER * flip, (ARM_DIR * flip).normalized()
        elbow, wrist = shoulder + d * UPPER_ARM, shoulder + d * (UPPER_ARM + FORE_ARM)
        bone(f"upperArm{tag}", shoulder, elbow, "chest")
        bone(f"foreArm{tag}", elbow, wrist, f"upperArm{tag}")
        bone(f"hand{tag}", wrist, wrist + d * HAND, f"foreArm{tag}")
        hip, knee, ankle = (p * flip for p in (HIP, KNEE, ANKLE))
        bone(f"thigh{tag}", hip, knee, "hips")
        bone(f"shin{tag}", knee, ankle, f"thigh{tag}")
        bone(f"foot{tag}", ankle, ankle + Vector((0, -0.15, -0.05)), f"shin{tag}")
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return arm


def frame_of(along, side):
    along = along.normalized()
    side = (side - along * side.dot(along)).normalized()
    return Matrix((side, along, side.cross(along))).transposed()


def turn(arm, name, along, side, rest_along, rest_side, head=None):
    """Points a bone along a direction; `side` fixes its twist. Both are given with their rest values."""
    pb = arm.pose.bones[name]
    rest = pb.bone.matrix_local
    rot = frame_of(along, side) @ frame_of(rest_along, rest_side).transposed()
    bpy.context.view_layer.update()
    m = (rot @ rest.to_3x3()).to_4x4()
    m.translation = head if head is not None else pb.head
    pb.matrix = m
    bpy.context.view_layer.update()


def reach(a, target, l1, l2, pole):
    """Middle joint of a two-bone limb from `a` to `target`, bending towards `pole`."""
    to = target - a
    dist = min(to.length, (l1 + l2) * 0.999)
    to = to.normalized()
    x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(0, l1 * l1 - x * x))
    pole = (pole - to * pole.dot(to)).normalized()
    return a + to * x + pole * h, a + to * dist


def pose(arm, p, breath=0.0):
    """p: hips (position), lean (torso back, degrees), curl (extra, spread up the spine), look (yaw, nod), and per side
    foot, knee (pole), toe, hand, elbow (pole), fingers, palm. `breath` runs -1..1."""
    X = Vector((1, 0, 0))
    tilt = lambda deg, yaw=0: Matrix.Rotation(math.radians(yaw), 3, "Z") @ Matrix.Rotation(math.radians(-deg), 3, "X")
    sway = p.get("sway", 0)  # the hips turn one way, the chest the other
    r = tilt(p["lean"], sway)
    turn(arm, "hips", r @ UP, r @ X, UP, X, Vector(p["hips"]))
    for i, name in enumerate(("spine", "chest")):
        r = tilt(p["lean"] + p["curl"] * (i + 1) / 2 + breath * 0.8 * (i + 1), sway * (0.1, -0.8)[i])
        turn(arm, name, r @ UP, r @ X, UP, X)
    look_yaw, nod = p["look"]
    r = tilt((p["lean"] + p["curl"]) * 0.4 - nod * 0.5, look_yaw * 0.5)
    turn(arm, "neck", r @ UP, r @ X, UP, X)
    r = tilt(-nod - breath * 0.6, look_yaw + breath * 1.5)
    turn(arm, "head", r @ UP, r @ X, UP, X)

    for side, tag in ((1, "L"), (-1, "R")):
        flip = Vector((side, 1, 1))
        g = lambda key: Vector(p.get(key + tag, p.get(key))) * (flip if key + tag not in p else Vector((1, 1, 1)))
        bones = arm.pose.bones
        # legs
        a = bones[f"thigh{tag}"].head.copy()
        knee, ankle = reach(a, g("foot"), (KNEE - HIP).length, (ANKLE - KNEE).length, g("knee"))
        d1, d2 = knee - a, ankle - knee
        hinge = d1.cross(d2)
        rest_h = Vector((1, 0, 0))
        turn(arm, f"thigh{tag}", d1, hinge, KNEE * flip - HIP * flip, rest_h)
        turn(arm, f"shin{tag}", d2, hinge, ANKLE * flip - KNEE * flip, rest_h)
        turn(arm, f"foot{tag}", g("toe"), UP, FORWARD, UP)
        # arms
        a = bones[f"upperArm{tag}"].head.copy()
        rest_d = (ARM_DIR * flip).normalized()
        elbow, wrist = reach(a, g("hand") + UP * breath * p.get("bob", 0.002), UPPER_ARM, FORE_ARM, g("elbow"))
        d1, d2 = elbow - a, wrist - elbow
        hinge = d1.cross(d2)
        rest_h = rest_d.cross(FORWARD)
        turn(arm, f"upperArm{tag}", d1, hinge, rest_d, rest_h)
        turn(arm, f"foreArm{tag}", d2, hinge, rest_d, rest_h)
        turn(arm, f"hand{tag}", g("fingers"), g("palm"), rest_d, rest_d.cross(FORWARD) * side)


REST_LEGS = {"knee": (0.1, -1, 0.6), "toe": (0.12, -1, 0)}
POSES = {
    "Stand": {"hips": (0, 0, 0.872), "lean": 0, "curl": 2, "look": (0, 0), "foot": (0.10, 0.012, 0.085), "knee": (0, -1, 0), "toe": (0.12, -1, 0),
              "hand": (0.255, -0.05, 0.83), "elbow": (0.3, 1, 0), "fingers": (-0.05, -0.18, -1), "palm": (-1, 0.1, 0)},
    # sitting on a 0.44 m sofa, a bit back in it, hands on the thighs
    "Sofa": {"hips": (0, 0.03, 0.545), "lean": 13, "curl": -5, "look": (4, -9), "foot": (0.125, -0.47, 0.085), "footL": (0.15, -0.52, 0.085), **REST_LEGS,
             "hand": (0.125, -0.215, 0.640), "elbow": (1, 0.6, -0.4), "fingers": (-0.15, -1, -0.16), "palm": (-0.1, 0, -1)},
    # low in a beanbag, knees up, leaning back
    "Beanbag": {"hips": (0, 0.05, 0.36), "lean": 32, "curl": -12, "look": (-6, -14), "foot": (0.13, -0.56, 0.085), "footR": (-0.12, -0.50, 0.085), **REST_LEGS,
                "hand": (0.115, -0.215, 0.520), "elbow": (1, 0.6, -0.5), "fingers": (-0.35, -1, 0.10), "palm": (-0.1, 0.1, -1)},
    # at a 0.74 m desk on a 0.46 m stool, both hands on the desk top
    "Desk": {"hips": (0, 0.05, 0.565), "lean": -7, "curl": -7, "look": (0, 1), "foot": (0.11, -0.28, 0.085), **REST_LEGS,
             "hand": (0.095, -0.36, 0.805), "elbow": (1, 0.5, -0.5), "fingers": (-0.22, -1, -0.16), "palm": (0, 0.1, -1), "bob": 0},
}


def key(arm, frame, only=None):
    for pb in arm.pose.bones:
        if only and pb.name not in only:
            continue
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        if pb.name == "hips":
            pb.keyframe_insert("location", frame=frame)


def new_action(arm, name):
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    arm.animation_data_create()
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    arm.animation_data.action = action
    return action


def finish_action(arm):
    action = arm.animation_data.action
    for curve in action.layers[0].strips[0].channelbags[0].fcurves:
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    track.strips.new(action.name, 0, action)
    track.mute = True
    arm.animation_data.action = None


def animate(arm):
    length = 4 * FPS
    for name, p in POSES.items():
        new_action(arm, name)
        step = 3 if name == "Desk" else 8
        rnd = random.Random(4)
        taps = [(rnd.uniform(0, 0.014), rnd.uniform(0, 0.014)) for _ in range(length // step)]
        for f in range(0, length + 1, step):
            q = dict(p)
            if name == "Desk":  # typing: each hand taps on its own, with a rest every second or so
                l, r = taps[(f // step) % len(taps)] if (f // step) % 9 < 6 else (0, 0)
                x, y, z = p["hand"]
                q["handL"], q["handR"] = (x, y, z + l), (-x, y, z + r)
            pose(arm, q, math.sin(2 * math.pi * f / length))
            key(arm, f)
        finish_action(arm)

    for name, frames, run in (("Walk", 24, False), ("Run", 16, True)):
        new_action(arm, name)
        for f in range(0, frames + 1, 2):
            pose(arm, gait(f / frames, run))
            key(arm, f)
        finish_action(arm)

    # Only the right arm: the app lays these over whatever the rest of the body does
    for name, frames in (("Wave", 16), ("HandUp", 48)):
        new_action(arm, name)
        for f in range(0, frames + 1, 4):
            swing = math.sin(2 * math.pi * f / frames)
            q = dict(POSES["Stand"], handR=(-0.33 - swing * 0.085, -0.10, 1.70 - abs(swing) * 0.02), elbowR=(-1, -0.1, -0.7),
                     fingersR=(-0.1 - swing * 0.45, -0.05, 1), palmR=(0, -1, 0))
            if name == "HandUp":
                q |= {"handR": (-0.235 - swing * 0.012, -0.06, 1.785), "elbowR": (-1, -0.3, 0), "fingersR": (0.04 - swing * 0.05, -0.05, 1)}
            pose(arm, q)
            key(arm, f, ("upperArmR", "foreArmR", "handR"))
        finish_action(arm)


def gait(t, run):
    """One moment of a walking or running step on the spot; t goes 0..1 over a left and a right step."""
    reach_, ground, lift = (0.30, 0.36, 0.20) if run else (0.29, 0.60, 0.085)
    swing = math.cos(2 * math.pi * t)  # 1 when the left foot lands in front
    q = dict(POSES["Stand"], lean=-9 if run else -2, curl=-4 if run else 1, look=(0, 3 if run else 0), sway=-(11 if run else 7) * swing)
    q["hips"] = (0, 0, 0.838 - 0.030 * math.cos(4 * math.pi * (t - 0.18))) if run else (0, 0, 0.834 + 0.012 * math.cos(4 * math.pi * (t - 0.30)))
    for side, tag, ph in ((1, "L", t % 1), (-1, "R", (t + 0.5) % 1)):
        if ph < ground:  # on the ground, sliding back; the heel comes up at the end
            k = ph / ground
            off = max(0, (k - 0.55) / 0.45)
            y, z, dip = -reach_ + 2 * reach_ * k, 0.085 + 0.055 * off ** 1.5, 0.75 * off ** 1.5 - 0.22 * max(0, 1 - k * 5)
        else:  # in the air, swinging forward
            k = (ph - ground) / (1 - ground)
            ease = k * k * (3 - 2 * k)
            y, z = reach_ - 2 * reach_ * ease, 0.085 + 0.055 * (1 - k) ** 2 + lift * math.sin(math.pi * k ** 0.8)
            dip = (1.5 if run else 0.75) * (1 - k) ** 1.2 - 0.22 * k
        q["foot" + tag], q["toe" + tag] = (side * (0.075 if run else 0.088), y, z), (side * 0.06, -1, -dip)
        arm_ = swing * side  # goes back when the leg on its side goes forward
        # angles from straight down, backwards positive; a runner keeps the elbow bent
        upper = math.radians(14 + 34 * arm_ if run else -2 + 25 * arm_)
        lower = upper - math.radians(88 if run else 16 - 8 * arm_)
        down = lambda angle, length: Vector((0, math.sin(angle), -math.cos(angle))) * length
        shoulder = Vector((side * SHOULDER.x, SHOULDER.y - (0.05 if run else 0), SHOULDER.z - HIPS.z + q["hips"][2] - 0.01))
        q["hand" + tag] = shoulder + down(upper, UPPER_ARM) + down(lower, FORE_ARM) + RIGHT * side * (0.02 if run else 0.075)
        q["elbow" + tag], q["palm" + tag] = (side * 0.3, 1, -0.3), (-side, 0, 0)
        q["fingers" + tag] = down(lower, 1) + RIGHT * side * -0.1
    return q


# ---------------------------------------------------------------- output

def show(arm, clip, hair, hoodie=False, frame=0):
    hidden = {"Hoodie": not hoodie, "Hands": not hoodie, "Tee": hoodie, "Arms": hoodie}
    for ob in bpy.data.objects:
        ob.hide_render = hidden.get(ob.name, ob.name.startswith("Hair_") and ob.name != f"Hair_{hair}")
    for t in arm.animation_data.nla_tracks:
        t.mute = t.name != clip and not (t.name == "Stand" and clip in ("Wave", "HandUp"))
    bpy.context.scene.frame_set(frame)


def shots(arm, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 420, 560
    scene.view_settings.view_transform = "AgX"
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.32, 0.22, 0.26, 1)
    for energy, at in ((3.2, (3, -4, 5)), (1.0, (-4, -2, 2))):
        sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
        sun.data.energy = energy
        sun.rotation_euler = Vector(at).to_track_quat("Z", "Y").to_euler()
        scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam

    def shoot(name, eye, target, lens):
        cam.location, cam.data.lens = eye, lens
        cam.rotation_euler = (Vector(eye) - Vector(target)).to_track_quat("Z", "Y").to_euler()
        scene.render.filepath = str(folder / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    front, behind = (1.3, -3.4, 1.5), (-1.7, 3.2, 1.7)
    for hair, hoodie in (("short", True), ("long", False), ("bun", True), ("cap", False)):
        show(arm, "Stand", hair, hoodie)
        shoot(f"face_{hair}", (0.42, -1.5, 1.62), (0, 0, 1.55), 95)
        shoot(f"front_{hair}", front, (0, 0, 0.90), 66)
        shoot(f"back_{hair}", behind, (0, 0, 0.90), 66)
    for clip, hair, hoodie in (("Sofa", "long", False), ("Beanbag", "cap", True), ("Desk", "bun", True)):
        show(arm, clip, hair, hoodie)
        shoot(f"pose_{clip}", (2.2, -3.2, 2.1), (0, -0.12, 0.62), 78)
    for clip, frame in (("Walk", 0), ("Walk", 6), ("Run", 0), ("Run", 3), ("Run", 6), ("HandUp", 0), ("Wave", 4)):
        show(arm, clip, "short", False, frame)
        shoot(f"pose_{clip}{frame}", (3.4, -1.6, 1.3), (0, 0, 0.92), 62)
    show(arm, "Stand", "short")
    shoot("hand", (0.95, -0.9, 0.95), (0.27, -0.06, 0.80), 110)
    shoot("shoes", (0.75, -1.3, 0.55), (0, -0.04, 0.10), 110)


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.context.scene.render.fps = FPS
    arm = build_skeleton()
    for build in (build_head, build_hair, build_arms, build_tee, build_hoodie, build_jeans, build_shoes):
        build(arm)
    animate(arm)
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if args:
        shots(arm, args[0])
    for t in arm.animation_data.nla_tracks:
        t.mute = False
    meshes = [ob for ob in bpy.data.objects if ob.type == "MESH"]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in [arm, *meshes]:
        ob.hide_render = False
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format="GLB", use_selection=True, export_apply=True, export_animations=True, export_texcoords=False,
        export_animation_mode="NLA_TRACKS", export_force_sampling=False, export_optimize_animation_size=True, export_yup=True,
    )
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
    print("PERSON", tris, OUT.stat().st_size // 1024, "KB")


main()
