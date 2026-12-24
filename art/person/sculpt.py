"""Clay for the people: distance fields written as plain functions of a point, their surface, and a quick picture of them.

Metres, in the axes of the app: x to the person's left, y up, z forward.
"""
import math

import numpy as np
from numba import njit, prange
from skimage.measure import marching_cubes

fast = njit(fastmath=True, cache=True)


@fast
def smin(a, b, k):
    """The smaller of two distances, with a soft seam about `k` wide."""
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


@fast
def smax(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return max(a, b) + h * h * k * 0.25


@fast
def step(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


@fast
def bell(x, w):
    return math.exp(-(x / w) ** 2)


@fast
def egg(x, y, z, cx, cy, cz, rx, ry, rz):
    x, y, z = x - cx, y - cy, z - cz
    k = math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2) + 1e-9
    return k * (k - 1) / (math.sqrt((x / rx ** 2) ** 2 + (y / ry ** 2) ** 2 + (z / rz ** 2) ** 2) + 1e-9)


@fast
def ball(x, y, z, cx, cy, cz, r):
    return math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r


@fast
def cone(x, y, z, ax, ay, az, bx, by, bz, ra, rb):
    """A rod with round ends that gets thicker or thinner."""
    ux, uy, uz = bx - ax, by - ay, bz - az
    px, py, pz = x - ax, y - ay, z - az
    t = min(1.0, max(0.0, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz + 1e-12)))
    return math.sqrt((px - t * ux) ** 2 + (py - t * uy) ** 2 + (pz - t * uz) ** 2) - (ra + (rb - ra) * t)


@fast
def chain(x, y, z, line):
    """Distance to a line of cones, rows of (x, y, z, radius)."""
    d = 9.0
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        d = min(d, cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]))
    return d


@fast
def slab(x, y, z, cx, cy, cz, hx, hy, hz, r):
    """A box with round edges, `h` half its size."""
    x, y, z = abs(x - cx) - hx + r, abs(y - cy) - hy + r, abs(z - cz) - hz + r
    return math.sqrt(max(x, 0) ** 2 + max(y, 0) ** 2 + max(z, 0) ** 2) + min(max(x, max(y, z)), 0.0) - r


@fast
def ring(x, y, z, rx, rz, r):
    """A flat oval hoop round the y axis, `r` thick."""
    k = math.sqrt((x / rx) ** 2 + (z / rz) ** 2) + 1e-9
    d = k * (k - 1) / (math.sqrt((x / rx ** 2) ** 2 + (z / rz ** 2) ** 2) + 1e-9)
    return math.sqrt(d * d + y * y) - r


@fast
def curve(t, x, c):
    """Column `c` of a table at `x` (its first column, going up), as a smooth line through its rows."""
    n = len(t)
    if x <= t[0, 0]:
        return t[0, c]
    if x >= t[n - 1, 0]:
        return t[n - 1, c]
    i = 0
    while x > t[i + 1, 0]:
        i += 1
    h = t[i + 1, 0] - t[i, 0]
    k = (x - t[i, 0]) / h
    m0 = (t[i + 1, c] - t[max(i - 1, 0), c]) / (t[i + 1, 0] - t[max(i - 1, 0), 0]) * h
    j = min(i + 2, n - 1)
    m1 = (t[j, c] - t[i, c]) / (t[j, 0] - t[i, 0]) * h
    return (2 * k ** 3 - 3 * k * k + 1) * t[i, c] + (k ** 3 - 2 * k * k + k) * m0 + (3 * k * k - 2 * k ** 3) * t[i + 1, c] + (k ** 3 - k * k) * m1


@fast
def oval(x, z, a, front, back, n):
    """Distance to a squarish oval: `a` half its width, `front` and `back` how deep it is; n 2 is round, 3 nearly a box."""
    b = front if z > 0 else back
    p, q = abs(x) / a + 1e-9, abs(z) / b + 1e-9
    k = (p ** n + q ** n) ** (1 / n)
    g = k ** (1 - n) * math.sqrt((p ** (n - 1) / a) ** 2 + (q ** (n - 1) / b) ** 2)
    return (k - 1) / g


