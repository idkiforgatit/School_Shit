"""python pack.py work_dir public_dir: all parts, bones and clips into models/person.glb, and their relief into two pictures."""
import json, struct, sys
from pathlib import Path

import numpy as np
from PIL import Image

import bones as B
import clips
import face
import hair
import parts as P
import skin as K
import weave
from cloth import AIRY, BLOUSED, CHUNKY, LONG, LOOSE, SHORT, WARM

SHEET, BIG = (2304, 2048), 2.0  # pixels of the sheet, high and wide; positions are stored from -1 to 1 and are twice that in metres
TILES = 32.0  # a coordinate of 1 in the file is this many tiles of hair

SLEEVE = {"tee": SHORT, "hoodie": LONG, "sweater": WARM}


def print_uv(name, p):
    """Where a print goes: over 0.6 m from the collar down. Stripes run on round the sleeves, so those only have a height, at the edge."""
    out = np.column_stack([0.5 + p[:, 0] / 0.6, (1.42 - p[:, 1]) / 0.6])
    if name in SLEEVE:
        u, v, w = B.arm_of(p)
        trunk = {"tee": LOOSE, "hoodie": BLOUSED, "sweater": CHUNKY}[name]
        on = P.many(lambda x, y, z: P.C.armhole(x, y, z, trunk, SLEEVE[name]), p) < 0.002
        out[on] = np.column_stack([np.zeros(on.sum()), (0.095 + u[on]) / 0.6])
    return np.clip(out, 0, 1)


def gather(work):
    """All meshes, with uv on the sheet or in tiles of hair."""
    out, pics = {}, []
    for name, a in P.ALL.items():
        d = np.load(work / f"{name}.baked.npz")
        for i in range(int(d["count"])):
            pics.append((name, i, d[f"pic{i}"], d[f"mask{i}"]))
        out[name] = {k: d[k] for k in ("points", "normals", "faces", "uv", "shapes", "paint", "bones", "weights")} | {"mirror": a["mirror"], "print": bool(a.get("print")), "tiled": False}
        out[name]["paint"] = a["paint"](d["points"], d["normals"]).round().astype(np.uint8)
    spots, full = K.pack([m for *_, m in pics], SHEET)
    sheet = np.full((*SHEET, 3), (128, 128, 255), np.uint8)
    for (name, i, pic, mask), (x, y) in zip(pics, spots):
        h, w = mask.shape
        sheet[y:y + h, x:x + w][mask] = pic[mask]
        mine = out[name]["shapes"] == i
        out[name]["uv"][mine] = (out[name]["uv"][mine] + [x, y]) / SHEET[::-1]
    assert (sheet[-8:, -8:] == (128, 128, 255)).all(), "person.ts needs a corner without relief"
    down = B.arm_of(out["arm"]["points"])[0]
    out["hand"], out["arm"] = cut(out["arm"], down > B.END - 0.060), cut(out["arm"], down > 0.11)  # the rest is always in a sleeve
    # Behind, the neck goes on under the collar but the back doesn't
    head = out["head"]
    p, n = head["points"], head["normals"]
    behind = np.clip((0.01 - p[:, 2]) / 0.03, 0, 1) * np.clip((1.415 - p[:, 1]) / 0.03, 0, 1)
    out["head"] = cut(head | {"points": p - n * (0.005 * behind)[:, None]}, (p[:, 1] > 1.352) | (p[:, 2] > 0.0))
    # The shirt under dungarees: tucked in, and a little tighter where the bib lies on it
    tee = out["tee"]
    p, n = tee["points"], tee["normals"]
    under = P.many(P.C.bib_edge, p) < 0.004
    out["teeUnder"] = cut(tee | {"points": np.where(under[:, None], p - n * 0.0065, p)}, p[:, 1] > 0.955)
    print(f"sheet {full * 100:.0f}% used")
    for name in hair.ALL:
        d = np.load(work / f"{name}.hair.npz")
        out[name] = {k: d[k] for k in d.files} | {"mirror": False, "print": False, "tiled": True}
    for name, (make, mirror) in face.ALL.items():
        out[name] = make() | {"mirror": mirror, "print": False, "tiled": True}
    for name, d in out.items():
        p, f = d["points"], d["faces"].copy()
        inside = (np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) * d["normals"][f].sum(1)).sum(1) < 0
        if inside.mean() > 0.5:  # marching left them inside out
            inside = np.ones(len(f), bool)
        elif not d["tiled"]:
            inside[:] = False
        f[inside] = f[inside][:, ::-1]
        d["faces"] = f
        if d["tiled"]:
            d["uv"] = (d["uv"] - np.floor(d["uv"].min(0))) / TILES
            assert d["uv"].max() < 1, name
    return out, sheet


