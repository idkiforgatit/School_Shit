"""From a field to a game mesh: charts, a flat pattern of each, its relief as a picture, and all patterns on one sheet."""
import math

import numpy as np
from numba import njit, prange
from scipy.ndimage import binary_dilation, distance_transform_edt
from scipy.sparse import coo_matrix, hstack, vstack
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu

from sculpt import openness, settle, slope

GAP = 3  # pixels round a chart


def edges_of(faces):
    e = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    return np.sort(e, 1), np.tile(np.arange(len(faces)), 3)


def beside(faces):
    """Pairs of triangles that share an edge."""
    e, owner = edges_of(faces)
    order = np.lexsort((e[:, 1], e[:, 0]))
    e, owner = e[order], owner[order]
    same = np.nonzero((e[1:] == e[:-1]).all(1))[0]
    return owner[same], owner[same + 1]


def pieces(labels, faces):
    """Numbers the connected patches of equal labels."""
    a, b = beside(faces)
    keep = labels[a] == labels[b]
    graph = coo_matrix((np.ones(keep.sum()), (a[keep], b[keep])), (len(faces),) * 2)
    return connected_components(graph, directed=False)[1]


def charts(points, faces, labels, least=12):
    """Patches that can be laid flat: small ones join their neighbour, rings are cut in two."""
    a, b = beside(faces)
    for _ in range(3):  # straighter borders
        votes = coo_matrix((np.ones(2 * len(a)), (np.r_[a, b], np.r_[labels[b], labels[a]])), (len(faces), labels.max() + 1)).toarray()
        votes[np.arange(len(faces)), labels] += 1.1
        labels = votes.argmax(1)
    parts = pieces(labels, faces)
    for _ in range(20):
        size = np.bincount(parts)
        small = np.nonzero(size[parts] < least)[0]
        if not len(small):
            break
        moved = False
        for f, g in ((a, b), (b, a)):
            take = (size[parts[f]] < least) & (size[parts[g]] > size[parts[f]])
            if take.any():
                moved = True
                parts[f[take]] = parts[g[take]]
        parts = pieces(parts, faces)
        if not moved:
            break
    centers = points[faces].mean(1)
    for _ in range(12):
        again = False
        fresh = parts.max() + 1
        for c in range(parts.max() + 1):
            mine = np.nonzero(parts == c)[0]
            f = faces[mine]
            e, _ = edges_of(f)
            chi = len(np.unique(f)) - len(np.unique(e, axis=0)) + len(f)
            if chi == 1 or len(mine) < 4:
                continue
            p = centers[mine] - centers[mine].mean(0)
            _, _, axes = np.linalg.svd(p, full_matrices=False)
            side = p @ axes[1 if chi == 0 else 0] > 0
            if side.all() or not side.any():
                continue
            parts[mine[side]] = fresh
            fresh += 1
            again = True
        parts = pieces(parts, faces)
        if not again:
            break
    return parts


