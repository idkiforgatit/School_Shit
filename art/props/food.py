# What you bake in the kitchen of the lounge and the parts of the giant burger, and below that what it is made with.
# Food is shaped with a hundred thousand corners by a few formulas, then its colours and its relief are baked onto a model with
# about a thousand. ONLY=pizza,donut (in the environment) makes just those.
import math
import os

import bpy
import numpy as np
from shapes import bar, begin, box, lathe, mesh, rod, slab, tube
import shapes

ONLY = os.environ.get("ONLY", "")
wanted = lambda name: not ONLY or name in ONLY.split(",")
TAU = math.tau
random = np.random.default_rng(7)


# ---------- numbers ----------

_mixed = np.random.default_rng(3).permutation(256)
_ways = np.random.default_rng(4).normal(size=(256, 3))
_ways /= np.linalg.norm(_ways, axis=1, keepdims=True)
_askew = np.linalg.qr(np.random.default_rng(5).normal(size=(3, 3)))[0]  # so that no grid shows


def value(p, scale, seed=0):
    """Smooth noise from about -1 to 1, with `scale` bumps in a metre."""
    p = p @ _askew * scale + seed * 17.31
    i = np.floor(p).astype(np.int64)
    f = p - i
    k = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for corner in np.ndindex(2, 2, 2):
        x, y, z = ((i + corner) & 255).T
        way = _ways[_mixed[(_mixed[(_mixed[x] + y) & 255] + z) & 255]]
        out = out + ((f - corner) * way).sum(1) * np.where(corner, k, 1 - k).prod(1)
    return out * 1.9


def rough_noise(p, scale, seed=0, times=4):
    return sum(value(p, scale * 2 ** k, seed + k) / 2 ** k for k in range(times)) / 1.6


def cracks(p, scale, seed=0):
    """1 in thin winding lines, 0 between them."""
    return np.clip(1 - np.abs(rough_noise(p, scale, seed, 3)) * 9, 0, 1)


def step(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def light(color):
    c = np.array([int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def ramp(x, *colors):
    """Colours evenly spread from 0 to 1."""
    at = np.linspace(0, 1, len(colors))
    table = np.array([light(c) for c in colors])
    return np.stack([np.interp(x, at, table[:, i]) for i in range(3)], 1)


def mix(a, b, k):
    a, b = (light(c)[None] if isinstance(c, str) else c for c in (a, b))
    k = np.asarray(k)[:, None]
    return a * (1 - k) + b * k


# ---------- skins: a formula that gives points for l (0 to 1, along) and a (the angle, round) ----------

def turned(profile, around=None, bump=None, warp=None, squash=1.0, at=(0, 0, 0)):
    """A line of (radius, height) round z, from the top to the foot. `around` widens it by angle, `bump` moves it out by metres."""
    line = np.array(profile, float)
    # round the corners a little by walking it in equal steps
    long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    fine = np.linspace(0, long[-1], 1200)
    line = np.stack([np.interp(fine, long, line[:, i]) for i in range(2)], 1)
    way = np.gradient(line, axis=0)
    way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-9
    soft = np.ones(25) / 25
    way = np.stack([np.convolve(np.pad(way[:, i], 12, "edge"), soft, "valid") for i in range(2)], 1)
    ls = np.linspace(0, 1, 1200)

    def skin(l, a):
        r, z = (np.interp(l, ls, line[:, i]) for i in range(2))
        out, up = -np.interp(l, ls, way[:, 1]), np.interp(l, ls, way[:, 0])
        wide = around(a) if around else 1
        spot = lambda r, z: np.stack([np.cos(a) * r * wide, np.sin(a) * r * wide * squash, z], 1)
        p = spot(r, z)
        if bump:
            d = bump(p, l, a)
            p = spot(r + out * d, z + up * d)
        return (warp(p) if warp else p) + np.array(at)

    return skin


def puck(r, h, edge=0.4, z=0.0):
    """The outline of a round thing with soft edges, standing on z. The lower `edge`, the sharper."""
    k = np.linspace(0, np.pi, 400)
    s, c = np.sin(k), np.cos(k)
    return np.stack([r * s ** edge, z + h / 2 + h / 2 * np.sign(c) * np.abs(c) ** edge], 1)


def corners(n, sharp=14, turn=0.0):
    """Makes a round thing a triangle or a square with soft corners. 1 is the middle of a side."""
    return lambda a: sum(np.maximum(np.cos(a - turn - i * TAU / n), 0) ** sharp for i in range(n)) ** (-1 / sharp)


def facing(skin, l, a):
    e = 1e-3
    l = np.clip(l, 0.004, 0.996)  # at its ends a round thing has no direction
    along = skin(np.clip(l + e, 0, 1), a) - skin(np.clip(l - e, 0, 1), a)
    round_ = skin(l, a + e) - skin(l, a - e)
    n = np.cross(along, round_)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return n


def pipe(points, radius, squash=1.0):
    """A string through points; its ends are round. `radius` is a number or goes along it."""
    points = np.array(points, float)
    n = len(points)
    way = np.gradient(points, axis=0)
    way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-12
    side = np.cross([0, 0, 1.0], way)
    side += (np.linalg.norm(side, axis=1, keepdims=True) < 1e-3) * np.array([1.0, 0, 0])
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    up = np.cross(side, way)
    radius = np.broadcast_to(radius, n)
    at = np.linspace(0, 1, n)

    def skin(l, a):
        get = lambda v: np.stack([np.interp(l, at, v[:, i]) for i in range(3)], 1)
        end = np.interp(l, at, radius) * np.sqrt(np.clip(1 - np.maximum(np.abs(2 * l - 1) * 1.08 - 0.08, 0) ** 24, 0, 1))
        return get(points) + (get(side) * np.cos(a)[:, None] + get(up) * np.sin(a)[:, None] * squash) * end[:, None]

    return skin


def ball(at, size, turn=(0, 0, 0), bump=None):
    """An egg shape with three radii. `turn` in degrees round x, y and z."""
    x, y, z = np.radians(turn)
    rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    rz = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])

    def skin(l, a):
        s = np.stack([np.sin(l * np.pi) * np.cos(a), np.sin(l * np.pi) * np.sin(a), np.cos(l * np.pi)], 1)
        k = 1 + (bump(s * np.array(size), l, a) if bump else 0)
        return (s * np.array(size) * np.reshape(k, (-1, 1))) @ (rz @ ry @ rx).T + np.array(at)

    return skin


def glaze(skin, reach, thick, start=None):
    """Icing on a skin from its middle to `reach(a)`, or from `start(a)`."""
    def over(l, a):
        first = start(a) if start else 0
        on = first + (reach(a) - first) * l
        k = np.abs(2 * l - 1) if start else l
        d = thick * np.sqrt(np.clip(1 - k ** 8, 0, 1)) - thick * 0.25 * (k > 0.999)
        return skin(on, a) + facing(skin, on, a) * d[:, None]

    return over


def drips(low, high, seed=0, sharp=3.0):
    """How far icing runs down, by angle: some of it further."""
    def reach(a):
        ring = np.stack([np.cos(a), np.sin(a), a * 0], 1)
        k = value(ring, 2.6, seed) * 0.8 + value(ring, 4.6, seed + 1) * 0.35
        return low + (high - low) * np.clip(k * 0.5 + 0.5, 0, 1) ** sharp
    return reach


# ---------- from skins to a model ----------

def sampled(skin, n, m, paint=None, closed=True):
    l, a = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, TAU, m, endpoint=False), indexing="ij")
    l, a = l.ravel(), a.ravel()
    p = skin(l, a)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m), indexing="ij")
    k = (j + 1) % m
    quads = np.stack([i * m + j, (i + 1) * m + j, (i + 1) * m + k, i * m + k], -1).reshape(-1, 4)
    if paint is None:
        return p, quads, np.ones((len(p), 4))
    color, rough = paint(p, facing(skin, l, a), l, a)
    if isinstance(color, str):
        color = np.repeat(light(color)[None], len(p), 0)
    return p, quads, np.c_[color.clip(0.002, 1), np.broadcast_to(rough, len(p))]


def plain(color, rough=0.5, spots=0.12, scale=60):
    """One colour, but never quite."""
    return lambda p, n, l, a: (light(color)[None] * (1 + spots * rough_noise(p, scale)[:, None]), rough)


def linked(name, parts):
    """One object from (points, quads, colours)."""
    points, quads, colors, count = [], [], [], 0
    for p, q, c in parts:
        points.append(p)
        quads.append(q + count)
        colors.append(c)
        count += len(p)
    points, quads, colors = (np.concatenate(v) for v in (points, quads, colors))
    data = bpy.data.meshes.new(name)
    data.vertices.add(len(points))
    data.vertices.foreach_set("co", points.astype(np.float32).ravel())
    data.loops.add(quads.size)
    data.loops.foreach_set("vertex_index", quads.astype(np.int32).ravel())
    data.polygons.add(len(quads))
    data.polygons.foreach_set("loop_start", np.arange(len(quads), dtype=np.int32) * 4)
    data.update(calc_edges=True)
    data.polygons.foreach_set("use_smooth", np.ones(len(quads), bool))
    data.color_attributes.new("color", "FLOAT_COLOR", "POINT").data.foreach_set("color", colors.astype(np.float32).ravel())
    thing = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(thing)
    return thing


def only(thing):
    for other in bpy.context.selected_objects:
        other.select_set(False)
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing


scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.render.threads_mode, scene.render.threads = "FIXED", 6

SHOW = bpy.data.materials.new("show")  # what the baking sees: the colours of the corners as they are
SHOW.use_nodes = True
_n, _l = SHOW.node_tree.nodes, SHOW.node_tree.links
_n.clear()
_look, _glow, _end = (_n.new(f"ShaderNode{t}") for t in ("Attribute", "Emission", "OutputMaterial"))
_look.attribute_name = "color"
_l.new(_glow.outputs[0], _end.inputs[0])


def baked(kind, low, high, side, out, samples):
    """One picture of what `high` looks like, on the uv of `low`."""
    image = bpy.data.images.new(kind, side, side, float_buffer=True, is_data=True)
    paint = low.data.materials[0]
    node = paint.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    paint.node_tree.nodes.active = node
    scene.cycles.samples = samples
    _l.new(_look.outputs["Alpha" if kind == "ROUGH" else "Color"], _glow.inputs[0])
    only(low)
    high.select_set(True)
    bpy.ops.object.bake(type={"ROUGH": "EMIT", "COLOR": "EMIT"}.get(kind, kind), use_selected_to_active=True, cage_extrusion=out, max_ray_distance=out * 2.6, margin=6, use_clear=True)
    pixels = np.empty(side * side * 4, np.float32)
    image.pixels.foreach_get(pixels)
    paint.node_tree.nodes.remove(node)
    bpy.data.images.remove(image)
    return pixels.reshape(side, side, 4)[..., :3]


