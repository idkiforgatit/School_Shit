"""Builds Michael, the hamster who teaches, and writes public/models/michael.glb.

  blender -b --factory-startup -P art/michael.py            (writes the model)
  blender -b --factory-startup -P art/michael.py -- shots/  (also renders pictures to check it)

Metres, Z up, facing -Y, standing on the origin. Every part that moves is its own object, with its
origin at the joint; components/campus/michael.ts turns them by name. Colours are painted on the
vertices, so a part is one draw call.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "michael.glb"
FORWARD, UP, RIGHT = Vector((0, -1, 0)), Vector((0, 0, 1)), Vector((1, 0, 0))

COLORS = {
    "Fur": "#bd7434", "Brow": "#6b3a1e", "Cream": "#f3e2c6", "Pink": "#e4857b", "Nose": "#d9605f", "Mouth": "#4a1a26",
    "Dark": "#24161a", "White": "#ffffff", "Knit": "#2f7f86", "Rib": "#276c73", "Stripe": "#f3e6d0", "Button": "#efb13c",
}
SHINY = {"Dark", "White", "Nose"}

# Joints. Left is +X (Michael's own left), the side of the board.
BODY, NECK, JAW = Vector((0, 0, 0.10)), Vector((0, 0.01, 0.78)), Vector((0, -0.15, 0.87))
SKULL, SKULL_R = Vector((0, 0, 1.0)), Vector((0.285, 0.245, 0.24))
SHOULDER, UPPER_ARM, FORE_ARM = Vector((0.246, -0.030, 0.650)), 0.155, 0.150
HIP = Vector((0.150, 0, 0.20))
LENS, LENS_R = Vector((0.121, -0.272, 1.035)), 0.098
PAW = Vector((0.105, -0.365, 0.505))  # where the paws rest, on the belly
# The body from the bottom up: height, half width, front, back
TORSO = [(0.055, 0.160, 0.150, 0.150), (0.095, 0.245, 0.235, 0.215), (0.170, 0.312, 0.312, 0.276), (0.260, 0.330, 0.334, 0.294),
         (0.380, 0.316, 0.316, 0.284), (0.500, 0.290, 0.284, 0.260), (0.620, 0.258, 0.246, 0.232), (0.720, 0.228, 0.210, 0.208), (0.800, 0.190, 0.170, 0.176), (0.860, 0.120, 0.100, 0.110)]


def srgb(code):
    return [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1]


def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_backface_culling = True  # as in the app, so a part facing the wrong way shows here too
    nodes = m.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.28 if name == "Shiny" else 0.85
    paint = nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Color"
    m.node_tree.links.new(paint.outputs["Color"], bsdf.inputs["Base Color"])
    return m


class Shape:
    """Collects vertices, and faces with a colour name."""

    def __init__(self):
        self.verts, self.faces, self.colors = [], [], []

    def add(self, points, faces, color, inside=None):
        """Turns the faces so they look away from `inside`, or from the middle of the piece."""
        points = [Vector(p) for p in points]
        inside = inside or sum(points, Vector()) / len(points)
        out = 0
        for f in faces:
            a, b, c = (points[i] for i in f[:3])
            out += (b - a).cross(c - a).dot(a - inside)
        start = len(self.verts)
        self.verts += points
        self.faces += [[start + i for i in (f if out > 0 else f[::-1])] for f in faces]
        self.colors += [color] * len(faces) if isinstance(color, str) else color

    def loft(self, rings, color, closed=False, **kw):
        """Skins a list of rings (equal point counts). `closed` joins the ends."""
        n, count = len(rings[0]), len(rings)
        faces = [[r * n + i, r * n + (i + 1) % n, (r + 1) % count * n + (i + 1) % n, (r + 1) % count * n + i]
                 for r in range(count if closed else count - 1) for i in range(n)]
        if not closed:
            faces += [list(reversed(range(n))), [(count - 1) * n + i for i in range(n)]]
        self.add([p for ring in rings for p in ring], faces, color, **kw)

    def tube(self, rows, color, n=12, sub=3, square=1.0):
        """A smooth tube through `rows` of (center, half width along u, front, back[, u, v])."""
        rows = [r if len(r) == 6 else (*r, RIGHT, -FORWARD) for r in rows]
        rings = []
        for i in range(len(rows) - 1):
            a, b, c, d = rows[max(i - 1, 0)], rows[i], rows[i + 1], rows[min(i + 2, len(rows) - 1)]
            for j in range(sub if i < len(rows) - 2 else sub + 1):
                k = j / sub
                curve = lambda f: spline(f(a), f(b), f(c), f(d), k)
                u, v = (b[m].lerp(c[m], k).normalized() for m in (4, 5))
                rings.append(oval(curve(lambda r: Vector(r[0])), *(curve(lambda r, m=m: r[m]) for m in (1, 2, 3)), n, square, u, v))
        self.loft(rings, color)

    def blob(self, center, radii, color, n=12, rows=7, square=1.0):
        """An egg shape. `square` below 1 makes it boxy."""
        c, (a, b, h) = Vector(center), radii
        soft = lambda x: math.copysign(abs(x) ** square, x)
        self.loft([oval(c - UP * h * soft(math.cos(t)), a * soft(math.sin(t)), b * soft(math.sin(t)), b * soft(math.sin(t)), n, square)
                   for t in (math.pi * (i + 0.35) / (rows - 0.3) for i in range(rows))], color)

    def limb(self, a, b, ra, rb, color, n=14):
        """A straight sausage with round ends: two that share a joint and a radius bend without a gap."""
        d = (b - a).normalized()
        u = d.cross(FORWARD).normalized()
        self.loft([oval(p + d * r * math.sin(t), *[r * math.cos(t)] * 3, n, 1, u, d.cross(u))
                   for p, r, steps in ((a, ra, (-75, -45, -15)), (b, rb, (15, 45, 75))) for t in map(math.radians, steps)], color)

    def cord(self, points, thick, color, closed=True, n=6):
        """A round cord through points, for rims. Give a function for `thick` to vary it (0..1 along the cord)."""
        count, rings = len(points), []
        middle = sum(points, Vector()) / count
        for i, p in enumerate(points):
            before, after = (points[i - 1], points[(i + 1) % count]) if closed else (points[max(i - 1, 0)], points[min(i + 1, count - 1)])
            along = (after - before).normalized()
            out = p - middle
            out = (out - along * out.dot(along)).normalized()
            size = thick(i / (count - 1)) if callable(thick) else thick
            rings.append(oval(p, size, size, size, n, 1, out, along.cross(out)))
        self.loft(rings, color, closed, inside=None if not closed else middle)

    def melted(self, voxel, faces, smooth=4):
        """All parts melted into one clean surface of about `faces` quads."""
        ob = self.object("Melt")
        remesh = ob.modifiers.new("Melt", "REMESH")
        remesh.mode, remesh.voxel_size = "VOXEL", voxel
        soft = ob.modifiers.new("Soften", "SMOOTH")
        soft.factor, soft.iterations = 0.5, smooth
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        ob.modifiers.clear()
        ob.data = mesh
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.quadriflow_remesh(mode="FACES", target_faces=faces, seed=1)
        out = Shape()
        out.add([v.co for v in ob.data.vertices], [list(p.vertices) for p in ob.data.polygons], self.colors[0])
        bpy.data.objects.remove(ob)
        return out

    def merge(self, other):
        start = len(self.verts)
        self.verts += other.verts
        self.faces += [[start + i for i in f] for f in other.faces]
        self.colors += other.colors
        return self

    def mirrored(self, side):
        """The part for the other side of the body when `side` is -1."""
        if side < 0:
            self.verts, self.faces = [mirror(v, -1) for v in self.verts], [f[::-1] for f in self.faces]
        return self

    def surface(self):
        return BVHTree.FromPolygons(self.verts, self.faces)

    def object(self, name, joint=Vector(), parent=None, sharp=50):
        """The finished part. Edges sharper than `sharp` degrees stay crisp, the rest shades softly."""
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([v - joint for v in self.verts], [], self.faces)
        finish = ["Shiny" if c in SHINY else "Soft" for c in self.colors]
        slots = sorted(set(finish))
        for m in slots:
            mesh.materials.append(material(m))
        mesh.polygons.foreach_set("material_index", [slots.index(m) for m in finish])
        paint = mesh.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
        for p, color in zip(mesh.polygons, self.colors):
            for i in p.loop_indices:
                paint.data[i].color_srgb = srgb(COLORS[color])
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(sharp))
        ob = bpy.data.objects.new(name, mesh)
        return place(ob, joint, parent)


def place(ob, joint, parent):
    bpy.context.collection.objects.link(ob)
    ob.parent = parent
    ob["joint"] = joint
    ob.location = joint - (Vector(parent["joint"]) if parent else Vector())
    return ob


def spline(a, b, c, d, k):
    return b + (c - a) * (0.5 * k) + (a * 2 - b * 5 + c * 4 - d) * (0.5 * k * k) + (b * 3 - a - c * 3 + d) * (0.5 * k ** 3)


def oval(center, a, front, back, n=12, square=0.85, u=RIGHT, v=-FORWARD):
    """A ring of points: `a` half width along u, `front`/`back` half depth along -v/+v."""
    out = []
    for i in range(n):
        t = 2 * math.pi * (i + 0.5) / n
        c, s = math.cos(t), math.sin(t)
        c, s = math.copysign(abs(c) ** square, c), math.copysign(abs(s) ** square, s)
        out.append(Vector(center) + u * a * c + v * (back if s > 0 else front) * s)
    return out


def mirror(p, side):
    return Vector((p.x * side, p.y, p.z))


# ---------------------------------------------------------------- head

def build_head(body):
    head = Shape()
    head.blob(SKULL, SKULL_R, "Fur", 24, 13)
    # cheeks, muzzle and chin are one soft cream shape that comes out of the fur
    soft = Shape()
    soft.blob((0, -0.135, 0.890), (0.150, 0.120, 0.105), "Cream", 20, 11)
    for side in (-1, 1):
        soft.blob((side * 0.172, -0.082, 0.898), (0.165, 0.165, 0.145), "Cream", 20, 11)
        soft.blob((side * 0.048, -0.232, 0.912), (0.066, 0.060, 0.052), "Cream", 18, 11)
    soft.blob((0, -0.225, 0.948), (0.042, 0.048, 0.030), "Cream", 14, 8)  # holds the nose
    soft = soft.melted(0.007, 800, 7)
    deep = lambda p: Vector((p[i] - SKULL[i]) / (SKULL_R[i] - 0.015) for i in range(3)).length < 1
    keep = [i for i, f in enumerate(soft.faces) if not all(deep(soft.verts[v]) for v in f)]  # the rest is hidden in the skull
    soft.faces, soft.colors = [soft.faces[i] for i in keep], [soft.colors[i] for i in keep]
    head.merge(soft)
    skin = head.surface()
    on_skin = lambda x, z, lift=0.0: skin.ray_cast(Vector((x, -1, z)), -FORWARD)[0] + FORWARD * lift

    for side in (-1, 1):  # two front teeth
        head.blob((side * 0.0155, -0.262, 0.862), (0.0145, 0.0085, 0.027), "White", 10, 6, 0.5)

    for x, lean_, tall in ((-0.030, -0.045, 0.055), (0.006, 0.010, 0.080), (0.036, 0.060, 0.050)):  # a tuft that won't lie down
        root = Vector((x, -0.045, 1.225))
        head.tube([(root + Vector((lean_ * k * k, -0.030 * k * k, tall * k)), w, w * 0.8, w * 0.8) for k, w in ((0, 0.022), (0.4, 0.020), (0.8, 0.011), (1, 0.003))], "Fur", 8, 2)

    # Glasses. They rest on the cheeks, so the top leans back a little.
    lean = Matrix.Rotation(math.radians(-9), 3, "X")
    for side in (-1, 1):
        flat = Matrix.Rotation(math.radians(side * 9), 3, "Z") @ lean
        ring = [mirror(LENS, side) + flat @ Vector((math.cos(t), 0, math.sin(t))) * LENS_R for t in (2 * math.pi * i / 28 for i in range(28))]
        head.cord(ring, 0.0115, "Dark", n=7)
        gap = min((p - (hit := skin.find_nearest(p))[0]).dot(hit[1]) for p in ring) - 0.0115
        print("GLASSES", f"{gap * 1000:.1f} mm from the face")
        assert gap > 0, "the glasses cut into the face"
        hinge = ring[1 if side > 0 else 13]
        head.cord([hinge, *(Vector((side * x, y, z)) for x, y, z in ((0.246, -0.200, 1.068), (0.266, -0.100, 1.075), (0.280, 0.000, 1.078), (0.262, 0.075, 1.070)))], 0.0095, "Dark", False)
    head.cord([Vector((x, LENS.y - 0.004 - z * 0.1, LENS.z + 0.022 + z)) for x, z in ((-0.030, 0), (-0.013, 0.010), (0.013, 0.010), (0.030, 0))], 0.0100, "Dark", False)
    head = head.object("Head", NECK, body)

    nose = Shape()
    at = on_skin(0, 0.964, 0.010)
    nose.blob(at, (0.030, 0.022, 0.020), "Nose", 12, 7)
    nose.object("Nose", at, head)

    jaw = Shape()  # drops when talking: the dark mouth is hidden in the muzzle until then
    jaw.blob((0, -0.196, 0.828), (0.074, 0.066, 0.032), "Cream", 18, 8)
    jaw.blob((0, -0.208, 0.884), (0.054, 0.046, 0.046), "Mouth", 14, 7)
    jaw.blob((0, -0.226, 0.856), (0.030, 0.030, 0.010), "Pink", 10, 4)
    jaw.object("Jaw", JAW, head)

    brows = Shape()
    for side in (-1, 1):
        x0, eye = side * 0.115, Vector((side * 0.115, 0, 1.040))
        eye.y = on_skin(eye.x, eye.z).y + 0.020
        s = Shape()
        s.blob(eye, (0.053, 0.038, 0.061), "Dark", 16, 9)
        flat = Matrix.Rotation(math.radians(side * 22), 3, "Z")  # flat on the face, which curves away here
        s.verts = [eye + flat @ (v - eye) for v in s.verts]
        ball = s.surface()
        for dx, dz, r in ((0.016, 0.022, 0.0150), (-0.016, -0.022, 0.0075)):  # light in the eye, from the same side in both
            hit, normal, *_ = ball.ray_cast(Vector((eye.x + dx, -1, eye.z + dz)), -FORWARD)
            u = normal.cross(UP).normalized()
            v = u.cross(normal)
            s.loft([oval(hit + normal * h, r * k, r * k, r * k, 10, 1, u, v) for h, k in ((-0.006, 1), (0.0012, 0.9), (0.0020, 0.5))], "White")
        s.object(f"Eye{'L' if side > 0 else 'R'}", eye, head)
        line = [on_skin(x0 + side * x, z, 0.004) for x, z in ((-0.045, 1.166), (-0.020, 1.180), (0.008, 1.182), (0.036, 1.170))]
        brows.cord(line, lambda k: 0.0135 - 0.010 * abs(k - 0.4), "Brow", False)

        ear = Shape()
        middle, flat = Vector((0.212, 0.012, 1.232)), Matrix.Rotation(math.radians(28), 3, "Z") @ Matrix.Rotation(math.radians(30), 3, "Y")
        cup = [((0.030, -0.034), "Fur"), ((0.060, -0.022), "Fur"), ((0.076, -0.002), "Fur"), ((0.076, 0.012), "Fur"), ((0.063, 0.019), "Fur"), ((0.050, 0.008), "Pink"), ((0.026, -0.004), "Pink")]
        rings = [[middle + flat @ Vector((math.cos(t) * r, -d, math.sin(t) * r * 1.04)) for t in (2 * math.pi * i / 18 for i in range(18))] for (r, d), _ in cup]
        ear.loft(rings, [c for _, c in cup[1:] for _ in range(18)] + ["Fur", "Pink"])
        ear.mirrored(side).object(f"Ear{'L' if side > 0 else 'R'}", Vector((side * 0.185, 0.012, 1.180)), head)
    brows.object("Brows", NECK, head)


# ---------------------------------------------------------------- body

def build_torso(body):
    torso = Shape()
    torso.tube([(Vector((0, 0, z)), a, f, b) for z, a, f, b in TORSO], "Fur", 24, 2)
    skin = torso.surface()

    def around(phi, z, lift):
        """A point on the body. phi: 0 front, 90 Michael's left."""
        out = Vector((math.sin(math.radians(phi)), -math.cos(math.radians(phi)), 0))
        hit, normal, *_ = skin.ray_cast(Vector((0, 0, z)) + out, -out)
        return hit + normal * lift

    seen = lambda p: p.y < -0.08 or not 0.34 < p.z < 0.72
    torso.faces = [f for f in torso.faces if any(seen(torso.verts[v]) for v in f)]  # the rest is under the waistcoat
    torso.colors = ["Fur"] * len(torso.faces)
    middle = Vector((0, 0, 0.4))
    n, rings = 28, ((0.35, 0.010), (0.6, 0.010), (0.78, 0.010), (0.94, 0.009), (1.0, -0.004))
    points = [around(0, 0.44, 0.008)] + [around(56 * k * math.cos(t), 0.44 + 0.365 * k * math.sin(t), lift)
                                         for k, lift in rings for t in (2 * math.pi * i / n for i in range(n))]
    faces = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
    faces += [[1 + r * n + i, 1 + (r + 1) * n + i, 1 + (r + 1) * n + (i + 1) % n, 1 + r * n + (i + 1) % n] for r in range(len(rings) - 1) for i in range(n)]
    torso.add(points, faces, "Cream", middle)
    torso.blob((0, 0.300, 0.190), (0.036, 0.046, 0.034), "Pink", 12, 6)  # the tail

    # A knitted waistcoat, a bit short for the belly
    n = 60
    turn = [360 * i / n for i in range(n)]
    neck = lambda phi: 0.755 - 0.270 * max(0, 1 - abs((phi + 180) % 360 - 180) / 50) ** 1.1
    rows = [(0.298, -0.006, "Rib"), (0.293, 0.010, "Rib"), (0.300, 0.015, "Rib"), (0.334, 0.013, "Rib"), (0.346, 0.023, "Knit"), (0.366, 0.024, "Stripe"), (0.386, 0.023, "Knit")]
    rows = [([z] * n, lift, color) for z, lift, color in rows]
    for k in (0.35, 0.7, 1, 1):
        rows.append(([0.386 + (neck(phi) - 0.386) * k for phi in turn], 0.023 - 0.009 * k, "Knit"))
    rows[-1] = (rows[-1][0], -0.006, "Knit")
    wool = [around(phi, z, lift + (0.005 if i % 2 and color == "Rib" and lift > 0 else 0)) for heights, lift, color in rows for i, (phi, z) in enumerate(zip(turn, heights))]
    faces = [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i] for r in range(len(rows) - 1) for i in range(n)]
    other = {"Rib": "Knit"}  # ribbing: every second stitch lies deeper
    front = lambda i, color: "Rib" if i in (0, n - 1) and color == "Knit" else color  # where it buttons up
    torso.add(wool, faces, [front(i, other.get(color, color) if i % 2 else color) for _, _, color in rows[:-1] for i in range(n)], middle)
    torso.cord([around(phi, neck(phi), 0.014) for phi in turn[::3]], 0.0125, "Rib")
    for z in (0.450, 0.405):
        torso.blob(around(0, z, 0.020), (0.0135, 0.008, 0.0135), "Button", 10, 6)
    for side in (-1, 1):  # armholes
        torso.cord([around(side * (82 + 17 * math.cos(t)), SHOULDER.z + 0.076 * math.sin(t), 0.014) for t in (2 * math.pi * i / 16 for i in range(16))], 0.0125, "Rib")
    torso.object("Torso", BODY, body, 60)


