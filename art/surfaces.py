# The surfaces of the world: python art/surfaces.py [out=public/textures] [--sheet check.jpg]
# Shrinks CC0 scans that are already on this computer (see public/textures/CREDITS.md) and draws what is missing.
# surface-color.webp: every layer below the other, square root of a quarter of how much lighter or darker than its mean a spot is.
# surface-shape.webp: slope to the right, slope down, roughness.
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

HOME = os.path.expanduser("~/Downloads/")
CG = HOME + "Secure/SourceArt/CC0/ambientCG/"
PH = HOME + "snowline/raw/tex/"
OUT = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else "public/textures"
S = 512

linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
soft = lambda a, s: gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s, mode="wrap")
unit = lambda a: (a - a.min()) / (np.ptp(a) + 1e-9)


def load(path, crop, fit={}):
    a = np.asarray(Image.open(path).convert("RGB"), float)
    if crop < 1:  # the cut edges have to meet again: cut where the pattern repeats, then fade over a narrow strip
        for axis in (0, 1):
            a = np.moveaxis(a, axis, 0)
            m = 40
            key = (os.path.dirname(path), axis, crop)
            if key not in fit:
                near = range(int(len(a) * crop), min(len(a) - m, int(len(a) * crop * 1.12)))
                fit[key] = min(near, key=lambda n: np.abs(a[n:n + m, ::7] - a[:m, ::7]).mean())
            n = fit[key]
            k = np.linspace(0, 1, m)[:, None, None]
            a = np.moveaxis(np.concatenate([a[n:n + m] * (1 - k) + a[:m] * k, a[m:n]]), 0, axis)
    return np.asarray(Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((S, S), Image.LANCZOS), float) / 255


def scan(name, crop=1.0, flat=0.6, hue=0.4, bump=1.0, rough=None):
    """A layer from a scan. `flat` takes out stains and other large differences, `hue` is how much of its own colours stays."""
    if os.path.isdir(CG + name):
        color, normal, gloss = (f"{CG}{name}/{name}_2K-JPG_{k}.jpg" for k in ("Color", "NormalGL", "Roughness"))
        r = load(gloss, crop)[..., 0]
    else:
        color, normal = f"{PH}{name}/diff.jpg", f"{PH}{name}/nor.jpg"
        r = load(f"{PH}{name}/arm.jpg", crop)[..., 1]
    c = linear(load(color, crop))
    c = c / (soft(c, S / 7) * flat + c.mean((0, 1)) * (1 - flat))
    grey = c.mean(2, keepdims=True)
    n = load(normal, crop) * 2 - 1
    r = np.clip(r - r.mean() + rough, 0.04, 1) if rough else r
    return pack(grey + (c - grey) * hue, n[..., 0] * bump, -n[..., 1] * bump, r)


def calm(layer, k):
    """The same with less contrast."""
    color, shape = layer
    return 0.5 + (color - 0.5) * k, shape


def pack(c, nx, ny, r):
    c = c / c.mean((0, 1))
    return np.sqrt(np.clip(c / 4, 0, 1)), np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, r])


def drawn(c, height, size, r):
    """A layer from a height map in metres on a tile `size` metres wide."""
    k = S / size / 2
    nx, ny = (np.roll(height, 1, a) - np.roll(height, -1, a) for a in (1, 0))
    nx, ny = nx * k, ny * k
    long = np.sqrt(nx * nx + ny * ny + 1)
    return pack(c, nx / long, ny / long, r)


def noise(random, *sizes):
    return unit(sum(s * soft(random.standard_normal((S, S)), s) * s for s in sizes))


