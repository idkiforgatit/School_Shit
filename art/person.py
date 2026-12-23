"""Builds the low-poly person and its animations, and writes public/models/person.glb.

  blender -b --factory-startup -P art/person.py            (writes the model)
  blender -b --factory-startup -P art/person.py -- shots/  (also renders pictures to check it)

Metres, Z up, facing -Y, standing on the origin. The app recolours the materials by
name and shows one Hair_* mesh, so one file dresses everybody.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "person.glb"
FORWARD, UP = Vector((0, -1, 0)), Vector((0, 0, 1))
FPS = 24

COLORS = {
    "Skin": "#c98a63", "Arm": "#c98a63", "Hair": "#3a231c", "Top": "#efb13c", "Pants": "#3d4f7a",
    "Shoe": "#f3ead8", "Sole": "#ffffff", "Dark": "#2b1a1c", "Lip": "#a8544a", "White": "#ffffff", "Cap": "#e2654f",
}

# Joints. Left is +X (the person's own left).
HIPS, WAIST, CHEST, NECK, HEAD = (Vector((0, 0, z)) for z in (0.88, 1.0, 1.15, 1.37, 1.43))
CHIN = 1.405
HEAD_SCALE = 1.14  # a little big, so faces still read at phone size
SHOULDER, ARM_DIR = Vector((0.172, 0.005, 1.318)), Vector((1, 0, -1.15)).normalized()
UPPER_ARM, FORE_ARM, HAND = 0.265, 0.235, 0.16
HIP, KNEE, ANKLE = Vector((0.085, 0, 0.86)), Vector((0.092, -0.004, 0.47)), Vector((0.095, 0.012, 0.085))


def srgb(code):
    c = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1]


def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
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
        self.mats += [mat] * len(faces) if isinstance(mat, str) else mat

    def loft(self, rings, mat, weights, caps=(True, True)):
        """Skins a list of rings (equal point counts). `mat` and `weights` may be one per ring."""
        n = len(rings[0])
        faces, mats = [], []
        for r in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                faces.append([r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i])
                mats.append(mat if isinstance(mat, str) else mat[r])
        first, last = (mat, mat) if isinstance(mat, str) else (mat[0], mat[-1])
        if caps[0]:
            faces.append(list(reversed(range(n))))
            mats.append(first)
        if caps[1]:
            faces.append([(len(rings) - 1) * n + i for i in range(n)])
            mats.append(last)
        per_point = weights if isinstance(weights, dict) else [w for w in weights for _ in range(n)]
        self.add([p for ring in rings for p in ring], faces, mats, per_point)

    def build(self, name, arm=None, thickness=0):
        top = Vector((0, 0.01, CHIN))
        self.verts = [top + (v - top) * (HEAD_SCALE if w.keys() <= {"head", "eyes"} else 1) for v, w in zip(self.verts, self.weights)]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        names = sorted(set(self.mats))
        for m in names:
            mesh.materials.append(material(m))
        mesh.polygons.foreach_set("material_index", [names.index(m) for m in self.mats])
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(ob)
        for i, w in enumerate(self.weights):
            for bone, value in w.items():
                group = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
                group.add([i], value, "REPLACE")
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        ob.select_set(False)
        if thickness:
            solid = ob.modifiers.new("Thickness", "SOLIDIFY")
            solid.thickness, solid.offset = thickness, -1
        if arm:
            ob.parent = arm
            ob.modifiers.new("Armature", "ARMATURE").object = arm
        return ob


def oval(center, a, front, back, n=12, square=0.85, u=Vector((1, 0, 0)), v=Vector((0, 1, 0))):
    """A ring of points: `a` half width along u, `front`/`back` half depth along -v/+v."""
    out = []
    for i in range(n):
        t = 2 * math.pi * (i + 0.5) / n
        c, s = math.cos(t), math.sin(t)
        c, s = math.copysign(abs(c) ** square, c), math.copysign(abs(s) ** square, s)
        out.append(Vector(center) + u * a * c + v * (back if s > 0 else front) * s)
    return out


# ---------------------------------------------------------------- body

HEAD_RINGS = [  # height above the chin, half width, front, back
    (0.004, 0.036, 0.094, -0.030),
    (0.026, 0.072, 0.108, 0.030),
    (0.062, 0.099, 0.114, 0.080),
    (0.110, 0.112, 0.115, 0.112),
    (0.165, 0.114, 0.109, 0.126),
    (0.205, 0.115, 0.113, 0.130),
    (0.250, 0.105, 0.100, 0.120),
    (0.287, 0.076, 0.068, 0.088),
    (0.305, 0.034, 0.026, 0.044),
]


def head_at(z):
    """Half width, front and back of the head at a height above the chin."""
    rings = HEAD_RINGS
    if z <= rings[0][0]:
        return rings[0][1:]
    for (z0, *p), (z1, *q) in zip(rings, rings[1:]):
        if z <= z1:
            k = (z - z0) / (z1 - z0)
            return [x + (y - x) * k for x, y in zip(p, q)]
    return rings[-1][1:]


def build_body(arm):
    s = Shape()
    on_head = {"head": 1}

    skull = Shape()
    skull.loft([oval((0, 0, CHIN + z), a, f, b) for z, a, f, b in HEAD_RINGS], "Skin", on_head)
    s.add(skull.verts, skull.faces, skull.mats, skull.weights)
    tree = BVHTree.FromPolygons(skull.verts, skull.faces)

    def on_face(x, z, lift=0.0015):
        hit, normal, *_ = tree.ray_cast(Vector((x, -1, CHIN + z)), Vector((0, 1, 0)))
        return hit + Vector((0, -1, 0)) * lift

    # nose
    s.add(
        [on_face(0, 0.140, -0.002), (0, -0.131, CHIN + 0.100), on_face(0.0125, 0.094, -0.003), on_face(-0.0125, 0.094, -0.003), on_face(0, 0.088, -0.003)],
        [[0, 1, 2], [0, 3, 1], [1, 4, 2], [1, 3, 4]], "Skin", on_head,
    )
    for side in (-1, 1):
        # eyes sit on their own bone so the app can blink them
        def disc(cx, cz, w, h, n, lift):
            return [on_face(side * (cx + w * math.cos(t)), cz + h * math.sin(t), lift)
                    for t in (2 * math.pi * (i + 0.5) / n for i in range(n))]
        s.add(disc(0.046, 0.139, 0.0145, 0.0215, 8, 0.003), [range(8)], "Dark", {"eyes": 1})
        s.add(disc(0.042, 0.148, 0.0048, 0.0058, 4, 0.0045), [range(4)], "White", {"eyes": 1})
        brow = [on_face(side * x, z, 0.004) for x, z in
                [(0.026, 0.179), (0.047, 0.185), (0.070, 0.177), (0.068, 0.171), (0.047, 0.177), (0.027, 0.172)]]
        s.add(brow, [[0, 1, 4, 5], [1, 2, 3, 4]], "Hair", on_head)
        # ears
        ear = [(0.0, 0.020), (0.012, 0.030), (0.026, 0.022), (0.022, -0.006), (0.006, -0.026)]
        inner = [Vector((side * 0.104, 0.002 + y, CHIN + 0.137 + z)) for y, z in ear]
        outer = [Vector((side * 0.127, 0.006 + y, CHIN + 0.137 + z * 0.9)) for y, z in ear]
        s.loft([inner, outer], "Skin", on_head)
    smile = [(-0.029, 0.0600), (-0.015, 0.0525), (0, 0.0505), (0.015, 0.0525), (0.029, 0.0600)]
    thick = [0.001, 0.0065, 0.008, 0.0065, 0.001]
    top = [on_face(x, z, 0.003) for x, z in smile]
    low = [on_face(x, z - t, 0.003) for (x, z), t in zip(smile, thick)]
    s.add(top + low, [[i, i + 1, i + 6, i + 5] for i in range(4)], "Lip", on_head)

    # neck
    s.loft(
        [oval((0, y, z), a, a, a, 8, 1) for z, a, y in [(1.33, 0.062, 0.012), (1.38, 0.053, 0.010), (1.45, 0.052, 0.006)]],
        "Skin", [{"chest": 1}, {"neck": 1}, on_head], (False, False),
    )

    # top: hem, waist, chest, shoulders, collar
    torso = [
        (0.835, 0.180, 0.116, 0.126, {"hips": 1}), (0.875, 0.176, 0.116, 0.126, {"hips": 1}),
        (0.985, 0.146, 0.103, 0.100, {"hips": 0.4, "spine": 0.6}), (1.100, 0.158, 0.112, 0.104, {"spine": 0.5, "chest": 0.5}),
        (1.215, 0.178, 0.116, 0.112, {"chest": 1}), (1.295, 0.176, 0.098, 0.104, {"chest": 1}),
        (1.350, 0.122, 0.072, 0.086, {"chest": 1}), (1.378, 0.076, 0.060, 0.076, {"chest": 0.7, "neck": 0.3}),
    ]
    s.loft([oval((0, 0.006, z), a, f, b) for z, a, f, b, _ in torso], "Top", [w for *_, w in torso])

    # seat of the trousers
    s.loft(
        [oval((0, 0.004, z), a, f, b, 10) for z, a, f, b in
         [(0.95, 0.130, 0.084, 0.086), (0.86, 0.156, 0.098, 0.108), (0.79, 0.150, 0.092, 0.112), (0.765, 0.085, 0.050, 0.070)]],
        "Pants", {"hips": 1},
    )

    for side, tag in ((1, "L"), (-1, "R")):
        flip = Vector((side, 1, 1))
        thigh, shin, foot = f"thigh{tag}", f"shin{tag}", f"foot{tag}"
        hip, knee, ankle = (p * flip for p in (HIP, KNEE, ANKLE))
        leg = [  # position down the leg (0 hip, 1 knee, 2 ankle), radius, weights
            (-0.05, 0.080, {"hips": 1}), (0.10, 0.087, {"hips": 0.45, thigh: 0.55}), (0.32, 0.080, {thigh: 1}),
            (0.72, 0.066, {thigh: 1}), (0.92, 0.060, {thigh: 0.75, shin: 0.25}), (1.03, 0.059, {thigh: 0.4, shin: 0.6}),
            (1.16, 0.058, {shin: 1}), (1.42, 0.060, {shin: 1}), (1.80, 0.051, {shin: 1}), (1.90, 0.054, {shin: 1}),
        ]
        at = lambda k: hip.lerp(knee, k) if k < 1 else knee.lerp(ankle, k - 1)
        s.loft([oval(at(k), r, r * 1.02, r * 1.06, 8, 0.95) for k, r, _ in leg], "Pants", [w for *_, w in leg])

        # shoe: heel to toe slices, then a sole
        x = ankle.x
        slices = [(0.075, 0.028, 0.070), (0.050, 0.040, 0.100), (-0.010, 0.042, 0.104), (-0.070, 0.044, 0.074), (-0.130, 0.045, 0.054), (-0.168, 0.030, 0.040)]
        toes = lambda y: x + side * max(0, -y) * 0.10
        s.loft(
            [[Vector((toes(y) + dx * w, y, z)) for dx, z in [(-1, 0.022), (-0.96, h * 0.62), (-0.5, h), (0.5, h), (0.96, h * 0.62), (1, 0.022)]]
             for y, w, h in slices], "Shoe", {foot: 1},
        )
        outline = [(toes(y) + w * 1.10, y * 1.03) for y, w, _ in slices] + [(toes(y) - w * 1.10, y * 1.03) for y, w, _ in reversed(slices)]
        s.loft([[Vector((px, py, z)) for px, py in outline] for z in (0.0, 0.026)], "Sole", {foot: 1})

        upper, fore, hand = f"upperArm{tag}", f"foreArm{tag}", f"hand{tag}"
        shoulder, d = SHOULDER * flip, (ARM_DIR * flip).normalized()
        across = d.cross(FORWARD) * side  # points away from the body
        elbow_at, wrist_at = UPPER_ARM, UPPER_ARM + FORE_ARM
        sleeve = [  # distance down the arm, radius, weights, material of the piece that follows
            (-0.066, 0.034, {"chest": 1}, "Top"), (0.000, 0.056, {"chest": 0.45, upper: 0.55}, "Top"), (0.058, 0.060, {upper: 1}, "Top"),
            (0.165, 0.053, {upper: 1}, "Top"), (0.166, 0.041, {upper: 1}, "Arm"), (elbow_at - 0.03, 0.038, {upper: 0.8, fore: 0.2}, "Arm"),
            (elbow_at + 0.015, 0.038, {upper: 0.35, fore: 0.65}, "Arm"), (elbow_at + 0.075, 0.040, {fore: 1}, "Arm"),
            (wrist_at - 0.055, 0.031, {fore: 1}, "Arm"), (wrist_at + 0.005, 0.026, {fore: 0.5, hand: 0.5}, "Arm"),
        ]
        rings = []
        for i, (t, r, *_) in enumerate(sleeve):
            down = d.lerp(Vector((side, 0, -0.12)), (0.95, 0.5, 0.12)[i] if i < 3 else 0).normalized()
            center = shoulder + (d * t if t > 0.03 else Vector((side * t, 0, -0.012)))
            rings.append(oval(center, r, r, r, 8, 1, down.cross(FORWARD) * side, -FORWARD))
        s.loft(rings, [m for *_, m in sleeve[:-1]], [w for _, _, w, _ in sleeve])

        # hand: palm, four fingers and a thumb. The thumb side points forward.
        wrist = shoulder + d * wrist_at
        slab = lambda t, f, half_f, half_n: [
            wrist + d * t + FORWARD * (f + i * half_f) + across * (j * half_n) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        s.loft([slab(-0.012, 0, 0.022, 0.018), slab(0.03, 0.002, 0.036, 0.017), slab(0.078, 0, 0.038, 0.013)], "Skin", {hand: 1})
        for i, length in enumerate((0.060, 0.074, 0.078, 0.068)):
            f = -0.0285 + i * 0.019
            s.loft([slab(0.074, f, 0.0085, 0.011), slab(0.076 + length * 0.55, f * 1.04, 0.0082, 0.010), slab(0.076 + length, f * 1.04, 0.0055, 0.006)],
                   "Skin", {hand: 1})
        root = wrist + d * 0.022 + FORWARD * 0.026
        out = (d * 0.72 + FORWARD * 0.70).normalized()
        wide = (d * 0.70 - FORWARD * 0.72).normalized()
        s.loft([[root + out * t + wide * i * w + across * j * w for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                for t, w in ((0, 0.013), (0.036, 0.0115), (0.064, 0.007))], "Skin", {hand: 1})

    return s.build("Body", arm)


def build_hood(arm):
    """The folded-down hood and front pocket, shown with long sleeves."""
    s = Shape()
    path = []
    for i in range(9):
        t = math.radians(-62 + i * (304 / 8))  # starts front right, goes round the back, ends front left
        x, y = math.cos(t), math.sin(t)
        back = max(0, y)
        center = Vector((x * (0.094 + 0.018 * back), 0.012 + y * (0.070 + 0.052 * back), 1.374 - 0.012 * (1 - y) + 0.014 * back))
        size = (0.020 + 0.027 * back + 0.009 * (1 - abs(y))) * (0.45 if i in (0, 8) else 1)
        out = Vector((x, y, 0)).normalized()
        path.append([center + out * size * math.cos(a) * 1.15 + UP * size * math.sin(a) for a in (2 * math.pi * k / 6 for k in range(6))])
    s.loft(path, "Top", {"chest": 0.85, "neck": 0.15})
    front = [(-0.085, 0.905), (0.085, 0.905), (0.105, 0.945), (0.070, 1.020), (-0.070, 1.020), (-0.105, 0.945)]
    depth = lambda x, z: -0.112 + abs(x) * 0.16 + (0.008 if z > 1 else 0)
    w = {"hips": 0.6, "spine": 0.4}
    s.loft([[Vector((x, depth(x, z) + 0.02, z)) for x, z in front], [Vector((x * 0.95, depth(x, z) - 0.008, z)) for x, z in front]], "Top", w)
    return s.build("Hood", arm)


# ---------------------------------------------------------------- hair

def hair_shell(hairline, thick, rows=5, n=16, drop=None, seed=3, crown=0.012):
    """A shell over the skull. `hairline(angle)` is its lower edge above the chin; angle 0 is the face, 180 the back.
    `drop(angle)` optionally lets it hang below, as height above the chin."""
    rnd = random.Random(seed)
    rings = []
    levels = []
    if drop:
        levels += [("drop", k) for k in (1, 0.66, 0.33)]
    levels += [("scalp", k / rows) for k in range(rows + 1)]
    for kind, k in levels:
        ring = []
        for i in range(n):
            angle = 360 * (i + 0.5) / n
            t = math.radians(angle - 90)
            c, s = math.cos(t), math.sin(t)
            around = min(angle, 360 - angle)
            line = hairline(around)
            z = line + (0.300 - line) * (k ** 0.85) if kind == "scalp" else line + (drop(around) - line) * k
            a, front, back = head_at(max(z, 0.10))
            lift = thick * (0.55 + 0.45 * math.sin(math.pi * min(1, max(0, z) / 0.30)))
            if kind == "drop":
                lift = thick * (1.0 + 0.5 * k)
            lift += rnd.uniform(-0.004, 0.004)
            cc, ss = math.copysign(abs(c) ** 0.85, c), math.copysign(abs(s) ** 0.85, s)
            ring.append(Vector((cc * (a + lift), ss * ((back if s > 0 else front) + lift), CHIN + z + (crown * k if kind == "scalp" else 0))))
        rings.append(ring)
    return rings


def lerp_table(table):
    def at(angle):
        for (a0, v0), (a1, v1) in zip(table, table[1:]):
            if angle <= a1:
                return v0 + (v1 - v0) * (angle - a0) / (a1 - a0)
        return table[-1][1]
    return at


def lock(s, points, width, mat="Hair"):
    """A tapered chunk of hair along `points`."""
    rings = []
    for i, p in enumerate(points):
        p = Vector(p)
        ahead = (Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])).normalized()
        out = Vector((p.x, p.y, 0)).normalized()
        side = ahead.cross(out).normalized()
        w = width * (1 - 0.8 * (i / (len(points) - 1)) ** 1.6) * (0.6 if i == 0 else 1)
        rings.append([p + side * w, p + out * w * 0.55, p - side * w, p - out * w * 0.45])
    s.loft(rings, mat, {"head": 1})


def build_hair(arm):
    on_head = {"head": 1}
    z = lambda v: CHIN + v
    made = []

    short = Shape()
    short.loft(hair_shell(lerp_table([(0, 0.238), (35, 0.232), (58, 0.205), (76, 0.150), (100, 0.170), (125, 0.075), (180, 0.050)]), 0.022), "Hair", on_head, (False, True))
    for x, tip, wide in [(-0.070, (-0.098, 0.190), 0.024), (-0.034, (-0.066, 0.192), 0.026), (0.004, (-0.024, 0.196), 0.027), (0.044, (0.026, 0.200), 0.026), (0.078, (0.082, 0.194), 0.023)]:
        lock(short, [(x * 0.8, -0.050, z(0.300)), (x * 1.02, -0.108, z(0.266)), (tip[0], -0.124 + abs(tip[0]) * 0.30, z(tip[1]))], wide)
    for x, y, lean in [(-0.050, -0.020, 0.050), (-0.012, -0.040, 0.055), (0.030, -0.025, 0.050), (-0.020, 0.030, 0.045), (0.030, 0.040, 0.040)]:
        lock(short, [(x, y, z(0.290)), (x + lean * 0.4, y - 0.004, z(0.328)), (x + lean, y - 0.020, z(0.334))], 0.034)
    made.append(short.build("Hair_short", arm, 0.010))

    long = Shape()
    ends = random.Random(12)
    fall = lerp_table([(0, 0.262), (34, 0.246), (50, 0.180), (66, -0.045), (90, -0.105), (180, -0.135)])
    long.loft(hair_shell(lerp_table([(0, 0.262), (34, 0.246), (52, 0.190), (70, 0.120), (180, 0.06)]), 0.022,
                         drop=lambda a: fall(a) + (ends.uniform(-0.022, 0.022) if a > 60 else 0)),
              "Hair", on_head, (False, True))
    for side in (-1, 1):
        lock(long, [(side * 0.004 + 0.012, -0.060, z(0.288)), (side * 0.046, -0.112, z(0.256)), (side * 0.094, -0.096, z(0.196)), (side * 0.112, -0.074, z(0.110))], 0.027)
        lock(long, [(side * 0.014 + 0.012, -0.020, z(0.290)), (side * 0.074, -0.074, z(0.262)), (side * 0.119, -0.056, z(0.150)), (side * 0.122, -0.052, z(-0.010)), (side * 0.108, -0.062, z(-0.090))], 0.032)
        lock(long, [(side * 0.03, 0.05, z(0.286)), (side * 0.092, 0.050, z(0.240)), (side * 0.138, 0.030, z(0.080)), (side * 0.134, 0.020, z(-0.120))], 0.038)
    made.append(long.build("Hair_long", arm, 0.012))

    bun = Shape()
    bun.loft(hair_shell(lerp_table([(0, 0.240), (35, 0.232), (60, 0.196), (78, 0.140), (100, 0.165), (125, 0.080), (180, 0.055)]), 0.016, seed=8), "Hair", on_head, (False, True))
    ball = [(0.0, 0.034), (0.030, 0.062), (0.068, 0.066), (0.100, 0.046), (0.116, 0.016)]
    bun.loft([oval((0, 0.040 + h * 0.25, z(0.302 + h)), r, r, r, 9, 1) for h, r in ball], "Hair", on_head)
    lock(bun, [(0.02, -0.060, z(0.288)), (-0.040, -0.112, z(0.258)), (-0.094, -0.092, z(0.205))], 0.026)
    lock(bun, [(0.03, -0.060, z(0.288)), (0.062, -0.108, z(0.258)), (0.098, -0.084, z(0.200))], 0.022)
    made.append(bun.build("Hair_bun", arm, 0.010))

    cap = Shape()
    cap.loft(hair_shell(lerp_table([(0, 0.232), (45, 0.225), (62, 0.190), (76, 0.135), (100, 0.165), (125, 0.070), (180, 0.045)]), 0.018, seed=5), "Hair", on_head, (False, True))
    lock(cap, [(0.030, -0.085, z(0.250)), (-0.010, -0.122, z(0.220)), (-0.060, -0.116, z(0.192))], 0.022)
    crown = [(0.212, 0.140, 0.136, 0.156), (0.246, 0.139, 0.134, 0.155), (0.292, 0.122, 0.114, 0.136), (0.326, 0.086, 0.078, 0.098), (0.341, 0.032, 0.026, 0.038)]
    cap.loft([oval((0, 0, z(h)), a, f, b, 12) for h, a, f, b in crown], "Cap", on_head, (False, True))
    edge = [math.radians(a) for a in (200, 222, 246, 270, 294, 318, 340)]
    inner = [Vector((0.134 * math.cos(t), 0.130 * math.sin(t), z(0.222))) for t in edge]
    outer = [Vector((0.140 * math.cos(t), 0.130 * math.sin(t) - 0.125 * (-math.sin(t)) ** 1.3, z(0.206 - 0.020 * abs(math.cos(t))))) for t in edge]
    lower = lambda ps: [p - UP * 0.010 for p in ps]
    k = len(edge)
    brim = inner + outer + lower(inner) + lower(outer)
    faces = [f for i in range(k - 1) for f in (
        [i, i + 1, k + i + 1, k + i], [2 * k + i, 3 * k + i, 3 * k + i + 1, 2 * k + i + 1], [k + i, k + i + 1, 3 * k + i + 1, 3 * k + i])]
    cap.add(brim, faces, "Cap", on_head)
    made.append(cap.build("Hair_cap", arm))
    return made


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
    yaw = p.get("turn", 0)
    r = tilt(p["lean"], yaw)
    turn(arm, "hips", r @ UP, r @ X, UP, X, Vector(p["hips"]))
    for i, name in enumerate(("spine", "chest")):
        r = tilt(p["lean"] + p["curl"] * (i + 1) / 2 + breath * 0.8 * (i + 1), yaw)
        turn(arm, name, r @ UP, r @ X, UP, X)
    look_yaw, nod = p["look"]
    r = tilt((p["lean"] + p["curl"]) * 0.4 - nod * 0.5, look_yaw * 0.5 + yaw)
    turn(arm, "neck", r @ UP, r @ X, UP, X)
    r = tilt(-nod - breath * 0.6, look_yaw + yaw + breath * 1.5)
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
        turn(arm, f"hand{tag}", g("fingers"), g("palm"), rest_d, -(rest_d.cross(FORWARD) * side))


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

    # Only the right arm: the app lays this over whichever pose the person is in
    new_action(arm, "Wave")
    for f in range(0, 17, 4):
        swing = math.sin(2 * math.pi * f / 16)
        q = dict(POSES["Stand"], handR=(-0.33 - swing * 0.085, -0.10, 1.70 - abs(swing) * 0.02), elbowR=(-1, -0.1, -0.7),
                 fingersR=(-0.1 - swing * 0.45, -0.05, 1), palmR=(0, -1, 0))
        pose(arm, q)
        key(arm, f, ("upperArmR", "foreArmR", "handR"))
    finish_action(arm)


# ---------------------------------------------------------------- output

def show(arm, clip, hair, frame=0):
    for ob in bpy.data.objects:
        if ob.name.startswith("Hair_"):
            ob.hide_render = ob.name != f"Hair_{hair}"
    for t in arm.animation_data.nla_tracks:
        t.mute = t.name != clip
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

    show(arm, "Stand", "short")
    shoot("stand_front", (1.1, -4.2, 1.5), (0, 0, 0.88), 72)
    shoot("stand_back", (-1.9, 3.8, 1.6), (0, 0, 0.88), 72)
    for hair in ("short", "long", "bun", "cap"):
        show(arm, "Stand", hair)
        shoot(f"face_{hair}", (0.32, -1.5, 1.62), (0, 0, 1.55), 95)
    for clip, hair in (("Sofa", "long"), ("Beanbag", "cap"), ("Desk", "bun")):
        show(arm, clip, hair)
        shoot(f"pose_{clip}", (2.2, -3.2, 2.1), (0, -0.12, 0.62), 72)
    show(arm, "Stand", "long")
    shoot("side_long", (-3.2, -1.6, 1.7), (0, 0, 1.45), 150)
    show(arm, "Stand", "cap")
    shoot("side_cap", (3.0, -1.4, 1.7), (0, 0, 1.45), 150)
    show(arm, "Wave", "short", 4)
    shoot("pose_Wave", (1.1, -4.2, 1.5), (0, 0, 1.0), 66)


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.context.scene.render.fps = FPS
    arm = build_skeleton()
    meshes = [build_body(arm), build_hood(arm), *build_hair(arm)]
    animate(arm)
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if args:
        shots(arm, args[0])
    for ob in meshes:
        ob.hide_render = False
        ob.data.shade_smooth()  # shares corners, a much smaller file; the app shades flat by itself
    for t in arm.animation_data.nla_tracks:
        t.mute = False
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in [arm, *meshes]:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format="GLB", use_selection=True, export_apply=True, export_animations=True,
        export_animation_mode="NLA_TRACKS", export_force_sampling=False, export_optimize_animation_size=True, export_yup=True,
    )
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
    print("PERSON", tris, OUT.stat().st_size // 1024, "KB")


main()