def picture(name, pixels, data):
    side = len(pixels)
    image = bpy.data.images.new(name, side, side, is_data=data)
    image.pixels.foreach_set(np.dstack([pixels, np.ones((side, side))]).astype(np.float32).ravel())
    image.pack()
    return image


SPREAD = {}  # the middle of the foot of what is made, for what goes on top of it


def make(name, melt=(), keep=(), tris=900, grain=70, side=512, out=0.035):
    """
    One piece of food. `melt`: skins with a paint and (n, m) corners, that run into one thing with `tris` triangles; `keep`: the
    same with (n, m) for the model too, for what stands free. `grain`: how many of its smallest parts fit in the length of it.
    """
    if not wanted(name):
        return
    base = SPREAD.get(name.removesuffix("-top")) if name.endswith("-top") else None
    fine = [sampled(skin, *size, paint) for skin, paint, size, *_ in [*melt, *keep]]
    high = linked("high", fine)
    high.data.materials.append(SHOW)
    size = max(np.ptp(np.concatenate([p for p, _, _ in fine]), 0))
    rough = []
    if melt:
        lump = linked("lump", fine[:len(melt)])
        only(lump)
        lump.data.remesh_voxel_size = size / grain
        bpy.ops.object.voxel_remesh()
        less = lump.modifiers.new("less", "DECIMATE")
        lump.data.calc_loop_triangles()
        less.ratio = min(1, tris / len(lump.data.loop_triangles))
        bpy.ops.object.modifier_apply(modifier="less")
        rough.append(lump)
    if keep:
        rough.append(linked("kept", [sampled(skin, *few) for skin, _, _, few in keep]))
        only(rough[-1])
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=size * 1e-5)
        bpy.ops.object.mode_set(mode="OBJECT")
    only(rough[0])
    for r in rough:
        r.select_set(True)
    if len(rough) > 1:
        bpy.ops.object.join()
    low = bpy.context.view_layer.objects.active
    low.name = low.data.name = name
    low.data.polygons.foreach_set("use_smooth", np.ones(len(low.data.polygons), bool))
    low.data.materials.clear()
    paint = bpy.data.materials.new(f"food-{name}")
    paint.use_nodes = True
    low.data.materials.append(paint)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(64), island_margin=0.006, area_weight=0.3)
    bpy.ops.object.mode_set(mode="OBJECT")

    out *= size
    color, gloss, normal, shade = (baked(kind, low, high, side, out, samples) for kind, samples in (("COLOR", 4), ("ROUGH", 2), ("NORMAL", 4), ("AO", 20)))
    lost = color.max(2) < 0.001  # a ray that found nothing
    for _ in range(40):
        for image in (color, gloss, normal, shade):
            near = sum(np.roll(image * ~lost[..., None], way, (0, 1)) for way in ((0, 1), (0, -1), (1, 0), (-1, 0)))
            count = sum(np.roll(~lost, way, (0, 1)) for way in ((0, 1), (0, -1), (1, 0), (-1, 0)))[..., None]
            image[lost] = (near / np.maximum(count, 1))[lost]
        lost &= sum(np.roll(~lost, way, (0, 1)) for way in ((0, 1), (0, -1), (1, 0), (-1, 0))) == 0
    way = normal * 2 - 1  # where a ray went in from behind, it points inwards
    way[..., 2] = np.maximum(way[..., 2], 0.35)
    normal = way / np.linalg.norm(way, axis=2, keepdims=True) * 0.5 + 0.5
    color = color * (0.45 + 0.55 * shade ** 0.8)
    color = np.where(color <= 0.0031308, color * 12.92, 1.055 * np.maximum(color, 1e-6) ** (1 / 2.4) - 0.055).clip(0, 1)
    orm = np.dstack([np.ones((side, side)), gloss[..., 0], np.zeros((side, side))])
    nodes, links = paint.node_tree.nodes, paint.node_tree.links
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    for what, pixels in (("color", color), ("rough", orm), ("normal", normal)):
        node = nodes.new("ShaderNodeTexImage")
        node.image = picture(f"{name}-{what}", pixels, what != "color")
        if what == "color":
            node.image.colorspace_settings.name = "sRGB"
            links.new(node.outputs[0], shader.inputs["Base Color"])
        elif what == "rough":
            split = nodes.new("ShaderNodeSeparateColor")
            links.new(node.outputs[0], split.inputs[0])
            links.new(split.outputs[1], shader.inputs["Roughness"])
        else:
            turn = nodes.new("ShaderNodeNormalMap")
            links.new(node.outputs[0], turn.inputs["Color"])
            links.new(turn.outputs[0], shader.inputs["Normal"])
    bpy.data.objects.remove(high)
    spots = np.array([v.co for v in low.data.vertices])
    SPREAD[name] = [*(spots.min(0) + spots.max(0))[:2] / 2, spots.min(0)[2]]
    if base is not None:  # art/props.py puts the origin in the middle of the foot: with a speck in two corners that is the same for both
        x, y, z = base
        specks = bpy.data.meshes.new(name)
        specks.from_pydata([(x + s * 0.25 + a * 1e-4, y + s * 0.25 + b * 1e-4, z) for s in (-1, 1) for a, b in ((0, 0), (1, 0), (0, 1))], [], [(0, 1, 2), (3, 4, 5)])
        specks.materials.append(paint)
        specks.uv_layers.new(name=low.data.uv_layers[0].name)
        only(low)
        thing = bpy.data.objects.new(name, specks)
        bpy.context.collection.objects.link(thing)
        thing.select_set(True)
        bpy.ops.object.join()
    low.data.calc_loop_triangles()
    print(f"{name}: {len(low.data.loop_triangles)} triangles, {size:.2f} m")


def scattered(skin, count, l=(0.0, 0.4), seed=1, apart=0.0):
    """Points spread over a skin, with what is up there."""
    r = np.random.default_rng(seed)
    found = []
    for _ in range(count * 30):
        if len(found) == count:
            break
        at = np.array([l[0] + (l[1] - l[0]) * r.random() ** 0.5]), np.array([r.random() * TAU])
        p = skin(*at)[0]
        if all(np.linalg.norm(p - q) > apart for q, _ in found):
            found.append((p, facing(skin, *at)[0]))
    return found


def lying(n, spin):
    """The turn in degrees that lays something flat on a slope."""
    x, y, z = n / np.linalg.norm(n)
    return (math.degrees(math.atan2(-y, z)), math.degrees(math.asin(max(-1, min(1, x)))), spin)


def seeds(skin, count, size, colors, l=(0.0, 0.4), seed=1, apart=0.0, few=(3, 4)):
    r = np.random.default_rng(seed + 50)
    return [(ball(p + n * size[2] * 0.4, size, lying(n, r.random() * 360)), plain(colors[r.integers(len(colors))], 0.4, 0.2, 1 / size[0]), (9, 14), few) for p, n in scattered(skin, count, l, seed, apart)]


def zigzag(skin, along, radius, lift=0.6):
    """A string of sauce over a skin. `along` gives l and a for 0 to 1."""
    k = np.linspace(0, 1, 260)
    l, a = along(k)
    p = skin(l, a) + facing(skin, l, a) * radius * lift
    for _ in range(3):
        p[1:-1] = (p[:-2] + p[1:-1] * 2 + p[2:]) / 4
    return pipe(p, radius * (1 + 0.25 * np.sin(k * 60)))


def leaf(at, long, wide, turn, color="#3c6b22", curl=0.25):
    """One leaf with a groove along its middle, lying on z."""
    c, s = math.cos(turn), math.sin(turn)

    def skin(l, a):
        x = np.cos(a) * l
        y = np.sin(a) * l * (1 - 0.45 * np.cos(a) * l) * wide / long
        z = curl * (x * x * 0.6 - np.abs(y) * 0.9) + 0.04 * np.sin(x * 14) * np.abs(y) + 0.12
        p = np.stack([x * c - y * s, x * s + y * c, z], 1) * long
        return p + np.array(at)

    def paint(p, n, l, a):
        vein = np.clip(1 - np.abs(np.sin(a) * l) * 24, 0, 1)
        return mix(ramp(l, "#2f5a1c", color, "#58862f"), "#9fbb62", vein * 0.7), 0.42

    return skin, paint, (30, 60), (3, 12)


CHOCOLATE = plain("#3a1c0e", 0.22, 0.15, 40)
BROWN = ("#f4d596", "#e6ae58", "#c98034", "#9d5520", "#74370f")  # from pale dough to a dark crust


# ---------- pastry ----------

BANDS = np.array([0.15, 0.36, 0.55, 0.72, 0.87, 1.02])


def croissant_band(l, a):
    """Which roll of dough you are on (0 to 1 from under the one before to its own edge), and how far out."""
    s = 2 * l - 1
    ring = np.stack([np.cos(a), np.sin(a), np.sign(s) * 3], 1)
    out = np.abs(s) + 0.03 * np.sin(a) + 0.014 * value(ring, 2.3, 3) + 0.006 * value(ring, 7, 5)
    k = np.searchsorted(BANDS, out).clip(0, 5)
    low = np.where(k == 0, -BANDS[0], BANDS[np.maximum(k - 1, 0)])
    return ((out - low) / (BANDS[k] - low)).clip(0, 1), s, k


def croissant(l, a):
    t, s, k = croissant_band(l, a)
    whole = np.clip(1 - np.abs(s) ** 2.5, 0, 1) ** 0.6
    full = (1 - (1 - t) ** 3) * (1 - 0.55 * step(0.9, 1, t))
    layers = np.sin(t * TAU * 8 + k) * step(0.45, 0.95, t)
    r = 0.056 * whole * (0.8 + 0.27 * full) + 0.0009 * layers * whole
    turn = s * 1.32 + 0.12 * np.sin(s * 3)
    ring = 0.098 + 0.01 * np.abs(s)
    x, z = np.cos(a) * r * 1.08, np.sin(a) * r * 0.98
    z = np.where(z < -0.03, -0.03 + (z + 0.03) * 0.25, z)
    middle = ring + x
    p = np.stack([np.sin(turn) * middle, -np.cos(turn) * middle, z], 1)
    return p + 0.0012 * rough_noise(p, 70, 2)[:, None] * np.stack([a * 0, a * 0, np.sin(a)], 1)


def croissant_paint(p, n, l, a):
    t, s, k = croissant_band(l, a)
    full = (1 - (1 - t) ** 3) * (1 - step(0.93, 1, t))
    layers = 0.5 + 0.5 * np.sin(t * TAU * 8 + k)
    up = np.sin(a) * 0.5 + 0.5
    k = 0.12 + 0.5 * full * (0.35 + 0.65 * up) + 0.13 * rough_noise(p, 60) + 0.16 * step(0.75, 0.9, t) * full - 0.2 * layers * step(0.35, 0.9, t) * (1 - 0.4 * up) + 0.12 * np.abs(s) ** 3
    return ramp(k.clip(0, 1), "#f7dda2", "#e6b567", "#c37c34", "#93501d", "#683311"), 0.62 - 0.3 * full * up