def brick():
    """Clean new bricks, 8 by 24 on 1.8 m, in running bond."""
    random = np.random.default_rng(3)
    cols, rows, size = 8, 24, 1.8
    y, x = (np.mgrid[0:S, 0:S] + 0.5) / S
    wob = (noise(random, 6) - 0.5) * 0.0016
    row = np.floor(y * rows).astype(int)
    u = (x + wob) * cols + row % 2 * 0.5
    col = np.floor(u).astype(int) % cols
    dx = 0.5 - np.abs(u % 1 - 0.5)
    dy = 0.5 - np.abs((y + wob * 0.6) * rows % 1 - 0.5)
    edge = np.minimum(dx * size / cols, dy * size / rows) - 0.0052  # metres in from the joint
    face = np.clip(edge / 0.0045, 0, 1)
    face = face * face * (3 - 2 * face)
    tone = random.normal(1, 0.13, (rows, cols, 1)) * (1 + random.normal(0, 0.05, (rows, cols, 3)))
    tone[random.random((rows, cols)) < 0.09] *= 0.72
    grain = noise(random, 0.8, 2.5)
    c = tone[row, col] * (0.8 + 0.4 * grain)[..., None]
    mortar = np.array([1.35, 1.62, 1.85]) * (0.85 + 0.3 * noise(random, 1))[..., None]
    c = mortar + (c - mortar) * face[..., None]
    tilt = random.normal(0, 0.012, (2, rows, cols))
    height = face * (0.0055 + 0.0012 * (grain - 0.5) + (tilt[0][row, col] * (u % 1 - 0.5) + tilt[1][row, col] * (y * rows % 1 - 0.5)) * 0.04)
    return drawn(c, height, size, 0.95 - 0.2 * face * (1 - grain * 0.5))


def slates():
    """Roof slates, 8 by 10 on 2 m, each row over the next."""
    random = np.random.default_rng(8)
    cols, rows, size = 8, 10, 2.0
    y, x = (np.mgrid[0:S, 0:S] + 0.5) / S
    row = np.floor(y * rows).astype(int)
    u = x * cols + row % 2 * 0.5 + (noise(random, 5) - 0.5) * 0.02
    col = np.floor(u).astype(int) % cols
    across, down = u % 1, y * rows % 1
    gap = np.clip((0.5 - np.abs(across - 0.5)) * size / cols / 0.006, 0, 1)
    low = np.clip((1 - down) * size / rows / 0.006, 0, 1)  # the free lower edge
    grain = noise(random, 0.8, 2)
    streak = unit(gaussian_filter(random.standard_normal((S, S)), (9, 1), mode="wrap"))
    tone = random.normal(1, 0.15, (rows, cols, 1)) * (1 + random.normal(0, 0.04, (rows, cols, 3)))
    shade = np.clip(down / 0.1, 0, 1) * 0.55 + 0.45  # the row above throws a shadow
    c = tone[row, col] * ((0.78 + 0.25 * grain + 0.2 * streak) * shade * (0.35 + 0.65 * gap * low))[..., None]
    lift = random.random((rows, cols))[row, col]
    height = gap * low * (0.004 + 0.012 * down + 0.003 * lift) + 0.0012 * grain + 0.001 * streak
    return drawn(c, height, size, 0.62 + 0.25 * grain - 0.12 * streak)


def lawn():
    """Mown grass from above on 1.2 m: blade over blade, lighter towards the tips."""
    random = np.random.default_rng(1)
    big = S * 3
    im, high = Image.new("RGB", (big, big), (52, 62, 26)), Image.new("F", (big, big), 0.0)
    d, e = ImageDraw.Draw(im), ImageDraw.Draw(high)
    colors = np.array([(98, 138, 54), (112, 152, 60), (84, 124, 48), (128, 160, 72), (146, 166, 84)], float)
    for i in range(46000):
        up = i / 46000
        x, y = random.random(2) * big
        a = random.random() * 6.283 + np.linspace(0, random.normal(0, 1), 5)
        long = random.uniform(46, 120)
        c = colors[random.choice(5, p=[0.32, 0.26, 0.24, 0.12, 0.06])] * (0.5 + 0.6 * up) * random.uniform(0.85, 1.12)
        px, py = x + np.cumsum(np.cos(a)) * long / 5, y + np.cumsum(np.sin(a)) * long / 5
        half = random.uniform(2.5, 4.6) * (1 - np.linspace(0, 1, 5) ** 2) + 0.4
        nx, ny = -np.sin(a) * half, np.cos(a) * half
        for ox in {0, -big if px.max() > big - 9 else 0, big if px.min() < 9 else 0}:
            for oy in {0, -big if py.max() > big - 9 else 0, big if py.min() < 9 else 0}:
                left, right = list(zip(px + nx + ox, py + ny + oy)), list(zip(px - nx + ox, py - ny + oy))
                d.polygon(left + right[::-1], fill=tuple(int(v) for v in np.minimum(c, 255)))
                e.polygon(left + right[::-1], fill=float(up))
    c = linear(np.asarray(im.resize((S, S), Image.LANCZOS), float) / 255)
    h = soft(np.asarray(high.resize((S, S), Image.BILINEAR), float), 0.7)
    return drawn(c, h * 0.02, 1.2, np.full((S, S), 0.95))