def cut(d, keep):
    """The triangles of a part that have a point worth keeping."""
    f = d["faces"][keep[d["faces"]].any(1)]
    ids, f = np.unique(f, return_inverse=True)
    n = len(d["points"])
    return {k: v[ids] if isinstance(v, np.ndarray) and len(v) == n and k != "faces" else v for k, v in d.items()} | {"faces": f.reshape(-1, 3)}


class Glb:
    def __init__(self):
        self.data, self.views, self.accessors = bytearray(), [], []

    def view(self, raw, stride=None, target=None):
        while len(self.data) % 4:
            self.data.append(0)
        v = {"buffer": 0, "byteOffset": len(self.data), "byteLength": len(raw)}
        if stride:
            v["byteStride"] = stride
        if target:
            v["target"] = target
        self.data += raw
        self.views.append(v)
        return len(self.views) - 1

    def array(self, a, kind, code, normalized=False, target=34962, bounds=False):
        """A column of the file; rows are padded to four bytes, which phones want."""
        a = np.ascontiguousarray(a)
        size = a.dtype.itemsize * (a.shape[1] if a.ndim > 1 else 1)
        stride = None
        raw = a.tobytes()
        if target == 34962 and size % 4:
            stride = size + 4 - size % 4
            raw = np.pad(np.frombuffer(raw, np.uint8).reshape(len(a), size), ((0, 0), (0, stride - size))).tobytes()
        acc = {"bufferView": self.view(raw, stride, target), "componentType": code, "count": len(a), "type": kind}
        if normalized:
            acc["normalized"] = True
        if bounds:
            acc["min"], acc["max"] = np.atleast_2d(a.T).reshape(-1, len(a)).min(1).tolist(), np.atleast_2d(a.T).reshape(-1, len(a)).max(1).tolist()
        self.accessors.append(acc)
        return len(self.accessors) - 1


def order(f, n):
    """Points in the order in which triangles use them: small steps, and phones like it."""
    _, first = np.unique(f.ravel(), return_index=True)
    old = f.ravel()[np.sort(first)]
    new = np.full(n, -1)
    new[old] = np.arange(len(old))
    return old, new[f]


