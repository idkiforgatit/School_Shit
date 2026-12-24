# What is behind the glass of the drinks machine, rendered once: blender -b -P art/lounge_machine.py -- out.png
import math
import random
import sys

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
pick = random.Random(12)
W, H = 0.58, 1.07


def paint(color, rough=0.35, metal=0.0, glow=0.0):
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    s = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgb = [(int(color[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]
    s.inputs["Base Color"].default_value = (*rgb, 1)
    s.inputs["Roughness"].default_value, s.inputs["Metallic"].default_value = rough, metal
    if glow:
        s.inputs["Emission Color"].default_value, s.inputs["Emission Strength"].default_value = (*rgb, 1), glow
    return m


def done(m, bevel=0.0):
    o = bpy.context.object
    o.data.materials.append(m)
    if bevel:
        e = o.modifiers.new("e", "BEVEL")
        e.width, e.segments = bevel, 3
    bpy.ops.object.shade_auto_smooth(angle=math.radians(50))
    return o


def box(size, at, m, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    bpy.context.object.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return done(m, bevel)


def turned(profile, at, m, sides=28):
    n = len(profile)
    data = bpy.data.meshes.new("t")
    data.from_pydata([(math.cos(a) * r, math.sin(a) * r, z) for r, z in profile for a in (k / sides * math.tau for k in range(sides))], [],
                     [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(n - 1) for k in range(sides)])
    o = bpy.data.objects.new("t", data)
    o.location = at
    bpy.context.collection.objects.link(o)
    data.materials.append(m)
    data.polygons.foreach_set("use_smooth", [True] * len(data.polygons))
    return o


COLORS = ["#a83a2c", "#c7922f", "#2d6a6e", "#4f7a45", "#54447a", "#d8cbb0", "#b85a3a", "#2f4a78"]
steel, dark, back = paint("#c9c9c4", 0.3, 1), paint("#26242a", 0.5), paint("#d9d2c2", 0.6)
box((W + 0.1, 0.02, H + 0.1), (0, 0.26, H / 2), back)
for s in (-1, 1):
    box((0.02, 0.6, H + 0.1), (s * (W / 2 + 0.012), 0, H / 2), back)
rows = [0.0, 0.225, 0.43, 0.64, 0.85]
for r, z in enumerate(rows):
    box((W, 0.5, 0.012), (0, 0.02, z), steel, 0.002)
    box((W, 0.006, 0.03), (0, -0.235, z), paint("#e8e2d2", 0.4), 0.002)
    count = 5 if r in (3, 4) else 6
    for c in range(count):
        x = (c + 0.5) / count * W - W / 2
        color = COLORS[(c // 2 * 3 + r * 5) % 8]
        body = paint(color, 0.3)
        box((0.03, 0.002, 0.018), (x, -0.24, z + 0.001), paint("#2a2a2c"), 0)
        box((0.02, 0.002, 0.004), (x, -0.2415, z + 0.001), paint("#f4c95d", glow=0.6), 0)
        for depth in range(3):
            y = -0.17 + depth * 0.13
            if pick.random() < 0.12 + depth * 0.05:
                continue
            if r < 2:  # bottles
                h = 0.17 if r == 0 else 0.16
                turned([(0.0, 0), (0.028, 0), (0.031, 0.01), (0.031, h * 0.55), (0.026, h * 0.68), (0.012, h * 0.86), (0.012, h * 0.92)], (x, y, z + 0.007), paint(color, 0.12))
                turned([(0.0315, h * 0.18), (0.0315, h * 0.46)], (x, y, z + 0.007), paint("#efe7d4", 0.5))
                turned([(0.0318, h * 0.27), (0.0318, h * 0.36)], (x, y, z + 0.007), body)
                turned([(0.014, h * 0.9), (0.014, h), (0, h)], (x, y, z + 0.007), paint("#efe7d4", 0.4))
            elif r == 2:  # cans
                turned([(0.0, 0), (0.024, 0), (0.032, 0.008), (0.032, 0.105), (0.026, 0.117), (0.0, 0.115)], (x, y, z + 0.007), paint("#c9c9c4", 0.25, 1))
                turned([(0.0323, 0.01), (0.0323, 0.103)], (x, y, z + 0.007), paint(color, 0.3, 0.3))
                turned([(0.0326, 0.045), (0.0326, 0.07)], (x, y, z + 0.007), paint("#efe7d4", 0.4))
            else:  # bags and bars
                bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1, location=(x, y, z + 0.085))
                o = bpy.context.object
                for v in o.data.vertices:
                    p = v.co
                    k = 1 / (abs(p.x) ** 6 + abs(p.z) ** 6 + abs(p.y) ** 2) ** (1 / 2.6)
                    wrinkle = 1 + 0.1 * math.sin(p.x * 14 + p.z * 5 + c) * abs(p.z)
                    v.co = (max(-1, min(1, p.x * k)) * 0.047, p.y * k * 0.024 * wrinkle, max(-1, min(1, p.z * k)) * 0.074)
                done(paint(color, 0.22, 0.2))
                box((0.066, 0.004, 0.034), (x, y - 0.024, z + 0.095), paint("#efe7d4", 0.4), 0.0015)
                box((0.05, 0.004, 0.01), (x, y - 0.0262, z + 0.096), dark, 0)
for x, energy in ((-W / 2 + 0.01, 5), (W / 2 - 0.01, 5)):
    light = bpy.data.lights.new("l", "AREA")
    light.shape, light.size, light.size_y, light.energy, light.color = "RECTANGLE", 0.03, H, energy, (1, 0.93, 0.82)
    o = bpy.data.objects.new("l", light)
    o.location, o.rotation_euler = (x, -0.27, H / 2), (math.radians(90), 0, math.radians(-50 if x < 0 else 50) + math.pi)
    bpy.context.collection.objects.link(o)
top = bpy.data.lights.new("l", "AREA")
top.size, top.energy, top.color = 0.5, 5, (1, 0.93, 0.82)
o = bpy.data.objects.new("l", top)
o.location = (0, -0.15, H - 0.01)
bpy.context.collection.objects.link(o)
world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.85, 0.75, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.35
scene.world = world
camera = bpy.data.cameras.new("c")
o = bpy.data.objects.new("c", camera)
o.location, o.rotation_euler = (0, -3.2, H / 2 + 0.25), (math.radians(90 - 4.4), 0, 0)
camera.angle = 2 * math.atan(H / 2 / 2.94)
bpy.context.collection.objects.link(o)
scene.camera = o
scene.render.engine = "CYCLES"
scene.cycles.samples, scene.cycles.use_denoising = 160, True
scene.render.resolution_x, scene.render.resolution_y = 464, 856
scene.view_settings.view_transform = "Standard"
scene.render.filepath = sys.argv[-1]
bpy.ops.render.render(write_still=True)
