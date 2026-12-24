"""Builds Blot, the ink monster of the hunt, and writes public/models/blot.glb.

  blender -b --factory-startup -P art/blot.py            (writes the model)
  blender -b --factory-startup -P art/blot.py -- shots/  (also renders pictures to check it)

Metres, in the axes of the app: x to its left, y up, z forward; `flip` turns them into Blender's.
The body is one distance field: soft unions of tubes and eggs, with the mouth and the eyes cut out. Its surface is
taken off, thinned and skinned here. blot.ts makes it move, so all bones point straight up and no turn means this pose.
"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "blot.glb"
VOXEL = 0.0055
BODY_TRIANGLES = 12100
LOW, HIGH = np.array([-1.30, -0.03, -0.66]), np.array([1.30, 2.52, 0.50])
V = lambda *p: np.array(p, float)
unit = lambda v: v / np.linalg.norm(v)
flip = lambda p: Vector((p[0], -p[2], p[1]))
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rnd = random.Random(7)
HEAD, BIG = V(0, 1.80, 0.02), 1.15  # the head is drawn at one size and then grown from here: heavy, wider than its shoulders
grow, shrink = lambda p: HEAD + (p - HEAD) * BIG, lambda p: HEAD + (p - HEAD) / BIG

# Where the bones turn. Of the limbs only the left one (+x); `mirror` makes the other.
ALONG = unit(V(0.69, -0.72, 0))  # the arm
FRONT = V(0, 0, 1)
SHOULDER = V(0.158, 1.555, -0.03)
ELBOW, WRIST = SHOULDER + ALONG * 0.5, SHOULDER + ALONG * 1.0
HIP, KNEE, ANKLE = V(0.075, 0.97, 0), V(0.085, 0.53, 0.015), V(0.085, 0.075, -0.01)
# Fingers: where they start, seen from the wrist (along the arm, to the front), which way they fan out, how long, how thick
FINGERS = [(0.098, -0.030, -0.25, 0.29, 0.0135), (0.108, 0.002, 0.0, 0.35, 0.0145), (0.098, 0.034, 0.26, 0.31, 0.0135), (0.035, 0.036, 0.95, 0.22, 0.0135)]
MOUTH_AXIS, MOUTH_WIDE = V(0, 0, 0.06), 1.42  # the mouth runs round this upright line, so far to each side (radians)
EYES = {"L": (V(0.092, 2.050, 0.1), 0.080), "R": (V(-0.104, 2.066, 0.1), 0.050)}  # where to look for the skin, and the size

BONES = {  # name: (parent, joint)
    "body": (None, V(0, 0, 0)), "puddle": (None, V(0, 0, 0)),
    "hips": ("body", V(0, 1.0, 0)), "spine": ("hips", V(0, 1.16, -0.005)), "chest": ("spine", V(0, 1.37, -0.03)),
    "neck": ("chest", V(0, 1.61, -0.025)), "head": ("neck", HEAD), "jaw": ("head", grow(V(0, 1.90, 0.02))),
    "chin": ("jaw", grow(V(0, 1.79, 0.22))), "crest": ("head", grow(V(0, 2.13, -0.06))),
    "hemF": ("hips", V(0, 0.98, 0.08)), "hemB": ("hips", V(0, 0.98, -0.08)), "hemL": ("hips", V(0.1, 0.98, 0)), "hemR": ("hips", V(-0.1, 0.98, 0)),
}

mirror = lambda p: p * V(-1, 1, 1)
sides = (("L", lambda p: p), ("R", mirror))
finger_way = lambda fan: unit(ALONG * math.cos(fan) + FRONT * math.sin(fan))
for tag, m in sides:
    BONES |= {"upper" + tag: ("chest", m(SHOULDER)), "fore" + tag: ("upper" + tag, m(ELBOW)), "hand" + tag: ("fore" + tag, m(WRIST))}
    for i, (out, front, fan, long, _) in enumerate(FINGERS):
        knuckle = WRIST + ALONG * out + FRONT * front
        BONES |= {f"finger{i}{tag}": ("hand" + tag, m(knuckle)), f"tip{i}{tag}": (f"finger{i}{tag}", m(knuckle + finger_way(fan) * long * 0.45))}
    BONES |= {"thigh" + tag: ("hips", m(HIP)), "shin" + tag: ("thigh" + tag, m(KNEE)), "foot" + tag: ("shin" + tag, m(ANKLE))}


# ---------------------------------------------------------------- the shape, as a distance field

def tube(p, points, radii):
    """Distance to a chain of cones with round ends."""
    d = np.full(p.shape[:-1], 9.0, np.float32)
    for a, b, ra, rb in zip(points, points[1:], radii, radii[1:]):
        t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        d = np.minimum(d, np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t))
    return d


def egg(p, center, radii):
    q = p - center
    k = np.linalg.norm(q / radii, axis=-1) + 1e-6
    return k * (k - 1) / (np.linalg.norm(q / radii ** 2, axis=-1) + 1e-6)


def melt(a, b, k):
    """The smaller of two distances, with a soft seam."""
    return np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)


class Part:
    """A piece of the body: a distance, the bone it belongs to, how softly it joins the rest."""

    def __init__(self, bone, soft, points, radii):
        self.bone, self.soft, self.points, self.radii = bone, soft, [V(*p) for p in points], radii
        self.egg = len(points) == 1
        reach = np.max(radii) + soft + 0.03
        self.low, self.high = np.min(self.points, 0) - reach, np.max(self.points, 0) + reach
        self.thick = float(np.max(radii))

    def grow(self):
        self.__init__(self.bone, self.soft, [grow(p) for p in self.points], [r * BIG for r in self.radii])

    def __call__(self, p):
        return egg(p, self.points[0], V(*self.radii)) if self.egg else tube(p, self.points, self.radii)


def drip(bone, points, thick, drop=1.0, soft=0.03):
    """Ink that runs out along a curve into a thread, with a drop at its end."""
    q = [2 * V(*points[0]) - V(*points[1]), *(V(*p) for p in points), 2 * V(*points[-1]) - V(*points[-2])]
    curve = [0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k ** 3)
             for a, b, c, d in zip(q, q[1:], q[2:], q[3:]) for k in (0, 0.33, 0.67)] + [q[-2]]
    n = len(curve)
    return Part(bone, soft, curve, [0.0045 + thick * (1 - i / (n - 1)) ** 1.25 for i in range(n - 2)] + [0.0065 + 0.0025 * drop, 0.007 + 0.003 * drop])


def parts():
    out = [
        Part("hips", 0.05, [(0, 1.01, 0)], (0.092, 0.10, 0.076)),
        Part("spine", 0.05, [(0, 1.1, 0), (0, 1.22, -0.01), (0, 1.32, -0.025)], (0.076, 0.066, 0.085)),
        Part("chest", 0.06, [(0, 1.44, -0.035)], (0.132, 0.165, 0.098)),
        Part("chest", 0.05, [(-0.15, 1.555, -0.03), (0, 1.585, -0.045), (0.15, 1.555, -0.03)], (0.046, 0.062, 0.046)),
        Part("neck", 0.06, [(0, 1.59, -0.035), (0, 1.70, -0.005), (0, 1.80, 0.03)], (0.068, 0.054, 0.066)),
        Part("head", 0.08, [(0, 2.01, 0.075)], (0.188, 0.21, 0.195)),
        Part("head", 0.09, [(0, 1.885, 0.115)], (0.226, 0.125, 0.185)),
        Part("head", 0.07, [(-0.13, 1.83, 0.10)], (0.105, 0.095, 0.12)),  # one cheek has run down further
        # The splash at the back of its head: flung to its left, with one strand that hangs down on its right
        drip("crest", [(0.04, 2.10, 0.0), (0.09, 2.26, -0.08), (0.18, 2.36, -0.19), (0.30, 2.37, -0.30)], 0.085, 4, 0.08),
        drip("crest", [(0.10, 2.06, -0.03), (0.19, 2.17, -0.13), (0.29, 2.20, -0.26), (0.36, 2.13, -0.38)], 0.062, 3, 0.07),
        drip("crest", [(0.02, 2.05, -0.06), (0.05, 2.17, -0.21), (0.03, 2.17, -0.37), (0.0, 2.05, -0.50)], 0.080, 4, 0.08),
        drip("crest", [(0.14, 1.96, -0.04), (0.23, 1.99, -0.16), (0.31, 1.91, -0.27)], 0.052, 2, 0.06),
        drip("crest", [(-0.05, 2.15, 0.02), (-0.07, 2.245, -0.05), (-0.05, 2.30, -0.15)], 0.038, 1, 0.05),
        drip("crest", [(-0.11, 2.05, -0.07), (-0.17, 2.10, -0.18), (-0.245, 2.02, -0.28), (-0.25, 1.90, -0.32)], 0.056, 3, 0.07),
        drip("head", [(-0.13, 2.10, 0.05), (-0.20, 2.08, 0.045), (-0.232, 1.96, 0.04), (-0.245, 1.80, 0.035), (-0.24, 1.66, 0.03)], 0.034, 3, 0.05),
        drip("head", [(0.05, 1.95, -0.08), (0.07, 1.83, -0.15), (0.06, 1.66, -0.18)], 0.05, 1, 0.05),
        drip("head", [(-0.06, 1.95, -0.08), (-0.09, 1.82, -0.14), (-0.10, 1.71, -0.16)], 0.045, 1, 0.05),
    ]
    for i in range(9):  # knobs down its back
        y = 1.14 + i * 0.062
        out.append(Part("spine" if y < 1.37 else "chest" if y < 1.6 else "neck", 0.03, [(0, y, (-0.068, -0.07, -0.082, -0.108, -0.125, -0.128, -0.118, -0.098, -0.078)[i])], (0.017, 0.021, 0.021)))
    for x, y, long in ((-0.178, 1.835, 0.08), (-0.115, 1.80, 0.16), (-0.045, 1.785, 0.075), (0.02, 1.785, 0.12), (0.085, 1.79, 0.225), (0.145, 1.81, 0.09), (0.196, 1.845, 0.15)):  # from its chin
        z = 0.115 + 0.15 * math.sqrt(max(0, 1 - (x / 0.226) ** 2))
        out.append(drip("chin", [(x, y + 0.03, z), (x, y - 0.03, z + 0.003), (x, y - 0.02 - long * 0.5, z), (x, y - 0.02 - long, z)], 0.028, 1.5, 0.035))
    for part in out:
        if part.bone in ("head", "chin", "crest"):
            part.grow()
    for i in range(12):  # it frays below the hips: threads of all lengths
        turn = (i + rnd.uniform(-0.3, 0.3)) / 12 * 2 * math.pi
        way, low = V(math.sin(turn), 0, math.cos(turn)), (0.80, 0.56, 0.74, 0.40, 0.82, 0.66, 0.50, 0.78, 0.60, 0.84, 0.36, 0.70)[i]
        at = lambda y, r: V(0, y, 0) + way * V(r * 1.15, 0, r * 0.92)
        bone = "hem" + ("F" if way[2] > 0.72 else "B" if way[2] < -0.72 else "L" if way[0] > 0 else "R")
        out.append(drip(bone, [at(1.06, 0.060), at(0.94, 0.094), at((0.9 + low) / 2, 0.116), at(low, 0.122)], 0.040, 2, 0.045))
    for tag, m in sides:
        arm = lambda t, back=0.0: SHOULDER + ALONG * t - FRONT * back
        limb = [
            Part("upper", 0.04, [arm(0), arm(0.12), arm(0.36), arm(0.5)], (0.047, 0.036, 0.026, 0.031)),
            Part("fore", 0.02, [arm(0.5), arm(0.62), arm(0.85), arm(1.0)], (0.031, 0.034, 0.024, 0.021)),
            Part("hand", 0.03, [WRIST, WRIST + ALONG * 0.06, WRIST + ALONG * 0.10 + FRONT * 0.022], (0.022, 0.030, 0.021)),
            Part("hand", 0.03, [WRIST + ALONG * 0.03, WRIST + ALONG * 0.10 - FRONT * 0.022], (0.024, 0.021)),
            Part("thigh", 0.05, [HIP, (HIP + KNEE) / 2, KNEE], (0.056, 0.038, 0.031)),
            Part("shin", 0.025, [KNEE + V(0, 0, 0.004), KNEE * 0.7 + ANKLE * 0.3 - V(0, 0, 0.008), ANKLE], (0.033, 0.030, 0.020)),
            Part("foot", 0.03, [ANKLE, ANKLE + V(0, -0.045, -0.02)], (0.021, 0.028)),
            Part("foot", 0.03, [ANKLE + V(0, -0.045, -0.02), ANKLE + V(0.012, -0.05, 0.10)], (0.028, 0.030)),
            *(drip("foot", [ANKLE + V(0.01, -0.052, 0.08), ANKLE + V(0.01 + x * 0.6, -0.057, 0.15), ANKLE + V(0.01 + x, -0.062, z)], 0.021, 1.5, 0.03) for x, z in ((-0.048, 0.19), (0.004, 0.235), (0.058, 0.20))),
        ]
        inward = V(-0.72, -0.69, 0)
        for t, long, back, in_ in ((0.20, 0.17, 1, 0.3), (0.36, 0.12, 0.2, 1), (0.50, 0.24, 1, 0.5), (0.60, 0.13, -0.4, 1), (0.70, 0.20, 0.9, 0.8), (0.82, 0.11, 0.5, -0.6)):  # ink that runs down the arm, to the hand
            t, way = t + (0.05 if tag == "R" else 0), unit(inward * in_ - FRONT * back)
            limb.append(drip("upper" if t < 0.5 else "fore", [arm(t - 0.05), arm(t + 0.02) + way * 0.026, arm(t + long * 0.6) + way * 0.046, arm(t + long) + way * (0.05 + long * 0.18)], 0.022, 1, 0.03))
        for i, (out_, front, fan, long, thick) in enumerate(FINGERS):
            knuckle, way = WRIST + ALONG * out_ + FRONT * front, finger_way(fan)
            middle = knuckle + way * long * 0.45
            limb += [
                Part(f"finger{i}", 0.018, [knuckle - way * 0.03, knuckle, knuckle + way * long * 0.25, middle], (thick, thick * 1.15, thick * 0.82, thick)),
                Part(f"tip{i}", 0.012, [middle, knuckle + way * long * 0.72, knuckle + way * long * 0.97, knuckle + way * long], (thick, thick * 0.72, thick * 0.5, thick * 0.62)),
            ]
        for p in limb:
            points = [tuple(m(q)) for q in p.points]
            out.append(Part(p.bone + tag, p.soft, points, p.radii))
    return out


def mouth_line(p):
    """How far round the mouth a point of the small head is, how far from the mouth's axis, and how high the lips meet there: a crooked grin."""
    q = p - MOUTH_AXIS
    turn = np.arctan2(q[..., 0], q[..., 2])
    return turn, np.hypot(q[..., 0], q[..., 2]), 1.868 + 0.075 * (turn / MOUTH_WIDE) ** 2 + 0.014 * np.sin(turn * 2.1 + 0.4)