def build_arms(body):
    # Built hanging straight down, thumbs forward, palms in; `rest` bends them
    elbow, wrist = SHOULDER - UP * UPPER_ARM, SHOULDER - UP * (UPPER_ARM + FORE_ARM)
    for side, tag in ((1, "L"), (-1, "R")):
        s = Shape()
        s.limb(SHOULDER, elbow, 0.064, 0.056, "Fur")
        upper = s.mirrored(side).object(f"Arm{tag}", mirror(SHOULDER, side), body)
        s = Shape()
        s.limb(elbow, wrist + UP * 0.020, 0.056, 0.044, "Fur")
        s.blob(wrist - UP * 0.018, (0.034, 0.046, 0.044), "Pink", 12, 7)
        for y, z in ((-0.026, 0.052), (0, 0.060), (0.026, 0.052)):
            s.blob(wrist + Vector((0, y, -z)), (0.0165, 0.0165, 0.026), "Pink", 8, 6)
        s.blob(wrist + Vector((-0.006, -0.046, -0.012)), (0.015, 0.018, 0.022), "Pink", 8, 6)
        s.mirrored(side).object(f"Fore{tag}", mirror(elbow, side), upper)
    # The pointing finger, for the arm on the board's side: hidden in the paw until it is needed
    s, root = Shape(), wrist + Vector((0, -0.020, -0.030))
    s.blob(root - UP * 0.028, (0.0165, 0.0165, 0.034), "Pink", 8, 6)
    s.object("Finger", root, bpy.data.objects["ForeL"])