def paint():
    """Brushed and rolled paint on furniture and walls: hardly there."""
    random = np.random.default_rng(5)
    roll = noise(random, 1.6, 3)
    return drawn(np.ones((S, S, 3)) * (0.97 + 0.06 * noise(random, 1, 40))[..., None], roll * 0.0011, 0.5, 0.5 + 0.12 * roll)


def stone():
    """Fine pressed paving stone with light and dark grains."""
    random = np.random.default_rng(12)
    points = cKDTree(random.random((15000, 2)) * S, boxsize=S)
    y, x = np.mgrid[0:S, 0:S]
    far, which = points.query(np.c_[x.ravel(), y.ravel()], workers=-1)
    tone = random.normal(1, 0.13, (15000, 1)) * (1 + random.normal(0, 0.03, (15000, 3)))
    tone[random.random(15000) < 0.05] *= 0.6
    c = tone[which].reshape(S, S, 3) * (0.84 + 0.32 * noise(random, 1, 30))[..., None]
    pit = np.clip(far.reshape(S, S) / 3, 0, 1)
    return drawn(soft(c, 0.5), noise(random, 1, 2) * 0.0016 - soft(pit, 0.6) * 0.0011, 0.8, 0.8 + 0.12 * pit)


# The order is that of LAYERS in components/campus/surface.ts
LAYERS = {
    "paint": paint,
    "plaster": lambda: scan("Plaster001", 1, 0.85, 0.2, 1.6, 0.8),
    "wood": lambda: scan("Wood058", 0.62, 0.7, 0.75, 1.1, 0.52),
    "fabric": lambda: scan("poly_wool_herringbone", 0.3, 0.9, 0.3, 1.2, 0.95),
    "knit": lambda: scan("knitted_fleece", 0.24, 0.9, 0.3, 1.2, 0.97),
    "carpet": lambda: scan("Carpet012", 0.36, 0.9, 0.25, 1.1, 0.98),
    "leather": lambda: scan("brown_leather", 0.5, 0.9, 0.2, 1, 0.55),
    "metal": lambda: scan("Metal009", 0.5, 0.9, 0.1, 0.6, 0.34),
    "terrazzo": lambda: calm(scan("Terrazzo013", 0.75, 0.2, 0.9, 0.5, 0.24), 0.45),
    "brick": brick,
    "slate": slates,
    "stone": stone,
    "asphalt": lambda: scan("asphalt_04", 0.6, 0.9, 0.3, 1.3, 0.92),
    "grass": lawn,
    "bark": lambda: scan("pine_bark", 0.8, 0.5, 0.45, 1.2, 0.95),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    layers = [make() for make in LAYERS.values()]
    for k, (name, quality) in enumerate([("color", 78), ("shape", 82)]):
        sheet = np.concatenate([layer[k] for layer in layers])
        path = f"{OUT}/surface-{name}.webp"
        Image.fromarray((sheet.clip(0, 1) * 255 + 0.5).astype(np.uint8)).save(path, quality=quality, method=6)
        print(path, sheet.shape, os.path.getsize(path) // 1024, "kB")
    if "--sheet" in sys.argv:
        rows = [np.concatenate([(np.minimum(a * a * 4 * 0.5, 1) ** (1 / 2.2)), b], 1) for a, b in layers]
        rows += [np.ones_like(rows[0])] * (-len(rows) % 4)
        grid = np.concatenate([np.concatenate(rows[i:i + 4], 1) for i in range(0, len(rows), 4)])
        Image.fromarray((grid.clip(0, 1) * 255).astype(np.uint8)).resize((2048, 256 * len(rows) // 4)).save(sys.argv[-1])
