# The surfaces of the world: python art/surfaces.py [out=public/textures] [--sheet check.jpg]
# Shrinks CC0 scans that are already on this computer (see public/textures/CREDITS.md). Only the lawn is drawn.
# surface-color.webp: the layers two by two, square root of a quarter of how much lighter or darker than its mean a spot is.
# surface-shape.webp: slope to the right, slope down, roughness.
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

HOME = os.path.expanduser("~/Downloads/")
CG = HOME + "Secure/SourceArt/CC0/ambientCG/"
PH = HOME + "snowline/raw/tex/"
PH2 = HOME + "Secure/SourceArt/CC0/polyhaven_tex/"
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
    down = -1
    if os.path.isdir(CG + name):
        color, normal, gloss = (f"{CG}{name}/{name}_2K-JPG_{k}.jpg" for k in ("Color", "NormalGL", "Roughness"))
    elif os.path.isdir(PH2 + name):
        color, normal, gloss = (f"{PH2}{name}/{k}.jpg" for k in ("Diffuse", "nor_dx", "Rough"))
        down = 1
    else:
        color, normal, gloss = (f"{PH}{name}/{k}.jpg" for k in ("diff", "nor", "arm"))
    r = load(gloss, crop)[..., 1]
    c = linear(load(color, crop))
    c = c / (soft(c, S / 7) * flat + c.mean((0, 1)) * (1 - flat))
    grey = c.mean(2, keepdims=True)
    n = load(normal, crop) * 2 - 1
    n -= n.mean((0, 1))  # one scan leans
    r = np.clip(r - r.mean() + rough, 0.04, 1) if rough else r
    return pack(grey + (c - grey) * hue, n[..., 0] * bump, down * n[..., 1] * bump, r)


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


def turned(layer):
    """The same lying on its side, for boards that have to stand up."""
    color, shape = np.rot90(layer[0]), np.rot90(layer[1])
    return color, np.dstack([shape[..., 1], 1 - shape[..., 0], shape[..., 2]])


def height_of(name, crop):
    """The relief of a scan, 0 to 1."""
    path = f"{PH2}{name}/Displacement.jpg" if os.path.isdir(PH2 + name) else f"{PH}{name}/disp.jpg"
    return load(path, crop)[..., 0]


def brick():
    """The relief of a real old wall, 23 rows on 1.75 m. Its paint is taken off: every brick gets its own tone and the joints get mortar."""
    random = np.random.default_rng(3)
    high = height_of("painted_worn_brick", 1)
    high = high - soft(high, 16)
    rows = 23
    wide = S / rows
    # The joints between the rows lie where the wall is lowest
    level = high.mean(1)
    start = max(range(int(wide)), key=lambda o: -sum(level[int(o + k * wide) % S] for k in range(rows)))
    y, x = np.mgrid[0:S, 0:S]
    wob = (noise(random, 5) - 0.5) * 3
    v = (y - start + wob * 0.5) / wide
    row = np.floor(v).astype(int) % rows
    # Eight bricks in a row, where the upright joints of the scan fit best
    long = S / 8
    first = np.zeros(rows)
    for r in range(rows):
        band = high[(np.arange(int(start + r * wide + 4), int(start + (r + 1) * wide - 3))) % S].mean(0)
        half = first[r - 1] + long / 2 if r else 0
        tries = [half + d for d in range(-9, 10)] if r else range(int(long))
        first[r] = min(tries, key=lambda o: sum(band[int(o + k * long) % S] for k in range(8)))
    u = (x - first[row] + wob) / long
    col = np.floor(u).astype(int) % 8
    edge = np.minimum((0.5 - np.abs(u % 1 - 0.5)) * long, (0.5 - np.abs(v % 1 - 0.5)) * wide)
    face = np.clip((edge - 1.3) / 1.4, 0, 1)
    tone = random.normal(1, 0.15, (rows, 8, 1)) * (1 + random.normal(0, 0.025, (rows, 8, 3)))
    tone[random.random((rows, 8)) < 0.08] *= 0.68
    color, shape = scan("painted_worn_brick", 1, 0.95, 0.0, 1.2, 0.9)
    grit = (color * color * 4) ** 0.8 * (0.8 + 0.4 * noise(random, 0.7, 2))[..., None]
    mortar = np.array([1.15, 1.8, 2.3]) * (0.85 + 0.3 * noise(random, 1, 5))[..., None]
    c = mortar + (tone[row, col] * grit - mortar) * face[..., None]
    deep = drawn(c, soft(face, 0.6) * 0.004, 1.75, shape[..., 2])[1]
    return pack(c, *((shape[..., i] + deep[..., i] - 1) * 2 for i in (0, 1)), shape[..., 2])