make("croissant", [(croissant, croissant_paint, (520, 220))], tris=1000, grain=90)
make("croissant-top", keep=[
    (zigzag(croissant, lambda k: (0.12 + 0.76 * k, TAU / 4 + 0.95 * np.sin(k * TAU * 6.5)), 0.0042), CHOCOLATE, (260, 14), (84, 3)),
    *seeds(croissant, 16, (0.010, 0.006, 0.0014), ["#f1d9a9", "#e7c181"], (0.25, 0.75), 6, 0.012),
])


def cookie_bump(p, l, a):
    top = step(0.5, 0.3, l)
    return 0.0022 * rough_noise(p, 45, 1) - 0.0030 * cracks(p, 26, 4) * top + 0.0016 * np.cos(np.hypot(p[:, 0], p[:, 1]) * 150) * top


cookie = turned(puck(0.1, 0.026, 0.42), lambda a: 1 + 0.02 * np.sin(3 * a) + 0.012 * np.sin(7 * a + 1), cookie_bump)


def cookie_paint(p, n, l, a):
    r = np.hypot(p[:, 0], p[:, 1]) / 0.1
    k = 0.32 + 0.33 * r ** 5 + 0.16 * rough_noise(p, 40) + (n[:, 2] < -0.3) * 0.25
    return mix(ramp(k.clip(0, 1), "#f0cd8f", "#dba55d", "#c08140", "#94591f", "#6d3c12"), "#7b4a1c", cracks(p, 26, 4) * 0.6), 0.78


chips = [(ball(p - n * 0.0015, (0.0085 + 0.003 * (i % 3), 0.0075, 0.0068), lying(n, i * 50), lambda s, l, a: 0.12 * value(s, 160, 1)), CHOCOLATE, (24, 32)) for i, (p, n) in enumerate(scattered(cookie, 19, (0.03, 0.42), 3, 0.019))]
make("cookie", [(cookie, cookie_paint, (260, 420)), *chips], tris=760, grain=95)
make("cookie-top", keep=[
    (zigzag(cookie, lambda k: ((0.02 + np.abs(k * 0.8 - 0.4)) * 0.98 + 0.05 * np.abs(np.sin(k * TAU * 5)), np.where(k < 0.5, 0.5, 0.5 + np.pi) + 1.1 * np.sin(k * TAU * 5) * (0.3 + 0.7 * (1 - np.abs(2 * k - 1)))), 0.0036), CHOCOLATE, (260, 12), (90, 3)),
    *[(turned(puck(0.017, 0.02, 0.2), corners(4, 20, i), at=p + n * 0.001), plain("#4a2413", 0.3), (24, 40), (6, 4)) for i, (p, n) in enumerate(scattered(cookie, 5, (0.05, 0.3), 12, 0.05))],
])


def pizza_bump(p, l, a):
    r = np.hypot(p[:, 0], p[:, 1])
    ring = np.stack([np.cos(a), np.sin(a), a * 0], 1)
    crust = step(0.12, 0.13, r)
    cut = np.min([np.abs(p[:, 0] * math.sin(i * np.pi / 3 + 0.2) - p[:, 1] * math.cos(i * np.pi / 3 + 0.2)) for i in range(3)], 0)
    return crust * (0.005 * value(ring, 3.5, 2) + 0.0035 * value(p, 60, 3)) + (1 - crust) * 0.0028 * rough_noise(p, 45, 6) - 0.005 * step(0.0028, 0.001, cut) * step(0.5, 0.45, l)


pizza = turned([(0, 0.012), (0.115, 0.012), (0.122, 0.014), (0.129, 0.027), (0.137, 0.031), (0.146, 0.026), (0.151, 0.013), (0.146, 0.003), (0.135, 0), (0, 0)], lambda a: 1 + 0.012 * np.sin(5 * a), pizza_bump)


def pizza_paint(p, n, l, a):
    r = np.hypot(p[:, 0], p[:, 1])
    crust = step(0.121, 0.127, r + 0.004 * value(p, 60, 9))
    cheese = step(-0.42, -0.1, rough_noise(p, 34, 11) - 1.6 * step(0.108, 0.124, r))
    spots = step(0.32, 0.62, rough_noise(p, 55, 21))
    top = mix(mix("#b5301a", ramp(rough_noise(p, 60, 5) * 0.5 + 0.5, "#f0c04f", "#f8dc88", "#fbeab6"), cheese), "#c0712a", spots * cheese * 0.85)
    burnt = step(0.35, 0.7, rough_noise(p, 50, 31))
    bread = mix(ramp((0.35 + 0.4 * (n[:, 2] * 0.5 + 0.5) + 0.25 * rough_noise(p, 40, 8)).clip(0, 1), *BROWN[:4]), "#4a230e", burnt * 0.75)
    return mix(top, bread, crust), 0.36 + 0.36 * crust


ringed = lambda at, big, small, turn=(0, 0, 0): (lambda l, a: np.stack([np.cos(l * TAU) * (big + small * np.cos(a)), np.sin(l * TAU) * (big + small * np.cos(a)), small * np.sin(a) * 1.1], 1) + np.array(at))


def tomato_paint(middle, size):
    def paint(p, n, l, a):
        d = (p - middle)[:, :2]
        r, t = np.hypot(d[:, 0], d[:, 1]) / size, np.arctan2(d[:, 1], d[:, 0])
        room = step(0.32, 0.42, r) * step(0.82, 0.72, r) * step(0.25, 0.5, np.abs(np.sin(t * 2.5)))
        seed = step(0.45, 0.6, value(p, 9 / size, 2)) * room
        return mix(mix(ramp(r.clip(0, 1), "#ea7a5c", "#dc3f28", "#c4261a", "#a51812"), "#e2602f", room * 0.8), "#f2cf7c", seed), 0.2 + 0.15 * (1 - room)
    return paint


_on = scattered(pizza, 17, (0.05, 0.36), 9, 0.036)
make("pizza", [(pizza, pizza_paint, (300, 520))], [
    *[(ringed(p + [0, 0, 0.002], 0.0095, 0.0042), plain("#231d22" if i % 2 else "#5a5f27", 0.25), (30, 16), (8, 3)) for i, (p, _) in enumerate(_on[:10])],
    *[(turned(puck(0.0165, 0.008, 0.35), at=p), tomato_paint(p, 0.0165), (40, 60), (4, 8)) for p, _ in _on[10:]],
], tris=560, grain=110)
make("pizza-top", keep=[
    *[leaf(p + [0, 0, 0.004], 0.026, 0.017, i * 2.1) for i, (p, _) in enumerate(scattered(pizza, 6, (0.05, 0.34), 21, 0.05))],
    *[(ball(p, (0.02, 0.017, 0.0065), (0, 0, i * 70), lambda s, l, a: 0.1 * value(s, 90, 3)), plain("#fdf3dc", 0.25, 0.06, 80), (24, 40), (5, 9)) for i, (p, _) in enumerate(scattered(pizza, 6, (0.05, 0.34), 33, 0.05))],
])


def burekas_bump(p, l, a):
    side = step(0.36, 0.45, l) * step(0.9, 0.8, l)
    return side * (0.0022 * np.sin(p[:, 2] * TAU / 0.0052 + 1.6 * value(p, 50, 2)) + 0.002 * value(p, 45, 4)) + (1 - side) * (0.0028 * rough_noise(p, 34, 1) - 0.0016 * cracks(p, 30, 7))


_tri = corners(3, 9, TAU / 4)
burekas = turned([(0, 0.06), (0.03, 0.0585), (0.052, 0.052), (0.065, 0.043), (0.07, 0.034), (0.0715, 0.02), (0.068, 0.006), (0.06, 0), (0, 0)], _tri, burekas_bump)


def burekas_paint(p, n, l, a):
    side = step(0.36, 0.45, l)
    layer = 0.5 + 0.5 * np.sin(p[:, 2] * TAU / 0.0052 + 1.6 * value(p, 50, 2))
    k = np.where(side > 0.5, 0.12 + 0.34 * layer + 0.14 * value(p, 40, 9), 0.6 + 0.2 * rough_noise(p, 30, 3) - 0.35 * step(0.3, 0.45, l) + 0.2 * cracks(p, 30, 7))
    return ramp(k.clip(0, 1), "#f7dfa6", "#ecbb66", "#d0883a", "#a35a20", "#7c3f14"), 0.34 + 0.4 * side


make("burekas", [(burekas, burekas_paint, (320, 420))], tris=800, grain=85)
make("burekas-top", keep=[*seeds(burekas, 58, (0.0052, 0.0032, 0.0017), ["#f6e3b8", "#ecd096", "#fbeccb"], (0.0, 0.36), 4, 0.008), *seeds(burekas, 14, (0.0034, 0.0024, 0.0017), ["#241a1c"], (0.0, 0.34), 8, 0.012)])

PITCH = 0.0215


def coil(p, a):
    r = np.hypot(p[:, 0], p[:, 1])
    return np.abs(((r / PITCH - a / TAU) % 1) - 0.5) * 2  # 1 between two turns of the dough


def roll_bump(p, l, a):
    top = step(0.5, 0.4, l)
    d = coil(p, a)
    return top * (0.006 * (1 - d ** 3) - 0.013 * step(0.72, 0.97, d)) + 0.0014 * rough_noise(p, 50, 2)


roll = turned(puck(0.086, 0.056, 0.34), lambda a: 1 + 0.10 * ((a % TAU) / TAU) * step(0, 0.12, a % TAU), roll_bump)


def roll_paint(p, n, l, a):
    top = step(0.5, 0.4, l)
    gap = step(0.62, 0.9, coil(p, a)) * top
    k = 0.3 + 0.32 * top + 0.17 * rough_noise(p, 40, 2) + 0.1 * p[:, 2] / 0.056
    return mix(ramp(k.clip(0, 1), *BROWN), ramp(value(p, 200, 4) * 0.5 + 0.5, "#3d1a08", "#6b3413"), gap), 0.55 - 0.25 * gap


make("roll", [(roll, roll_paint, (340, 480))], tris=1000, grain=90)
_flat = turned(puck(0.088, 0.0615, 0.34), None, lambda p, l, a: 0.0016 * np.cos(coil(p, a) * np.pi) * step(0.02, 0.08, l) + 0.001 * value(p, 40, 3))
make("roll-top", keep=[(glaze(_flat, drips(0.2, 0.66, 5, 1.3), 0.004), plain("#fff8ea", 0.18, 0.04, 40), (90, 300), (8, 54))])


# ---------- sweet ----------