@fast
def tube(t, y, x, z, n):
    """A trunk or a sleeve: rows of (height, half width, front, back)."""
    return oval(x, z, curve(t, y, 1), curve(t, y, 2), curve(t, y, 3), n)


ROW = 7  # points in a fold


@fast
def folds(x, y, z, all_):
    """How far cloth stands out here. Rows: the middle and the reach of a fold, its height, its width, its points."""
    out = 0.0
    for i in range(len(all_)):
        f = all_[i]
        if (x - f[0]) ** 2 + (y - f[1]) ** 2 + (z - f[2]) ** 2 > f[3] ** 2:
            continue
        best, at = 9.0, 0.0
        for j in range(ROW - 1):
            a, b = 6 + 3 * j, 9 + 3 * j
            ux, uy, uz = f[b] - f[a], f[b + 1] - f[a + 1], f[b + 2] - f[a + 2]
            px, py, pz = x - f[a], y - f[a + 1], z - f[a + 2]
            t = min(1.0, max(0.0, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz + 1e-12)))
            d = (px - t * ux) ** 2 + (py - t * uy) ** 2 + (pz - t * uz) ** 2
            if d < best:
                best, at = d, (j + t) / (ROW - 1)
        q = best / f[5] ** 2
        if q < 12:
            fade = 4 * at * (1 - at)
            out += f[4] * fade * math.sqrt(fade) * (1.1 * math.exp(-1.6 * q) - 0.45 * math.exp(-0.45 * q))
    return out


@njit(fastmath=True)
def outside(f, ox, oy, oz, dx, dy, dz):
    """Where a line from inside a shape last leaves it."""
    t = 0.45
    for _ in range(80):
        d = f(ox + dx * t, oy + dy * t, oz + dz * t)
        if d < 0.0003:
            break
        t -= max(0.0003, d * 0.8)
        if t < 0:
            break
    return ox + dx * t, oy + dy * t, oz + dz * t


def fold(points, high, wide):
    """A row for `folds` through any number of points; negative `high` is a crease."""
    p = np.asarray(points, float)
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    p = np.column_stack([np.interp(np.linspace(0, far[-1], ROW), far, p[:, i]) for i in range(3)])
    middle = p.mean(0)
    return np.r_[middle, np.linalg.norm(p - middle, axis=1).max() + 3.5 * wide, high, wide, p.ravel()]


@njit(fastmath=True)
def slope(f, x, y, z, e):
    gx = f(x + e, y, z) - f(x - e, y, z)
    gy = f(x, y + e, z) - f(x, y - e, z)
    gz = f(x, y, z + e) - f(x, y, z - e)
    k = 1 / (math.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12)
    return gx * k, gy * k, gz * k