def build_legs(root):
    for side, tag in ((1, "L"), (-1, "R")):
        s = Shape()
        s.blob((HIP.x, -0.050, 0.140), (0.128, 0.170, 0.104), "Fur", 14, 9)
        s.blob((HIP.x, -0.160, 0.040), (0.076, 0.145, 0.042), "Pink", 16, 8)
        for x, y, r in ((-0.050, -0.272, 0.032), (0, -0.294, 0.035), (0.050, -0.272, 0.032)):
            s.blob((HIP.x + x, y, 0.035), (r, r * 1.3, 0.035), "Pink", 10, 6)
        s.mirrored(side).object(f"Leg{tag}", mirror(HIP, side), root)


# ---------------------------------------------------------------- pose

def aim(ob, along, hinge):
    """Points an arm part (built hanging down, bending round X) along a direction."""
    along = along.normalized()
    hinge = (hinge - along * hinge.dot(along)).normalized()
    world = Matrix((hinge, along.cross(hinge) * -1, -along)).transposed()
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = (ob.parent.matrix_world.to_3x3().inverted() @ world).to_quaternion()
    bpy.context.view_layer.update()


def reach(tag, target, pole):
    """Puts a wrist at `target`, with the elbow towards `pole`."""
    a = Vector(bpy.data.objects[f"Arm{tag}"]["joint"])
    to = target - a
    dist = min(to.length, (UPPER_ARM + FORE_ARM) * 0.999)
    to.normalize()
    x = (UPPER_ARM ** 2 - FORE_ARM ** 2 + dist ** 2) / (2 * dist)
    out = (pole - to * pole.dot(to)).normalized()
    elbow = a + to * x + out * math.sqrt(max(0, UPPER_ARM ** 2 - x * x))
    hinge = to.cross(out)
    aim(bpy.data.objects[f"Arm{tag}"], elbow - a, hinge)
    aim(bpy.data.objects[f"Fore{tag}"], a + to * dist - elbow, hinge)


