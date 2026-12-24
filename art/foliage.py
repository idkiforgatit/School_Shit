# Leaves, needles and flowers for trees, bushes and beds, and the plants in the rooms: blender -b -P art/foliage.py -- [public]
# Lays real leaves (CC0 scans on this computer, see public/textures/CREDITS.md) out as sprays, photographs them from the front into
# textures/leaves.webp and thins the mesh of a potted plant into models/plant.glb. Cells: see CELLS in components/campus/foliage.ts.
import math
import os
import random
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

SCANS = os.path.expanduser("~/Downloads/Secure/SourceArt/CC0/polyhaven/")
OUT = os.path.abspath(sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "public")
TMP = bpy.app.tempdir
CELL = 512
scene = None


def pixels(image):
    w, h = image.size
    a = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(h, w, 4)


def picture(name, a):
    image = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True)
    image.alpha_mode = "STRAIGHT"
    image.pixels.foreach_set(a.astype(np.float32).ravel())
    image.update()
    image.pack()
    return image


def paint(name, image=None, color=(1, 1, 1)):
    """Leaves let some light through. With an image, its alpha cuts them out."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    new = lambda kind: t.nodes.new(kind)
    tint = new("ShaderNodeVertexColor")
    tint.layer_name = "Tint"
    mix = new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    a, b, out = [s for s in mix.inputs if s.type == "RGBA"][0], [s for s in mix.inputs if s.type == "RGBA"][1], [s for s in mix.outputs if s.type == "RGBA"][0]
    a.default_value = (*color, 1)
    t.links.new(tint.outputs[0], b)
    front, through = new("ShaderNodeBsdfDiffuse"), new("ShaderNodeBsdfTranslucent")
    both, end = new("ShaderNodeMixShader"), new("ShaderNodeOutputMaterial")
    both.inputs[0].default_value = 0.25
    t.links.new(out, front.inputs[0])
    t.links.new(out, through.inputs[0])
    t.links.new(front.outputs[0], both.inputs[1])
    t.links.new(through.outputs[0], both.inputs[2])
    last = both
    if image:
        tex, clear, last = new("ShaderNodeTexImage"), new("ShaderNodeBsdfTransparent"), new("ShaderNodeMixShader")
        tex.image = image
        t.links.new(tex.outputs[0], a)
        t.links.new(tex.outputs[1], last.inputs[0])
        t.links.new(clear.outputs[0], last.inputs[1])
        t.links.new(both.outputs[0], last.inputs[2])
    t.links.new(last.outputs[0], end.inputs[0])
    return m


class Heap:
    """Many small bent strips in one mesh."""

    def __init__(self, material):
        self.v, self.f, self.uv, self.c, self.material = [], [], [], [], material

    def strip(self, matrix, long, wide, bend=0.2, fold=0.15, uv=(0, 0, 1, 1), tint=(1, 1, 1), shape=None, rows=5):
        """A leaf from the origin along +y, facing +z. `shape` gives its half width along it; without one it is a full rectangle."""
        base = len(self.v)
        for i in range(rows + 1):
            t = i / rows
            half = wide / 2 * (shape(t) if shape else 1)
            for s in (-1, 0, 1):
                self.v.append(matrix @ Vector((s * half, long * t, -bend * long * t * t + abs(s) * fold * half)))
                self.uv.append((uv[0] + (uv[2] - uv[0]) * (s * 0.5 + 0.5), uv[1] + (uv[3] - uv[1]) * t))
                self.c.append(tint)
        for i in range(rows):
            for k in (0, 1):
                a = base + i * 3 + k
                self.f.append((a, a + 1, a + 4, a + 3))

    def done(self):
        mesh = bpy.data.meshes.new("heap")
        mesh.from_pydata(self.v, [], self.f)
        layer = mesh.uv_layers.new(name="UVMap")
        tint = mesh.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(self.c):
            tint.data[i].color = (*c, 1)
        for loop in mesh.loops:
            layer.data[loop.index].uv = self.uv[loop.vertex_index]
        mesh.materials.append(self.material)
        for p in mesh.polygons:
            p.use_smooth = True
        scene.collection.objects.link(bpy.data.objects.new("heap", mesh))


def fresh():
    global scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    back.inputs[0].default_value = (1, 1, 1, 1)
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 96
    scene.cycles.max_bounces = 6
    scene.cycles.transparent_max_bounces = 24
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = CELL
    camera = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 1
    camera.location = (0, 0, 5)
    scene.collection.objects.link(camera)
    scene.camera = camera


def shoot():
    path = os.path.join(TMP, "cell.png")
    scene.render.filepath = path
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)
    a = pixels(bpy.data.images.load(path)).copy()
    for _ in range(24):  # colour runs out past the edges, or far leaves would get a black rim
        have = a[..., 3:] > 0.02
        near = [np.roll(np.where(have, np.concatenate([a[..., :3], np.ones_like(a[..., :1])], 2), 0), s, ax) for ax in (0, 1) for s in (-1, 1)]
        total = sum(near)
        a[..., :3] = np.where(have, a[..., :3], total[..., :3] / np.maximum(total[..., 3:], 1e-6))
        filled = ~have & (total[..., 3:] > 0)
        a[..., 3] = np.where(filled[..., 0], 0.021, a[..., 3])
    a[..., 3] = np.where(a[..., 3] <= 0.021, 0, a[..., 3])
    return a


def scan():
    """Single leaves with a clean outline: the green ones of a tree, and round lobed ones. Returns each picture and where its leaves lie."""
    a = pixels(bpy.data.images.load(SCANS + "island_tree_02/textures/island_tree_02_leaves_diff_1k.jpg")).copy()
    a[..., 3] = np.clip((a[..., :3].max(2) - 0.07) / 0.08, 0, 1)
    slim = [(0.03, 0.60, 0.146, 0.979), (0.165, 0.608, 0.337, 0.979), (0.518, 0.638, 0.649, 0.95), (0.018, 0.0, 0.182, 0.37)]
    b = bpy.data.images.load(SCANS + "potted_plant_01/textures/potted_plant_01_leaves_diff_2k.jpg")
    b.scale(1024, 1024)
    b = pixels(b).copy()
    b[..., 3] = 0
    y, x = np.mgrid[:1024, :1024] / 1024
    wide = [(0.232, 0.79, 0.2), (0.64, 0.42, 0.185)]
    for cx, cy, r in wide:  # round, because the scan has streaks beyond their edges
        b[..., 3] += np.clip((r - np.hypot(x - cx, y - cy)) * 200, 0, 1) * np.clip((b[..., :3].max(2) - 0.12) / 0.08, 0, 1)
    return (picture("slim", a), slim), (picture("wide", b), [(cx - r, cy - r, cx + r, cy + r) for cx, cy, r in wide])


def toned(a, color):
    """Gives the green in a picture this mean colour, so that the tints in foliage.ts mean something. The rest only gets as much lighter."""
    want = np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
    light = np.maximum(a[..., :3], 0) ** 2.2
    green = np.clip((light[..., 1] / np.maximum(light[..., 0], 1e-5) - 0.8) * 6, 0, 1)[..., None]
    by = want / light[(a[..., 3] > 0.5) & (green[..., 0] > 0.9)].mean(0)
    a[..., :3] = np.clip(light * (green * by + (1 - green) * by.mean() * 0.8), 0, 1) ** (1 / 2.2)
    return a


def bough(seed, color, long, twigs=13, droop=0.0, lobed=False, fruit=0, wide=0.9, gap=0.034, yellow=0.12, fan=False):
    """A branch from the lower edge upwards with its twigs and leaves, and gaps between them. `long` is one leaf's length.
    `fan` spreads the twigs into a round, ragged cluster instead."""
    fresh()
    r = random.Random(seed)
    image, places = scan()[lobed]
    leaf, bark = Heap(paint("leaf", image)), Heap(paint("bark", color=(0.045, 0.033, 0.023)))

    def twig(at, angle, length, depth):
        steps = 9
        points = [at]
        for i in range(steps):
            angle += r.gauss(0, 0.07) + droop * math.sin(-angle) * -0.12
            points.append(points[-1] + Vector((-math.sin(angle), math.cos(angle) - droop * 0.5 * i / steps, 0.01)).normalized() * length / steps)
        for i in range(steps):
            way = points[i + 1] - points[i]
            bark.strip(Matrix.Translation(points[i]) @ Matrix.Rotation(math.atan2(-way.x, way.y), 4, "Z"), way.length * 1.1, (0.016, 0.009, 0.005)[depth] * (1.1 - 0.6 * i / steps), 0, 0, shape=lambda t: 1, rows=1)
        if depth < 2:
            count = twigs if depth == 0 else 4
            for i in range(count):
                t = 0.12 + 0.86 * (i + r.random() * 0.6) / count
                side = (-1 if i % 2 else 1) * r.uniform(0.55, 1.05)
                twig(points[int(t * steps)] + Vector((0, 0, r.uniform(-0.05, 0.05))), angle * 0.4 + side, length * ((0.62 * wide * (1.05 - t * 0.55)) if depth == 0 else 0.42) * r.uniform(0.75, 1.1), depth + 1)
        if depth:
            count = int(length / gap) + 1
            for i in range(count // 3 if fan and depth == 1 else 0, count + 1):
                p = points[min(steps, int(i / count * steps))]
                side = 0 if i == count else (-1 if i % 2 else 1) * r.uniform(0.5, 1.1)
                size = long * r.uniform(0.7, 1.15)
                uv = r.choice(places)
                shade = r.uniform(0.62, 1.2)
                old = r.random() < yellow
                tint = (shade * (1.25 if old else 0.95), shade * (1.02 if old else 1), shade * 0.75)
                turn = Euler((r.gauss(0.2, 0.45), r.gauss(0, 0.5), angle + side - droop * r.random() * (angle + side)), "ZYX")
                ratio = 1 if lobed else (uv[2] - uv[0]) / (uv[3] - uv[1]) * 1.6
                leaf.strip(Matrix.Translation(p + Vector((0, 0, r.uniform(0, 0.06)))) @ turn.to_matrix().to_4x4(), size, size * ratio, r.uniform(0, 0.4), 0.3, uv, tint)

    if fan:
        foot = Vector((0, -0.5, 0))
        for i in range(twigs):
            a = (i + r.random() * 0.8) / twigs * 4.6 - 2.3  # round the middle, but for where it hangs on
            reach = r.uniform(0.24, 0.41) if i % 3 else r.uniform(0.36, 0.44)
            end = Vector((-math.sin(a) * reach, math.cos(a) * reach + 0.02, 0))
            start = foot + Vector((r.gauss(0, 0.012), 0.08 + 0.3 * (1 - abs(a) / 2.3), r.uniform(-0.08, 0.08)))
            way = end - start
            twig(start, math.atan2(-way.x, way.y), way.length * 0.92, 1)
        twig(foot, 0, 0.5, 2)
    else:
        twig(Vector((0, -0.5, 0)), 0, 0.86, 0)
    for heap in (leaf, bark):
        heap.done()
    for i in range(fruit):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=r.uniform(0.026, 0.032), location=(r.uniform(-0.3, 0.3), r.uniform(-0.25, 0.25), 0.1))
        ball = bpy.context.object
        ball.scale.z = 0.92
        bpy.ops.object.shade_smooth()
        ball.data.materials.append(paint("fruit", color=r.choice([(0.1, 0.01, 0.008), (0.11, 0.028, 0.01), (0.075, 0.085, 0.015)])))
        tint = ball.data.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
        for v in tint.data:
            v.color = (1, 1, 1, 1)
    return toned(shoot(), color)


def needles(seed):
    """A bough of a spruce, from the lower edge upwards."""
    fresh()
    r = random.Random(seed)
    green, bark = Heap(paint("needle", color=(0.05, 0.115, 0.05))), Heap(paint("bark", color=(0.13, 0.075, 0.045)))
    slim = lambda t: 1 - 0.75 * t * t

    def twig(at, angle, long, depth):
        steps = max(4, int(long / 0.012))
        for i in range(steps):
            t = i / steps
            p = at + Vector((-math.sin(angle), math.cos(angle), 0)) * long * t + Vector((0, 0, -0.12 * long * t * t))
            for _ in range(3):
                side = r.choice((-1, 1)) * r.gauss(0.85, 0.22)
                m = Matrix.Translation(p) @ Matrix.Rotation(angle + side, 4, "Z") @ Matrix.Rotation(r.gauss(0.25, 0.4), 4, "X")
                shade = r.uniform(0.6, 1.3) * (0.85 + 0.5 * t)
                green.strip(m, r.uniform(0.026, 0.04), 0.0062, 0.1, 0.1, tint=(shade, shade, shade * 0.9), shape=slim, rows=2)
        bark.strip(Matrix.Translation(at) @ Matrix.Rotation(angle, 4, "Z"), long, 0.012 if depth else 0.02, 0.12, 0, shape=lambda t: 1 - 0.8 * t, rows=4)
        if depth < 2:
            count = 15 if depth == 0 else 5
            for i in range(count):
                t = 0.1 + 0.84 * i / count
                q = at + Vector((-math.sin(angle), math.cos(angle), 0)) * long * t + Vector((0, 0, -0.12 * long * t * t + 0.01))
                side = -1 if i % 2 else 1
                twig(q, angle + side * r.uniform(0.7, 0.95), long * (0.46 if depth == 0 else 0.42) * (1 - t * 0.72) * r.uniform(0.85, 1.1), depth + 1)

    twig(Vector((0, -0.49, 0)), 0, 0.95, 0)
    green.done()
    bark.done()
    return shoot()


def clump(seed, color, count, spread, high, wide, tints, heads=None, lean=0.35):
    """Blades that come out of the lower edge, for long grass. `heads` draws what sits on their tips."""
    fresh()
    r = random.Random(seed)
    blade, head = Heap(paint("blade")), Heap(paint("head"))
    slim = lambda t: 1 - 0.85 * t**1.5
    for i in range(count):
        x = r.gauss(0, spread)
        long = high * r.uniform(0.45, 1) * (1 - abs(x) * 0.6)
        a = -x * 1.1 + r.gauss(0, lean * 0.6)
        at, step = Vector((x * 0.8, -0.5, r.uniform(-0.1, 0.1))), long / 6
        tint = [c * r.uniform(0.7, 1.15) for c in r.choice(tints)]
        bend = r.gauss(0, lean) * 0.35
        for k in range(6):
            way = Vector((-math.sin(a), math.cos(a), 0))
            blade.strip(Matrix.Translation(at) @ Matrix.Rotation(a, 4, "Z"), step * 1.08, wide * (1 - 0.13 * k), 0, 0.3, tint=[c * (0.55 + 0.09 * k) for c in tint], shape=lambda t: 1 if k < 5 else 1 - 0.8 * t, rows=1)
            at = at + way * step
            a += bend
        if heads and r.random() < heads[0]:
            heads[1](r, head, at, a)
    blade.done()
    head.done()
    return toned(shoot(), color) if color else shoot()


def ear(r, heap, at, a):
    """The seeds of a grass."""
    for k in range(14):
        m = Matrix.Translation(at + Vector((-math.sin(a), math.cos(a), 0)) * (k * 0.006 - 0.05)) @ Matrix.Rotation(a + (-1 if k % 2 else 1) * 0.45, 4, "Z")
        heap.strip(m, 0.022, 0.007, 0, 0.2, tint=(0.62, 0.5, 0.28), rows=2)


def spike(r, heap, at, a):
    """The flowers of lavender."""
    for k in range(34):
        shade = r.uniform(0.7, 1.25)
        m = Matrix.Translation(at + Vector((-math.sin(a), math.cos(a), 0)) * (k // 3 * 0.011 - 0.06) + Vector((0, 0, 0.02))) @ Euler((r.gauss(0, 0.5), r.gauss(0, 0.5), a + r.gauss(0, 0.9))).to_matrix().to_4x4()
        heap.strip(m, 0.026, 0.015, 0, 0.2, tint=(0.23 * shade, 0.14 * shade, 0.42 * shade), rows=2)


def flowers(seed, colors, petals, count=26, radius=0.045):
    """A thick clump of flowers on their stems, seen from the side."""
    fresh()
    r = random.Random(seed)
    image, places = scan()[0]
    leaf, stem, petal = Heap(paint("leaf", image)), Heap(paint("stem", color=(0.10, 0.15, 0.05))), Heap(paint("petal"))
    blunt = lambda t: math.sin(math.pi * min(1, 0.12 + t * 0.8)) ** 0.6
    for i in range(210):
        x = r.gauss(0, 0.2)
        y = -0.5 + r.random() ** 1.6 * 0.5 * (1 - abs(x))
        size = r.uniform(0.07, 0.15)
        turn = Euler((r.gauss(0.15, 0.4), r.gauss(0, 0.5), -x * 2.2 + r.gauss(0, 0.7)), "ZYX").to_matrix().to_4x4()
        shade = r.uniform(0.45, 1) * (0.7 + (y + 0.5) * 0.9)
        leaf.strip(Matrix.Translation((x, y, r.uniform(-0.1, 0.1))) @ turn, size, size * 0.34, 0.25, 0.3, r.choice(places), (shade * 0.9, shade, shade * 0.75))
    for i in range(count):
        x = r.gauss(0, 0.2)
        y = r.uniform(-0.12, 0.42) - abs(x) * 0.5
        z = 0.14 + r.random() * 0.1
        foot = Vector((x * 0.55, -0.5, 0))
        way = Vector((x, y, 0)) - foot
        stem.strip(Matrix.Translation(foot) @ Matrix.Rotation(math.atan2(-way.x, way.y), 4, "Z"), way.length, 0.007, 0, 0, shape=lambda t: 1, rows=2)
        color = r.choice(colors)
        face = Euler((r.gauss(-0.7, 0.35), r.gauss(0, 0.5), r.random() * 6), "XYZ").to_matrix().to_4x4()
        big = radius * r.uniform(0.7, 1.15)
        for ring in range(2 if petals < 9 else 1):
            for k in range(petals):
                shade = r.uniform(0.75, 1.08) * (1 - 0.12 * ring)
                m = Matrix.Translation((x, y, z + ring * 0.008)) @ face @ Matrix.Rotation(k * math.tau / petals + ring * 0.5, 4, "Z") @ Matrix.Rotation(0.2 + ring * 0.5, 4, "X")
                petal.strip(m, big * (1 - 0.25 * ring), big * (0.4 if petals > 9 else 1), 0.18, 0.25, tint=[c * shade for c in color], shape=blunt)
        for k in range(12):
            m = Matrix.Translation((x, y, z + 0.012)) @ face @ Matrix.Rotation(k * 2.4, 4, "Z")
            petal.strip(m, big * 0.3, 0.008, -0.3, 0, tint=(0.55, 0.3, 0.04), shape=blunt, rows=2)
    for heap in (leaf, stem, petal):
        heap.done()
    return shoot()


def ground(seed, count, size, tints, lobed=False, blossoms=0, threes=False):
    """Leaves that lie about, or a patch of clover, seen from above."""
    fresh()
    r = random.Random(seed)
    image, places = scan()[lobed]
    leaf, petal = Heap(paint("leaf", image)), Heap(paint("petal"))
    for i in range(count):
        a, far = r.random() * math.tau, r.random() ** 0.6 * 0.42
        at = Vector((math.cos(a) * far, math.sin(a) * far, r.random() * 0.05))
        spin = r.random() * math.tau
        shade = r.uniform(0.6, 1.15)
        tint = [c * shade for c in r.choice(tints)]
        for k in range(3 if threes else 1):
            uv = r.choice(places)
            long = size * r.uniform(0.75, 1.15)
            turn = Euler((r.gauss(0, 0.25), r.gauss(0, 0.25), spin + k * math.tau / 3), "ZYX").to_matrix().to_4x4()
            leaf.strip(Matrix.Translation(at) @ turn, long, long * (0.95 if threes or lobed else 0.5), r.uniform(-0.2, 0.3), 0.3, uv, tint)
    for i in range(blossoms):
        a, far = r.random() * math.tau, r.random() ** 0.6 * 0.4
        for k in range(16):
            m = Matrix.Translation((math.cos(a) * far, math.sin(a) * far, 0.09)) @ Matrix.Rotation(k * math.tau / 16, 4, "Z")
            petal.strip(m, 0.013, 0.005, 0, 0.1, tint=(0.82, 0.8, 0.74), rows=1)
            petal.strip(m @ Matrix.Translation((0, 0, 0.01)), 0.005, 0.003, 0, 0.1, tint=(0.75, 0.45, 0.05), rows=1)
    for heap in (leaf, petal):
        heap.done()
    return shoot()


def column(seed, color):
    """Beans on a cane: leaves all the way up."""
    fresh()
    r = random.Random(seed)
    (image, places), stem, bean = scan()[0], Heap(paint("stem", color=(0.12, 0.085, 0.05))), Heap(paint("bean"))
    leaf = Heap(paint("leaf", image))
    stem.strip(Matrix.Translation((0, -0.5, -0.05)), 1, 0.012, 0, 0, shape=lambda t: 1, rows=1)
    for i in range(210):
        y = -0.5 + 0.93 * i / 210
        x = r.gauss(0, 0.075) * (1.25 - (y + 0.5) * 0.6)
        size, shade = r.uniform(0.07, 0.12), r.uniform(0.55, 1.15)
        turn = Euler((r.gauss(0.2, 0.4), r.gauss(0, 0.5), math.pi + r.gauss(0, 0.8)), "ZYX").to_matrix().to_4x4()
        leaf.strip(Matrix.Translation((x, y + 0.05, r.uniform(-0.05, 0.1))) @ turn, size, size * 0.8, 0.3, 0.3, r.choice(places), (shade, shade * 1.02, shade * 0.75))
        if i % 21 == 0:
            for k in range(3):
                bean.strip(Matrix.Translation((x * 1.2, y + r.gauss(0, 0.02), 0.13)) @ Matrix.Rotation(r.random() * 6, 4, "Z"), 0.02, 0.014, 0, 0.2, tint=(0.3, 0.03, 0.02), rows=2)
        elif i % 9 == 4:
            bean.strip(Matrix.Translation((x, y, 0.13)) @ Matrix.Rotation(math.pi + r.gauss(0, 0.15), 4, "Z"), 0.11, 0.011, 0.05, 0.2, tint=(0.05, 0.1, 0.02), rows=3)
    for heap in (stem, leaf, bean):
        heap.done()
    return toned(shoot(), color)


def cabbage(color):
    """One large leaf, from its foot upwards."""
    fresh()
    image, places = scan()[1]
    leaf = Heap(paint("leaf", image))
    leaf.strip(Matrix.Translation((0, -0.5, 0)), 0.98, 0.94, 0.1, 0.25, places[1], rows=8)
    leaf.done()
    return toned(shoot(), color)


def plant():
    """The leaves of a potted plant, thinned out; the pot is made in the app. Returns their picture."""
    fresh()
    bpy.ops.import_scene.gltf(filepath=SCANS + "potted_plant_02/potted_plant_02_2k.gltf")
    leaves = next(o for o in scene.objects if o.type == "MESH" and "leaves" in o.name)
    pot = next(o for o in scene.objects if o.type == "MESH" and o.name.endswith("pot"))
    top = max((pot.matrix_world @ v.co).z for v in pot.data.vertices)
    for o in list(scene.objects):
        if o != leaves:
            bpy.data.objects.remove(o)
    bpy.context.view_layer.objects.active = leaves
    leaves.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    thin = leaves.modifiers.new("thin", "DECIMATE")
    thin.ratio = 1100 / sum(len(p.vertices) - 2 for p in leaves.data.polygons)
    bpy.ops.object.modifier_apply(modifier="thin")
    leaves.location.z = -top + 0.03  # the origin is the rim of the pot
    bpy.ops.object.transform_apply(location=True)
    leaves.data.materials.clear()
    print("plant", sum(len(p.vertices) - 2 for p in leaves.data.polygons), "triangles", [round(v, 2) for v in leaves.dimensions])
    os.makedirs(f"{OUT}/models", exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/models/plant.glb", use_selection=True, export_materials="NONE", export_animations=False)
    image = bpy.data.images.load(SCANS + "potted_plant_02/textures/potted_plant_02_leaves_diff_2k.jpg")
    image.scale(CELL, CELL)
    a = pixels(image).copy()
    a[..., 3] = 1
    a[..., :3] = np.clip(a[..., :3] * np.array([0.92, 1.12, 0.9]), 0, 1)
    return a


green = [(0.95, 1.0, 0.75), (1.0, 1.05, 0.7), (0.8, 0.95, 0.75)]
cells = [
    [bough(1, "#5a693b", 0.095, twigs=15, gap=0.05, fan=True), bough(2, "#5a693b", 0.09, twigs=13, gap=0.048, fan=True), bough(3, "#4c5e38", 0.062, twigs=24, gap=0.034, yellow=0.04, fan=True), toned(needles(4), "#46583f")],
    [flowers(5, [(0.62, 0.09, 0.06), (0.7, 0.16, 0.1), (0.75, 0.36, 0.1)], 6), flowers(6, [(0.85, 0.83, 0.76), (0.8, 0.52, 0.08), (0.7, 0.32, 0.42), (0.85, 0.83, 0.76)], 13), plant(), bough(7, "#6f7b45", 0.05, twigs=11, droop=0.9, gap=0.026, yellow=0.25)],
    [bough(8, "#5f6e41", 0.08, twigs=14, gap=0.045, fruit=4, fan=True), bough(9, "#636d40", 0.115, twigs=12, lobed=True, gap=0.085, yellow=0.2, fan=True), clump(10, "#8a8a50", 260, 0.17, 0.98, 0.011, [(0.32, 0.42, 0.14), (0.5, 0.48, 0.2), (0.25, 0.38, 0.12)], (0.35, ear)), cabbage("#7a8f6a")],
    [ground(11, 40, 0.1, [(2.6, 1.0, 0.5), (2.4, 1.5, 0.45), (1.5, 0.8, 0.5), (1.3, 1.2, 0.6)]), ground(12, 330, 0.034, [(0.75, 1, 0.75), (0.85, 1.05, 0.7)], threes=True, blossoms=26), clump(13, None, 190, 0.15, 0.95, 0.008, [(0.2, 0.28, 0.16), (0.26, 0.32, 0.2)], (0.6, spike), 0.22), column(14, "#5d7238")],
]
sheet = np.concatenate([np.concatenate(row, 1) for row in cells[::-1]], 0)  # Blender counts rows from below
fresh()
image = picture("leaves", sheet)
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
os.makedirs(f"{OUT}/textures", exist_ok=True)
image.save_render(TMP + "leaves.png", scene=scene)
# Blender can't make the outline smaller than the picture inside it, so the usual Python packs it
pack = "import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], quality=50, alpha_quality=30, method=6)"
subprocess.run(["python", "-c", pack, TMP + "leaves.png", f"{OUT}/textures/leaves.webp"], check=True)
print("leaves", image.size[:], os.path.getsize(f"{OUT}/textures/leaves.webp") // 1024, "kB", os.path.getsize(f"{OUT}/models/plant.glb") // 1024, "kB")