def frame(way, up=V(0, 1, 0)):
    side = unit(np.cross(up, way))
    return side, np.cross(way, side), way


def carve(p, d, eyes):
    turn, out, line = mouth_line(p)
    half = 0.034 * np.sqrt(np.clip(1 - (turn / MOUTH_WIDE) ** 2, 0, 1)) - 0.03 * np.clip(np.abs(turn) - MOUTH_WIDE, 0, 1) - 0.002
    slit = np.maximum(np.abs(p[..., 1] - line) - half, 0.11 - out)
    hollow = egg(p, V(0, 1.885, 0.10), V(0.158, 0.075, 0.145))
    d = -melt(-d, melt(slit, hollow, 0.02), 0.014)
    for spot, way, size in eyes.values():  # a flat floor for each eye
        q = p - spot
        w = q @ way
        side = np.linalg.norm(q - w[..., None] * way, axis=-1)
        d = -melt(-d, np.maximum(side - size - 0.010, np.maximum(-w - 0.026, w - 0.1)), 0.016)
    return d


def surface(field, start, way):
    """The point where a ray leaves the body, and the way the skin faces there."""
    ts = np.arange(0, 0.4, 0.002)
    points = start + ts[:, None] * way
    d = np.min([part(points) for part in field if part.bone == "head"], 0)
    at = points[np.nonzero(d < 0)[0][-1]]
    near = lambda p: np.min([part(p[None])[0] for part in field if part.bone == "head"])
    return at, unit(np.array([near(at + e) - near(at - e) for e in np.eye(3) * 0.02]))