def donut(l, a):
    k = -l * TAU
    p = np.stack([np.cos(a) * (0.066 + 0.036 * np.cos(k)), np.sin(a) * (0.066 + 0.036 * np.cos(k)), 0.03 + 0.031 * np.sin(k)], 1)
    return p + 0.0012 * rough_noise(p, 40, 3)[:, None] * np.stack([a * 0, a * 0, np.sin(k)], 1)


def donut_paint(p, n, l, a):
    side = np.exp(-((p[:, 2] - 0.029) / 0.0055) ** 2) * step(0, 0.4, np.cos(l * TAU) + 0.2)
    k = 0.52 + 0.17 * rough_noise(p, 45, 4)
    return mix(ramp(k.clip(0, 1), *BROWN), "#f4d79a", side * 0.85), 0.6


_wave = lambda seed, size: (lambda a: size * (np.sin(5 * a + seed) + 0.6 * np.sin(8 * a + seed * 2) + 0.4 * np.sin(13 * a + seed)))
iced = glaze(donut, lambda a: 0.975 + _wave(0, 0.019)(a), 0.0042, start=lambda a: 0.53 - _wave(2, 0.017)(a))
make("donut", keep=[(donut, donut_paint, (120, 260), (13, 26))])
make("donut-top", keep=[
    (iced, plain("#ef7fa4", 0.16, 0.05, 40), (90, 300), (8, 30)),
    *[(ball(p + n * 0.001, (0.0066, 0.0019, 0.0019), lying(n, i * 77)), plain(["#fff6e2", "#ffd23f", "#4fb3bf", "#7a4fb0", "#e5532d"][i % 5], 0.35), (8, 10), (3, 4)) for i, (p, n) in enumerate(scattered(iced, 42, (0.15, 0.85), 5, 0.011))],
])

cake = turned(puck(0.096, 0.118, 0.13), None, lambda p, l, a: 0.0009 * np.sin(p[:, 2] * 420 + 0.6 * value(p, 20, 2)) * step(0.42, 0.5, l) + 0.0006 * rough_noise(p, 30))
swirl = lambda at, r, h, turn=0.0: turned([(0, h), (r * 0.12, h * 0.9), (r * 0.42, h * 0.66), (r * 0.8, h * 0.4), (r, h * 0.18), (r * 0.9, 0), (0, 0)], None, lambda p, l, a: r * 0.13 * np.cos(6 * (a + turn) + p[:, 2] / h * 5) * step(0, 0.2, l), at=at)
_round = lambda n, r, z, shift=0.0: [((math.cos((i + shift) / n * TAU) * r, math.sin((i + shift) / n * TAU) * r, z), i) for i in range(n)]
make("cake", keep=[
    (cake, plain("#fbeed6", 0.5, 0.03, 30), (180, 260), (9, 28)),
    (glaze(cake, drips(0.34, 0.62, 3, 2.0), 0.004), plain("#e98aa6", 0.2, 0.04, 30), (110, 300), (9, 44)),
    *[(swirl(at, 0.0175, 0.022, i), plain("#fff9ee", 0.45, 0.03, 50), (40, 60), (4, 7)) for at, i in _round(10, 0.077, 0.12)],
    (turned([(0.09, 0.02), (0.1, 0.019), (0.108, 0.01), (0.106, 0.002), (0.1, 0)], None, lambda p, l, a: 0.005 * (np.abs(np.cos(9 * a)) ** 0.8 - 1)), plain("#fff9ee", 0.45, 0.03, 50), (40, 520), (4, 54)),
], out=0.03)


def candle_paint(p, n, l, a):
    return np.where((np.sin(np.arctan2(n[:, 1], n[:, 0]) + p[:, 2] * 420) > 0)[:, None], light("#fff7e8"), light("#4b9ec4")), 0.4


make("cake-top", keep=[
    *[part for at, i in _round(5, 0.036, 0.118) for part in (
        (turned(puck(0.0042, 0.052, 0.12), at=at), candle_paint, (60, 24), (4, 5)),
        (turned([(0, 0.026), (0.0014, 0.019), (0.0042, 0.009), (0.0036, 0.003), (0, 0)], at=(at[0], at[1], at[2] + 0.055)), lambda p, n, l, a: (ramp(l, "#ffd257", "#fff0a8", "#ff9d2e"), 0.9), (20, 16), (5, 5)),
    )],
    *[(ball(p + n * 0.0005, (0.0048, 0.0015, 0.0015), lying(n, i * 77)), plain(["#ffd23f", "#4fb3bf", "#7a4fb0", "#e5532d"][i % 4], 0.35), (8, 10), (3, 4)) for i, (p, n) in enumerate(scattered(cake, 26, (0.05, 0.26), 5, 0.012))],
    (ball((0, 0, 0.13), (0.013, 0.013, 0.012)), plain("#b3131f", 0.12, 0.1), (24, 36), (6, 9)),
])


def pancake(i):
    at = (0.006 * math.sin(i * 2.4), 0.006 * math.cos(i * 1.7), i * 0.0175)
    skin = turned(puck(0.098 - 0.002 * i, 0.019, 0.5), lambda a: 1 + 0.018 * np.sin(2 * a + i) + 0.012 * np.sin(5 * a + i * 2), lambda p, l, a: 0.0012 * rough_noise(p + i, 35, i), at=at)

    def paint(p, n, l, a):
        r = np.hypot(p[:, 0] - at[0], p[:, 1] - at[1]) / 0.098
        flat = step(0.35, 0.75, np.abs(n[:, 2]))
        k = 0.58 + 0.3 * rough_noise(p, 26, i) - 0.5 * step(0.8, 0.95, r + 0.05 * value(p, 30, i)) + 0.2 * step(0.6, 0.82, r) * step(0.9, 0.82, r) - 0.25 * step(0.35, 0.6, value(p, 120, i))
        return mix("#f6dc9c", ramp(k.clip(0, 1), "#f3cd8a", "#dda052", "#b4692a", "#84430f"), flat), 0.62

    return skin, paint, (140, 260)


_stack = turned(puck(0.101, 0.0725, 0.2), None, lambda p, l, a: 0.0025 * np.cos(p[:, 2] / 0.0175 * TAU - 3.3) * step(0.42, 0.5, l))
make("pancakes", [pancake(i) for i in range(4)], tris=900, grain=110)
make("pancakes-top", keep=[
    (glaze(_stack, drips(0.25, 0.72, 8, 1.7), 0.0034), lambda p, n, l, a: (ramp((0.35 + 0.9 * l * (p[:, 2] < 0.066) + 0.2 * value(p, 30)).clip(0, 1), "#c4701c", "#a34e10", "#7c3208"), 0.07), (110, 320), (9, 60)),
    (turned(puck(0.022, 0.014, 0.25), corners(4, 12, 0.3), at=(0.004, 0.002, 0.074)), plain("#ffe58a", 0.25, 0.04, 50), (50, 80), (6, 12)),
    *[(ball((x, y, 0.082), (0.0115, 0.0115, 0.0105), bump=lambda s, l, a: -0.35 * step(0.16, 0.05, l)), lambda p, n, l, a: (ramp(l, "#1e2140", "#39427a", "#4b5794", "#2c3260"), 0.45), (30, 36), (6, 8)) for x, y in ((0.045, 0.02), (0.055, -0.01), (-0.045, 0.03), (0.03, -0.05), (-0.03, -0.045))],
])


def popped(at, size, seed):
    """One popcorn: a few white bubbles round a brown skin."""
    r = np.random.default_rng(seed)
    out = []
    for i in range(6):
        way = r.normal(size=3)
        way /= np.linalg.norm(way)
        big = size * (0.42 + 0.2 * r.random())
        paint = (lambda p, n, l, a: (ramp((0.55 + 0.45 * value(p, 0.9 / size, 3)).clip(0, 1), "#efc661", "#fbe7ae", "#fff7e0", "#fffdf4"), 0.7)) if i else plain("#b0702a", 0.5)
        out.append((ball(np.array(at) + way * size * (0.52 if i else 0.3), (big, big, big * 0.9), bump=lambda s, l, a, k=seed + i: 0.16 * value(s, 1.6 / size, k)), paint, (18, 24)))
    return out


_heap = turned([(0, 0.05), (0.03, 0.042), (0.052, 0.022), (0.06, 0.002), (0.055, -0.012), (0, -0.012)])
_spots = scattered(_heap, 105, (0.0, 0.68), 2, 0.0098)
make("popcorn-heap", [(turned([(0, 0.038), (0.03, 0.03), (0.055, 0.004), (0.05, -0.02), (0, -0.02)]), plain("#e3c27e", 0.7), (30, 40)), *[k for i, (p, n) in enumerate(_spots) for k in popped(p + n * 0.002 * (i % 3), 0.0118, i)]], tris=1150, grain=85)
make("kernel", popped((0, 0, 0.012), 0.012, 5), tris=70, grain=26, side=128)


def cup_paint(p, n, l, a):
    out = step(0.0, 0.01, l) * (l < 0.5)
    stripe = np.sin(a * 9) > 0
    return np.where((stripe & (out > 0.5))[:, None], light("#c8362b"), light("#f7eedd")), 0.6


make("popcorn-cup", keep=[(turned([(0.068, 0.132), (0.0665, 0.133), (0.047, 0.001), (0.045, 0), (0, 0)], lambda a: 1 + 0.004 * np.cos(18 * a)), cup_paint, (90, 360), (5, 36)), (turned([(0, 0.09), (0.054, 0.09), (0.0655, 0.1325)]), plain("#e9ddc6", 0.7), (20, 40), (4, 18))])

_square = corners(4, 16)


def brownie_bump(p, l, a):
    top = step(0.42, 0.36, l)
    return top * (0.0022 * rough_noise(p, 40, 3) - 0.0036 * cracks(p, 24, 5)) + (1 - top) * 0.0026 * rough_noise(p, 90, 6)


brownie = turned(puck(0.068, 0.05, 0.16), _square, brownie_bump)


def brownie_paint(p, n, l, a):
    top = step(0.42, 0.36, l)
    crust = mix(ramp((0.5 + 0.5 * rough_noise(p, 40, 2)).clip(0, 1), "#6e3a1d", "#8a5130"), "#241009", cracks(p, 24, 5))
    inside = mix(ramp((0.5 + 0.6 * rough_noise(p, 120, 4)).clip(0, 1), "#1f0d07", "#4a2413"), "#c99a62", step(0.55, 0.7, value(p, 110, 14)))
    return mix(inside, crust, top), 0.72 - 0.4 * top


