"""python bake.py work_dir [part,...]: settles each thinned part on its field, lays it flat and bakes its relief."""
import sys, time
from pathlib import Path

import numpy as np

import bones as B
import hair
import skin as K
from parts import ALL
from sculpt import settle
from thick import fast

PX = 450  # pixels of the sheet for a metre of cloth

if __name__ == "__main__":
    work = Path(sys.argv[1])
    for name in sys.argv[2].split(",") if len(sys.argv) > 2 else [*ALL, *hair.ALL]:
        if name in hair.ALL:  # has threads of its own (see weave.py)
            thin = np.load(work / f"{name}.thin.npz")
            np.savez(work / f"{name}.hair.npz", **hair.ALL[name]().finish(thin["points"], thin["faces"]))
            continue
        t, a = time.time(), ALL[name]
        thin = np.load(work / f"{name}.thin.npz")
        p, f = thin["points"], thin["faces"]
        seam = (p[:, 0] < 0.0007) & a["mirror"] & (a["low"][0] == 0)
        p[seam, 0] = 0
        form, fine = fast(a["form"]), fast(a["fine"])
        n = settle(form, p, 0.0, 0.0008)
        p[seam, 0] = 0
        flat = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        size = np.linalg.norm(flat, axis=1)
        good = (size > 1e-9) & (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
        f, flat = f[good], (flat / np.maximum(size, 1e-12)[:, None])[good]
        side = n[f].sum(1)
        side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        if a["charts"] is None:  # smooth enough without a picture
            w = a["weights"](p.copy())
            b = dict(zip(("bones", "weights"), B.four(w)))
            np.savez(work / f"{name}.baked.npz", points=p, normals=n, faces=f, uv=np.zeros((len(p), 2)), shapes=np.full(len(p), -1), paint=a["paint"](p, n).round().astype(np.uint8), count=0, **b)
            print(f"{name}: {len(f)} triangles, {len(p)} points, no relief, {time.time() - t:.1f} s", flush=True)
            continue
        lab = np.asarray(a["charts"](p[f].mean(1), side)).astype(int)
        chart = K.charts(p, f, lab)
        out = dict(points=[], normals=[], faces=[], uv=[], shapes=[])
        pics, masks, total, bad = [], [], 0, 0.0
        for c in range(chart.max() + 1):
            ids, g = np.unique(f[chart == c], return_inverse=True)
            g = g.reshape(-1, 3)
            q, m = p[ids], n[ids]
            up = -B.arm_of(q)[0] if name == "arm" or "leeve" in name else q[:, 1]
            inside = np.bincount(lab[chart == c]).argmax() in a["inner"]  # nobody looks at the lining
            uv = K.flatten(q, g, up) * PX * a["px"] * (0.4 if inside else 1)
            pic, mask = K.relief(fine, q, m, g, uv, a["far"])
            out["points"].append(q); out["normals"].append(m); out["faces"].append(g + total); out["uv"].append(uv + K.GAP); out["shapes"].append(np.full(len(q), c))
            total += len(q)
            pics.append(pic); masks.append(mask)
        d = {k: np.concatenate(v) for k, v in out.items()}
        w = a["weights"](d["points"].copy())
        d["bones"], d["weights"] = B.four(w)
        d["paint"] = a["paint"](d["points"], d["normals"]).round().astype(np.uint8)
        d["count"] = len(pics)
        for i, (pic, mask) in enumerate(zip(pics, masks)):
            d[f"pic{i}"], d[f"mask{i}"] = (np.clip(pic, 0, 1) * 255).round().astype(np.uint8), mask
        np.savez(work / f"{name}.baked.npz", **d)
        print(f"{name}: {len(f)} triangles, {total} points, {len(pics)} charts, {sum(m.sum() for m in masks) / 1e6:.3f} M pixels, {time.time() - t:.1f} s", flush=True)