def body_field(field, eyes):
    size = np.ceil((HIGH - LOW) / VOXEL).astype(int)
    d = np.full(size, 0.15, np.float32)
    axes = [LOW[i] + np.arange(size[i], dtype=np.float32) * VOXEL for i in range(3)]

    def window(low, high):
        cut = tuple(slice(max(0, int((low[i] - LOW[i]) / VOXEL)), max(0, int((high[i] - LOW[i]) / VOXEL) + 1)) for i in range(3))
        return cut, np.stack(np.meshgrid(*(axes[i][cut[i]] for i in range(3)), indexing="ij"), -1)

    for part in field:
        cut, p = window(part.low, part.high)
        d[cut] = melt(d[cut], part(p).astype(np.float32), part.soft)
    # Ink has run down it: shallow ridges on the head and the trunk
    cut, p = window(V(-0.36, 0.95, -0.34), V(0.36, 2.36, 0.46))
    turn = np.arctan2(p[..., 0], p[..., 2] - 0.03)
    ridge = np.sin(turn * 11 + 1.6 * np.sin(p[..., 1] * 9) + p[..., 0] * 14) * np.sin(turn * 4 + p[..., 1] * 7)
    d[cut] += (0.0045 * ridge * step(0.03, 0.12, np.hypot(p[..., 0], p[..., 2] - 0.03))).astype(np.float32)
    cut, p = window(V(-0.32, 1.70, -0.12), V(0.32, 2.28, 0.46))
    d[cut] = BIG * carve(shrink(p), d[cut] / BIG, eyes)
    for tag, x, long, thick in (("L", -0.040, 0.042, 0.010), ("L", 0.012, 0.016, 0.009), ("R", 0.018, 0.012, 0.012), ("R", -0.020, 0.018, 0.007)):
        spot, way, size = eyes[tag]  # ink runs over the eyes
        side, up, _ = frame(way)
        rim = math.sqrt(size ** 2 - x * x)
        at = lambda y, out: spot + side * x + up * (rim + y) + way * out
        part = drip("head", [at(0.05, -0.055), at(0.01, -0.022), at(-long * 0.5, -0.012), at(-long, -0.012)], thick, 0.5, 0.016)
        part.grow()
        cut, p = window(part.low, part.high)
        d[cut] = melt(d[cut], part(p).astype(np.float32), part.soft)
    cut, p = window(V(-0.3, -0.03, -0.2), V(0.3, 0.05, 0.4))
    d[cut] = np.maximum(d[cut], 0.002 - p[..., 1].astype(np.float32))  # it stands flat
    return d