make("brownie", [(brownie, brownie_paint, (300, 440))], tris=560, grain=80)
_scoop = ball((0.004, 0.004, 0.079), (0.039, 0.039, 0.036), bump=lambda s, l, a: 0.05 * rough_noise(s, 60, 3) + 0.12 * step(0.62, 0.72, l) * (1 + 0.5 * np.sin(9 * a)) * step(0.95, 0.8, l))
make("brownie-top", keep=[
    (_scoop, lambda p, n, l, a: (mix("#fff3d2", "#7a5a35", step(0.62, 0.7, value(p, 420, 8)) * 0.6), 0.55), (110, 160), (10, 16)),
    (glaze(_scoop, drips(0.28, 0.66, 4, 1.6), 0.0032), CHOCOLATE, (80, 220), (7, 26)),
    (ball((0.004, 0.004, 0.121), (0.0115, 0.0115, 0.011)), plain("#b3131f", 0.12, 0.1), (24, 36), (6, 8)),
    *[(ball(p + [0, 0, 0.001], (0.0085, 0.007, 0.0055), (0, 0, i * 80), lambda s, l, a: 0.2 * np.sin(5 * a) * np.sin(l * 9)), plain("#c58f55", 0.6, 0.3, 120), (20, 30), (4, 6)) for i, (p, _) in enumerate(scattered(brownie, 7, (0.3, 0.4), 3, 0.022))],
])


def strand(i):
    def path(t):
        k = TAU * (2.4 * t) + i * TAU / 3
        end = np.clip(1 - np.abs(2 * t - 1) ** 3.2, 0, 1) ** 0.65
        return np.stack([(t - 0.5) * 0.31, 0.031 * np.sin(k) * end, 0.034 + 0.0165 * np.sin(2 * k) * end], 1), 0.0315 * (0.25 + 0.75 * end), np.sin(2 * k)

    def skin(l, a):
        p, r, _ = path(l)
        q, _, _ = path(np.clip(l + 0.002, 0, 1))
        o, _, _ = path(np.clip(l - 0.002, 0, 1))
        way = q - o
        way /= np.linalg.norm(way, axis=1, keepdims=True)
        side = np.cross([0, 0, 1.0], way)
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        r = r * np.sqrt(np.clip(1 - np.abs(2 * l - 1) ** 40, 0, 1))
        out = p + (side * np.cos(a)[:, None] + np.cross(side, way) * np.sin(a)[:, None]) * r[:, None]
        out[:, 2] = np.where(out[:, 2] < 0.012, 0.012 + (out[:, 2] - 0.012) * 0.3, out[:, 2])
        return out + 0.0008 * rough_noise(out, 60, i)[:, None]

    def paint(p, n, l, a):
        high = path(l)[2]
        k = 0.3 + 0.22 * high + 0.27 * n[:, 2].clip(0, 1) + 0.14 * rough_noise(p, 38, 5) - 0.3 * step(0.03, 0.014, p[:, 2])
        return ramp(k.clip(0, 1), "#f5d694", "#e2a752", "#bf7a26", "#955017", "#6b3510"), 0.3 + 0.2 * (1 - n[:, 2].clip(0, 1))

    return skin, paint, (340, 110)


make("challah", [strand(i) for i in range(3)], tris=1050, grain=95)
_tops = [q for i in range(3) for q in [(p, n) for p, n in scattered(strand(i)[0], 130, (0.12, 0.88), 40 + i, 0.007) if n[2] > 0.6 and p[2] > 0.05][:24]]
make("challah-top", keep=[(ball(p + n * 0.0006, (0.0054, 0.0032, 0.0018), lying(n, i * 67)), plain(["#f8e6bd", "#efd59e", "#f8e6bd", "#2a2024"][i % 4], 0.4, 0.2, 200), (9, 14), (3, 4)) for i, (p, n) in enumerate(_tops)])

CELL = 0.0335


def waffle_warp(p):
    p = p.copy()
    fx, fy = (np.abs(((p[:, i] / CELL + 0.5) % 1) - 0.5) * 2 for i in (0, 1))  # 1 on the walls
    hole = step(0.8, 0.52, np.maximum(fx, fy)) * step(0.099, 0.092, np.hypot(p[:, 0], p[:, 1]))
    p[:, 2] = np.where(p[:, 2] > 0.013, np.maximum(p[:, 2] - 0.0115 * hole, 0.0135), np.minimum(p[:, 2] + 0.007 * hole, 0.0125))
    return p


waffle = turned(puck(0.106, 0.031, 0.3), None, lambda p, l, a: 0.0009 * rough_noise(p, 50, 3), waffle_warp)


def waffle_paint(p, n, l, a):
    fx, fy = (np.abs(((p[:, i] / CELL + 0.5) % 1) - 0.5) * 2 for i in (0, 1))
    wall = step(0.55, 0.85, np.maximum(fx, fy))
    k = 0.36 + 0.24 * wall * n[:, 2].clip(0, 1) + 0.15 * rough_noise(p, 34, 4) + 0.12 * step(0.09, 0.106, np.hypot(p[:, 0], p[:, 1])) + 0.08 * (1 - wall)
    return ramp(k.clip(0, 1), *BROWN), 0.58


make("waffle", [(waffle, waffle_paint, (420, 620))], tris=1100, grain=120)


def strawberry(at, size, turn):
    def paint(p, n, l, a):
        dots = (np.abs(((l * 7) % 1) - 0.5) < 0.16) & (np.abs(((a / TAU * 9 + np.floor(l * 7) * 0.5) % 1) - 0.5) < 0.12)
        return np.where(dots[:, None], light("#f2cf6a"), ramp(l, "#e8866a", "#d3202a", "#c2141f", "#b01020")), 0.22
    return ball(at, (size * 0.8, size * 0.8, size), turn, lambda s, l, a: 0.12 * np.cos(l * np.pi)), paint, (50, 70), (6, 8)


make("waffle-top", keep=[
    (zigzag(turned(puck(0.106, 0.031, 0.3)), lambda k: (np.abs(k - 0.5) * 0.74, np.where(k < 0.5, 2.2, 2.2 + np.pi) + 1.0 * np.sin(k * TAU * 5) * (1.05 - np.abs(2 * k - 1))), 0.0042, 1.2), CHOCOLATE, (260, 12), (80, 3)),
    (swirl((0.0, 0.0, 0.026), 0.042, 0.062), plain("#fffaf0", 0.45, 0.03, 40), (90, 160), (9, 24)),
    strawberry((0.048, -0.03, 0.045), 0.021, (100, 0, 60)), strawberry((-0.05, -0.028, 0.044), 0.019, (95, 0, -50)), strawberry((0.005, 0.055, 0.045), 0.02, (100, 0, 170)),
])


# ---------- from the fridge, the machine and the kettle ----------

apple = turned([(0, 0.082), (0.008, 0.082), (0.02, 0.092), (0.036, 0.09), (0.047, 0.07), (0.049, 0.05), (0.042, 0.022), (0.028, 0.004), (0.014, 0.002), (0.006, 0.008), (0, 0.008)], lambda a: 1 + 0.02 * np.cos(5 * a))
make("apple", keep=[
    (apple, lambda p, n, l, a: (mix(ramp((0.55 + 0.35 * np.sin(a + 1) + 0.25 * value(p * [1, 1, 0.12], 260, 2) - 0.4 * step(0.18, 0.03, l)).clip(0, 1), "#d8b24a", "#cf4a32", "#b01b22", "#8f1019"), "#f6dca0", step(0.75, 0.85, value(p, 480, 5)) * 0.5), 0.2), (90, 140), (10, 13)),
    (pipe([(0, 0, 0.078), (0.002, 0, 0.09), (0.006, 0, 0.102), (0.012, 0, 0.11)], [0.0022, 0.0018, 0.002, 0.003]), plain("#5a3a1e", 0.8), (20, 10), (4, 4)),
    leaf((0.008, 0, 0.098), 0.022, 0.012, 0.6),
])


def melon_paint(p, n, l, a):
    k = ((p[:, 1] + 0.075) / 0.112).clip(0, 1)  # from the tip to the rind
    flesh = ramp(k, "#dd2f36", "#e23b3f", "#e8464a", "#ea5553", "#ec665f", "#f3a79a", "#eef0cf", "#cfe0a0")
    skin_ = ramp((0.5 + 0.8 * value(p * [1, 0.1, 0.1], 90, 4)).clip(0, 1), "#1f5a2a", "#4f8f3d")
    seed = np.zeros(len(p))
    for i, (x, y) in enumerate(((-0.022, 0.0), (0.0, -0.022), (0.022, 0.002), (-0.036, 0.014), (0.037, 0.015), (0.0, 0.012), (-0.012, -0.035), (0.013, -0.04))):
        seed = np.maximum(seed, step(1.25, 0.8, np.hypot((p[:, 0] - x) / 0.0032, (p[:, 1] - y) / 0.0055)))
    return mix(mix(flesh, "#1b1216", seed * (np.abs(n[:, 2]) > 0.5)), skin_, step(0.93, 0.97, k) * step(0.4, 0.7, n[:, 1])), 0.3


make("melon", keep=[(turned(puck(0.0375, 0.026, 0.16), corners(3, 22, TAU / 4)), melon_paint, (160, 300), (7, 24))])
make("ice-pop", keep=[
    (turned([(0, 0.15), (0.012, 0.149), (0.024, 0.143), (0.029, 0.13), (0.03, 0.05), (0.028, 0.045), (0, 0.045)], lambda a: 1 + 0.05 * np.cos(6 * a), squash=0.52), lambda p, n, l, a: (ramp(((p[:, 2] - 0.045) / 0.105 + 0.03 * value(p, 60)).clip(0, 1), "#f6d24a", "#f7c43f", "#f0862f", "#ec6a35", "#d8304b", "#c41f45"), 0.2), (90, 90), (9, 14)),
    (turned(puck(0.008, 0.056, 0.2), squash=0.35), plain("#dcb684", 0.75, 0.15, 150), (30, 30), (4, 8)),
])

for _name, _color, _dark in (("can-cherry", "#c22a35", "#7d1220"), ("can-lemon", "#f2c62e", "#3f8a3a"), ("can-berry", "#4d58b8", "#262a6b")):
    def can_paint(p, n, l, a, color=_color, dark=_dark):
        side = (p[:, 2] > 0.012) & (p[:, 2] < 0.114) & (np.hypot(p[:, 0], p[:, 1]) > 0.034)
        wave = p[:, 2] - 0.06 - 0.014 * np.sin(a * 2)
        label = np.where((wave > 0)[:, None], light(color), light(dark))
        label = np.where((np.abs(wave) < 0.005)[:, None], light("#fff6e4"), label)
        dot = np.zeros(len(p), bool)
        for k in range(7):
            b, z, r = k * 2.4, 0.03 + 0.012 * (k * 37 % 7), 0.0045 + 0.0012 * (k % 3)
            dot |= np.hypot(np.sin((a - b) / 2) * 2 * 0.036, p[:, 2] - z) < r
        label = np.where((dot & (np.abs(wave) > 0.007))[:, None], light("#fff6e4"), label)
        return np.where(side[:, None], label, light("#b9bcc0")), 0.28
    make(_name, keep=[(turned([(0, 0.123), (0.026, 0.123), (0.0275, 0.1265), (0.029, 0.126), (0.036, 0.114), (0.037, 0.11), (0.037, 0.014), (0.03, 0.002), (0.026, 0.004), (0, 0.006)]), can_paint, (220, 260), (11, 14)), (turned(puck(0.009, 0.002, 0.3), squash=0.6, at=(0.006, 0, 0.123)), plain("#d5d7da", 0.3), (10, 20), (3, 8))])

