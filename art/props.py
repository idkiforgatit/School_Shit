# One set of props for a part of the world: python art/props.py <zone> [out=public]
# Reads art/props/<zone>.json and writes models/<zone>.glb (shapes only) and textures/<zone>-color.webp and -shape.webp,
# each once more as -small for phones. components/campus/props.ts puts them in the world.
#
# {
#   "atlas": 2048,                                 size of the textures, if not this
#   "kettle": "vintage_electric_kettle",           a scan as it is, or with settings:
#   "sofa": { "from": "sofa_02", "tris": 2500, "scale": 1.1, "turn": 90, ... }
# }
# from   a folder in the CC0 collections below, or a .glb, .gltf, .blend or .py in art/props. A .py builds objects with
#        bpy, in metres, z up, with its front to -y, and is run by Blender.
# parts  only the nodes whose name matches one of these patterns          skip   all but these
# tris   how many triangles to aim for                                    leaves how many of a plant's leaves stay, 0 to 1
# scale  a number or [x, y, z]                                            turn   degrees round y so that it faces +z, or [x, y, z]
# origin "foot" (middle of the foot), "back" (hangs on a wall) or "top" (hangs from the ceiling)
# tint   "#rrggbb": the mean colour it gets; or [["#from", "#to", reach], ...]: only what has about that colour
# near   times the pixels it gets, for what you see close up              glass  a colour for its glass, which is left out otherwise
# lift   makes dark places lighter (above 1) or darker (below 1)          rough  times its roughness
# shift  { "pattern": [x, y, z] }: moves the nodes that match, for kits   shade  how dark its corners are baked, .4
# key    cuts out what is as dark as this, for wire mesh without alpha    error  how far shapes may stray, .04 of the size
#
# A material that is named like a paint of the world ("wood #8a5433", see KINDS in surface.ts) takes no room in the
# textures: it is drawn with that surface. It gets its uv from its shape, unless the name ends in " uv" (metres).
import glob
import io
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOME = Path.home() / "Downloads"
SCANS = [HOME / "Secure/SourceArt/CC0/polyhaven", HOME / "snowline/raw/models"]
BLENDER = "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"
QUEUE = HOME / "snowline/tools/lock.mjs"

if "bpy" in sys.modules or sys.argv[0].lower().endswith("blender.exe") or "--build" in sys.argv:
    # Inside Blender: turns a .blend or a .py that builds something into a .glb
    import bpy

    source, out = sys.argv[-2:]
    if source.endswith(".blend"):
        bpy.ops.wm.open_mainfile(filepath=source)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sys.path.insert(0, os.path.dirname(source))
        exec(compile(open(source, encoding="utf8").read(), source, "exec"), {"__name__": "__main__", "__file__": source, "bpy": bpy})
    bpy.ops.export_scene.gltf(filepath=out, export_apply=True, export_animations=False, export_skins=False, export_morph=False, export_yup=True)
    sys.exit(0)

import cv2
import numpy as np
from numba import njit
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

to_linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
to_srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)
cross = lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]
hex_color = lambda h: np.array([int(h.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)])


# ---------- reading ----------