def sample(d, p):
    q = (p - LOW) / VOXEL
    i = np.clip(np.floor(q).astype(int), 0, np.array(d.shape) - 2)
    f = q - i
    return sum(d[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2]) for a in (0, 1) for b in (0, 1) for c in (0, 1))


# ---------------------------------------------------------------- the meshes

def new_object(name, points, faces, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([flip(p) for p in points], [], [list(map(int, f)) for f in faces])
    mesh.materials.append(material)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    return ob


def select(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def points_of(ob):
    co = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    return np.stack([co[:, 0], co[:, 2], -co[:, 1]], -1)


def skin_weights(p, field):
    """Each point follows the bones whose parts are nearest; thick parts share it over a longer way."""
    names = sorted({part.bone for part in field})
    d, thick = np.full((len(p), len(names)), 9.0), np.full((len(p), len(names)), 0.01)
    for part in field:
        i, got = names.index(part.bone), part(p)
        closer = got < d[:, i]
        d[closer, i], thick[closer, i] = got[closer], min(part.thick, 0.13)
    w = np.exp(-(d - d.min(1, keepdims=True)) / (0.24 * np.maximum(thick, thick[np.arange(len(p)), d.argmin(1)][:, None])))
    # The lower jaw: all below the mouth; past its corners the skin stretches
    q = shrink(p)
    turn, _, line = mouth_line(q)
    wide = np.abs(turn)
    soft = 0.004 + 0.07 * step(MOUTH_WIDE - 0.1, MOUTH_WIDE + 0.5, wide)
    jaw = step(-soft, soft, line - q[:, 1]) * (1 - step(MOUTH_WIDE + 0.1, MOUTH_WIDE + 0.8, wide)) * step(-0.03, 0.06, q[:, 2]) * step(1.70, 1.76, q[:, 1])
    names.append("jaw")
    w = np.column_stack([w, w[:, names.index("head")] * jaw])
    w[:, names.index("head")] *= 1 - jaw
    return names, w / w.sum(1, keepdims=True)


def bind(ob, names, w, arm):
    keep = np.argsort(-w, 1)[:, :4]
    for name in names:
        ob.vertex_groups.new(name=name)
    for v, best in enumerate(keep):
        total = w[v, best].sum()
        for i in best:
            if w[v, i] / total > 0.01:
                ob.vertex_groups[int(i)].add([v], float(w[v, i] / total), "REPLACE")
    ob.parent = arm
    ob.modifiers.new("Skin", "ARMATURE").object = arm


def build_body(field, eyes, arm, material):
    d = body_field(field, eyes)
    grid = openvdb.FloatGrid(0.15)
    grid.copyFromArray(d, tolerance=0)
    points, triangles, quads = grid.convertToPolygons(0.0, 0.0)
    points = LOW + points * VOXEL
    ob = new_object("Ink", points, [*(t[::-1] for t in triangles), *(q[::-1] for q in quads)], material)
    # Only the largest piece: a cut can leave crumbs
    select(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")
    pieces = sorted(bpy.context.selected_objects, key=lambda o: -len(o.data.vertices))
    ob = pieces[0]
    for crumb in pieces[1:]:
        print("crumb", len(crumb.data.vertices), points_of(crumb).mean(0).round(2))
        bpy.data.objects.remove(crumb)
    # Thin it out, most where it is flat
    thin = ob.modifiers.new("Thin", "DECIMATE")
    thin.ratio, thin.use_collapse_triangulate = BODY_TRIANGLES / (2 * len(ob.data.vertices)), True
    select(ob)
    bpy.ops.object.modifier_apply(modifier="Thin")
    ob.name = "Ink"

    p = points_of(ob)
    normals = np.stack([sample(d, p + e) - sample(d, p - e) for e in np.eye(3) * VOXEL * 1.2], -1)
    normals /= np.linalg.norm(normals, axis=1, keepdims=True) + 1e-9
    names, w = skin_weights(p, field)
    edges = np.array([e.vertices[:] for e in ob.data.edges])
    lips = names.index("jaw")
    for _ in range(3):  # no creases
        total, count = w * 1.0, np.ones(len(p))
        for a, b in (edges.T, edges.T[::-1]):
            np.add.at(total, a, w[b])
            np.add.at(count, a, 1)
        smooth = total / count[:, None]
        firm = (np.abs(mouth_line(shrink(p))[0]) < MOUTH_WIDE - 0.1) & (w[:, lips] + w[:, names.index("head")] > 0.5)
        w = np.where(firm[:, None], w, smooth)

    # The puddle it melts into: a splash with a hump where the body goes in
    ring, rows = 64, [(0.0, 0.05), (0.22, 0.045), (0.42, 0.020), (0.88, 0.012), (1.0, 0.001)]
    lobes = ((0.3, 0.13), (1.5, 0.05), (2.2, 0.16), (3.4, 0.09), (4.3, 0.17), (5.4, 0.07))
    edge = [0.44 + 0.03 * math.sin(3 * a + 1) + sum(far * math.exp(-((a - at + math.pi) % (2 * math.pi) - math.pi) ** 2 / 0.10) for at, far in lobes) for a in (i / ring * 2 * math.pi for i in range(ring))]
    flat = [V(0, rows[0][1], 0)] + [V(math.sin(i / ring * 2 * math.pi) * edge[i] * r, y, math.cos(i / ring * 2 * math.pi) * edge[i] * r) for r, y in rows[1:] for i in range(ring)]
    faces = [(0, 1 + i, 1 + (i + 1) % ring) for i in range(ring)]
    for k in range(len(rows) - 2):
        a, b = 1 + k * ring, 1 + (k + 1) * ring
        faces += [(a + i, b + i, b + (i + 1) % ring, a + (i + 1) % ring) for i in range(ring)]
    for turn, out, size in ((0.5, 0.72, 0.045), (1.9, 0.68, 0.03), (2.6, 0.75, 0.055), (4.1, 0.7, 0.035), (5.3, 0.74, 0.05)):  # drops beside it
        middle, first = V(math.sin(turn) * out, 0, math.cos(turn) * out), len(flat)
        flat += [middle + V(0, size * 0.3, 0)] + [middle + V(math.sin(a) * size, 0.001, math.cos(a) * size) for a in (i / 7 * 2 * math.pi for i in range(7))]
        faces += [(first, first + 1 + i, first + 1 + (i + 1) % 7) for i in range(7)]
    puddle = new_object("Puddle", flat, faces, material)
    puddle.data.update()
    around = np.array([n.vector[:] for n in puddle.data.vertex_normals])
    normals = np.concatenate([normals, np.stack([around[:, 0], around[:, 2], -around[:, 1]], -1)])
    names.append("puddle")
    w = np.block([[w, np.zeros((len(w), 1))], [np.zeros((len(flat), w.shape[1])), np.ones((len(flat), 1))]])
    select(ob)
    puddle.select_set(True)
    bpy.ops.object.join()
    ob.data.normals_split_custom_set_from_vertices([flip(n) for n in normals])
    bind(ob, names, w, arm)
    return ob


def build_glow(eyes, arm, material):
    """Eyes, pupils and teeth. The brighter a colour here, the more it glows (blot.ts)."""
    points, faces, colors, bones, weights = [], [], [], [], []

    def add(ps, fs, cs, bone):
        faces.extend([len(points) + i for i in f] for f in fs)
        points.extend(grow(p) for p in ps)
        colors.extend(cs)
        bones.extend([bone] * len(ps))

    def disc(center, way, radius, dome, rows, ring, bone, rough=0.0):
        """A round thing that bulges: rows of (how far out, colour)."""
        side, up, way = frame(way)
        turns = [rnd.uniform(0, 6) for _ in range(4)]
        edge = [1 + rough * sum(k * math.sin(n * i / ring * 2 * math.pi + a) for n, k, a in zip((2, 3, 5, 9), (0.5, 0.6, 0.3, 0.3), turns)) for i in range(ring)]  # torn, not cut
        ps, cs = [center + way * dome], [rows[0][1]]
        for r, color in rows[1:]:
            for i in range(ring):
                a, far = i / ring * 2 * math.pi, radius * r * (1 + (edge[i] - 1) * r)
                ps.append(center + side * math.sin(a) * far + up * math.cos(a) * far + way * dome * (1 - r * r))
                cs.append(color)
        fs = [(0, 1 + i, 1 + (i + 1) % ring) for i in range(ring)]
        for k in range(len(rows) - 2):
            a, b = 1 + k * ring, 1 + (k + 1) * ring
            fs += [f for i in range(ring) for f in ((a + i, b + i, b + (i + 1) % ring), (a + i, b + (i + 1) % ring, a + (i + 1) % ring))]
        add(ps, [f[::-1] for f in fs], cs, bone)

    for tag, (spot, way, size) in eyes.items():
        pale, rim = (1.0, 0.95, 0.78), (0.42, 0.40, 0.36)
        disc(spot - way * 0.022, way, size, 0.016, [(0, pale), (0.6, (0.98, 0.92, 0.74)), (0.88, (0.80, 0.74, 0.58)), (1.02, rim)], 40, "eye" + tag, 0.075)
        disc(spot - way * 0.0045, way, size * 0.17, 0.003, [(0, (0.005, 0.005, 0.01)), (0.7, (0.005, 0.005, 0.01)), (1, (0.02, 0.02, 0.03))], 12, "pupil" + tag)

    for upper in (True, False):  # stubs of chalk, all crooked
        count = 14 if upper else 11
        for i in range(count):
            if i == (4 if upper else 7):
                continue  # one is missing
            turn = (i - (count - 1) / 2) / count * 2.5 + rnd.uniform(-0.05, 0.05)
            wide, long = rnd.uniform(0.0085, 0.0165) * (1.1 - 0.3 * abs(turn)), rnd.uniform(0.036, 0.088) * (1.1 - 0.35 * abs(turn)) * (1 if upper else 1.2)
            line = float(mouth_line(V(math.sin(turn), 0, math.cos(turn)) + MOUTH_AXIS)[2])
            gum = 0.034 * math.sqrt(1 - (turn / MOUTH_WIDE) ** 2)
            root = V(math.sin(turn) * 0.190, line + (gum + 0.016) * (1 if upper else -1), 0.06 + math.cos(turn) * (0.196 if upper else 0.206))
            way = unit(V(math.sin(turn) * 0.25 + rnd.uniform(-0.32, 0.32), -1 if upper else 1, math.cos(turn) * 0.18 + rnd.uniform(-0.05, 0.12)))
            side, front, way = frame(way, V(math.sin(turn), 0, math.cos(turn)))
            white = rnd.choice([(0.74, 0.72, 0.64)] * 5 + [(0.76, 0.68, 0.42), (0.55, 0.66, 0.74), (0.76, 0.56, 0.54)])
            ps, cs, n = [], [], 6
            for t, r, dark in ((0, 1.05, 0.05), (0.92, 0.9, 1.0), (1.0, 0.66, 0.85)):
                for k in range(n):
                    a = k / n * 2 * math.pi
                    chip = 0.10 * math.sin(a + i) if t > 0.9 else 0  # broken off, not sharpened
                    ps.append(root + way * long * (t + chip) + (side * math.sin(a) + front * math.cos(a) * 0.8) * wide * r)
                    cs.append(tuple(c * dark for c in white))
            ps.append(root + way * long * 1.0)
            cs.append(tuple(c * 0.85 for c in white))
            fs = [f for q in range(2) for k in range(n) for f in ((q * n + k, q * n + n + k, q * n + n + (k + 1) % n), (q * n + k, q * n + n + (k + 1) % n, q * n + (k + 1) % n))]
            add(ps, fs + [(2 * n + k, 3 * n, 2 * n + (k + 1) % n) for k in range(n)], cs, "head" if upper else "jaw")

    ob = new_object("Glow", points, faces, material)
    paint = ob.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    paint.data.foreach_set("color", [c for color in colors for c in (*color, 1)])
    select(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    names = sorted(set(bones))
    bind(ob, names, np.array([[float(b == n) for n in names] for b in bones]), arm)
    return ob


def build_skeleton(eyes):
    for tag, (spot, way, size) in eyes.items():
        BONES["eye" + tag] = ("head", grow(spot - way * 0.022))
        BONES["pupil" + tag] = ("eye" + tag, grow(spot - way * (0.0045 + size * size / 0.032)))  # the middle of the ball the eye is a piece of
    arm = bpy.data.objects.new("Blot", bpy.data.armatures.new("Blot"))
    bpy.context.collection.objects.link(arm)
    select(arm)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (parent, joint) in BONES.items():
        bone = arm.data.edit_bones.new(name)
        bone.head, bone.tail = flip(joint), flip(joint) + Vector((0, 0, 0.05))
        bone.parent = arm.data.edit_bones[parent] if parent else None
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


# ---------------------------------------------------------------- the scribbles

GLYPHS = {  # pen strokes in a box one wide and two high
    "0": [[(.5, 2), (.1, 1.5), (.1, .5), (.5, 0), (.9, .5), (.9, 1.5), (.5, 2)]], "1": [[(.2, 1.5), (.6, 2), (.55, 0)]],
    "2": [[(.1, 1.6), (.5, 2), (.9, 1.6), (.7, 1), (.05, 0), (.95, .05)]], "3": [[(.1, 1.8), (.6, 2), (.85, 1.5), (.4, 1.05), (.9, .6), (.6, 0), (.05, .25)]],
    "4": [[(.7, 0), (.65, 2), (.05, .7), (1, .65)]], "5": [[(.9, 2), (.2, 1.95), (.15, 1.15), (.7, 1.2), (.9, .6), (.5, 0), (.05, .2)]],
    "6": [[(.8, 2), (.2, 1.2), (.1, .4), (.5, 0), (.9, .4), (.6, .95), (.15, .6)]], "7": [[(.05, 1.95), (.95, 2), (.35, 0)], [(.3, 1), (.8, 1.05)]],
    "8": [[(.5, 1.05), (.15, 1.5), (.5, 2), (.85, 1.5), (.5, 1.05), (.1, .5), (.5, 0), (.9, .5), (.5, 1.05)]], "9": [[(.85, 1.4), (.4, 1.05), (.15, 1.5), (.5, 2), (.85, 1.5), (.7, 0)]],
    "+": [[(.5, 1.5), (.5, .5)], [(.05, 1), (.95, 1)]], "-": [[(.1, 1), (.9, 1.05)]], "x": [[(.1, 1.4), (.9, .4)], [(.9, 1.4), (.15, .4)]], "=": [[(.05, 1.25), (.95, 1.3)], [(.05, .75), (.95, .8)]], " ": [],
}
WRONG = ["7x8=54", "9+6=16", "12-5=8", "3x9=29", "6x6=32", "15+7=21", "8x4=36", "20-7=12", "5x5=30", "11x3=36", "2+2x3=12", "81-9=71", "4x7=27"]


def scribbles(size=512):
    """Sums with wrong answers in blue pen, crossed out in red. Black means nothing is written there."""
    picture = np.zeros((size, size, 3), np.float32)

    def stroke(points, color, thick):
        for a, b in zip(points, points[1:]):
            low, high = np.floor(np.minimum(a, b) - 4).astype(int), np.ceil(np.maximum(a, b) + 4).astype(int)
            x, y = np.meshgrid(np.arange(low[0], high[0]), np.arange(low[1], high[1]))
            p = np.stack([x, y], -1)
            t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a) + 1e-6), 0, 1)
            ink = np.clip(thick - np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) + 0.5, 0, 1)[..., None]
            at = (y % size, x % size)  # it repeats without a seam
            picture[at] = np.maximum(picture[at], ink * np.array(color))

    row = 0
    for line in range(9):
        x, base = rnd.uniform(0, 160), line * size / 9 + 14
        while x < size - 60 + rnd.uniform(0, 80):
            text, tall, tilt = WRONG[row % len(WRONG)], rnd.uniform(13, 18), rnd.uniform(-0.12, 0.12)
            row += 1
            start, blue = x, (0.10, 0.18, rnd.uniform(0.6, 0.85))
            for letter in text:
                for points in GLYPHS[letter]:
                    stroke([V(x + (px + rnd.uniform(-0.05, 0.05)) * tall * 0.75 + py * 2, base + (py + rnd.uniform(-0.04, 0.04)) * tall + (x - start) * tilt) for px, py in points], blue, 1.1)
                x += tall * 1.05
            y = base + tall
            stroke([V(start - 6 + (x - start + 10) * k, y + rnd.uniform(-4, 4) + (x - start) * k * tilt) for k in np.linspace(0, 1, 5)], (0.72, 0.03, 0.05), 0.9)
            x += rnd.uniform(26, 70)
    image = bpy.data.images.new("Scribbles", size, size)
    image.pixels.foreach_set(np.concatenate([picture, np.ones((size, size, 1), np.float32)], -1).ravel())
    image.pack()
    return image