_mug = lambda color: [
    (turned([(0.037, 0.079), (0.042, 0.088), (0.0445, 0.0895), (0.046, 0.088), (0.0455, 0.05), (0.043, 0.012), (0.037, 0.002), (0, 0)]), lambda p, n, l, a: (np.where((np.abs(p[:, 2] - 0.066) < 0.004)[:, None], light("#fff3dd"), light(color)), 0.22), (120, 120), (9, 18)),
    (pipe([(0.043, 0, 0.074), (0.06, 0, 0.077), (0.071, 0, 0.062), (0.069, 0, 0.04), (0.056, 0, 0.026), (0.042, 0, 0.022)], 0.0062), plain(color, 0.22, 0.04), (60, 20), (10, 6)),
]
make("mug-cocoa", keep=[*_mug("#c24a33"), (turned([(0, 0.0795), (0.04, 0.079)]), lambda p, n, l, a: (ramp((0.5 + 0.7 * rough_noise(p, 50, 2)).clip(0, 1), "#6d3f22", "#935d36"), 0.3), (40, 60), (3, 14)),
    *[(turned(puck(0.0095, 0.013, 0.3), at=(x, y, 0.0765)), plain("#fff4ec", 0.6, 0.03), (24, 30), (5, 8)) for x, y in ((0.012, 0.008), (-0.014, 0.012), (-0.004, -0.015), (0.021, -0.012))]])
make("mug-tea", keep=[*_mug("#3f7f7a"), (turned([(0, 0.0795), (0.04, 0.079)]), plain("#a4581a", 0.05, 0.1), (40, 60), (3, 14)),
    (turned(puck(0.02, 0.004, 0.3), at=(0.008, 0.006, 0.0785)), lambda p, n, l, a: (mix(ramp(np.hypot(p[:, 0] - 0.008, p[:, 1] - 0.006) / 0.02, "#fbf0a8", "#f3dd55", "#f3dd55", "#f7ecb0", "#efc726"), "#fdf6cf", step(0.93, 1, np.abs(np.cos(np.arctan2(p[:, 1] - 0.006, p[:, 0] - 0.008) * 4)))), 0.25), (30, 60), (4, 12)),
    leaf((-0.018, -0.01, 0.08), 0.017, 0.011, 2.2, "#4d8a35"), leaf((-0.012, -0.02, 0.081), 0.014, 0.009, 4.0, "#4d8a35")])
make("spoon", keep=[(pipe([(0, 0, 0), (0.0, 0, 0.07), (0.004, 0, 0.13)], [0.0045, 0.0042, 0.006], 0.6), plain("#c8cbd0", 0.2), (40, 14), (5, 5)), (ball((0.006, 0, 0.15), (0.017, 0.005, 0.025)), plain("#d3d6da", 0.16), (24, 30), (5, 8))])


# ---------- the burger, 1.1 m wide ----------

BUN = 0.54


def bun_paint(top):
    def paint(p, n, l, a):
        up = n[:, 2]
        z = p[:, 2]
        crust = step(-0.35, 0.25, up) if top else step(0.45, -0.1, np.abs(up))
        k = 0.42 + 0.3 * up.clip(0, 1) + 0.13 * rough_noise(p, 7, 3) + 0.05 * rough_noise(p, 40, 6)
        crumb = ramp((0.5 + 0.7 * rough_noise(p, 26, 8)).clip(0, 1), "#e9c68a", "#fbeac2", "#fff4d8")
        return mix(crumb, ramp(k.clip(0, 1), "#efc987", "#dc9b4b", "#bb6e24", "#8f4a16"), crust), 0.72 - 0.4 * crust
    return paint


crown = turned([(0, 0.36), (0.12, 0.352), (0.25, 0.318), (0.38, 0.25), (0.48, 0.16), (0.535, 0.08), (0.54, 0.045), (0.52, 0.012), (0.48, 0), (0, 0)], lambda a: 1 + 0.008 * np.sin(3 * a), lambda p, l, a: 0.006 * rough_noise(p, 5, 2) + 0.0015 * rough_noise(p, 30, 4))
make("bun-top", keep=[(crown, bun_paint(True), (220, 320), (13, 26)), *seeds(crown, 64, (0.024, 0.0145, 0.008), ["#fbeccb", "#f3dba6", "#fff3d8"], (0.0, 0.42), 3, 0.062)], side=768)
make("bun-bottom", keep=[(turned(puck(BUN, 0.15, 0.36), None, lambda p, l, a: 0.006 * rough_noise(p, 6, 5)), bun_paint(False), (200, 320), (9, 28))])
make("bun-middle", keep=[(turned(puck(BUN * 0.99, 0.12, 0.42), None, lambda p, l, a: 0.007 * rough_noise(p, 6, 9)), bun_paint(False), (200, 320), (9, 28))])

patty = turned(puck(0.555, 0.13, 0.45), lambda a: 1 + 0.018 * np.sin(5 * a) + 0.014 * np.sin(11 * a + 1) + 0.01 * np.sin(23 * a), lambda p, l, a: 0.02 * rough_noise(p, 13, 3) - 0.014 * cracks(p, 9, 7))


def patty_paint(p, n, l, a):
    k = 0.45 + 0.5 * rough_noise(p, 22, 5)
    char = step(0.25, 0.7, np.sin(p[:, 0] * 30)) * step(0.4, 0.8, n[:, 2])
    juicy = step(0.3, 0.7, rough_noise(p, 18, 15))
    return mix(mix(ramp(k.clip(0, 1), "#2c1409", "#54290f", "#7a401c", "#93552a"), "#1b0c07", char * 0.75), "#24100a", cracks(p, 9, 7) * 0.8), 0.6 - 0.38 * juicy


make("patty", keep=[(patty, patty_paint, (260, 460), (9, 38))])


def melted(p):
    p = p.copy()
    r = np.hypot(p[:, 0], p[:, 1])
    a = np.arctan2(p[:, 1], p[:, 0])
    over = np.maximum(r - 0.53, 0)
    fall = np.minimum(over * 1.5 + over ** 2 * 3, 0.36)
    back = np.minimum(over, 0.045) + 0.28 * np.maximum(over - 0.045, 0) * (1 + 0.25 * np.sin(9 * a))
    k = np.where(r > 0.53, (0.53 + back) / np.maximum(r, 1e-6), 1)
    p[:, 0] *= k
    p[:, 1] *= k
    p[:, 2] -= fall * (0.86 + 0.2 * np.sin(5 * a + 1))
    return p


make("cheese", keep=[(turned(puck(0.53, 0.026, 0.3), corners(4, 18, 0.35), lambda p, l, a: 0.004 * value(p, 5, 3), melted), lambda p, n, l, a: (ramp((0.5 + 0.35 * rough_noise(p, 6, 4) + 0.2 * n[:, 2]).clip(0, 1), "#e8930f", "#f7ae22", "#fdc244"), 0.2), (260, 420), (11, 44))], out=0.05)


def frilly(seed, wide):
    def warp(p):
        p = p.copy()
        r, a = np.hypot(p[:, 0], p[:, 1]) / wide, np.arctan2(p[:, 1], p[:, 0])
        k = r ** 5
        wave = 0.055 * np.sin(11 * a + seed) + 0.03 * np.sin(19 * a + seed * 2) + 0.012 * np.sin(37 * a)
        p[:, 2] += k * wave - 0.05 * r ** 6
        out = 1 + k * 0.05 * np.sin(8 * a + seed * 3) + 0.02 * k * np.sin(37 * a + 1)
        p[:, 0] *= out
        p[:, 1] *= out
        return p
    return warp


def lettuce_paint(p, n, l, a):
    r = np.hypot(p[:, 0], p[:, 1]) / 0.62
    rib = np.clip(1 - np.abs(np.sin(a * 7 + 0.6 * np.sin(r * 9))) * 5 * (0.4 + r), 0, 1)
    k = (r - 0.3) * 1.1 + 0.25 * rough_noise(p, 14, 3)
    return mix(ramp(k.clip(0, 1), "#dfe8a4", "#a9cc58", "#74a934", "#4c8a24"), "#e4edb8", rib * 0.65), 0.35


make("lettuce", keep=[(turned(puck(0.6, 0.026, 0.4, 0.03), None, lambda p, l, a: 0.006 * rough_noise(p, 16, 2), frilly(1, 0.6)), lettuce_paint, (200, 520), (9, 60))], out=0.05)


def slices(count, r, thick, size, paint, few, tilt=0.03, edge=0.3, bump=None):
    out = []
    for i in range(count):
        t = i / count * TAU + 0.4
        at = np.array([math.cos(t) * r, math.sin(t) * r, tilt * (i % 2)])
        out.append((turned(puck(size, thick, edge), None, bump, lambda p, t=t: p + np.stack([p[:, 0] * 0, p[:, 0] * 0, -0.06 * (p[:, 0] * math.cos(t) + p[:, 1] * math.sin(t))], 1), at=at), paint(at, size), (70, 160), few))
    return out


make("tomato", keep=slices(5, 0.33, 0.055, 0.25, tomato_paint, (6, 20)))


def pickle_paint(at, size):
    def paint(p, n, l, a):
        d = (p - at)[:, :2]
        r, t = np.hypot(d[:, 0], d[:, 1]) / size, np.arctan2(d[:, 1], d[:, 0])
        seed = step(0.5, 0.7, np.sin(t * 9)) * step(0.3, 0.45, r) * step(0.72, 0.55, r)
        return mix(ramp(r.clip(0, 1), "#c9cf74", "#b3bf58", "#a5b34a", "#6f8a2c", "#3f5f1b"), "#eceab4", seed * 0.8), 0.16
    return paint


make("pickles", keep=slices(8, 0.4, 0.034, 0.155, pickle_paint, (5, 14), 0.022, 0.25, lambda p, l, a: 0.008 * np.sin(p[:, 0] * 110)))


def onion_paint(p, n, l, a):
    r = np.hypot(p[:, 0], p[:, 1])
    return mix("#f4ecf2", "#8f3a78", step(0.5, 0.9, n[:, 2] * 0 + (np.cos(a) * 0.5 + 0.5))), 0.18


make("onion", keep=[(ringed((math.cos(i * 2.1) * 0.2 * (i > 0), math.sin(i * 2.1) * 0.2 * (i > 0), 0.03 + 0.012 * (i % 3)), 0.33 - 0.035 * (i % 3), 0.026), onion_paint, (120, 30), (18, 5)) for i in range(5)])


