"""Six small tiles of thread, each 256 pixels: knit, cotton, denim, leather, strands of hair and curls. Red and green lean the light, blue is how bright it is (128 leaves the colour as it is)."""
import math

import numpy as np
from scipy.ndimage import gaussian_filter, zoom
from scipy.spatial import cKDTree

N = 256
rnd = np.random.default_rng(1)
v, u = np.mgrid[0:N, 0:N] / N


def noise(sx, sy, seed):
    a = np.random.default_rng(seed).normal(size=(N, N))
    a = gaussian_filter(a, (sy, sx), mode="wrap")
    return a / a.std()


def tile(height, deep, tone):
    gx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
    gy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
    n = np.dstack([-gx * deep, -gy * deep, np.ones((N, N))])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    tone = tone - tone.mean()
    return np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, np.clip(0.5 + tone, 0, 1)])


def stitches(cols, rows, slant):
    """Rows of V's."""
    x = (u * cols) % 1 - 0.5
    y = v * rows + np.abs(x) * slant
    a = np.cos((np.abs(x) - 0.25) * 4 * math.pi / 2) ** 2  # the two legs of each V
    t = 0.55 + 0.45 * np.cos(2 * math.pi * y)
    return np.clip(a, 0, 1) * (0.45 + 0.55 * t)


def layers():
    out = []
    h = stitches(12, 14, -1.1) + 0.05 * noise(1.2, 1.2, 2)
    out.append(tile(gaussian_filter(h, 0.8, mode="wrap"), 5.0, 0.30 * h))
    h = stitches(26, 30, -0.9) + 0.10 * noise(1, 1, 3)
    out.append(tile(gaussian_filter(h, 0.7, mode="wrap"), 2.2, 0.10 * h + 0.012 * noise(12, 12, 4)))
    twill = 0.5 + 0.5 * np.sin(2 * math.pi * (32 * u + 32 * v))
    thread = noise(1.0, 9, 5) * 0.5 + noise(9, 1.0, 6) * 0.25
    h = twill * 0.8 + 0.22 * thread
    out.append(tile(h, 2.2, 0.10 * twill + 0.035 * thread + 0.02 * noise(20, 20, 7)))
    p = np.random.default_rng(9).uniform(0, 1, (420, 2))
    p3 = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    d, _ = cKDTree(p3).query(np.column_stack([u.ravel(), v.ravel()]), k=2)
    crack = np.clip((d[:, 1] - d[:, 0]).reshape(N, N) / 0.016, 0, 1) ** 0.6
    out.append(tile(gaussian_filter(crack, 0.9, mode="wrap") + 0.05 * noise(2, 2, 8), 3.0, 0.10 * crack))
    line = sum(noise(w, 90, 20 + i) * k for i, (w, k) in enumerate(((0.8, 0.5), (1.8, 0.7), (4.5, 0.9), (11, 0.7))))
    line = line / line.std()
    out.append(tile(line, 0.55, 0.075 * line))
    # Curls: rings of thread round many middles
    p = np.random.default_rng(12).uniform(0, 1, (46, 2))
    for _ in range(30):  # spread out
        q3 = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
        _, near = cKDTree(q3).query(p, k=2)
        away = p - q3[near[:, 1]]
        p = (p + 0.02 * away / (np.linalg.norm(away, axis=1, keepdims=True) + 1e-6)) % 1
    p3 = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    d, near = cKDTree(p3).query(np.column_stack([u.ravel(), v.ravel()]), k=2)
    q = np.column_stack([u.ravel(), v.ravel()]) - p3[near[:, 0]]
    a = np.arctan2(q[:, 1], q[:, 0]) * np.where(near[:, 0] % 2, 1, -1)
    r = d[:, 0]
    h = (np.cos(2 * math.pi * r / 0.026 + a) * 0.5 + 0.5) * np.clip((d[:, 1] - d[:, 0]) / 0.02, 0.15, 1) + 1.2 * np.clip(1 - r / 0.11, 0, 1)
    h = gaussian_filter(h.reshape(N, N), 0.8, mode="wrap")
    out.append(tile(h, 2.6, 0.16 * h))
    return np.concatenate(out)