# ---------------------------------------------------------------- output

def materials():
    ink = bpy.data.materials.new("Ink")
    nodes = ink.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.2
    bsdf.inputs["Metallic"].default_value = 0
    picture = nodes.new("ShaderNodeTexImage")
    picture.image = scribbles()
    ink.node_tree.links.new(picture.outputs[0], bsdf.inputs["Base Color"])
    glow = bpy.data.materials.new("Glow")
    nodes = glow.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    paint = nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Color"
    glow.node_tree.links.new(paint.outputs[0], bsdf.inputs["Base Color"])
    glow.node_tree.links.new(paint.outputs[0], bsdf.inputs["Emission Color"])
    bsdf.inputs["Roughness"].default_value = 0.7
    return ink, glow


def shots(folder, ink, glow):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "AgX"
    find = lambda m: next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs
    for link in list(find(ink)["Base Color"].links):
        ink.node_tree.links.remove(link)
    find(ink)["Base Color"].default_value = (0.02, 0.022, 0.035, 1)
    find(glow)["Emission Strength"].default_value = 0.6
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.30, 0.32, 0.38, 1)
    for energy, at, size in ((260, (2.5, -3, 3.4), 2), (160, (-3, -1, 2.2), 1.5), (260, (1.5, 3.2, 3), 2)):
        lamp = bpy.data.objects.new("Lamp", bpy.data.lights.new("Lamp", "AREA"))
        lamp.data.energy, lamp.data.size, lamp.location = energy, size, at
        lamp.rotation_euler = (Vector(at) - Vector((0, 0, 1.3))).to_track_quat("Z", "Y").to_euler()
        scene.collection.objects.link(lamp)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam

    def shoot(name, eye, target, lens, size=(620, 760)):
        scene.render.resolution_x, scene.render.resolution_y = size
        cam.location, cam.data.lens = flip(eye), lens
        cam.rotation_euler = (flip(eye) - flip(target)).to_track_quat("Z", "Y").to_euler()
        scene.render.filepath = str(folder / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    middle = V(0, 1.12, 0)
    shoot("front", V(0, 1.4, 6), middle, 74)
    shoot("quarter", V(3.4, 1.7, 5), middle, 74)
    shoot("side", V(6, 1.4, 0), middle, 74)
    shoot("back", V(-2.6, 1.8, -5.4), middle, 74)
    shoot("face", V(0.35, 2.0, 1.7), V(0, 1.97, 0.1), 80)
    shoot("cheek", V(1.4, 1.75, 1.2), V(0, 1.97, 0.05), 80)
    shoot("hand", V(1.35, 1.0, 1.3), V(0.98, 0.70, 0), 80)
    shoot("feet", V(0.8, 0.9, 1.6), V(0, 0.45, 0.02), 70)


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    field = parts()
    eyes = {}
    for tag, (start, size) in EYES.items():
        spot, way = surface(field, grow(start), FRONT)
        eyes[tag] = (shrink(spot), unit(way * V(0.55, 0.6, 1)), size)  # they look ahead more than the skin does
    ink, glow = materials()
    arm = build_skeleton(eyes)
    meshes = [build_body(field, eyes, arm, ink), build_glow(eyes, arm, glow)]
    bpy.ops.object.select_all(action="DESELECT")
    for ob in [arm, *meshes]:
        ob.select_set(True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format="GLB", use_selection=True, export_animations=False, export_texcoords=False, export_yup=True,
        export_vertex_color="MATERIAL", export_image_format="JPEG", export_image_quality=82,
    )
    OUT.write_bytes(OUT.read_bytes().replace(b'"texCoord":-1', b'"texCoord":0 '))  # the app maps the scribbles itself, but the file has to be a valid one
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
    print("BLOT", sum(tris.values()), "triangles", tris, {o.name: len(o.data.vertices) for o in meshes}, len(BONES), "bones", OUT.stat().st_size // 1024, "KB")
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if args:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[0]).resolve() / "blot.blend")) if Path(args[0]).is_dir() else None
        shots(args[0], ink, glow)


main()