def write(meshes, path):
    g = Glb()
    nodes = [{"name": "person", "children": []}]
    for name, up, at in zip(B.NAMES, B.PARENTS, B.JOINTS):
        i = len(nodes)
        nodes.append({"name": name, "translation": (at - (B.JOINTS[up] if up >= 0 else 0)).round(5).tolist()})
        nodes[up + 1 if up >= 0 else 0].setdefault("children", []).append(i)
    out, table = [], {}
    for name, d in meshes.items():
        old, f = order(d["faces"], len(d["points"]))
        at = lambda k: d[k][old]
        assert np.abs(at("points")).max() < BIG, name
        prim = {
            "POSITION": g.array((at("points") / BIG * 32767).round().astype(np.int16), "VEC3", 5122, True, bounds=True),
            "NORMAL": g.array((at("normals") * 127).round().astype(np.int8), "VEC3", 5120, True),
            "TEXCOORD_0": g.array((np.clip(at("uv"), 0, 1) * 65535).round().astype(np.uint16), "VEC2", 5123, True),
            "_PAINT": g.array(at("paint"), "VEC4", 5121),
        }
        bones, weights = at("bones"), at("weights")
        row = {"mirror": True} if d["mirror"] else {}
        if (weights[:, 0] == 255).all() and (bones[:, 0] == bones[0, 0]).all():
            row["bone"] = int(bones[0, 0])  # it all hangs on one bone
        else:
            prim["JOINTS_0"], prim["WEIGHTS_0"] = g.array(bones, "VEC4", 5121), g.array(weights, "VEC4", 5121, True)
        if d["print"]:
            prim["_PRINT"] = g.array((print_uv(name, at("points")) * 65535).round().astype(np.uint16), "VEC2", 5123, True)
        if d["tiled"]:
            row["tiles"] = TILES
        table[name] = row
        out.append({"name": name, "primitives": [{"attributes": prim, "indices": g.array(f.ravel().astype(np.uint16), "SCALAR", 5123, target=34963)}]})
        nodes[0]["children"].append(len(nodes))
        nodes.append({"name": f"part_{name}", "mesh": len(out) - 1, "scale": [BIG] * 3})
    size = len(g.data)
    anims = []
    for name in clips.CLIPS:
        times, turns, hips = clips.bake(name)
        t = g.array(times.astype(np.float32), "SCALAR", 5126, target=None, bounds=True)
        once = g.array(np.zeros(1, np.float32), "SCALAR", 5126, target=None, bounds=True)
        a = {"name": name, "samplers": [], "channels": []}

        def channel(bone, what, inp, data):
            a["samplers"].append({"input": inp, "output": data, "interpolation": "LINEAR"})
            a["channels"].append({"sampler": len(a["samplers"]) - 1, "target": {"node": B.NAMES.index(bone) + 1, "path": what}})

        for bone, q in turns.items():
            channel(bone, "rotation", t if len(q) > 1 else once, g.array((q * 32767).round().astype(np.int16), "VEC4", 5122, True, target=None))
        if hips is not None:
            still = np.ptp(hips, 0).max() < 1e-4
            channel("hips", "translation", once if still else t, g.array((hips[:1] if still else hips).astype(np.float32), "VEC3", 5126, target=None))
        anims.append(a)
    for v in g.views:
        if v.get("target") is None:
            v.pop("target", None)
    print(f"meshes {size / 1024:.0f} KB, clips {(len(g.data) - size) / 1024:.0f} KB")
    doc = {
        "asset": {"version": "2.0", "generator": "art/person.py"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": [0], "extras": {"slots": P.SLOTS, "bones": B.NAMES, "parts": table}}],
        "nodes": nodes, "meshes": out, "animations": anims, "accessors": g.accessors, "bufferViews": g.views, "buffers": [{"byteLength": len(g.data)}],
    }
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    data = bytes(g.data) + b"\0" * (-len(g.data) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(data)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)
    print(f"{path.name}: {path.stat().st_size / 1024:.0f} KB, {sum(len(m['faces']) for m in meshes.values())} triangles in the file")


if __name__ == "__main__":
    work, public = Path(sys.argv[1]), Path(sys.argv[2])
    meshes, sheet = gather(work)
    for f in ("models", "textures"):
        (public / f).mkdir(parents=True, exist_ok=True)
    for name, picture, quality in (("shape", sheet, 48), ("weave", (weave.layers() * 255).round().astype(np.uint8), 70)):
        whole = Image.fromarray(picture)
        for end, image in (("", whole), ("-small", whole.resize((whole.width // 2, whole.height // 2), Image.BOX))):  # half the size for phones
            to = public / "textures" / f"person-{name}{end}.webp"
            image.save(to, quality=quality, method=6)
            print(f"{to.name}: {to.stat().st_size / 1024:.0f} KB")
    write(meshes, public / "models" / "person.glb")
