# What is behind the windows of the town, what the shops sell, and what is written on them: python art/panes.py [out=public]
# Blender photographs little rooms and shelves full of scans, the usual Python writes the signs, and both land in textures/panes.webp.
# town.ts has the same list of cells: PANES. Rows of windows, twice as wide ones, displays, signs. --signs keeps the photographs.
import glob
import math
import os
import random
import subprocess
import sys
import tempfile

SIZE = (1024, 1112)
TALL = ["net", "plant", "blind", "cafe", "closed", "lamp", "slats", "books"]
WIDE = ["wide-net", "wide-plant", "wide-kitchen", "wide-room"]
SHOPS = ["bakery", "books-shop", "grocer", "post"]
CELLS = {
    **{name: (i * 128, 0, 128, 192) for i, name in enumerate(TALL)},
    **{name: (i * 256, 192, 256, 192) for i, name in enumerate(WIDE)},
    **{name: (i % 2 * 512, 384 + i // 2 * 256, 512, 256) for i, name in enumerate(SHOPS)},
}
HOME = os.path.expanduser("~/Downloads/")
SCANS = [HOME + "Secure/SourceArt/CC0/polyhaven/", HOME + "snowline/raw/models/"]

if "bpy" in sys.modules:
    import bpy
    from mathutils import Euler, Vector

    OUT = sys.argv[-1]
    dice = random.Random(1)
    srgb = lambda c: [((int(c[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)] + [1]
    loaded = {}

    def fresh(wide, high, away=9.0):
        """Looks along +y at an opening that stands on z = 0, its middle at x = 0."""
        global scene
        loaded.clear()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        world = bpy.data.worlds.new("w")
        world.use_nodes = True
        next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0, 0, 0, 1)
        scene.world = world
        scene.render.engine = "CYCLES"
        scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces = 110, True, 6
        scene.view_settings.view_transform = "Standard"
        camera = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
        camera.location = (0, -away, high * 0.62)
        camera.data.shift_y = -high * 0.12 / max(wide, high)
        camera.data.angle = 2 * math.atan(max(wide, high) / 2 / away)
        camera.rotation_euler = (math.pi / 2, 0, 0)
        scene.collection.objects.link(camera)
        scene.camera = camera
        sky = bpy.data.lights.new("sky", "AREA")
        sky.size, sky.energy, sky.color = 5, 420, (0.93, 0.96, 1)
        lamp = bpy.data.objects.new("sky", sky)
        lamp.location, lamp.rotation_euler = (1.5, -4.5, high + 3.6), (math.radians(48), 0, math.radians(14))
        scene.collection.objects.link(lamp)

    def paint(color, rough=0.8, through=0.0, clear=0.0, glow=0.0):
        m = bpy.data.materials.new(color)
        m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        end = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        end.inputs["Base Color"].default_value = srgb(color)
        end.inputs["Roughness"].default_value = rough
        end.inputs["Alpha"].default_value = 1 - clear
        if glow:
            end.inputs["Emission Color"].default_value = srgb(color)
            end.inputs["Emission Strength"].default_value = glow
        if through:
            thin, both = nodes.new("ShaderNodeBsdfTranslucent"), nodes.new("ShaderNodeMixShader")
            thin.inputs[0].default_value = srgb(color)
            both.inputs[0].default_value = through
            out = next(n for n in nodes if n.type == "OUTPUT_MATERIAL")
            links.new(end.outputs[0], both.inputs[1])
            links.new(thin.outputs[0], both.inputs[2])
            links.new(both.outputs[0], out.inputs[0])
        return m

    def crust(dark, light):
        """Baked, and lighter where it has burst open."""
        m = paint(dark, 0.55)
        nodes, links = m.node_tree.nodes, m.node_tree.links
        end = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        noise, ramp = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeValToRGB")
        noise.inputs["Scale"].default_value = 9
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.35, 0.68
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = srgb(dark), srgb(light)
        links.new(noise.outputs[0], ramp.inputs[0])
        links.new(ramp.outputs[0], end.inputs["Base Color"])
        return m

    def mesh(material, spots, faces, smooth=False):
        shape = bpy.data.meshes.new("m")
        shape.from_pydata(spots, [], faces)
        shape.materials.append(material)
        if smooth:
            shape.shade_smooth()
        thing = bpy.data.objects.new("m", shape)
        scene.collection.objects.link(thing)
        return thing

    def box(material, x0, x1, y0, y1, z0, z1):
        p = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        thing = mesh(material, p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        cut = thing.modifiers.new("b", "BEVEL")
        cut.width, cut.segments = min(0.004, (x1 - x0) / 4, (y1 - y0) / 4, (z1 - z0) / 4), 2
        return thing

    def blob(material, at, size, turn=(0, 0, 0)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, location=at, rotation=turn)
        thing = bpy.context.object
        thing.scale = size
        bpy.ops.object.shade_smooth()
        thing.data.materials.append(material)
        return thing

    def turned(material, at, outline, segments=32):
        """Something from a lathe: outline as (radius, height)."""
        n = len(outline)
        spots = [(at[0] + math.cos(a) * r, at[1] + math.sin(a) * r, at[2] + z) for a in (math.tau * i / segments for i in range(segments)) for r, z in outline]
        return mesh(material, spots, [(i * n + k, (i + 1) % segments * n + k, (i + 1) % segments * n + k + 1, i * n + k + 1) for i in range(segments) for k in range(n - 1)], True)

    def cloth(material, x0, x1, y, z0, z1, folds, deep=0.035, gather=1.0):
        """Hangs in folds from z1 to z0; `gather` below 1 pulls the lower end to the x0 side."""
        n, rows = 160, 14
        seed = dice.random() * 9
        spots = []
        for k in range(rows + 1):
            t = k / rows
            pull = 1 - (1 - gather) * math.sin(math.pi * min(1, t * 0.95)) ** 0.8
            for i in range(n + 1):
                u = i / n
                a = u * folds * math.tau
                spots.append((x0 + (x1 - x0) * u * pull + math.cos(a * 0.5 + seed) * 0.006, y + (math.sin(a + math.sin(u * 7 + seed)) * deep + math.sin(a * 0.37 + seed) * deep * 0.6) * (0.55 + 0.45 * t), z1 + (z0 - z1) * t))
        return mesh(material, spots, [(k * (n + 1) + i, k * (n + 1) + i + 1, (k + 1) * (n + 1) + i + 1, (k + 1) * (n + 1) + i) for k in range(rows) for i in range(n)], True)

    def scan(name, at, turn=0.0, scale=1.0, parts=None, tilt=0.0):
        """A copy of a scan, standing with the middle of its foot at a point."""
        if name not in loaded:
            path = next(p for folder in SCANS for p in glob.glob(folder + name + "/*.gltf"))
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=path)
            loaded[name] = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
            for o in loaded[name]:
                o.hide_render = True
        chosen = [o for o in loaded[name] if not parts or any(p in o.name for p in parts)]
        spots = [o.matrix_world @ Vector(c) for o in chosen for c in o.bound_box]
        middle = Vector(((min(s.x for s in spots) + max(s.x for s in spots)) / 2, (min(s.y for s in spots) + max(s.y for s in spots)) / 2, min(s.z for s in spots)))
        holder = bpy.data.objects.new("h", None)
        scene.collection.objects.link(holder)
        for o in chosen:
            copy = o.copy()
            copy.hide_render = False
            scene.collection.objects.link(copy)
            copy.parent = holder
            copy.matrix_parent_inverse.identity()
            copy.matrix_basis = o.matrix_world.copy()
            copy.matrix_basis.translation = copy.matrix_basis.translation - middle
        holder.location, holder.rotation_euler, holder.scale = at, Euler((tilt, 0, turn)), (scale,) * 3
        return holder

    def shoot(name, k):
        _, _, w, h = CELLS[name]
        scene.render.resolution_x, scene.render.resolution_y = w * k, h * k
        scene.render.filepath = f"{OUT}/{name}.png"
        try:
            bpy.context.preferences.addons["cycles"].preferences.compute_device_type = "OPTIX"
            bpy.context.preferences.addons["cycles"].preferences.get_devices()
            scene.cycles.device = "GPU"
        except Exception as e:
            print("no gpu", e)
        bpy.ops.render.render(write_still=True)

    # ---------- windows ----------

    def home(wide, high, wall, deep=2.6):
        """The room behind: dim, with a door at the back and something on its wall."""
        w = wide / 2 + 0.9
        shell = paint(wall, 0.95)
        mesh(shell, [(-w, deep, -0.8), (w, deep, -0.8), (w, deep, 2.2), (-w, deep, 2.2)], [(0, 1, 2, 3)])
        for x in (-w, w):
            mesh(shell, [(x, 0, -0.8), (x, deep, -0.8), (x, deep, 2.2), (x, 0, 2.2)], [(0, 1, 2, 3)])
        mesh(paint("#cfc4ae"), [(-w, 0, 2.0), (w, 0, 2.0), (w, deep, 2.0), (-w, deep, 2.0)], [(0, 1, 2, 3)])
        mesh(paint("#6d5038"), [(-w, 0, -0.8), (w, 0, -0.8), (w, deep, -0.8), (-w, deep, -0.8)], [(0, 1, 2, 3)])
        box(paint("#e2d8c4", 0.5), -w, w, 0.0, 0.28, -0.05, 0.0)  # the sill
        warm = bpy.data.lights.new("in", "POINT")
        warm.energy, warm.color, warm.shadow_soft_size = 26, (1, 0.83, 0.62), 0.3
        lamp = bpy.data.objects.new("in", warm)
        lamp.location = (w * 0.4, deep * 0.6, 1.7)
        scene.collection.objects.link(lamp)
        scan("fancy_picture_frame_01", (-0.12, deep - 0.05, 0.75), 0, 0.8)

    def drapes(color, wide, high, share, gather=0.72, y=0.34):
        cloths = paint(color, 0.95, 0.25)
        for s in (-1, 1):
            cloth(cloths, s * (wide / 2 + 0.03), s * (wide / 2 - wide * share), y, -0.3, high + 0.1, 5, 0.03, gather)

    def net(wide, high, z0=-0.02, z1=None, folds=11):
        cloth(paint("#f6f1e6", 0.95, 0.35, 0.2), -wide / 2 - 0.05, wide / 2 + 0.05, 0.2, z0, z1 or high + 0.1, folds, 0.016)

    def shade(at, size=1.0):
        turned(paint("#e9d2a4", 0.9, 0.4, glow=0.7), (at[0], at[1], at[2] + 0.3 * size), [(0.17 * size, 0), (0.1 * size, 0.24 * size)])
        turned(paint("#6d8580", 0.3), at, [(0, 0), (0.08 * size, 0), (0.085 * size, 0.03), (0.06 * size, 0.12 * size), (0.02, 0.2 * size), (0.012, 0.34 * size)])

    def books(x0, x1, y, z, r, high=0.24):
        x = x0
        while x < x1 - 0.03:
            w, h = r.uniform(0.022, 0.05), high * r.uniform(0.75, 1.08)
            thing = box(paint(r.choice(["#7d3b33", "#2f5a5c", "#b58a3c", "#54466a", "#c9b994", "#3f5f82", "#4a5a3c", "#8a5a3a", "#a8a294"]), 0.6), x, x + w - 0.002, y, y + 0.17, z, z + h)
            thing.rotation_euler.y = 0
            x += w

    def kitchen(x, r):
        for i in range(3):
            scan("wine_bottles_01", (x + i * 0.1, 0.16, 0), r.random() * 6, 0.85, [["alsace", "bordeaux", "burgundy"][i]])

    H = 1.5
    r = random.Random(4)
    for name in TALL:
        fresh(1.0, H)
        home(1.0, H, {"net": "#8f8a78", "plant": "#7d8f86", "blind": "#a08a68", "cafe": "#8f9a86", "closed": "#8a7a6a", "lamp": "#8a5f4c", "slats": "#8a8f94", "books": "#7a6a55"}[name])
        if name == "net":
            net(1.0, H)
            drapes("#c9b48e", 1.0, H, 0.2)
        if name == "plant":
            drapes("#6d3f47", 1.0, H, 0.24)
            scan("potted_plant_02", (0.06, 0.16, 0), 1, 0.62)
        if name == "blind":
            mesh(paint("#dcca9f", 0.95, 0.3), [(-0.5, 0.1, 0.86), (0.5, 0.1, 0.86), (0.5, 0.1, H + 0.1), (-0.5, 0.1, H + 0.1)], [(0, 1, 2, 3)])
            box(paint("#c4ad7c"), -0.5, 0.5, 0.08, 0.11, 0.83, 0.87)
            scan("brass_candleholders", (0.16, 0.18, 0), 0.4, 0.55)
            scan("wooden_bowl_01", (-0.24, 0.17, 0), 0, 0.6)
        if name == "cafe":
            box(paint("#a8873f", 0.3), -0.5, 0.5, 0.19, 0.205, 0.79, 0.805)
            net(1.0, H, -0.02, 0.8, 13)
            drapes("#8a9c74", 1.0, H, 0.15, 0.9)
        if name == "closed":
            cloth(paint("#b98d43", 0.95, 0.3), -0.55, 0.012, 0.22, -0.05, H + 0.1, 6, 0.032)
            cloth(paint("#b98d43", 0.95, 0.3), 0.0, 0.55, 0.2, -0.05, H + 0.1, 6, 0.032)
        if name == "lamp":
            drapes("#4f6a5c", 1.0, H, 0.22)
            shade((-0.1, 0.3, 0), 1.25)
            scan("mantel_clock_01", (0.25, 0.17, 0), 0, 0.6)
        if name == "slats":
            slat = paint("#e6e0d2", 0.5)
            for i in range(26):
                z = H - i * 0.044
                mesh(slat, [(-0.49, 0.1, z), (0.49, 0.1, z), (0.49, 0.133, z + 0.026), (-0.49, 0.133, z + 0.026)], [(0, 1, 2, 3)])
            for x in (-0.3, 0.3):
                box(slat, x - 0.004, x + 0.004, 0.09, 0.094, 0.36, H)
            scan("potted_plant_04", (0.2, 0.14, 0), 0, 0.95)
        if name == "books":
            drapes("#8f8b9c", 1.0, H, 0.18)
            wood = paint("#5b3d28", 0.6)
            for z in (0.0, 0.42, 0.84, 1.26):
                box(wood, -0.6, 0.6, 1.3, 1.55, z - 0.03, z)
                books(-0.5 + r.random() * 0.1, 0.5 - r.random() * 0.25, 1.32, z, r, 0.3)
            scan("Lantern_01", (-0.2, 0.16, 0), 0.5, 0.9)
        shoot(name, 3)
    for name in WIDE:
        fresh(2.0, H)
        home(2.0, H, {"wide-net": "#94866e", "wide-plant": "#6f8480", "wide-kitchen": "#9aa184", "wide-room": "#8a5a50"}[name])
        if name == "wide-net":
            net(2.0, H, folds=20)
            drapes("#a35c4c", 2.0, H, 0.17)
        if name == "wide-plant":
            drapes("#c2ab7c", 2.0, H, 0.18)
            scan("potted_plant_02", (-0.35, 0.18, 0), 0.4, 0.62)
            scan("potted_plant_04", (0.1, 0.16, 0), 0, 1.1)
            shade((0.52, 0.4, 0), 1.3)
        if name == "wide-kitchen":
            for i in range(20):  # a checked half blind
                for k in range(6):
                    mesh(paint(["#f0e8d6", "#cf8b7c", "#b5503f"][(i % 2) + (k % 2)], 0.95, 0.25), [(-1 + i * 0.1, 0.1, 1.02 + k * 0.1), (-0.9 + i * 0.1, 0.1, 1.02 + k * 0.1), (-0.9 + i * 0.1, 0.1, 1.12 + k * 0.1), (-1 + i * 0.1, 0.1, 1.12 + k * 0.1)], [(0, 1, 2, 3)])
            kitchen(-0.75, r)
            scan("vintage_electric_kettle", (0.0, 0.17, 0), 0.6, 0.9)
            scan("potted_plant_04", (0.42, 0.16, 0), 0, 1)
            scan("brass_pot_01", (0.75, 0.2, 0), 0, 0.7)
        if name == "wide-room":
            drapes("#56607a", 2.0, H, 0.16)
            wood = paint("#5b3d28", 0.6)
            for z in (0.1, 0.55, 1.0):
                box(wood, -0.75, 0.35, 1.7, 1.95, z - 0.03, z)
                books(-0.7, 0.25 - r.random() * 0.3, 1.72, z, r, 0.32)
            shade((0.6, 0.8, 0.1), 1.6)
            scan("mantel_clock_01", (-0.1, 0.17, 0), 0, 0.75)
            scan("wooden_bowl_01", (0.35, 0.17, 0), 0, 0.8)
        shoot(name, 3)

    # ---------- what the shops sell ----------

    W, H = 4.4, 2.07

    def shop(wall, plank, tiers):
        """The space behind the glass, with steps of shelves: (front, back, height)."""
        fresh(W, H, 10)
        back = paint(wall, 0.95)
        mesh(back, [(-W, 1.15, -0.1), (W, 1.15, -0.1), (W, 1.15, 3), (-W, 1.15, 3)], [(0, 1, 2, 3)])
        wood = paint(plank, 0.55)
        for y0, y1, z in tiers:
            box(wood, -W, W, y0, y1, z - 0.045, z)
        for x in (-1.45, 0.05, 1.5):
            for z in ((1.9),):
                turned(paint("#2f4a42", 0.35), (x, 0.35, z), [(0.02, 0.3), (0.03, 0.12), (0.2, 0.0)])
                blob(paint("#ffe2ad", glow=7), (x, 0.35, z + 0.02), (0.05, 0.05, 0.05))
                spot = bpy.data.lights.new("s", "POINT")
                spot.energy, spot.color, spot.shadow_soft_size = 22, (1, 0.82, 0.6), 0.12
                lamp = bpy.data.objects.new("s", spot)
                lamp.location = (x, 0.3, z - 0.1)
                scene.collection.objects.link(lamp)

    # Loaves
    r = random.Random(8)
    shop("#b58f66", "#9a6f48", [(0.02, 0.45, 0.02), (0.45, 0.8, 0.52), (0.8, 1.12, 1.05), (0.9, 1.12, 1.5)])
    crusts = [crust("#7a4420", "#c98f4c"), crust("#8f5526", "#e0b878"), crust("#5f3418", "#a8703a")]
    x = -2.1
    while x < 2.1:  # round ones at the back
        s = r.uniform(0.12, 0.16)
        blob(r.choice(crusts), (x + s, 0.95, 1.05 + s * 0.5), (s, s, s * 0.62), (0, 0, r.random() * 6))
        x += s * 2.05
    x = -2.1
    while x < 2.1:
        s = r.uniform(0.09, 0.11)
        blob(r.choice(crusts), (x + s * 1.6, 1.0, 1.5 + s * 0.6), (s * 1.5, s, s * 0.7), (0, 0, r.gauss(0, 0.1)))
        x += s * 3.1
    x = -2.1
    while x < 0.6:  # tins
        w = 0.15
        t = blob(r.choice(crusts), (x + w / 2, 0.6, 0.62), (w * 0.52, 0.17, 0.11), (0, 0, r.gauss(0, 0.05)))
        x += w + 0.02
    for i in range(3):
        scan("carrot_cake", (0.85 + i * 0.42, 0.6, 0.62), r.random() * 6, 1.25)
        turned(paint("#e9e2d2", 0.3), (0.85 + i * 0.42, 0.6, 0.52), [(0, 0), (0.09, 0), (0.03, 0.02), (0.03, 0.08), (0.18, 0.09), (0.18, 0.105), (0, 0.105)])
    for i in range(3):
        scan("wicker_basket_01", (-1.75 + i * 0.62, 0.24, 0.02), r.gauss(0, 0.1), 1.35)
        for k in range(9):
            if i == 1:
                scan("croissant", (-1.75 + i * 0.62 + r.uniform(-0.15, 0.15), 0.24 + r.uniform(-0.08, 0.08), 0.11 + k * 0.012), r.random() * 6, 1.15, tilt=r.gauss(0, 0.3))
            else:
                blob(r.choice(crusts), (-1.75 + i * 0.62 + r.uniform(-0.15, 0.15), 0.24 + r.uniform(-0.1, 0.1), 0.15 + k * 0.012), (0.075, 0.065, 0.05), (0, 0, r.random() * 6))
    for k in range(9):  # baguettes in a basket
        blob(crusts[k % 2], (0.18 + k * 0.035, 0.3 + r.uniform(-0.05, 0.05), 0.42), (0.035, 0.035, 0.36), (r.gauss(-0.1, 0.05), r.gauss(0, 0.09), 0))
    turned(paint("#8f6a40", 0.8), (0.32, 0.3, 0.02), [(0, 0), (0.17, 0), (0.21, 0.32), (0.2, 0.32)])
    for i in range(16):
        scan("croissant", (0.85 + i % 6 * 0.2, 0.16 + i // 6 * 0.13, 0.05), 1.3 + r.gauss(0, 0.3), 1.05)
    box(paint("#f0e8d6"), 0.7, 2.1, 0.03, 0.42, 0.02, 0.045)
    box(paint("#2d3a35"), 1.55, 2.0, 0.05, 0.08, 0.05, 0.4).rotation_euler.x = -0.12
    shoot("bakery", 2)

    r = random.Random(9)
    shop("#7d6a50", "#5b3d28", [(0.02, 0.5, 0.02), (0.88, 1.12, 0.55), (0.88, 1.12, 0.93), (0.88, 1.12, 1.31), (0.88, 1.12, 1.69)])
    for z in (0.55, 0.93, 1.31, 1.69):
        x = -2.2
        while x < 2.1:
            long = r.uniform(0.5, 1.1)
            books(x, min(2.2, x + long), 0.9, z, r, 0.3)
            x += long + r.choice([0.02, 0.1, 0.25])
    for x in (-2.2, -0.72, 0.75, 2.2):
        box(paint("#5b3d28", 0.55), x - 0.02, x + 0.02, 0.88, 1.12, 0, 2.2)
    covers = ["#b5573f", "#2f5a5c", "#c9a24a", "#6a4a6a", "#e2d6ba", "#3f5f82", "#7a8f5a", "#d9b7a0", "#29333d"]
    for i in range(14):  # new ones, standing up to be seen
        x, c = -1.95 + i * 0.3, r.choice(covers)
        b = box(paint(c, 0.5), -0.095, 0.095, 0, 0.025, 0, 0.28)
        b.location, b.rotation_euler = (x, 0.3 + r.uniform(0, 0.06), 0.06 + (i % 2) * 0.16), (-0.16, 0, r.gauss(0, 0.12))
        d = r.choice([p for p in covers if p != c])
        for z0, z1, w in ((0.19, 0.24, 0.06), (0.05, 0.14, 0.045)):
            t = box(paint(d, 0.5), -w, w, -0.003, 0, z0, z1)
            t.location, t.rotation_euler = b.location, b.rotation_euler
        if i % 2:
            box(paint("#5b3d28"), x - 0.13, x + 0.13, 0.26, 0.42, 0.02, 0.22)
    for i in range(6):
        for k in range(r.randint(2, 6)):
            b = box(paint(r.choice(covers), 0.6), -0.11, 0.11, -0.075, 0.075, 0, 0.032)
            b.location, b.rotation_euler = (-1.8 + i * 0.72, 0.12, 0.02 + k * 0.034), (0, 0, r.gauss(0, 0.15))
    scan("potted_plant_02", (1.95, 0.3, 0.02), 0, 0.75)
    shoot("books-shop", 2)

    r = random.Random(10)
    shop("#a9a487", "#7d6240", [(0.02, 0.12, 0.05), (0.88, 1.12, 1.18), (0.88, 1.12, 1.6)])
    fruit = [("#a3271c", 0.042), ("#d9781f", 0.046), ("#7c9a34", 0.043), ("#dcb52c", 0.04), ("#5a3358", 0.05), ("#c23a24", 0.038), ("#4f7a35", 0.085), ("#a87b45", 0.045), ("#d8c79a", 0.04), ("#8f9f3c", 0.05)]
    for row, (y, z) in enumerate(((0.28, 0.1), (0.68, 0.5))):
        for i in range(5):
            x = -1.78 + i * 0.89
            tilt = 0.42
            c, s = math.cos(tilt), math.sin(tilt)
            holder = scan("wooden_crate_01", (x, y, z), 0, 1.02, ["wooden_crate_01_"] if False else None, tilt)
            for o in holder.children:
                if "lid" in o.name or "latch" in o.name:
                    o.hide_render = True
            color, size = fruit[(row * 5 + i) % 10]
            skin = [paint(color, 0.35), paint("#%02x%02x%02x" % tuple(min(255, int(int(color[j:j + 2], 16) * 1.18 + 8)) for j in (1, 3, 5)), 0.35)]
            for _ in range(int(3.6 / size)):
                u, v = r.uniform(-0.36, 0.36), r.uniform(-0.15, 0.15)
                h = 0.3 + r.random() * 0.07
                blob(r.choice(skin), (x + u, y + v * c - h * s, z + v * s + h * c), (size, size, size * r.uniform(0.85, 1.0)), (r.random(), r.random(), 0))
            card = box(paint("#f3ecd8"), -0.09, 0.09, 0, 0.004, 0, 0.12)
            card.location, card.rotation_euler = (x + 0.2, y - 0.36, z + 0.3), (-0.2, 0.06, 0)
            mark = box(paint("#9a3324"), -0.05, 0.05, -0.002, 0, 0.035, 0.085)
            mark.location, mark.rotation_euler = card.location, card.rotation_euler
    for z in (1.18, 1.6):
        x = -2.1
        while x < 2.1:
            c = r.choice(["#a5462f", "#c98f35", "#6a2f3a", "#8f9a4a", "#d8b56a"])
            turned(paint(c, 0.15), (x, 1.0, z), [(0, 0), (0.05, 0), (0.055, 0.02), (0.055, 0.13), (0.04, 0.15)], 20)
            turned(paint("#e6dcc0"), (x, 1.0, z + 0.15), [(0.045, 0), (0.045, 0.025), (0, 0.03)], 20)
            x += r.choice([0.13, 0.14, 0.26])
    shoot("grocer", 2)

    r = random.Random(11)
    shop("#a08a70", "#8a6a48", [(0.02, 0.5, 0.02), (0.8, 1.12, 0.6), (0.8, 1.12, 1.05), (0.8, 1.12, 1.5)])
    for x, y, s, t in ((-1.8, 0.35, 1, 0.1), (-1.35, 0.4, 0.8, -0.2), (1.75, 0.35, 0.95, 0.3)):
        scan("cardboard_box_01", (x, y, 0.02), t, s)
    scan("cardboard_box_01", (-1.72, 0.36, 0.36), -0.25, 0.7)
    for z in (0.6, 1.05, 1.5):
        x = -2.1
        while x < 2.0:
            kind = r.random()
            if kind < 0.35:
                s = r.uniform(0.55, 0.8)
                scan("cardboard_box_01", (x + 0.2 * s, 0.95, z), r.choice([0, 1.57]), s)
                x += 0.5 * s + 0.04
            elif kind < 0.7:
                w = r.uniform(0.16, 0.26)
                for k in range(r.randint(3, 9)):
                    b = box(paint(r.choice(["#e9e0ca", "#d9c49a", "#c9d0cc", "#d8a08a"]), 0.8), -w / 2, w / 2, -0.1, 0.1, 0, 0.018)
                    b.location, b.rotation_euler = (x + w / 2, 0.95, z + k * 0.02), (0, 0, r.gauss(0, 0.05))
                x += w + 0.05
            else:
                for k in range(4):
                    turned(paint(r.choice(["#a5462f", "#41696a", "#c9a24a", "#e6dcc0"]), 0.6), (x + 0.03 + k * 0.05, 0.95 + r.uniform(-0.04, 0.04), z), [(0, 0), (0.024, 0), (0.024, r.uniform(0.2, 0.32)), (0, 0.3)], 14)
                x += 0.26
    red = paint("#a02a20", 0.25)  # a money box like the one outside
    turned(red, (-0.55, 0.3, 0.02), [(0, 0), (0.12, 0), (0.12, 0.06), (0.1, 0.07), (0.1, 0.42), (0.125, 0.43), (0.125, 0.47), (0.08, 0.53), (0, 0.55)])
    box(paint("#151515"), -0.61, -0.49, 0.185, 0.21, 0.36, 0.385)
    for i in range(9):  # postcards on a stand
        b = box(paint(r.choice(["#7fa3b5", "#d8b98a", "#8fa06a", "#c98a72", "#e6dcc6"]), 0.4), -0.07, 0.07, 0, 0.004, 0, 0.1)
        b.location, b.rotation_euler = (0.1 + i % 3 * 0.16, 0.28 + 0.02 * (i // 3), 0.08 + i // 3 * 0.13), (-0.15, 0, r.gauss(0, 0.04))
    scan("stationery_supplies", (0.8, 0.25, 0.02), 0.4, 1.9)
    scan("binder_notebook", (1.15, 0.3, 0.02), 0.2, 1.1)
    scan("mantel_clock_01", (1.2, 0.95, 1.05), 0, 0.9)
    shoot("post", 2)
    sys.exit(0)

# ---------- the sheet ----------

from PIL import Image, ImageDraw, ImageFilter, ImageFont

out = sys.argv[1] if len(sys.argv) > 1 else "public"
folder = os.path.join(tempfile.gettempdir(), "recess-panes")
os.makedirs(folder, exist_ok=True)
if not all(os.path.exists(f"{folder}/{name}.png") and os.path.getmtime(f"{folder}/{name}.png") > os.path.getmtime(__file__) for name in CELLS) and "--signs" not in sys.argv:
    subprocess.run(["node", HOME + "snowline/tools/lock.mjs", "gpu", "--", "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe", "-b", "--factory-startup", "--python-exit-code", "1", "-P", __file__, "--", folder], check=True)
sheet = Image.new("RGBA", SIZE, (128, 120, 100, 0))
for name, (x, y, w, h) in CELLS.items():
    sheet.paste(Image.open(f"{folder}/{name}.png").convert("RGB").resize((w, h), Image.LANCZOS), (x, y))

K = 4
FONTS = {"slab": "ROCKB", "serif": "georgiab", "ink": "Inkfree", "sans": "bahnschrift", "script": "segoescb"}


def sign(x, y, w, h, lines, back=None):
    """Lines of (text, font, height in pixels, colour, middle from the top, spacing). Without `back` only the letters stay, in their own colour."""
    ink = lines[0][3] if not back else back
    cell = Image.new("RGBA", (w * K, h * K), ImageDraw.ImageColor.getrgb(ink) + ((255,) if back else (0,)))
    pen = ImageDraw.Draw(cell)
    for text, face, high, color, middle, gap in lines:
        font = ImageFont.truetype(f"C:/Windows/Fonts/{FONTS[face]}.ttf", int(high * K))
        long = sum(pen.textlength(c, font) for c in text) + gap * K * (len(text) - 1)
        at = (w * K - long) / 2
        for c in text:
            pen.text((at, middle * K), c, ImageDraw.ImageColor.getrgb(color) + (255,), font, anchor="lm")
            at += pen.textlength(c, font) + gap * K
    return cell, (x, y, w, h)


def lay(cell, at, worn=0.0):
    x, y, w, h = at
    small = cell.resize((w, h), Image.LANCZOS)
    if worn:  # weather takes most of it off again
        r = random.Random(3)
        rough = Image.new("L", (w // 4, h // 4))
        rough.putdata([int(255 * (1 - worn * r.random())) for _ in range((w // 4) * (h // 4))])
        rough = rough.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1))
        small.putalpha(Image.composite(small.getchannel("A"), Image.new("L", (w, h)), rough).point(lambda v: int(v * 0.62)))
    sheet.paste(small, (x, y))


GOLD, CREAM = "#e6cf96", "#efe4ca"
wall, at = sign(0, 896, 448, 216, [("DRINK", "slab", 38, "#e9dfc8", 34, 14), ("Hollis's", "script", 92, "#e9dfc8", 104, 0), ("GINGER BEER", "slab", 44, "#e9dfc8", 178, 6)])
under = Image.new("RGBA", wall.size, (47, 74, 84, 255))
ImageDraw.Draw(under).rectangle([10 * K, 10 * K, 438 * K, 206 * K], outline=(233, 223, 200, 255), width=3 * K)
under.alpha_composite(wall)
lay(under, at, 0.75)

owl, at = sign(448, 896, 128, 168, [("THE OWL", "slab", 19, GOLD, 150, 2)], "#27413a")
pen = ImageDraw.Draw(owl)
round_ = lambda x, y, rx, ry, c: pen.ellipse([(x - rx) * K, (y - ry) * K, (x + rx) * K, (y + ry) * K], fill=c)
pen.rectangle([5 * K, 5 * K, 123 * K, 163 * K], outline=GOLD, width=2 * K)
round_(64, 38, 30, 30, "#d9c27a")
round_(64, 82, 27, 40, "#8a5f3c")
round_(64, 90, 17, 29, "#c9a878")
for s in (-1, 1):
    pen.polygon([((64 + s * 24) * K, 40 * K), ((64 + s * 22) * K, 62 * K), ((64 + s * 6) * K, 52 * K)], fill="#8a5f3c")
    round_(64 + s * 11, 64, 11, 11, "#efe4ca")
    round_(64 + s * 11, 64, 5, 5, "#1f1d1b")
    pen.line([((64 + s * 26) * K, 74 * K), ((64 + s * 20) * K, 116 * K)], fill="#6a452b", width=6 * K)
pen.polygon([(60 * K, 70 * K), (68 * K, 70 * K), (64 * K, 80 * K)], fill="#d9a13c")
pen.line([(22 * K, 124 * K), (106 * K, 120 * K)], fill="#5b4030", width=5 * K)
lay(owl, at)

hours, at = sign(576, 896, 128, 104, [("OPEN", "slab", 20, CREAM, 15, 4), ("Mon to Fri   8 to 5.30", "sans", 11, CREAM, 40, 0), ("Saturday   8 to 4", "sans", 11, CREAM, 56, 0), ("Closed on Sundays", "sans", 11, CREAM, 72, 0), ("students welcome!", "ink", 13, GOLD, 91, 0)])
lay(hours, at)
poster, at = sign(704, 896, 64, 112, [("SUMMER", "slab", 12, "#f3ead6", 14, 0), ("FAIR", "slab", 22, "#f3ead6", 32, 1), ("Sat 14 June", "sans", 9, "#f3ead6", 98, 0)], "#c2693f")
pen = ImageDraw.Draw(poster)
for i in range(8):  # a big top
    pen.polygon([(32 * K, 46 * K), ((8 + i * 6) * K, 84 * K), ((14 + i * 6) * K, 84 * K)], fill=["#f3ead6", "#2f5f62"][i % 2])
lay(poster, at)
lead, at = sign(768, 896, 112, 112, [], "#20262b")  # the church
pen, r = ImageDraw.Draw(lead), random.Random(5)
for i in range(-1, 9):
    for k in range(-1, 17):
        x, y = (i + k % 2 / 2) * 14 * K, k * 7 * K
        pen.polygon([(x, y - 6 * K), (x + 6 * K, y), (x, y + 6 * K), (x - 6 * K, y)], fill=r.choice(["#4a5a5e", "#3f4f55", "#56686a", "#4a5a5e", "#6a4a3e", "#7a6a3e", "#3e5a4c"]))
lay(lead, at)
os.makedirs(out + "/textures", exist_ok=True)
sheet.save(out + "/textures/panes.webp", quality=72, alpha_quality=70, method=6, exact=True)
print("panes", SIZE, os.path.getsize(out + "/textures/panes.webp") // 1024, "kB")