def pantiles():
    """Clay roof tiles with a roll, 8 by 6 on 1.8 m, with the grain of old concrete."""
    random = np.random.default_rng(8)
    cols, rows, size = 8, 6, 1.8
    y, x = (np.mgrid[0:S, 0:S] + 0.5) / S
    row = np.floor(y * rows).astype(int)
    u = x * cols + (random.random(rows)[row] - 0.5) * 0.06
    col = np.floor(u).astype(int) % cols
    across, down = u % 1, y * rows % 1
    roll = np.where(across < 0.36, np.sin(np.minimum(across / 0.36, 1) * np.pi) ** 0.8, -0.32 * np.sin((across - 0.36) / 0.64 * np.pi))
    height = roll * 0.034 + down * 0.026 + (random.random((rows, cols))[row, col]) * 0.004
    grit = scan("concrete_floor_02", 0.5, 0.9, 0.3)[0] ** 2 * 4
    height = soft(height, 0.6) + 0.0015 * grit[..., 0]
    shade = np.clip(1 - (soft(height, 7) - height) * 26, 0.35, 1.12) * (0.5 + 0.5 * np.clip(down / 0.09, 0, 1))
    tone = random.normal(1, 0.14, (rows, cols, 1)) * (1 + random.normal(0, 0.03, (rows, cols, 3)))
    return drawn(tone[row, col] * (0.55 + 0.45 * grit) * shade[..., None], height, size, 0.86 + 0.1 * noise(random, 1, 3))


def chipped():
    """Old gloss paint on wood, gone where the grain stands up."""
    random = np.random.default_rng(6)
    color, shape = scan("Wood058", 0.62, 0.8, 0.3, 1, 0.6)
    grain = color.mean(2)
    streaks = unit(gaussian_filter(random.standard_normal((S, S)), (26, 2.5), mode="wrap"))
    worn = soft(0.35 * noise(random, 14) + 0.9 * streaks + 0.3 * unit(grain) + 0.12 * noise(random, 1.5), 0.6)
    bare = np.clip((worn - np.quantile(worn, 0.965)) / 0.04, 0, 1)
    c = (0.95 + 0.1 * unit(grain))[..., None] * (1 - bare[..., None]) + color * color * 4 * np.array([0.5, 0.36, 0.27]) * bare[..., None]
    k = S / 1.4 / 2
    edge = soft(1 - bare, 0.7) * 0.0009
    nx, ny = (np.roll(edge, 1, a) - np.roll(edge, -1, a) for a in (1, 0))
    return pack(c, (shape[..., 0] * 2 - 1) * (0.35 + 0.65 * bare) + nx * k, (shape[..., 1] * 2 - 1) * (0.35 + 0.65 * bare) + ny * k, 0.42 + 0.06 * noise(random, 2) + 0.4 * bare)


def stains():
    """What makes large surfaces uneven: soft patches of lighter, darker, warmer and cooler. No relief."""
    random = np.random.default_rng(21)
    tone, warm = noise(random, 9, 20, 44), noise(random, 14, 36)
    c = 0.62 + 0.76 * tone[..., None] + (warm[..., None] - 0.5) * np.array([0.16, 0.02, -0.18])
    return pack(c, np.zeros((S, S)), np.zeros((S, S)), 0.35 + 0.65 * noise(random, 5, 30))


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