def flatten(points, faces, up):
    """Lays a patch flat with little stretching. `up` is a height for every point that should run down the pattern."""
    n, m = len(points), len(faces)
    p = points[faces]
    x1 = np.linalg.norm(p[:, 1] - p[:, 0], axis=1) + 1e-12
    ex = (p[:, 1] - p[:, 0]) / x1[:, None]
    nz = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    double = np.linalg.norm(nz, axis=1) + 1e-14
    ey = np.cross(nz / double[:, None], ex)
    x2, y2 = ((p[:, 2] - p[:, 0]) * ex).sum(1), ((p[:, 2] - p[:, 0]) * ey).sum(1) + 1e-12
    flat = np.stack([np.zeros((m, 2)), np.column_stack([x1, np.zeros(m)]), np.column_stack([x2, y2])], 1)
    # Least squares conformal: a complex number for each corner
    w = np.stack([flat[:, 2] - flat[:, 1], flat[:, 0] - flat[:, 2], flat[:, 1] - flat[:, 0]], 1) / np.sqrt(double)[:, None, None]
    i = np.repeat(np.arange(m), 3)
    re, im = coo_matrix((w[..., 0].ravel(), (i, faces.ravel())), (m, n)), coo_matrix((w[..., 1].ravel(), (i, faces.ravel())), (m, n))


    A = vstack([hstack([re, -im]), hstack([im, re])]).tocsc()
    far = np.linalg.norm(points - points[0], axis=1).argmax()
    near = np.linalg.norm(points - points[far], axis=1).argmax()
    pins = np.array([far, near, far + n, near + n])
    span = np.linalg.norm(points[far] - points[near])
    fixed = np.array([0.0, span, 0.0, 0.0])
    free = np.setdiff1d(np.arange(2 * n), pins)
    F = A[:, free]
    solved = splu((F.T @ F + 1e-12 * coo_matrix((np.ones(len(free)), (np.arange(len(free)),) * 2), (len(free),) * 2)).tocsc()).solve(-F.T @ (A[:, pins] @ fixed))
    uv = np.empty(2 * n)
    uv[free], uv[pins] = solved, fixed
    uv = np.column_stack([uv[:n], uv[n:]])
    # As stiff as possible
    q = uv[faces]
    if np.sum((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])) < 0:
        uv[:, 0] *= -1
    cot = np.empty((m, 3))
    for k in range(3):
        a, b = flat[:, (k + 1) % 3] - flat[:, k], flat[:, (k + 2) % 3] - flat[:, k]
        cot[:, k] = (a * b).sum(1) / (np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) + 1e-12)
    cot = np.clip(cot, 0.02, 50)
    I, J, W = [], [], []
    for k in range(3):
        a, b = faces[:, (k + 1) % 3], faces[:, (k + 2) % 3]
        I += [a, b, a, b]
        J += [a, b, b, a]
        W += [cot[:, k], cot[:, k], -cot[:, k], -cot[:, k]]
    L = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsc()
    L = splu((L + coo_matrix((np.full(n, 1e-9), (np.arange(n),) * 2), (n, n))).tocsc())
    for _ in range(25):
        q = uv[faces]
        S = np.zeros((m, 2, 2))
        for k in range(3):
            a, b = (k + 1) % 3, (k + 2) % 3
            S += cot[:, k, None, None] * (q[:, a] - q[:, b])[:, :, None] * (flat[:, a] - flat[:, b])[:, None, :]
        U, _, V = np.linalg.svd(S)
        sign = np.sign(np.linalg.det(U @ V))
        U[:, :, 1] *= sign[:, None]
        R = U @ V
        rhs = np.zeros((n, 2))
        for k in range(3):
            a, b = (k + 1) % 3, (k + 2) % 3
            e = cot[:, k, None] * np.einsum("nij,nj->ni", R, flat[:, a] - flat[:, b])
            np.add.at(rhs, faces[:, a], e)
            np.add.at(rhs, faces[:, b], -e)
        uv = L.solve(rhs)
    # Turned so that `up` goes against the second axis
    c = np.linalg.lstsq(np.column_stack([uv - uv.mean(0), np.ones(n)]), up - up.mean(), rcond=None)[0][:2]
    if np.hypot(*c) > 0.05:
        a = math.atan2(-1, 0) - math.atan2(c[1], c[0])
        uv = uv @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
    return uv - uv.min(0)


@njit(fastmath=True)
def _paint(tri, uv, points, normals, out, corner, weight):
    """Which triangle each pixel lies in, and where."""
    h, w = out.shape
    for f in range(len(tri)):
        a, b, c = uv[f, 0], uv[f, 1], uv[f, 2]
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9:
            continue
        for y in range(max(0, int(min(a[1], b[1], c[1]) - 1.5)), min(h, int(max(a[1], b[1], c[1]) + 2.5))):
            for x in range(max(0, int(min(a[0], b[0], c[0]) - 1.5)), min(w, int(max(a[0], b[0], c[0]) + 2.5))):
                px, py = x + 0.5, y + 0.5
                l1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area
                l2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area
                l0 = 1 - l1 - l2
                low = min(l0, l1, l2)
                if low > weight[y, x]:
                    weight[y, x] = low
                    out[y, x] = f
                    corner[y, x, 0], corner[y, x, 1] = l1, l2