TYPES = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_gltf(path):
    """The parts of a model in the world's axes, each with a position, normal, uv, index, material and node name; and its materials."""
    raw = Path(path).read_bytes()
    chunk = b""
    if raw[:4] == b"glTF":
        long = int.from_bytes(raw[12:16], "little")
        j, chunk = json.loads(raw[20:20 + long]), raw[28 + long:]
    else:
        j = json.loads(raw)
    here = Path(path).parent
    files = [(here / b["uri"]).read_bytes() if "uri" in b else chunk for b in j.get("buffers", [])]

    def numbers(i):
        a = j["accessors"][i]
        view = j["bufferViews"][a["bufferView"]]
        kind, wide = np.dtype(TYPES[a["componentType"]]), WIDTH[a["type"]]
        at = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        step = view.get("byteStride") or kind.itemsize * wide
        rows = np.lib.stride_tricks.as_strided(np.frombuffer(files[view["buffer"]], np.uint8, offset=at), (a["count"], kind.itemsize * wide), (step, 1))
        values = np.ascontiguousarray(rows).view(kind).reshape(a["count"], wide)
        return values / np.iinfo(kind).max if a.get("normalized") else values

    def picture(slot):
        if not slot:
            return None
        image = j["images"][j["textures"][slot["index"]]["source"]]
        if "uri" in image:
            return Image.open(here / image["uri"])
        view = j["bufferViews"][image["bufferView"]]
        at = view.get("byteOffset", 0)
        return Image.open(io.BytesIO(files[view["buffer"]][at:at + view["byteLength"]]))

    materials = []
    for m in j.get("materials", []):
        pbr = m.get("pbrMetallicRoughness", {})
        materials.append({
            "name": m.get("name", ""), "cut": m.get("alphaMode", "OPAQUE") != "OPAQUE", "blend": m.get("alphaMode") == "BLEND" or "KHR_materials_transmission" in m.get("extensions", {}),
            "color": picture(pbr.get("baseColorTexture")), "arm": picture(pbr.get("metallicRoughnessTexture")), "normal": picture(m.get("normalTexture")),
            "factor": pbr.get("baseColorFactor", [1, 1, 1, 1]), "rough": pbr.get("roughnessFactor", 1), "metal": pbr.get("metallicFactor", 1),
        })
    parts = []

    def walk(i, parent):
        node = j["nodes"][i]
        if "matrix" in node:
            m = np.array(node["matrix"], float).reshape(4, 4).T
        else:
            x, y, z, w = node.get("rotation", [0, 0, 0, 1])
            m = np.eye(4)
            m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * node.get("scale", [1, 1, 1])
            m[:3, 3] = node.get("translation", [0, 0, 0])
        m = parent @ m
        for p in j["meshes"][node["mesh"]]["primitives"] if "mesh" in node else []:
            at = p["attributes"]
            position = numbers(at["POSITION"]) @ m[:3, :3].T + m[:3, 3]
            normal = numbers(at["NORMAL"]) @ np.linalg.inv(m[:3, :3])
            uv = numbers(at["TEXCOORD_0"]).astype(float) if "TEXCOORD_0" in at else np.zeros((len(position), 2))
            slot = j["materials"][p["material"]].get("pbrMetallicRoughness", {}).get("baseColorTexture") if "material" in p else None
            if move := (slot or {}).get("extensions", {}).get("KHR_texture_transform"):
                a = move.get("rotation", 0)
                uv = uv * move.get("scale", [1, 1]) @ np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]) + move.get("offset", [0, 0])
            index = numbers(p["indices"]).reshape(-1, 3).astype(np.int64)
            if np.linalg.det(m[:3, :3]) < 0:
                index = index[:, ::-1]
            parts.append({"name": node.get("name", ""), "position": position, "normal": normal, "uv": uv, "index": index, "material": p.get("material", -1)})
        for child in node.get("children", []):
            walk(child, m)

    for i in j["scenes"][j.get("scene", 0)]["nodes"]:
        walk(i, np.eye(4))
    return parts, materials


def find(source):
    """The glTF of a source, made by Blender first if it has to be."""
    for folder in SCANS:
        if (folder / source).is_dir():
            return glob.glob(str(folder / glob.escape(source) / "*.gltf"))[0]
    path = HERE / "props" / source
    if path.suffix in (".glb", ".gltf"):
        return path
    if not path.exists():
        sys.exit(f"{source}: no such folder in the CC0 collections, and no file art/props/{source}")
    out = Path(tempfile.gettempdir()) / f"recess-{path.stem}-{path.stat().st_mtime_ns}.glb"
    if not out.exists():
        done = subprocess.run(["node", str(QUEUE), "blender", "--", BLENDER, "-b", "--factory-startup", "--python-exit-code", "1", "-P", __file__, "--", "--build", str(path), str(out)], capture_output=True, text=True, errors="replace")
        if done.returncode or not out.exists():
            sys.exit(f"{source}: Blender says\n{done.stdout[-3000:]}\n{done.stderr[-3000:]}")
    return out


# ---------- shapes ----------

def islands(keys, index):
    """A number for every triangle: the same where triangles share a corner, `keys` being what makes two corners the same."""
    _, same = np.unique(keys, axis=0, return_inverse=True)
    t = same.reshape(-1)[index]
    n = t.max() + 1
    links = coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 0]], np.r_[t[:, 1], t[:, 2]])), (n, n))
    return np.unique(connected_components(links, directed=False)[1][t[:, 0]], return_inverse=True)[1]


def turned(degrees):
    x, y, z = np.radians(degrees if isinstance(degrees, list) else [0, degrees, 0])
    rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    rz = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    return ry @ rx @ rz


def gather(name, o):
    """One prop: all its parts in one mesh, standing at the origin, and what it is made of."""
    parts, materials = read_gltf(find(o["from"]))
    among = lambda patterns, text: any(re.search(p, text) for p in patterns)
    parts = [p for p in parts if (not o.get("parts") or among(o["parts"], p["name"])) and not among(o.get("skip", []), p["name"])]
    if not parts:
        sys.exit(f"{name}: nothing left of {o['from']}; its nodes are " + ", ".join(p["name"] for p in read_gltf(find(o["from"]))[0]))
    keep, random = o.get("leaves", 1), np.random.default_rng(4)
    whole = {k: [] for k in ("position", "normal", "uv", "index", "material")}
    count = 0
    for p in parts:
        for pattern, by in o.get("shift", {}).items():
            if re.search(pattern, p["name"]):
                p["position"] = p["position"] + by
        m = materials[p["material"]] if p["material"] >= 0 else {"name": "paint #cccccc", "blend": False, "cut": False}
        if m["blend"] and ("glass" in m["name"].lower() or not m["color"] or (np.asarray(m["color"].convert("RGBA"))[..., 3] > 200).mean() < 0.02):
            if not o.get("glass"):
                continue
            m["name"] = f"glass {o['glass']}"
        if m["cut"] and keep < 1 and " #" not in m["name"]:
            leaf = islands(np.round(p["position"] * 1e5), p["index"])
            stays = random.random(leaf.max() + 1) < keep
            grow = min(1.4, keep ** -0.5)
            corner = np.zeros(len(p["position"]), int)
            corner[p["index"].ravel()] = np.repeat(leaf, 3)
            n = np.maximum(np.bincount(corner), 1)
            middle = np.stack([np.bincount(corner, p["position"][:, i]) / n for i in range(3)], 1)[corner]
            p["position"] = middle + (p["position"] - middle) * grow
            p["index"] = p["index"][stays[leaf]]
        whole["index"].append(p["index"] + count)
        whole["material"].append(np.full(len(p["index"]), p["material"]))
        for k in ("position", "normal", "uv"):
            whole[k].append(p[k])
        count += len(p["position"])
    s = {k: np.concatenate(v) for k, v in whole.items()}
    r = turned(o.get("turn", 0))
    size = np.ones(3) * o.get("scale", 1)
    s["position"] = s["position"] @ r.T * size
    s["normal"] = s["normal"] @ r.T / size
    s["normal"] /= np.linalg.norm(s["normal"], axis=1, keepdims=True) + 1e-12
    return s | {"name": name, "materials": materials, "o": o}


