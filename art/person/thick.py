"""python thick.py work_dir [part,...]: marches every sculpted part into triangles for thin.py."""
import sys, time
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from numba import njit
import hair
from parts import ALL
from sculpt import surface

def fast(f):
    return f if hasattr(f, "py_func") else njit(fastmath=True)(f)

def no_crumbs(points, faces):
    """Which triangles belong to something big; fields leave crumbs behind."""
    n, lab = connected_components(coo_matrix((np.ones(len(faces) * 2), (np.r_[faces[:, 0], faces[:, 1]], np.r_[faces[:, 1], faces[:, 2]])), (len(points),) * 2), directed=False)
    size = np.bincount(lab)
    return size[lab[faces[:, 0]]] > max(30, 0.004 * size.max())


if __name__ == "__main__":
    out = Path(sys.argv[1]); out.mkdir(exist_ok=True)
    only = sys.argv[2].split(",") if len(sys.argv) > 2 else [*ALL, *hair.ALL]
    for name in only:
        if name in hair.ALL:
            t, h = time.time(), hair.ALL[name]()
            points, faces = surface(h.field(), *h.box(), 0.0030 if name == "afro" else 0.0022)
            if name != "afro":  # nobody sees it inside the head
                deep = np.array([hair.bare(*p) for p in points]) < -0.0015
                faces = faces[~deep[faces].all(1)]
            faces = faces[no_crumbs(points, faces)]
            np.savez(out / f"{name}.thick.npz", points=points, faces=faces, want=hair.WANT[name], care=np.zeros(len(points)), strength=1.0)
            print(name, len(points), len(faces), f"{time.time() - t:.1f} s", flush=True)
            continue
        t, a = time.time(), ALL[name]
        points, faces = surface(fast(a["form"]), a["low"], a["high"], a["voxel"])
        keep = no_crumbs(points, faces)
        care = 0.9 * a["care"](points) if a["care"] else np.zeros(len(points))
        np.savez(out / f"{name}.thick.npz", points=points, faces=faces[keep], want=a["want"], care=care, strength=a["strength"])
        print(name, len(points), keep.sum(), f"{time.time() - t:.1f} s", flush=True)