def splat(a):
    return 1 + 0.10 * np.sin(5 * a) + 0.07 * np.sin(9 * a + 1) + 0.05 * np.sin(14 * a + 2)


def runny(p):
    p = p.copy()
    r = np.hypot(p[:, 0], p[:, 1])
    over = np.maximum(r - 0.54, 0)
    k = np.where(r > 0.54, (0.54 + np.minimum(over, 0.035)) / np.maximum(r, 1e-6), 1)
    p[:, 0] *= k
    p[:, 1] *= k
    p[:, 2] -= np.maximum(over - 0.02, 0) * 1.9
    return p


make("ketchup", keep=[(turned(puck(0.54, 0.03, 0.42), splat, lambda p, l, a: 0.006 * value(p, 9, 3), runny), plain("#b81a12", 0.1, 0.12, 9), (160, 420), (9, 52))], out=0.05)
make("mayo", keep=[(turned(puck(0.54, 0.03, 0.42), lambda a: splat(a + 2), lambda p, l, a: 0.006 * value(p, 9, 7), runny), plain("#fbf0cf", 0.14, 0.05, 9), (160, 420), (9, 52))], out=0.05)


def egg_paint(p, n, l, a):
    r = np.hypot(p[:, 0], p[:, 1]) / 0.6
    crisp = step(0.86, 1.02, r + 0.09 * value(p, 14, 5))
    return mix(ramp((0.6 + 0.4 * value(p, 9, 2)).clip(0, 1), "#fbf3e2", "#ffffff"), "#a86a25", crisp * 0.75), 0.25 + 0.3 * crisp


make("egg", keep=[
    (turned(puck(0.57, 0.04, 0.45), lambda a: 1 + 0.06 * np.sin(3 * a) + 0.05 * np.sin(7 * a + 1), lambda p, l, a: 0.012 * rough_noise(p, 9, 6), runny), egg_paint, (180, 380), (8, 40)),
    (ball((0.27, -0.24, 0.035), (0.2, 0.2, 0.085)), plain("#fba51a", 0.07, 0.06, 8), (50, 80), (6, 18)),
])


def crumbed(p, n, l, a):
    k = 0.45 + 0.45 * rough_noise(p, 34, 5)
    return ramp(k.clip(0, 1), "#f0c676", "#d8973d", "#b56a20", "#86460f"), 0.7


_crisp = lambda skin, seed: (lambda l, a: skin(l, a) + facing_bump(skin, l, a, seed))


def facing_bump(skin, l, a, seed):
    p = skin(l, a)
    middle = np.mean([skin(l, a + k * TAU / 4) for k in range(4)], 0)
    way = p - middle
    return way * (0.32 * rough_noise(p, 24, seed))[:, None]


make("onion-rings", keep=[(_crisp(ringed((math.cos(i * TAU / 5) * 0.32, math.sin(i * TAU / 5) * 0.32, 0.06 + 0.035 * (i % 2)), 0.2, 0.052), i), crumbed, (200, 60), (18, 7)) for i in range(5)], side=640)

make("flag", keep=[
    (turned(puck(0.013, 0.62, 0.1)), plain("#d9b27c", 0.7, 0.15, 30), (40, 16), (3, 6)),
    (ball((0, 0, 0.63), (0.03, 0.03, 0.03)), plain("#e8b93a", 0.3), (20, 24), (6, 8)),
    (pipe([(0.012 + k * 0.0325, 0.022 * math.sin(k * 0.9), 0.51) for k in range(11)], np.linspace(0.0052, 0.0012, 11), 17), lambda p, n, l, a: (mix("#d23b2b", "#fff3dd", step(0.012, 0.009, np.abs(p[:, 2] - 0.51))), 0.6), (60, 40), (9, 4)),
])

if wanted("crumb"):  # what is inside of everything: holes and crumbs, for the bites. White: kitchen.ts gives it the colour
    _side = 256
    _y, _x = np.mgrid[0:_side, 0:_side].reshape(2, -1) / _side * 0.2
    _p = np.stack([_x, _y, _x * 0], 1)
    _hole = step(0.15, 0.6, rough_noise(_p, 55, 3)) * 0.7 + step(0.3, 0.7, value(_p, 190, 9)) * 0.4
    _high = 1 - _hole.reshape(_side, _side).clip(0, 1)
    _slope = [np.gradient(_high, axis=i) * 5 for i in (1, 0)]
    _long = np.sqrt(_slope[0] ** 2 + _slope[1] ** 2 + 1)
    begin("crumb")
    thing = mesh([(-0.1, 0, 0), (0.1, 0, 0), (0.1, 0, 0.2), (-0.1, 0, 0.2)], [(0, 1, 2, 3)], "food-crumb")
    thing.data.uv_layers.new().data.foreach_set("uv", [0, 0, 1, 0, 1, 1, 0, 1])
    paint = thing.data.materials[0]
    paint.use_nodes = True
    nodes, links = paint.node_tree.nodes, paint.node_tree.links
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    tone = 0.62 + 0.38 * _high
    for what, pixels in (("color", np.dstack([tone, tone, tone])), ("normal", np.dstack([0.5 - 0.5 * _slope[0] / _long, 0.5 - 0.5 * _slope[1] / _long, 0.5 + 0.5 / _long]))):
        node = nodes.new("ShaderNodeTexImage")
        node.image = picture(f"crumb-{what}", pixels, what != "color")
        if what == "color":
            node.image.colorspace_settings.name = "sRGB"
            links.new(node.outputs[0], shader.inputs["Base Color"])
        else:
            turn = nodes.new("ShaderNodeNormalMap")
            links.new(node.outputs[0], turn.inputs["Color"])
            links.new(turn.outputs[0], shader.inputs["Normal"])
    shader.inputs["Roughness"].default_value = 0.85


# ---------- what you make it with: painted, not baked ----------