SIMPLIFY = """
import fs from "node:fs";
const [module, file] = process.argv.slice(1);
const { MeshoptSimplifier: m } = await import(module);
await m.ready;
const jobs = JSON.parse(fs.readFileSync(file + ".json", "utf8")), raw = fs.readFileSync(file).buffer;
const out = [];
for (const { at, vertices, indices, target, error } of jobs) {
  const index = new Uint32Array(raw, at, indices);
  const position = new Float32Array(raw, at + indices * 4, vertices * 3);
  const more = new Float32Array(raw, at + indices * 4 + vertices * 12, vertices * 5); // normal and uv
  const less = (from, flags, error) => m.simplifyWithAttributes(from, position, 3, more, 5, [0.6, 0.6, 0.6, 0.8, 0.8], null, target, error, flags)[0];
  let next = less(index, [], error);
  if (next.length > target * 1.25) next = less(next, ["Permissive"], error); // seams everywhere: some of them must go
  if (next.length > target * 1.25) next = less(next, ["Permissive", "Prune"], error); // and small loose parts
  out.push(Uint32Array.of(next.length), next);
}
fs.writeFileSync(file + ".out", Buffer.concat(out.map((list) => new Uint8Array(list.buffer, list.byteOffset, list.byteLength))));
"""


def simplify(shapes):
    """Takes out triangles, seams and outlines last. Every material on its own, so that nothing swaps its texture."""
    jobs, raw, whose = [], b"", []
    for s in shapes:
        ratio = s["o"].get("tris", len(s["index"])) / len(s["index"])
        if ratio >= 1:
            continue
        for m in np.unique(s["material"]):
            mine = s["material"] == m
            index = s["index"][mine].astype("<u4")
            more = np.concatenate([s["normal"], s["uv"]], 1).astype("<f4")
            jobs.append({"at": len(raw), "vertices": len(more), "indices": index.size, "target": int(len(index) * ratio) * 3, "error": s["o"].get("error", 0.04)})
            raw += index.tobytes() + s["position"].astype("<f4").tobytes() + more.tobytes()
            whose.append((s, m))
    if not jobs:
        return
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / "shapes"
        file.write_bytes(raw)
        Path(f"{file}.json").write_text(json.dumps(jobs))
        module = next(p for p in [HERE.parent, HOME / "handesAI"] if (p / "node_modules/three").exists()) / "node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js"
        subprocess.run(["node", "--input-type=module", "-e", SIMPLIFY, module.as_uri(), str(file)], check=True)
        flat = np.fromfile(f"{file}.out", "<u4").astype(np.int64)
    new, at = {}, 0
    for s, m in whose:
        n = flat[at]
        index = flat[at + 1:at + 1 + n].reshape(-1, 3)
        new.setdefault(id(s), []).append((index, np.full(len(index), m)))
        at += n + 1
    for s in shapes:
        if id(s) in new:
            s["index"], s["material"] = (np.concatenate(v) for v in zip(*new[id(s)]))


def settle(s):
    """Puts the origin where the prop stands or hangs, and forgets corners that nobody uses."""
    used, index = np.unique(s["index"], return_inverse=True)
    s["index"] = index.reshape(-1, 3)
    for k in ("position", "normal", "uv"):
        s[k] = s[k][used]
    low, high = s["position"].min(0), s["position"].max(0)
    middle = (low + high) / 2
    origin = {"foot": (middle[0], low[1], middle[2]), "back": (middle[0], middle[1], low[2]), "top": (middle[0], high[1], middle[2])}
    s["position"] = s["position"] - origin[s["o"].get("origin", "foot")]
    s["size"] = high - low