@njit(parallel=True, fastmath=True)
def _fill(f, low, n, voxel, out):
    b = 8
    m = [(int(k) + b - 1) // b for k in n]
    reach = b * voxel * 0.87 * 1.6
    for q in prange(m[0] * m[1]):
        i0, j0 = q // m[1] * b, q % m[1] * b
        for k0 in range(0, n[2], b):
            c = f(low[0] + (i0 + b / 2) * voxel, low[1] + (j0 + b / 2) * voxel, low[2] + (k0 + b / 2) * voxel)
            for i in range(i0, min(i0 + b, n[0])):
                for j in range(j0, min(j0 + b, n[1])):
                    for k in range(k0, min(k0 + b, n[2])):
                        out[i, j, k] = c if abs(c) > reach else f(low[0] + i * voxel, low[1] + j * voxel, low[2] + k * voxel)


def surface(f, low, high, voxel):
    """The skin of a field as points and triangles."""
    low = np.asarray(low, float)
    n = np.ceil((np.asarray(high, float) - low) / voxel).astype(np.int64) + 1
    out = np.empty(tuple(n), np.float32)
    _fill(f, low, n, voxel, out)
    points, faces, _, _ = marching_cubes(out, 0.0)
    return points * voxel + low, faces[:, ::-1].astype(np.int32)


@njit(parallel=True, fastmath=True)
def settle(f, points, pull, e):
    """Moves points onto the surface, `pull` metres outside it, and returns which way it faces there."""
    normals = np.empty_like(points)
    for i in prange(len(points)):
        x, y, z = points[i]
        for _ in range(6):
            nx, ny, nz = slope(f, x, y, z, e)
            d = f(x, y, z) - pull
            d = min(0.004, max(-0.004, d))
            x, y, z = x - nx * d, y - ny * d, z - nz * d
        points[i] = x, y, z
        normals[i] = slope(f, x, y, z, e)
    return normals


@njit(fastmath=True)
def openness(f, x, y, z, nx, ny, nz, far):
    """How much light gets here, 0 to 1: how fast the way out opens up."""
    dark, weight = 0.0, 1.0
    for i in range(1, 6):
        h = far * i / 5
        dark += weight * max(0.0, h - f(x + nx * h, y + ny * h, z + nz * h))
        weight *= 0.72
    return max(0.0, 1 - 1.15 * dark / (far * 1.9))


@njit(parallel=True, fastmath=True)
def _shoot(f, paint, eye, ax, ay, az, zoom, size, high, out):
    lx, ly, lz = 0.42, 0.62, 0.66
    for row in prange(high):
        for col in range(size):
            u, v = (col + 0.5 - size / 2) / size * zoom, (high / 2 - row - 0.5) / size * zoom
            dx, dy, dz = ax[0] * u + ay[0] * v + az[0], ax[1] * u + ay[1] * v + az[1], ax[2] * u + ay[2] * v + az[2]
            k = 1 / math.sqrt(dx * dx + dy * dy + dz * dz)
            dx, dy, dz = dx * k, dy * k, dz * k
            t, hit = 0.0, False
            for _ in range(160):
                d = f(eye[0] + dx * t, eye[1] + dy * t, eye[2] + dz * t)
                if d < 0.0002:
                    hit = True
                    break
                t += d * 0.8
                if t > 6:
                    break
            g = 0.10 + 0.05 * v
            if not hit:
                out[row, col] = g * 1.3, g, g * 1.15
                continue
            x, y, z = eye[0] + dx * t, eye[1] + dy * t, eye[2] + dz * t
            nx, ny, nz = slope(f, x, y, z, 0.0004)
            r, gr, b, shine = paint(x, y, z)
            sun, s = 1.0, 0.004
            for _ in range(28):
                d = f(x + nx * 0.002 + lx * s, y + ny * 0.002 + ly * s, z + nz * 0.002 + lz * s)
                sun = min(sun, max(0.0, 9 * d / s))
                s += max(0.003, d)
                if sun < 0.01 or s > 0.5:
                    break
            lit = nx * lx + ny * ly + nz * lz
            open_ = openness(f, x, y, z, nx, ny, nz, 0.05)
            key = max(0.0, lit) * sun * 1.25
            soft = max(0.0, (lit + 0.35) / 1.35) * 0.18
            sky = (0.55 + 0.45 * ny) * open_ * 0.5
            hx, hy, hz = lx - dx, ly - dy, lz - dz
            h = 1 / math.sqrt(hx * hx + hy * hy + hz * hz)
            glint = max(0.0, (nx * hx + ny * hy + nz * hz) * h) ** (12 + 200 * shine) * shine * sun * 1.2
            rim = (1 + nx * dx + ny * dy + nz * dz) ** 3 * 0.25 * open_
            out[row, col, 0] = r * (key * 1.0 + soft * 1.4 + sky * 0.95) + glint + rim * r
            out[row, col, 1] = gr * (key * 0.93 + soft * 0.7 + sky * 0.9) + glint + rim * gr
            out[row, col, 2] = b * (key * 0.82 + soft * 0.6 + sky * 1.0) + glint + rim * b


def picture(f, paint, eye, look, wide, size=640, high=None):
    """A quick look at a field. `wide` is how many metres fit across at `look`."""
    eye, look = np.asarray(eye, float), np.asarray(look, float)
    az = look - eye
    far = np.linalg.norm(az)
    az /= far
    ax = np.cross(az, (0.0, 1.0, 0.0))
    ax /= np.linalg.norm(ax)
    ay = np.cross(ax, az)
    high = high or size
    out = np.zeros((high, size, 3))
    _shoot(f, paint, eye, ax, ay, az, wide / far, size, high, out)
    out = np.clip(out, 0, None)
    out = out * (2.51 * out + 0.03) / (out * (2.43 * out + 0.59) + 0.14)
    return (np.clip(out, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