if not ONLY or "tools" in ONLY:
    CREAM, DARK, CHROME, STEEL, BLACK = "gloss #ece6d6", "gloss #2f3036", "metal #d9dadb", "metal #a4a8aa", "rubber #1d1d1f"
    MINT, WHITE = "gloss #93ab9a", "gloss #f1f1ea"

    begin("stove")
    for x in (-0.2925, 0.2925):
        box((0.015, 0.6, 0.83), CREAM, (x, 0, 0.475), 0.004)
    box((0.57, 0.02, 0.83), "dull #55565a", (0, 0.29, 0.475), 0)
    box((0.56, 0.52, 0.06), BLACK, (0, 0.02, 0.03), 0)
    box((0.57, 0.03, 0.19), CREAM, (0, -0.293, 0.165), 0.008, 2)
    tube([(-0.16, -0.306, 0.215), (-0.15, -0.33, 0.215), (0.15, -0.33, 0.215), (0.16, -0.306, 0.215)], 0.007, CHROME, 6)
    # The inside
    for x in (-0.267, 0.267):
        box((0.036, 0.56, 0.44), DARK, (x, 0, 0.495), 0)
        for z in (0.335, 0.525):
            box((0.012, 0.48, 0.008), STEEL, (x * 0.925, 0.0, z), 0)
    for z in (0.275, 0.715):
        box((0.57, 0.56, 0.022), DARK, (0, 0, z), 0)
    box((0.5, 0.02, 0.44), DARK, (0, 0.265, 0.495), 0)
    rod(0.06, 0.012, STEEL, (0, 0.25, 0.5), "y", sides=16)
    for z in (0.343, 0.533):
        for y in (-0.23, 0.2):
            rod(0.004, 0.488, CHROME, (0, y, z), "x", sides=5)
        for i in range(9):
            rod(0.0026, 0.44, CHROME, (-0.2 + i * 0.05, -0.015, z + 0.004), "y", sides=4)
    # The knobs, the top and its burners
    box((0.6, 0.05, 0.135), CREAM, (0, -0.285, 0.81), 0.012, 2, turn=(-8, 0, 0))
    for i, x in enumerate((-0.23, -0.135, 0.135, 0.23)):
        rod(0.026, 0.008, CHROME, (x, -0.313, 0.81), "y", sides=16)
        rod(0.021, 0.026, "gloss #7d3b30", (x, -0.327, 0.81), "y", top=0.024, sides=14)
        box((0.004, 0.004, 0.016), CREAM, (x, -0.341, 0.818), 0, turn=(0, (-40, 20, 0, 70)[i], 0))
    rod(0.043, 0.012, CHROME, (0, -0.313, 0.81), "y", sides=20)
    rod(0.038, 0.004, "gloss #f7f2e2", (0, -0.321, 0.81), "y", sides=20)
    for a in range(12):
        t = a / 12 * math.tau
        box((0.0022, 0.002, 0.007), BLACK, (math.sin(t) * 0.032, -0.3235, 0.81 + math.cos(t) * 0.032), 0, turn=(0, math.degrees(t), 0))
    box((0.003, 0.002, 0.026), BLACK, (0.004, -0.3238, 0.82), 0, turn=(0, 20, 0))
    box((0.003, 0.002, 0.018), "gloss #a8332a", (-0.006, -0.3238, 0.806), 0, turn=(0, -125, 0))
    box((0.605, 0.6, 0.026), CREAM, (0, 0, 0.893), 0.01, 2)
    box((0.6, 0.03, 0.13), CREAM, (0, 0.285, 0.965), 0.012, 2)
    for x in (-0.145, 0.145):
        for y in (-0.135, 0.13):
            r = 0.05 if x * y > 0 else 0.038
            lathe([(0, 0.921), (r * 0.8, 0.921), (r, 0.914), (r * 1.1, 0.906), (r * 1.7, 0.905)], "dull #1f2022", (x, y, 0), 16)
        for y in (-0.255, 0.0, 0.25):
            rod(0.006, 0.25, "dull #1f2022", (x, y, 0.932), "x", sides=5)
        for d in (-0.118, 0, 0.118):
            rod(0.006, 0.505, "dull #1f2022", (x + d, -0.003, 0.933), "y", sides=5)

    begin("oven-door")
    for z, h in ((0.05, 0.1), (0.385, 0.09)):
        box((0.572, 0.034, h), CREAM, (0, 0, z), 0.007, 2)
    for x in (-0.241, 0.241):
        box((0.09, 0.034, 0.25), CREAM, (x, 0, 0.215), 0.006)
    for z in (0.097, 0.343):
        box((0.41, 0.04, 0.014), CHROME, (0, 0, z), 0.004)
    for x in (-0.199, 0.199):
        box((0.014, 0.04, 0.26), CHROME, (x, 0, 0.22), 0.004)
    tube([(-0.2, -0.015, 0.392), (-0.2, -0.05, 0.394), (-0.17, -0.057, 0.394), (0.17, -0.057, 0.394), (0.2, -0.05, 0.394), (0.2, -0.015, 0.392)], 0.0095, CHROME, 7)

    begin("tray")
    slab([(-0.21, 0), (0.21, 0), (0.222, 0.018), (0.216, 0.018), (0.206, 0.004), (-0.206, 0.004), (-0.216, 0.018), (-0.222, 0.018)], 0.4, "dull #4a4b50", (0, 0, 0))

    def shell(w, d, z0, z1, thick, material, y):
        """A box without a front whose upper corners are round."""
        r, out = 0.06, []
        for (x, z, a) in ((w / 2 - r, z0 + r, 0), (w / 2 - r, z1 - r, 0), (-w / 2 + r, z1 - r, 90), (-w / 2 + r, z0 + r, 180)):
            for k in range(5):
                t = math.radians(a + k * 22.5 - (90 if z < (z0 + z1) / 2 and x > 0 else 0))
                out.append((x + math.cos(t) * r, z + math.sin(t) * r))
        n = len(out)
        inner = [(x * (1 - 2 * thick / w), (z - (z0 + z1) / 2) * (1 - 2 * thick / (z1 - z0)) + (z0 + z1) / 2) for x, z in out]
        points = [(x, y + s * d / 2, z) for s in (-1, 1) for ring in (out, inner) for x, z in ring]
        faces = []
        for i in range(n):
            k = (i + 1) % n
            faces += [(i, k, k + n, i + n), (i, i + 2 * n, k + 2 * n, k), (i + n, k + n, k + 3 * n, i + 3 * n)]
        faces.append(tuple(range(2 * n, 3 * n))[::-1])
        return mesh(points, faces, material, smooth=50)

    begin("fridge")
    shell(0.7, 0.5, 0.12, 1.74, 0.026, MINT, 0.07)
    box((0.64, 0.012, 1.56), WHITE, (0, 0.29, 0.93), 0)
    for x in (-0.32, 0.32):
        box((0.012, 0.47, 1.55), WHITE, (x, 0.06, 0.93), 0)
    for z, h in ((0.155, 0.02), (1.275, 0.06), (1.708, 0.014)):
        box((0.64, 0.47, h), WHITE, (0, 0.06, z), 0)
    for z in (0.52, 0.78, 1.03):
        box((0.628, 0.42, 0.008), "glass #cfe0dc", (0, 0.085, z), 0)
        rod(0.006, 0.628, CHROME, (0, -0.125, z), "x", sides=5)
    box((0.61, 0.4, 0.2), "gloss #c3d6d1", (0, 0.07, 0.275), 0.02)
    box((0.2, 0.012, 0.02), WHITE, (0, -0.135, 0.33), 0.005)
    box((0.6, 0.5, 0.1), "dull #3a3f3d", (0, 0.06, 0.07), 0)
    for x in (-0.27, 0.27):
        for y in (-0.12, 0.25):
            rod(0.022, 0.03, BLACK, (x, y, 0.015), sides=6)
    # What is in it: milk, cheese, a bowl of tomatoes, jars, eggs and ice
    box((0.085, 0.085, 0.17), "gloss #f3f1ea", (-0.235, 0.12, 0.875), 0.003)
    box((0.087, 0.087, 0.05), "gloss #3f74a8", (-0.235, 0.12, 0.85), 0.002)
    slab([(-0.0435, 0), (0.0435, 0), (0, 0.045)], 0.085, "gloss #f3f1ea", (-0.235, 0.12, 0.96))
    slab([(0, 0), (0.15, 0), (0.15, 0.075), (0, 0.075)], 0.09, "gloss #eebf52", (0.1, 0.16, 1.034), bevel=0.004)
    lathe([(0, 0.004), (0.05, 0), (0.09, 0.05), (0.1, 0.075), (0.094, 0.075), (0, 0.03)], "gloss #4d7f86", (0.16, 0.09, 0.784), 16)
    for x, y, z in ((0.13, 0.07, 0.86), (0.19, 0.075, 0.862), (0.16, 0.13, 0.863), (0.16, 0.085, 0.905)):
        lathe([(0, 0.034), (0.02, 0.031), (0.036, 0.012), (0.036, -0.012), (0.02, -0.03), (0, -0.033)], "gloss #c63a26", (x, y, z), 10)
    for x, color in ((-0.03, "gloss #a8332a"), (0.045, "gloss #d9a336")):
        lathe([(0, 0.115), (0.034, 0.115), (0.034, 0.09), (0.038, 0.08), (0.038, 0.004), (0, 0)], color, (x - 0.02, 0.17, 0.784), 12)
        rod(0.036, 0.025, WHITE, (x - 0.02, 0.17, 0.897), sides=12)
    box((0.26, 0.12, 0.05), "card #a9a08d", (0.13, 0.06, 0.55), 0.006)
    for i in range(10):
        lathe([(0, 0.05), (0.013, 0.046), (0.022, 0.028), (0.02, 0.01), (0, 0)], "paper #e8c9a4" if i % 3 else "paper #f3e8d8", (0.03 + (i % 5) * 0.05, 0.035 + (i // 5) * 0.05, 0.562), 8)
    lathe([(0, 0.0), (0.1, 0.0), (0.11, 0.02), (0.11, 0.07), (0.1, 0.09), (0, 0.095)], "gloss #e9e2cf", (-0.18, 0.1, 0.526), 18)
    for x, z in ((-0.2, 1.305), (-0.2, 1.375), (0.0, 1.305)):
        box((0.18, 0.24, 0.065), "gloss #7fb1c9" if z > 1.35 else "gloss #d9e6ea", (x, 0.1, z + 0.034), 0.006)
    box((0.15, 0.2, 0.15), "card #c9553f", (0.2, 0.1, 1.382), 0.004)

    def handle(z, long):
        tube([(-0.27, -0.03, z - long / 2), (-0.27, -0.08, z - long / 2 + 0.03), (-0.27, -0.087, z), (-0.27, -0.08, z + long / 2 - 0.03), (-0.27, -0.03, z + long / 2)], 0.011, CHROME, 6)

    begin("freezer-door")
    box((0.69, 0.07, 0.44), MINT, (0, 0, 0.22), 0.034, 3)
    box((0.62, 0.02, 0.37), WHITE, (0, 0.04, 0.22), 0.006)
    handle(0.135, 0.2)
    box((0.17, 0.008, 0.026), CHROME, (0.17, -0.037, 0.335), 0.004)
    begin("fridge-door")
    box((0.69, 0.07, 1.115), MINT, (0, 0, 0.5575), 0.034, 3)
    box((0.62, 0.02, 1.04), WHITE, (0, 0.04, 0.5575), 0.006)
    handle(0.977, 0.24)
    for z in (0.16, 0.46, 0.76):
        box((0.56, 0.09, 0.012), WHITE, (0, 0.09, z), 0.003)
        box((0.56, 0.008, 0.06), "glass #cfe0dc", (0, 0.135, z + 0.03), 0.002)
    for x, color in ((-0.2, "gloss #8e3b33"), (-0.12, "gloss #d8b13c"), (0.18, "gloss #4c7a3d")):
        lathe([(0, 0.24), (0.013, 0.24), (0.014, 0.18), (0.032, 0.13), (0.034, 0.0), (0, 0)], color, (x, 0.09, 0.168), 10)
        rod(0.015, 0.02, WHITE, (x, 0.09, 0.415), sides=8)

    begin("bowl")
    lathe([(0, 0.02), (0.055, 0.022), (0.1, 0.05), (0.132, 0.1), (0.142, 0.133), (0.15, 0.138), (0.152, 0.13), (0.14, 0.08), (0.108, 0.03), (0.07, 0.008), (0.068, 0), (0, 0)], "gloss #e8dcc2", sides=28)
    lathe([(0.1475, 0.112), (0.15, 0.118), (0.1465, 0.098), (0.1425, 0.086)], "gloss #4d7f86", sides=28)
    begin("dough")
    lathe([(0, 0.052), (0.02, 0.05), (0.045, 0.058), (0.07, 0.048), (0.095, 0.05), (0.12, 0.03), (0.126, 0.01), (0, 0)], "gloss #ecd5a0", sides=20, smooth=80)
    begin("whisk")
    lathe([(0, 0.3), (0.011, 0.297), (0.013, 0.25), (0.009, 0.17), (0.006, 0.165), (0, 0.165)], "wood #b0703f", sides=10)
    for a in range(4):
        t = a / 4 * math.pi
        tube([(math.cos(t) * r, math.sin(t) * r, z) for r, z in ((0.004, 0.17), (0.022, 0.11), (0.032, 0.05), (0.022, 0.01), (0, 0), (-0.022, 0.01), (-0.032, 0.05), (-0.022, 0.11), (-0.004, 0.17))], 0.0016, CHROME, 4)

    begin("trolley")
    lathe([(0, 0.4), (0.58, 0.4), (0.6, 0.392), (0.6, 0.362), (0.58, 0.352), (0, 0.352)], "wood #8a5433", sides=36)
    lathe([(0.602, 0.39), (0.61, 0.386), (0.61, 0.366), (0.602, 0.362)], CHROME, sides=36)
    lathe([(0, 0.425), (0.44, 0.422), (0.5, 0.428), (0.565, 0.446), (0.57, 0.442), (0.5, 0.41), (0.4, 0.4), (0, 0.4)], "gloss #f4f0e4", sides=36)
    lathe([(0, 0.15), (0.42, 0.15), (0.42, 0.13), (0, 0.13)], "wood #8a5433", sides=28)
    for i in range(4):
        t = (i + 0.5) / 4 * math.tau
        x, y = math.cos(t) * 0.41, math.sin(t) * 0.41
        rod(0.016, 0.29, STEEL, (x, y, 0.215), sides=8)
        rod(0.036, 0.024, BLACK, (x, y, 0.036), "x", sides=12)
        box((0.034, 0.03, 0.03), STEEL, (x, y, 0.065), 0.004)

    begin("bell")
    lathe([(0, 0.03), (0.006, 0.029), (0.007, 0.022), (0.01, 0.02), (0.035, 0.014), (0.045, 0.0), (0, 0)], CHROME, (0, 0, 0.052), 16)
    lathe([(0, 0.02), (0.048, 0.018), (0.052, 0.0), (0, 0)], "gloss #2f3036", (0, 0, 0.03), 16)
    rod(0.05, 0.03, "wood #5b3a28", (0, 0, 0.015), sides=16)

    begin("bin")
    lathe([(0, 0.47), (0.08, 0.466), (0.13, 0.44), (0.142, 0.41)], "dull #3a4a48", sides=20)
    lathe([(0.14, 0.41), (0.146, 0.405), (0.146, 0.39), (0.138, 0.388), (0.128, 0.02), (0.132, 0.015), (0.13, 0), (0, 0)], "metal #b9bdbd", sides=20)
    box((0.07, 0.05, 0.012), BLACK, (0, -0.145, 0.02), 0.003)
