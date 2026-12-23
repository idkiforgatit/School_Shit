# Leaves, needles and flowers for trees, bushes and beds, and the plants in the rooms: blender -b -P art/foliage.py -- [public]
# Lays real leaves (CC0 scans on this computer, see public/textures/CREDITS.md) out as sprays, photographs them from the front into
# textures/leaves.webp and thins the mesh of a potted plant into models/plant.glb. Cells: see CELLS in components/campus/foliage.ts.
import math
import os
import random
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
    """The tree's leaves with a clean outline. Returns the picture and where each of the green ones lies."""
    a = pixels(bpy.data.images.load(SCANS + "island_tree_02/textures/island_tree_02_leaves_diff_1k.jpg")).copy()
    light = a[..., :3].max(2)
    a[..., 3] = np.clip((light - 0.07) / 0.08, 0, 1)
    a[..., :3] = np.clip(a[..., :3] * np.array([0.84, 1.24, 0.95]), 0, 1)  # fresher than in the salty wind they grew in
    places = [(0.03, 0.60, 0.146, 0.979), (0.165, 0.608, 0.337, 0.979), (0.518, 0.638, 0.649, 0.95), (0.018, 0.0, 0.182, 0.37)]
    return picture("leaf", a), places


def spray(seed, count, long, spread, tints):
    """A tuft of leaves, thick in the middle, tips outwards."""
    fresh()
    r = random.Random(seed)
    image, places = scan()
    heap = Heap(paint("leaf", image))
    for i in range(count):
        a, far = r.random() * math.tau, r.random() ** 0.62 * spread
        up = (i / count) * 0.32
        turn = Euler((r.gauss(0.25, 0.4), r.gauss(0, 0.45), a - math.pi / 2 + r.gauss(0, 0.6)), "ZYX")
        size = long * r.uniform(0.72, 1.12)
        uv = r.choice(places)
        shade = r.uniform(0.7, 1.12)
        tint = [c * shade for c in r.choice(tints)]
        at = Vector((math.cos(a) * far, math.sin(a) * far, up))
        heap.strip(Matrix.Translation(at) @ turn.to_matrix().to_4x4() @ Matrix.Translation((0, -size * 0.45, 0)), size, size * (uv[2] - uv[0]) / (uv[3] - uv[1]) * 1.45, r.uniform(0, 0.35), 0.25, uv, tint)
    heap.done()
    return shoot()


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


def flowers(seed, colors, daisies):
    """A clump of flowers on their stems, seen from the side."""
    fresh()
    r = random.Random(seed)
    image, places = scan()
    leaf, stem, petal = Heap(paint("leaf", image)), Heap(paint("stem", color=(0.10, 0.2, 0.05))), Heap(paint("petal"))
    blunt = lambda t: math.sin(math.pi * min(1, 0.12 + t * 0.8)) ** 0.6
    for i in range(46):
        x = r.gauss(0, 0.2)
        size = r.uniform(0.2, 0.34)
        turn = Euler((r.gauss(0.15, 0.3), r.gauss(0, 0.5), -x * 2.2 + r.gauss(0, 0.35)), "ZYX").to_matrix().to_4x4()
        shade = r.uniform(0.6, 1.05)
        leaf.strip(Matrix.Translation((x * 0.8, -0.5, r.uniform(-0.1, 0.1))) @ turn, size * 1.25, size * 0.34, 0.25, 0.3, r.choice(places), (shade * 0.85, shade, shade * 0.75))
    for i in range(11):
        x = -0.36 + 0.072 * i + r.gauss(0, 0.02)
        y = r.uniform(-0.02, 0.36) - abs(x) * 0.35
        z = 0.14 + r.random() * 0.1
        foot = Vector((x * 0.45, -0.5, 0))
        way = Vector((x, y, 0)) - foot
        stem.strip(Matrix.Translation(foot) @ Matrix.Rotation(math.atan2(-way.x, way.y), 4, "Z"), way.length, 0.012, 0, 0, shape=lambda t: 1, rows=2)
        color = r.choice(colors)
        face = Euler((r.gauss(-0.5, 0.25), r.gauss(0, 0.35), r.random() * 6), "XYZ").to_matrix().to_4x4()
        n, radius = (13, r.uniform(0.07, 0.092)) if daisies else (6, r.uniform(0.08, 0.1))
        for ring in range(1 if daisies else 2):
            for k in range(n):
                shade = r.uniform(0.82, 1.08) * (1 - 0.12 * ring)
                m = Matrix.Translation((x, y, z + ring * 0.012)) @ face @ Matrix.Rotation(k * math.tau / n + ring * 0.5, 4, "Z") @ Matrix.Rotation(0.15 + ring * 0.55, 4, "X")
                petal.strip(m, radius * (1 - 0.25 * ring), radius * (0.36 if daisies else 1.05), 0.18, 0.25, tint=[c * shade for c in color], shape=blunt)
        for k in range(16):
            m = Matrix.Translation((x, y, z + 0.02)) @ face @ Matrix.Rotation(k * 2.4, 4, "Z")
            petal.strip(m, 0.03 if daisies else 0.018, 0.012, -0.3, 0, tint=(0.75, 0.38, 0.03) if daisies else (0.85, 0.6, 0.12), shape=blunt, rows=2)
    for heap in (leaf, stem, petal):
        heap.done()
    return shoot()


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


green = [(0.92, 1.0, 0.72), (1.0, 1.05, 0.66), (0.78, 0.95, 0.7)]
cells = [
    [spray(1, 190, 0.165, 0.42, green), spray(2, 210, 0.155, 0.43, green), spray(3, 620, 0.085, 0.46, [(0.8, 0.95, 0.7), (0.95, 1.05, 0.7)]), needles(4)],
    [flowers(5, [(0.8, 0.1, 0.05), (0.85, 0.2, 0.08), (0.9, 0.42, 0.05)], False), flowers(6, [(0.92, 0.9, 0.82), (0.95, 0.62, 0.06), (0.86, 0.3, 0.4)], True), plant()],
]
cells[1].append(np.zeros_like(cells[0][0]))
sheet = np.concatenate([np.concatenate(row, 1) for row in cells[::-1]], 0)  # Blender counts rows from below
fresh()
image = picture("leaves", sheet)
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 82
os.makedirs(f"{OUT}/textures", exist_ok=True)
image.save_render(f"{OUT}/textures/leaves.webp", scene=scene)
print("leaves", image.size[:], os.path.getsize(f"{OUT}/textures/leaves.webp") // 1024, "kB", os.path.getsize(f"{OUT}/models/plant.glb") // 1024, "kB")