@njit(cache=True)
def depth_map(p, index, size):
    """How near the nearest triangle is, seen along z."""
    out = np.full((size, size), 1e9, np.float32)
    for t in index:
        a, b, c = p[t[0]], p[t[1]], p[t[2]]
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9:
            continue
        x0, x1 = max(0, int(min(a[0], b[0], c[0]))), min(size - 1, int(max(a[0], b[0], c[0])) + 1)
        y0, y1 = max(0, int(min(a[1], b[1], c[1]))), min(size - 1, int(max(a[1], b[1], c[1])) + 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((c[0] - b[0]) * (y - b[1]) - (c[1] - b[1]) * (x - b[0])) / area
                v = ((a[0] - c[0]) * (y - c[1]) - (a[1] - c[1]) * (x - c[0])) / area
                w = 1 - u - v
                if u >= -0.001 and v >= -0.001 and w >= -0.001:
                    z = u * a[2] + v * b[2] + w * c[2]
                    if z < out[y, x]:
                        out[y, x] = z
    return out


def openness(s):
    """How much of the light from all round gets to each corner, from depth maps out of 64 directions."""
    size = 160
    radius = np.linalg.norm(s["size"]) / 2 + 1e-6
    centre = (s["position"].min(0) + s["position"].max(0)) / 2
    seen, most = np.zeros(len(s["position"])), np.zeros(len(s["position"]))
    for i in range(64):
        up = 1 - 2 * (i + 0.5) / 64
        a = i * 2.39996
        way = np.array([np.cos(a) * np.sqrt(1 - up * up), up, np.sin(a) * np.sqrt(1 - up * up)])  # to the light
        side = np.cross(way, [0, 0, 1] if abs(way[2]) < 0.9 else [1, 0, 0])
        side /= np.linalg.norm(side)
        look = np.stack([side, np.cross(way, side), -way])
        at = (s["position"] + s["normal"] * radius * 0.025 - centre) @ look.T
        p = (s["position"] - centre) @ look.T
        scale = size / 2.2 / radius
        for q in (at, p):
            q[:, :2] = q[:, :2] * scale + size / 2
        near = depth_map(p, s["index"], size)
        x, y = at[:, 0].astype(int).clip(0, size - 1), at[:, 1].astype(int).clip(0, size - 1)
        k = np.maximum(0, s["normal"] @ way) * (1 if up > -0.2 else 0.5)
        seen += k * (near[y, x] > at[:, 2] - radius * 0.02)
        most += k
    return seen / np.maximum(most, 1e-6)


# ---------- one texture for all ----------

def pictures(m, o):
    """Colour with alpha, normal, roughness and metalness of a material as numbers from 0 to 1, tinted."""
    wide = max([im.size[0] for im in (m["color"], m["normal"], m["arm"]) if im] or [8])
    get = lambda im, mode: np.asarray((im.convert(mode)).resize((wide, wide), Image.LANCZOS), np.float32) / 255
    factor = np.array(m["factor"], np.float32)
    color = get(m["color"], "RGBA").copy() if m["color"] else np.ones((wide, wide, 4), np.float32)
    if not m["cut"]:
        color[..., 3] = 1
    elif o.get("key"):
        color[..., 3] = np.clip((color[..., :3].max(2) - o["key"]) * 20, 0, 1)
    light = to_linear(color[..., :3]) * factor[:3]
    tint = o.get("tint")
    if isinstance(tint, str):
        solid = light[color[..., 3] > 0.5]
        light = light / np.maximum(solid.mean(0), 1e-4) * to_linear(hex_color(tint))
    for old, new, *reach in tint if isinstance(tint, list) else []:
        a, b = to_linear(hex_color(old)), to_linear(hex_color(new))
        far = np.linalg.norm(to_srgb(light) - hex_color(old), axis=2)
        k = np.clip((1.25 - far / (reach[0] if reach else 0.3)) * 4, 0, 1)[..., None]
        bright = (light @ [0.3, 0.6, 0.1])[..., None] / (a @ [0.3, 0.6, 0.1])
        light = light * (1 - k) + np.clip(bright, 0, 3) * b * k
    if o.get("lift"):
        light = light ** (1 / o["lift"])
    arm = get(m["arm"], "RGB") if m["arm"] else np.ones((wide, wide, 3), np.float32)
    if arm[..., 0].mean() > 0.1:  # some files keep no shade here
        light = light * (0.75 + 0.25 * arm[..., :1])
    color[..., :3] = to_srgb(light.clip(0, 1))
    normal = get(m["normal"], "RGB") * 2 - 1 if m["normal"] else np.dstack([np.zeros((wide, wide, 2), np.float32), np.ones((wide, wide), np.float32)])
    return color, normal, (arm[..., 1] * m["rough"] * o.get("rough", 1)).clip(0, 1), arm[..., 2] * m["metal"]


@njit(cache=True)
def stamp(ids, uv, index, island, size, pairs):
    """Draws islands of uv into a small picture and counts where they lie on each other."""
    n = 0
    for i in range(len(index)):
        a, b, c = uv[index[i, 0]] * size, uv[index[i, 1]] * size, uv[index[i, 2]] * size
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-6:
            continue
        for y in range(int(np.floor(min(a[1], b[1], c[1]))), int(max(a[1], b[1], c[1])) + 1):
            for x in range(int(np.floor(min(a[0], b[0], c[0]))), int(max(a[0], b[0], c[0])) + 1):
                px, py = x + 0.5, y + 0.5
                u = ((c[0] - b[0]) * (py - b[1]) - (c[1] - b[1]) * (px - b[0])) / area
                v = ((a[0] - c[0]) * (py - c[1]) - (a[1] - c[1]) * (px - c[0])) / area
                if u <= 0 or v <= 0 or u + v >= 1:
                    continue
                old = ids[y % size, x % size]
                if old < 0:
                    ids[y % size, x % size] = island[i]
                elif old != island[i] and n < len(pairs):
                    pairs[n, 0], pairs[n, 1] = old, island[i]
                    n += 1
    return n


@njit(cache=True)
def place(free, rows, high):
    """The first spot where a shape fits. `rows` are its runs (y, x, length), `free` how far it is free to the right of each cell."""
    size = len(free)
    for y in range(size - high + 1):
        x = 0
        while x < size:
            skip = 0
            for r in range(len(rows)):
                at = x + rows[r, 1]
                if at + rows[r, 2] > size:
                    skip = size
                    break
                if free[y + rows[r, 0], at] < rows[r, 2]:
                    skip = max(1, free[y + rows[r, 0], at])
                    break
            if skip == 0:
                return y, x
            x += skip
    return -1, -1


@njit(cache=True)
def occupy(free, rows, y0, x0):
    for r in range(len(rows)):
        y, x, n = y0 + rows[r, 0], x0 + rows[r, 1], rows[r, 2]
        free[y, x:x + n] = 0
        k = x - 1
        while k >= 0 and free[y, k] > 0:
            free[y, k] = x - k
            k -= 1


def runs(mask):
    out = []
    for y, row in enumerate(mask):
        edges = np.flatnonzero(np.diff(np.r_[0, row, 0]))
        out += [(y, a, b - a) for a, b in zip(edges[::2], edges[1::2])]
    middle = len(mask) / 2
    return np.array(sorted(out, key=lambda r: abs(r[0] - middle)), np.int64).reshape(-1, 3)


def drawn(triangles, high, wide):
    mask = np.zeros((int(high), int(wide)), np.uint8)
    for t in np.round((triangles - 0.5) * 16).astype(np.int32):
        cv2.fillPoly(mask, [t], 1, shift=4)
    return mask


CELL = 4  # pixels of the big texture


def groups_of(s, uses):
    """The pieces that a prop needs of its pictures. Parts that share a piece of picture go on sharing it."""
    out = []
    for m in np.unique(s["material"]):
        if uses[m]:
            continue
        mine = np.flatnonzero(s["material"] == m)
        index = s["index"][mine]
        island = islands(np.round(s["uv"] * 16384), index)
        # Each island into the first tile of the picture
        corners, first_use = np.unique(index, return_index=True)
        whose = np.repeat(island, 3)[first_use]
        first = np.full((island.max() + 1, 2), 1e9)
        np.minimum.at(first, whose, s["uv"][corners])
        s["uv"][corners] -= np.floor(first[whose] + 1e-4)
        ids, pairs = np.full((512, 512), -1, np.int64), np.zeros((400000, 2), np.int64)
        n = stamp(ids, s["uv"], index, island, 512, pairs)
        count = island.max() + 1
        both, times = np.unique(np.sort(pairs[:n], 1), axis=0, return_counts=True)
        cells = np.maximum(np.bincount(ids[ids >= 0], minlength=count), 1)
        near = times > 0.1 * np.minimum(cells[both[:, 0]], cells[both[:, 1]]) if n else np.zeros(0, bool)
        links = coo_matrix((np.ones(near.sum()), (both[near, 0], both[near, 1])), (count, count))
        group = connected_components(links, directed=False)[1][island]
        a, b, c = (s["position"][index[:, k]] for k in range(3))
        world = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2
        a, b, c = (s["uv"][index[:, k]] for k in range(3))
        metres = np.sqrt(world / max(np.abs(cross(b - a, c - a)).sum() / 2, 1e-9))  # that one picture covers
        density = metres * s["o"].get("near", 1) / np.linalg.norm(s["size"]) ** 0.45
        if not any(s["materials"][m][k] for k in ("color", "normal", "arm")):
            density *= 0.1
        for g in range(group.max() + 1):
            out.append({"shape": s, "material": m, "triangles": mine[group == g], "density": density, "metres": metres})
    return out


def pack(pieces, size):
    """Finds every piece a place in the texture, as large as possible. Gives each a matrix from its own uv to pixels."""
    cells = size // CELL
    outlines = []
    for g in pieces:
        s = g["shape"]
        uv = s["uv"][s["index"][g["triangles"]]] * g["density"]
        g["low"] = uv.min((0, 1))
        outlines.append(uv - g["low"])
    area = sum(np.abs(cross(o[:, 1] - o[:, 0], o[:, 2] - o[:, 0])).sum() / 2 for o in outlines)
    scale = np.sqrt(cells * cells * 0.95 / area)
    while True:
        jobs = []
        for g, o in zip(pieces, outlines):
            if np.ptp(o[..., 0]) < np.ptp(o[..., 1]):  # lying down packs better in rows
                o = np.stack([o[..., 1], np.ptp(o[..., 0]) - o[..., 0]], -1)
                g["lies"] = True
            else:
                g["lies"] = False
            p = o * scale + 1
            wide, high = np.ceil(p.max((0, 1))).astype(int) + 1
            jobs.append((g, cv2.dilate(drawn(p, high, wide), np.ones((3, 3), np.uint8))))
        jobs.sort(key=lambda job: -job[1].size)
        free = np.repeat(np.arange(cells, 0, -1)[None], cells, 0).astype(np.int64)
        for g, mask in jobs:
            if max(mask.shape) > cells:
                break
            y, x = place(free, runs(mask), len(mask))
            if y < 0:
                break
            occupy(free, runs(mask), y, x)
            g["at"] = np.array([x + 1, y + 1]) * CELL
        else:
            break
        scale *= 0.97
    for g, o in zip(pieces, outlines):
        k = g["density"] * scale * CELL
        shift = -g["low"] * scale * CELL
        m = np.array([[k, 0, shift[0]], [0, k, shift[1]]])
        if g["lies"]:
            m = np.array([[0, k, shift[1]], [-k, 0, np.ptp(o[..., 0]) * scale * CELL - shift[0]]])
        m[:, 2] += g["at"]
        g["matrix"], g["pixels"] = m, k
    return pieces


def compose(pieces, size):
    """Draws all pieces into one colour and one shape texture, and writes the new uv of the shapes."""
    color, shape, filled = np.zeros((size, size, 4), np.float32), np.zeros((size, size, 3), np.float32), np.zeros((size, size), bool)
    ready = {}
    for g in pieces:
        s, m = g["shape"], g["matrix"]
        key = (s["name"], g["material"])
        if key not in ready:
            ready[key] = pictures(s["materials"][g["material"]], s["o"])
        im, normal, rough, metal = ready[key]
        index = s["index"][g["triangles"]]
        corners = np.unique(index)
        uv = s["uv"][corners]
        wide = im.shape[0]
        at = np.floor(uv * wide).astype(int) % wide
        s["metal"][corners] = cv2.blur(metal, (5, 5))[at[:, 1], at[:, 0]] if metal.max() > 0.01 else 0
        new = uv @ m[:, :2].T + m[:, 2]
        s["place"][corners] = new
        x0, y0 = np.maximum(np.floor(new.min(0)).astype(int) - CELL, 0)
        x1, y1 = np.minimum(np.ceil(new.max(0)).astype(int) + CELL, size)
        # From a picture that is about as sharp as the result, so that nothing flickers
        less = max(1, int(np.floor(wide / g["pixels"] + 0.35)))
        small = [cv2.resize(a, (wide // less, wide // less), interpolation=cv2.INTER_AREA) if less > 1 else a for a in (im, normal, rough)]
        k = wide // less
        to_pixels = np.c_[m[:, :2] / k, m[:, 2:] - [[x0], [y0]] + m[:, :2] @ [[0.5 / k], [0.5 / k]] - 0.5]
        back = cv2.invertAffineTransform(to_pixels)
        at = (back[:, :2] @ np.indices((int(y1 - y0), int(x1 - x0)))[::-1].reshape(2, -1) + back[:, 2:]) % len(small[0]) + 2
        at = [v.reshape(int(y1 - y0), -1).astype(np.float32) for v in at]
        warp = lambda a: cv2.remap(cv2.copyMakeBorder(a, 2, 2, 2, 2, cv2.BORDER_WRAP), *at, cv2.INTER_CUBIC)  # its own wrapping smears after one repeat
        c, n, r = (warp(a) for a in small)
        mask = cv2.dilate(drawn(s["place"][index] - [x0, y0], y1 - y0, x1 - x0), np.ones((2 * CELL - 1, 2 * CELL - 1), np.uint8)) > 0
        turn = m[:, :2] / g["pixels"]
        n = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
        slope = np.dstack([n[..., 0], -n[..., 1]]) @ turn.T
        spot = np.s_[y0:y1, x0:x1]
        new_here = mask & ~filled[spot]
        color[spot][new_here] = c[new_here]
        shape[spot][new_here] = np.dstack([slope * 0.5 + 0.5, r])[new_here]
        filled[spot] |= mask
    if not filled.all():  # what is between the pieces takes the colour of the nearest
        _, (y, x) = distance_transform_edt(~filled, return_indices=True)
        color, shape = color[y, x], shape[y, x]
    return color.clip(0, 1), shape.clip(0, 1), filled.mean()


def bleed(color):
    """Under what is cut out goes the colour of what is next to it, or leaves would get dark edges."""
    solid = color[..., 3] > 0.6
    if solid.all():
        return color
    _, (y, x) = distance_transform_edt(~solid, return_indices=True)
    color = color.copy()
    color[..., :3][~solid] = color[y, x][..., :3][~solid]
    return color


# ---------- paints of the world ----------

def painted(name):
    found = re.match(r"(\w+) (#[0-9a-fA-F]{6})( uv)?", name)
    return found and found.groups()


def lay(s, index, own):
    """uv in metres for paint, as `dressed` in surface.ts does it: from the side each triangle faces, v along the grain."""
    uv = s["uv"].copy()
    if own:
        return uv
    piece = islands(np.round(s["position"] * 1e5), index)
    a, b, c = (s["position"][index[:, k]] for k in range(3))
    axis = np.abs(np.cross(b - a, c - a)).argmax(1)
    for p in range(piece.max() + 1):
        mine = piece == p
        spots = s["position"][index[mine].ravel()]
        long = np.ptp(spots, 0)
        for x in range(3):
            across, along = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[x]
            if long[across] > long[along]:
                across, along = along, across
            corners = index[mine & (axis == x)].ravel()
            uv[corners] = s["position"][corners][:, [across, along]] + [p * 0.618 % 1, p * 0.381 % 1]
    return uv


def split_faces(s, which):
    """Gives triangles that face different ways corners of their own, for `lay`."""
    index = s["index"][which]
    a, b, c = (s["position"][index[:, k]] for k in range(3))
    axis = np.abs(np.cross(b - a, c - a)).argmax(1)
    keys, back = np.unique(np.c_[index.ravel(), np.repeat(axis, 3)], axis=0, return_inverse=True)
    start = len(s["position"])
    for k in ("position", "normal", "uv"):
        s[k] = np.concatenate([s[k], s[k][keys[:, 0]]])
    s["index"][which] = back.reshape(-1, 3) + start


# ---------- writing ----------

def write_glb(path, shapes, cut):
    raw = bytearray()
    j = {"asset": {"version": "2.0", "generator": "art/props.py"}, "scene": 0, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
         "scenes": [{"nodes": list(range(len(shapes))), "extras": {"cut": bool(cut)}}], "nodes": [], "meshes": [], "materials": [{"name": "atlas"}, {"name": "paint"}], "bufferViews": [], "accessors": []}

    def view(data, stride=None, target=34962):
        raw.extend(b"\0" * (-len(raw) % 4))
        j["bufferViews"].append({"buffer": 0, "byteOffset": len(raw), "byteLength": len(data), "target": target} | ({"byteStride": stride} if stride else {}))
        raw.extend(data)
        return len(j["bufferViews"]) - 1

    def accessor(at, offset, kind, count, wide, normalized=True, **more):
        j["accessors"].append({"bufferView": at, "byteOffset": offset, "componentType": kind, "count": count, "type": wide} | ({"normalized": True} if normalized else {}) | more)
        return len(j["accessors"]) - 1

    for s in shapes:
        low, high = s["position"].min(0), s["position"].max(0)
        middle, half = (low + high) / 2, float((high - low).max() / 2)
        kinds, primitives = [], []
        reach = max(1.0, float(np.abs(s["place"]).max())) if len(s["place"]) else 1.0
        for paint in (0, 1):
            which = np.array([bool(s["paints"][m]) == bool(paint) for m in s["material"]], bool)
            if not which.any():
                continue
            corners, index = np.unique(s["index"][which], return_inverse=True)
            v = np.zeros(len(corners), [("p", "<i2", 3), ("a", "u1"), ("b", "u1"), ("n", "i1", 3), ("c", "u1"), ("uv", "<i2" if paint else "<u2", 2)] + ([("rgb", "u1", 4)] if paint else []))
            v["p"] = np.round((s["position"][corners] - middle) / half * 32767)
            v["n"] = np.round(s["normal"][corners] * 127)
            v["a"] = np.round(s["open"][corners] * 255)
            if paint:
                v["uv"] = np.round(s["place"][corners] / reach * 32767)
                whose = np.zeros(len(s["position"]), int)
                whose[s["index"].ravel()] = np.repeat(s["material"], 3)
                for m in np.unique(whose[corners]):
                    kind, color, _ = s["paints"][m]
                    if kind not in kinds:
                        kinds.append(kind)
                    v["b"][whose[corners] == m] = kinds.index(kind)
                    v["rgb"][whose[corners] == m, :3] = np.round(hex_color(color) * 255)
            else:
                v["uv"] = np.round(s["place"][corners] * 65535)
                v["b"] = np.round(s["metal"][corners] * 255)
            n = len(corners)
            at = view(v.tobytes(), v.itemsize)
            spots = v["p"] / 32767
            attributes = {
                "POSITION": accessor(at, 0, 5122, n, "VEC3", min=spots.min(0).tolist(), max=spots.max(0).tolist()), "NORMAL": accessor(at, 8, 5120, n, "VEC3"),
                "TEXCOORD_0": accessor(at, 12, 5122 if paint else 5123, n, "VEC2"), "_OPEN": accessor(at, 6, 5121, n, "SCALAR"), "_KIND" if paint else "_METAL": accessor(at, 7, 5121, n, "SCALAR", normalized=not paint),
            }
            if paint:
                attributes["COLOR_0"] = accessor(at, 16, 5121, n, "VEC3")
            wide = 5123 if n < 65536 else 5125
            ids = accessor(view(index.astype("<u2" if n < 65536 else "<u4").tobytes(), target=34963), 0, wide, index.size, "SCALAR", normalized=False)
            primitives.append({"attributes": attributes, "indices": ids, "material": paint})
        j["meshes"].append({"primitives": primitives})
        j["nodes"].append({"name": s["name"], "mesh": len(j["meshes"]) - 1, "translation": middle.tolist(), "scale": [half] * 3, "extras": {"kinds": kinds, "reach": reach}})
    raw.extend(b"\0" * (-len(raw) % 4))
    j["buffers"] = [{"byteLength": len(raw)}]
    text = json.dumps(j, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"glTF" + (2).to_bytes(4, "little") + (28 + len(text) + len(raw)).to_bytes(4, "little") + len(text).to_bytes(4, "little") + b"JSON" + text + len(raw).to_bytes(4, "little") + b"BIN\0" + raw)


def main(zone, out):
    todo = json.loads((HERE / f"props/{zone}.json").read_text(encoding="utf8"))
    size = todo.pop("atlas", 2048)
    known = set(re.findall(r"^  (\w+): \{ layer:", (HERE.parent / "components/campus/surface.ts").read_text(encoding="utf8"), re.M))
    shapes = [gather(name, {"from": o} if isinstance(o, str) else o) for name, o in todo.items()]
    simplify(shapes)
    pieces, cut = [], False  # whether something has holes
    for s in shapes:
        settle(s)
        s["paints"] = {m: painted(s["materials"][m]["name"]) if m >= 0 else ("paint", "#cccccc", None) for m in range(-1, len(s["materials"]))}
        for kind, _, _ in filter(None, (s["paints"][m] for m in np.unique(s["material"]))):
            if kind not in known:
                sys.exit(f"{s['name']}: there is no surface called {kind}; there are {', '.join(sorted(known))}")
        paint = np.array([bool(s["paints"][m]) for m in s["material"]], bool)
        if paint.any():
            split_faces(s, paint)
            settle(s)
        s["open"] = 1 - s["o"].get("shade", 0.4) * (1 - openness(s))
        s["place"], s["metal"] = np.zeros((len(s["position"]), 2)), np.zeros(len(s["position"]))
        for m in np.unique(s["material"]):
            if s["paints"][m]:
                index = s["index"][s["material"] == m]
                corners = np.unique(index)
                s["place"][corners] = lay(s, index, s["paints"][m][2])[corners]
        pieces += groups_of(s, s["paints"])
        for m in np.unique(s["material"]):  # leaves have two sides, but only one is drawn
            if not s["paints"][m] and s["materials"][m]["cut"]:
                s["flip"] = np.r_[s.get("flip", np.zeros(0, int)), np.flatnonzero(s["material"] == m)]
    out = Path(out)
    if pieces:
        color, shape, full = compose(pack(pieces, size), size)
        cut = color[..., 3].min() < 0.4
        color = bleed(color)
        for s in shapes:
            s["place"] = np.where(s_atlas(s)[:, None], s["place"] / size, s["place"])
        (out / "textures").mkdir(parents=True, exist_ok=True)
        for name, a, quality in (("color", color if cut else color[..., :3], 82), ("shape", shape, 80)):
            for end, wide in (("", size), ("-small", size // 2)):
                b = cv2.resize(a, (wide, wide), interpolation=cv2.INTER_AREA) if wide < size else a
                path = out / f"textures/{zone}-{name}{end}.webp"
                Image.fromarray((b * 255 + 0.5).astype(np.uint8)).save(path, quality=quality - (10 if end else 0), method=6, exact=True, alpha_quality=70)
                print(f"{path.name}: {path.stat().st_size // 1024} kB")
        print(f"textures {full * 100:.0f}% full")
    for s in shapes:
        if "flip" in s:
            back = s["index"][s["flip"]][:, ::-1]
            corners, index = np.unique(back, return_inverse=True)
            for k in ("position", "normal", "place", "metal", "open"):
                s[k] = np.concatenate([s[k], -s[k][corners] if k == "normal" else s[k][corners]])
            s["index"] = np.concatenate([s["index"], index.reshape(-1, 3) + s["index"].max() + 1])
            s["material"] = np.r_[s["material"], s["material"][s["flip"]]]
    write_glb(out / f"models/{zone}.glb", shapes, cut)
    print(f"{zone}.glb: {(out / f'models/{zone}.glb').stat().st_size // 1024} kB, {sum(len(s['index']) for s in shapes)} triangles")
    for s in shapes:
        dense = [g["pixels"] / g["metres"] for g in pieces if g["shape"] is s]
        print(f"  {s['name']}: {' x '.join(f'{v:.2f}' for v in s['size'])} m, {len(s['index'])} triangles" + (f", {np.mean(dense):.0f} pixels in a metre" if dense else ""))


def s_atlas(s):
    """Which corners belong to the textures, and not to paint."""
    out = np.zeros(len(s["position"]), bool)
    out[s["index"][np.array([not s["paints"][m] for m in s["material"]], bool)].ravel()] = True
    return out


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "public")