@njit(parallel=True, fastmath=True)
def _relief(fine, tri, uv, points, normals, who, corner, far, reach, out):
    h, w = who.shape
    for q in prange(h * w):
        y, x = q // w, q % w
        f = who[y, x]
        if f < 0:
            continue
        l1, l2 = corner[y, x]
        l0 = 1 - l1 - l2
        i, j, k = tri[f]
        p = points[i] * l0 + points[j] * l1 + points[k] * l2
        n = normals[i] * l0 + normals[j] * l1 + normals[k] * l2
        n /= math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) + 1e-12
        # Along the normal to the real surface
        t = 0.0
        for _ in range(14):
            d = fine(p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t)
            t = min(reach, max(-reach, t - d * 0.8))
        X, Y, Z = p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t
        gx, gy, gz = slope(fine, X, Y, Z, 0.0005)
        e0, e1 = points[j] - points[i], points[k] - points[i]
        s0, s1 = uv[f, 1] - uv[f, 0], uv[f, 2] - uv[f, 0]
        # The same frame as the shader makes
        a = np.array([e1[1] * n[2] - e1[2] * n[1], e1[2] * n[0] - e1[0] * n[2], e1[0] * n[1] - e1[1] * n[0]])
        b = np.array([n[1] * e0[2] - n[2] * e0[1], n[2] * e0[0] - n[0] * e0[2], n[0] * e0[1] - n[1] * e0[0]])
        T, B = a * s0[0] + b * s1[0], a * s0[1] + b * s1[1]
        s = 1 / math.sqrt(max(T @ T, B @ B) + 1e-30)
        T, B = T * s, B * s
        tt, tb, bb = T @ T, T @ B, B @ B
        gt, gb = gx * T[0] + gy * T[1] + gz * T[2], gx * B[0] + gy * B[1] + gz * B[2]
        det = tt * bb - tb * tb + 1e-12
        u, v = (gt * bb - gb * tb) / det, (gb * tt - gt * tb) / det
        c = max(0.12, gx * n[0] + gy * n[1] + gz * n[2])
        k_ = 1 / math.sqrt(u * u + v * v + c * c)
        out[y, x, 0], out[y, x, 1] = u * k_ * 0.5 + 0.5, v * k_ * 0.5 + 0.5
        out[y, x, 2] = openness(fine, X, Y, Z, gx, gy, gz, far) if far > 0 else 1.0


def relief(fine, points, normals, faces, uv, far, reach=0.004):
    """The picture of one chart. `uv` are its corners in pixels, from the top left of the picture."""
    w, h = (int(math.ceil(v)) + 2 * GAP for v in uv.max(0))
    corners = (uv + GAP)[faces]
    who, corner, weight = np.full((h, w), -1, np.int64), np.zeros((h, w, 2)), np.full((h, w), -0.35)
    _paint(faces, corners, points, normals, who, corner, weight)
    out = np.zeros((h, w, 3))
    _relief(fine, faces, corners, points, normals, who, corner, far, reach, out)
    near = distance_transform_edt(who < 0, return_distances=False, return_indices=True)
    out = out[near[0], near[1]]
    return out, binary_dilation(who >= 0, iterations=GAP)


@njit
def _place(sheet, mask, limit):
    h, w = mask.shape
    H, W = sheet.shape
    for y in range(0, H - h + 1):
        for x in range(0, W - w + 1):
            ok = True
            for i in range(h):
                for j in range(w):
                    if mask[i, j] and sheet[y + i, x + j]:
                        ok = False
                        break
                if not ok:
                    break
            if ok:
                for i in range(h):
                    for j in range(w):
                        if mask[i, j]:
                            sheet[y + i, x + j] = True
                return y, x
    return -1, -1


def pack(masks, size, cell=4):
    """Where each chart goes on a sheet of `size` (high, wide) pixels: the big ones first, into the holes that are left."""
    sheet = np.zeros((size[0] // cell, size[1] // cell), np.bool_)
    out = [None] * len(masks)
    for i in sorted(range(len(masks)), key=lambda i: -masks[i].size):
        m = masks[i]
        h, w = -(-m.shape[0] // cell), -(-m.shape[1] // cell)
        low = np.zeros((h * cell, w * cell), bool)
        low[:m.shape[0], :m.shape[1]] = m
        low = low.reshape(h, cell, w, cell).any((1, 3))
        y, x = _place(sheet, low, 0)
        if y < 0:
            raise SystemExit(f"the sheet is full: {i} of {len(masks)}, {m.shape}, used {sheet.mean():.2f}")
        out[i] = (x * cell, y * cell)
    return out, sheet.mean()