def rest():
    for side, tag in ((1, "L"), (-1, "R")):
        reach(tag, mirror(PAW, side), Vector((side, 0, -0.3)))


# ---------------------------------------------------------------- output

def shots(folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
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

    def shoot(name, eye, target, lens, size=(560, 700)):
        scene.render.resolution_x, scene.render.resolution_y = size
        cam.location, cam.data.lens = eye, lens
        cam.rotation_euler = (Vector(eye) - Vector(target)).to_track_quat("Z", "Y").to_euler()
        scene.render.filepath = str(folder / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    middle = (0, 0, 0.68)
    shoot("front", (0, -4, 1.0), middle, 78)
    shoot("quarter", (2.4, -3.2, 1.3), middle, 78)
    shoot("side", (4, 0, 1.0), middle, 78)
    shoot("back", (-1.6, 3.6, 1.4), middle, 78)
    shoot("face", (0.45, -1.9, 1.15), (0, -0.1, 1.02), 90, (700, 620))
    shoot("small", (0.6, -4, 1.3), middle, 78, (120, 150))
    find = bpy.data.objects
    find["Jaw"].location.z -= 0.055
    find["Finger"].scale.z = 2
    reach("L", Vector((0.60, -0.10, 0.78)), Vector((0, 0.4, -1)))
    reach("R", Vector((-0.24, -0.27, 0.62)), Vector((-1, 0.1, -0.7)))
    shoot("pointing", (0.5, -4, 1.1), (0.12, 0, 0.68), 70, (700, 700))
    shoot("paw", (0.8, -1.5, 0.95), (0.42, -0.1, 0.75), 80)


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    root = place(bpy.data.objects.new("Michael", None), Vector(), None)
    body = place(bpy.data.objects.new("Body", None), BODY, root)
    build_head(body)
    build_torso(body)
    build_arms(body)
    build_legs(root)
    bpy.context.view_layer.update()
    rest()
    parts = [root, *root.children_recursive]
    for ob in parts:
        del ob["joint"]
        ob.select_set(True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format="GLB", use_selection=True, export_apply=True, export_animations=False, export_texcoords=False,
        export_vertex_color="MATERIAL", export_yup=True,
    )
    meshes = [ob for ob in parts if ob.type == "MESH"]
    points = [ob.matrix_world @ Vector(c) for ob in meshes for c in ob.bound_box]
    size = [max(p[i] for p in points) - min(p[i] for p in points) for i in range(3)]
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
    print("MICHAEL", sum(tris.values()), "triangles", tris, "size", [round(s, 2) for s in size], OUT.stat().st_size // 1024, "KB")
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if args:
        for ob, joint in ((o, o.matrix_world.translation.copy()) for o in parts):
            ob["joint"] = joint
        shots(args[0])


main()