# The order is that of LAYERS in components/campus/surface.ts
LAYERS = {
    "paint": lambda: calm(scan("Plastic013B", 1, 0.9, 0.1, 0.8, 0.5), 0.8),
    "plaster": lambda: scan("Plaster001", 1, 0.85, 0.2, 1.6, 0.8),
    "wood": lambda: scan("Wood058", 0.62, 0.7, 0.75, 1.1, 0.52),
    "fabric": lambda: scan("poly_wool_herringbone", 0.3, 0.9, 0.3, 1.2, 0.95),
    "knit": lambda: scan("knitted_fleece", 0.24, 0.9, 0.3, 1.2, 0.97),
    "carpet": lambda: calm(scan("Carpet016", 0.4, 0.9, 0.2, 1, 0.98), 0.7),
    "leather": lambda: calm(scan("brown_leather", 1, 1, 0.2, 1, 0.55), 0.8),
    "metal": lambda: calm(scan("Metal009", 1, 1, 0.1, 0.6, 0.34), 0.8),
    "terrazzo": lambda: calm(scan("Terrazzo013", 0.75, 0.2, 0.9, 0.5, 0.24), 0.45),
    "brick": brick,
    "slate": lambda: calm(scan("roof_slates_02", 0.5, 0.85, 0.25, 1, 0.72), 0.62),
    "stone": lambda: calm(scan("snow_floor", 0.5, 0.9, 0.3, 0.8, 0.85), 0.5),
    "asphalt": lambda: scan("asphalt_04", 0.6, 0.9, 0.3, 1.3, 0.92),
    "grass": lawn,
    "bark": lambda: scan("pine_bark", 0.8, 0.5, 0.45, 1.2, 0.95),
    "planks": lambda: turned(scan("wood_floor_worn", 0.5, 0.6, 0.5, 1.4, 0.62)),
    "boards": lambda: scan("weathered_brown_planks", 0.5, 0.6, 0.6, 1.3, 0.85),
    "pantiles": pantiles,
    "rubble": lambda: scan("rustic_stone_wall_02", 0.62, 0.6, 0.7, 1.3, 0.92),
    "concrete": lambda: calm(scan("concrete_floor_02", 0.7, 0.75, 0.4, 0.8, 0.88), 0.62),
    "paving": lambda: calm(scan("Tiles040", 0.5, 0.6, 0.4, 1, 0.82), 0.9),
    "cobbles": lambda: scan("cobblestone_floor_08", 0.62, 0.6, 0.6, 1.3, 0.85),
    "gravel": lambda: scan("gravel_ground_01", 0.5, 0.85, 0.6, 1.4, 0.95),
    "soil": lambda: scan("farm_soil", 0.6, 0.8, 0.5, 1.5, 0.96),
    "ceramic": lambda: scan("Tiles133A", 0.5, 0.5, 0.3, 1, 0.18),
    "lino": lambda: calm(scan("old_linoleum_flooring_01", 0.5, 0.6, 0.5, 0.6, 0.45), 0.7),
    "wallpaper": lambda: scan("Wallpaper001A", 0.5, 0.9, 0.2, 1.4, 0.85),
    "card": lambda: calm(scan("Cardboard004", 1, 1, 0.2, 1, 0.9), 0.5),
    "rubber": lambda: scan("Rubber004", 0.5, 0.9, 0.2, 1, 0.8),
    "chipped": chipped,
    "ceiling": lambda: scan("OfficeCeiling001", 0.5, 0.5, 0.2, 1, 0.9),
    "corrugated": lambda: scan("painted_metal_shutter", 0.5, 0.9, 0.2, 1.3, 0.5),
    "gingham": lambda: scan("gingham_check", 1, 0, 0, 1, 0.95),
    "stains": stains,
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    layers = [make() for make in LAYERS.values()]
    for k, (name, quality) in enumerate([("color", 78), ("shape", 82)]):
        rows = [np.concatenate([layers[i][k], layers[min(i + 1, len(layers) - 1)][k]], 1) for i in range(0, len(layers), 2)]
        sheet = np.concatenate(rows)
        path = f"{OUT}/surface-{name}.webp"
        Image.fromarray((sheet.clip(0, 1) * 255 + 0.5).astype(np.uint8)).save(path, quality=quality, method=6)
        print(path, sheet.shape, os.path.getsize(path) // 1024, "kB")
        if name == "shape":  # phones get by with half of it
            Image.open(path).reduce(2).save(path.replace(".webp", "-small.webp"), quality=quality, method=6)
    if "--sheet" in sys.argv:
        rows = [np.concatenate([(np.minimum(a * a * 4 * 0.5, 1) ** (1 / 2.2)), b], 1) for a, b in layers]
        rows += [np.ones_like(rows[0])] * (-len(rows) % 4)
        grid = np.concatenate([np.concatenate(rows[i:i + 4], 1) for i in range(0, len(rows), 4)])
        Image.fromarray((grid.clip(0, 1) * 255).astype(np.uint8)).resize((2048, 256 * len(rows) // 4)).save(sys.argv[-1])
