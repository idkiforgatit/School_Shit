"""Hats, the headscarf and what they carry. Same clay as the clothes."""
import math
import random

import numpy as np

from cloth import BLOUSED, CHUNKY, ribs, smooth
from head import BIG, CHIN, whole
from sculpt import ball, bell, chain, cone, curve, egg, fast, fold, folds, outside, oval, ring, slab, smax, smin, step, tube

# The room inside every hat: hair is pushed in there (see person.ts)
ROOM = (0.0, 1.606, -0.014, 0.133, 0.140, 0.143)


@fast
def dome(x, y, z, grow):
    return egg(x, y, z, 0.0, 1.606, -0.014, 0.133 + grow, 0.140 + grow, 0.143 + grow)


@fast
def shell(d, thick):
    return abs(d + thick * 0.5) - thick * 0.5


# ---------------------------------------------------------------- hats

@fast
def cap_form(x, y, z):
    x = math.sqrt(x * x + 1e-7)
    line = 1.628 + 0.10 * z  # a little higher in front
    d = smax(shell(dome(x, y - 0.004, z, 0.0075), 0.006), line - y, 0.004)
    # The peak: a curved board
    fx, fz = x / 0.098, (z - 0.095) / 0.118
    edge = (math.sqrt(fx * fx + fz * fz) - 1) * 0.095
    top_ = 1.6400 - 1.55 * x * x - 0.10 * (z - 0.12) - 0.9 * max(0.0, z - 0.12) ** 2
    p = smax(abs(y - top_) - 0.0036, edge, 0.004)
    p = smax(p, 0.100 + 0.6 * x * x - z, 0.004) if z < 0.14 else p
    p = max(p, -dome(x, y - 0.004, z, 0.003))
    d = smin(d, p, 0.004)
    return smin(d, egg(x, y, z, 0, 1.7565, -0.014, 0.0095, 0.0050, 0.0095), 0.002)  # the button


@fast
def cap(x, y, z):
    d = cap_form(x, y, z)
    if y > 1.645:
        a = math.atan2(x, z + 0.014)
        r = math.hypot(x, z + 0.014)
        s = a / (math.pi / 3) - 0.0
        off = abs(s - round(s)) * r * 1.047
        d += 0.0018 * bell(off, 0.0015) - 0.0007 * bell(off - 0.0052, 0.0011)  # six panels
        for k in (-2, -1, 0, 1, 2, 3):  # air holes
            h = (k + 0.5) * math.pi / 3
            q = math.hypot(x - 0.098 * math.sin(h), z + 0.014 - 0.102 * math.cos(h))
            d += 0.0022 * bell(q, 0.0022) - 0.0010 * bell(q - 0.0045, 0.0014)
    elif z > 0.10:
        fx, fz = x / 0.098, (z - 0.095) / 0.118
        e = (1 - math.sqrt(fx * fx + fz * fz)) * 0.095
        d += 0.0008 * (bell(e - 0.008, 0.0010) + bell(e - 0.016, 0.0010) + bell(e - 0.024, 0.0010))
    return d


@fast
def beanie_form(x, y, z):
    x = math.sqrt(x * x + 1e-7)
    line = 1.604 + 0.16 * z
    up = y + 0.10 * (z + 0.014)
    d = egg(x, y, z, 0, 1.612, -0.022, 0.1445, 0.166, 0.156)
    d = smin(d, egg(x, y, z, 0, 1.735, -0.050, 0.078, 0.052, 0.080), 0.045)  # slack at the top
    d = shell(d, 0.007)
    d = smax(d, line + 0.02 - y, 0.004)
    band = shell(dome(x, y - 0.002, z, 0.0165), 0.011)
    band = smax(band, abs(y - line - 0.0290) - 0.0290, 0.009)
    return smin(d, band, 0.003)


@fast
def beanie(x, y, z):
    d = beanie_form(x, y, z)
    line = 1.604 + 0.16 * z
    a = math.atan2(x, z + 0.016)
    k = step(1.785, 1.74, y)
    return d - ribs(a, 58, 0.0030) * (k if y > line + 0.058 else 1.15)


@fast
def pompom(x, y, z):
    d = ball(x, y, z, 0, 1.812, -0.058, 0.030)
    return d - 0.0045 * math.sin(x * 420 + 1.3 * math.sin(z * 300)) * math.sin(y * 400 + 2.0) * math.sin(z * 420 + 0.7)


@fast
def bucket_form(x, y, z):
    x = math.sqrt(x * x + 1e-7)
    r = math.hypot(x / 0.96, z + 0.014)
    line = 1.626 + 0.05 * z
    side = r - (0.1530 - 0.20 * max(0.0, y - line))  # a crown that gets narrower
    d = smax(side, y - 1.760 + 0.10 * r, 0.022)
    d = shell(d, 0.006)
    d = smax(d, line - y, 0.003)
    t = (r - 0.148) / 0.062
    y0 = line + 0.004 - 0.034 * t - 0.012 * t * t + 0.0028 * math.sin(5 * math.atan2(x, z) + 0.6) * t
    brim = smax(abs(y - y0) * 0.86 - 0.0030, max(r - 0.208, 0.147 - r), 0.003)
    return smin(d, brim, 0.004)


@fast
def bucket(x, y, z):
    d = bucket_form(x, y, z)
    r = math.hypot(x / 0.96, z + 0.014)
    if r > 0.156:
        for k in range(5):
            d += 0.0009 * bell(r - 0.163 - 0.009 * k, 0.0012)
    else:
        a = math.atan2(x, z + 0.014) / (math.pi / 2)
        d += 0.0016 * bell((a - round(a)) * r * 1.57, 0.0014)
        d += 0.0016 * bell(y - 1.742 + 0.10 * r, 0.0014)
    return d


@fast
def kippah_form(x, y, z):
    """A shallow bowl at the back of the top."""
    c, s = math.cos(0.42), math.sin(0.42)
    y, z = y - 1.606, z + 0.014
    u, v = y * c - z * s, z * c + y * s  # u out of the middle of the bowl
    d = shell(egg(x, u, v, 0, 0, 0, 0.1335, 0.1415, 0.1430), 0.0045)
    return smax(d, math.hypot(x, v) - 0.0800, 0.003)


@fast
def kippah(x, y, z):
    d = kippah_form(x, y, z)
    c, s = math.cos(0.42), math.sin(0.42)
    r = math.hypot(x, (z + 0.014) * c + (y - 1.606) * s)
    d -= 0.0011 * math.sin(r * 900) * step(0.080, 0.072, r)  # crocheted in rings
    return d - 0.0014 * step(0.0705, 0.0725, r)


@fast
def crown_form(x, y, z):
    r = math.hypot(x / 0.965, z + 0.014)
    a = math.atan2(x, z + 0.014)
    k = abs(((a / (2 * math.pi) * 8) % 1.0) - 0.5) * 2  # 1 at the points
    out = 0.1440 + 0.16 * max(0.0, y - 1.645)
    top_ = 1.684 + 0.044 * k ** 1.6
    d = smax(abs(r - out) - 0.0036, max(1.645 - y, (y - top_) * 0.62), 0.003)
    d = smin(d, math.hypot(r - 0.1455, (y - 1.651)) - 0.0062, 0.003)
    d = smin(d, math.hypot(r - 0.1480, (y - 1.676)) - 0.0040, 0.003)
    m = round(a / (2 * math.pi) * 8) * 2 * math.pi / 8
    o = 0.1440 + 0.16 * 0.083
    return smin(d, ball(x, y, z, 0.965 * o * math.sin(m), 1.7315, o * math.cos(m) - 0.014, 0.0082), 0.003)


@fast
def gems(x, y, z):
    a = math.atan2(x, z + 0.014)
    m = (round(a / (2 * math.pi) * 8 - 0.5) + 0.5) * 2 * math.pi / 8
    o = 0.1490
    return egg(x, y, z, 0.965 * o * math.sin(m), 1.6635, o * math.cos(m) - 0.014, 0.0088, 0.0072, 0.0088)


@fast
def phones_form(x, y, z):
    """Headphones: a padded band over the top and a cup on each ear."""
    x = abs(x)
    ex, ey, ez = 0.1200, 1.541, -0.012
    r = math.hypot(x / 0.1370, (y - 1.602) / 0.1570)
    band = math.hypot(max(0.0, abs((r - 1) * 0.150) - 0.0025), max(0.0, abs(z + 0.012) - 0.0125)) - 0.0050
    band = smax(band, 1.590 - y, 0.004)
    c = math.hypot(y - ey, (z - ez) * 1.08)
    cup = math.hypot(max(0.0, c - 0.0300), max(0.0, abs(x - ex - 0.0220) - 0.0070)) - 0.0085
    arm = cone(x, y, z, 0.1375, 1.606, -0.012, 0.1470, ey + 0.020, ez, 0.0075, 0.0070)
    return min(smin(band, arm, 0.006), smin(cup, arm, 0.005))


@fast
def phones(x, y, z):
    d = phones_form(x, y, z)
    c = math.hypot(y - 1.541, z + 0.012)
    s = abs(x)
    if s > 0.146:
        d += 0.0016 * bell(c - 0.0215, 0.0016) - 0.0012 * step(0.012, 0.010, c)
    if y > 1.67:
        d += 0.0010 * bell(abs(z + 0.012) - 0.0105, 0.0013)
    return d


@fast
def pads(x, y, z):
    x = abs(x)
    c = math.hypot(y - 1.541, (z + 0.012) * 1.08)
    d = math.hypot((c - 0.0270) * 0.80, x - 0.1240) - 0.0125
    return smax(d, x - 0.1370, 0.003)


# ---------------------------------------------------------------- a headscarf

@fast
def veil_plain(x, y, z):
    x = math.sqrt(x * x + 1e-6)
    h = egg(x, y, z, 0, 1.6130, -0.0200, 0.1330, 0.1380, 0.1450)
    h = smin(h, egg(x, y, z, 0, 1.5350, -0.0080, 0.1310, 0.1300, 0.1220), 0.05)
    n = smax(tube(DRAPE, y, x, z, 2.1), y - 1.485, 0.03)
    d = smin(h, n, 0.05)
    # The face: an oval that closes under the chin
    f = math.hypot(x / 0.0990, (y - 1.5510) / (0.1190 if y > 1.551 else 0.1500)) - 1
    d = smax(d, -max(f * 0.105, 0.012 - z), 0.012)
    edge = math.hypot(f * 0.105 - 0.004, max(0.0, abs(d + 0.002) - 0.002)) - 0.0052  # rolled at the edge
    if z > 0.0:
        d = smin(d, edge, 0.006)
    d = smax(d, 1.312 + 0.02 * step(0.05, -0.05, z) - y, 0.008)
    return smax(d, -max(egg(x, y, z, 0, 1.30, -0.01, 0.092, 0.050, 0.090), y - 1.36), 0.008)  # hollow below


DRAPE = np.array([(1.290, 0.128, 0.122, 0.110), (1.330, 0.1160, 0.1160, 0.1060), (1.370, 0.0980, 0.1040, 0.0980), (1.405, 0.0890, 0.0950, 0.0930), (1.440, 0.0900, 0.0940, 0.0930), (1.480, 0.105, 0.090, 0.105)])


def veil_folds():
    rows = []
    at = lambda a, y: outside(veil_plain, 0.0, y, -0.012, math.sin(math.radians(a)), 0.0, math.cos(math.radians(a)))
    for side in (1, -1):
        for points, high in (([(18, 1.402), (55, 1.425), (95, 1.480), (125, 1.560)], 0.0085), ([(10, 1.382), (50, 1.396), (95, 1.430), (140, 1.480)], 0.0085), ([(5, 1.360), (50, 1.368), (100, 1.392), (150, 1.420)], 0.0080), ([(20, 1.335), (70, 1.342), (120, 1.355), (165, 1.372)], 0.0070),
                             ([(62, 1.500), (85, 1.560), (105, 1.640), (125, 1.700)], 0.0060), ([(160, 1.400), (150, 1.460), (150, 1.530)], 0.0070)):
            rows.append(fold([at(side * (a + (4 if side < 0 else 0)), y + (0.006 if side < 0 else 0)) for a, y in smooth(points)], high, 0.0115))
    return np.array(rows)


VEIL_FOLDS = veil_folds()


@fast
def veil(x, y, z):
    d = veil_plain(x, y, z)
    return d if d > 0.03 else d - folds(x, y, z, VEIL_FOLDS)


# ---------------------------------------------------------------- on the back and round the neck

@fast
def pack_form(x, y, z):
    s = abs(x)
    d = slab(s - 0.10 * 0.0, y, z, 0, 1.135, -0.205, 0.128 - 0.05 * max(0.0, y - 1.16), 0.172, 0.068, 0.055)
    d = smin(d, slab(s, y, z, 0, 1.055, -0.268, 0.098, 0.074, 0.032, 0.026), 0.012)  # the pocket
    d = smin(d, slab(s, y, z, 0.131, 1.065, -0.200, 0.018, 0.070, 0.040, 0.016), 0.010)  # at the sides
    h = math.hypot(math.hypot(x / 1.0, (y - 1.300) / 0.8) - 0.026, z + 0.175) - 0.0065  # the loop
    return smin(d, h, 0.004)


@fast
def pack(x, y, z):
    d = pack_form(x, y, z)
    s = abs(x)
    if z < -0.24:
        d += 0.0030 * bell(y - 1.128 + 0.4 * s * s, 0.0020)  # zips
        d += 0.0022 * bell(math.hypot(max(0.0, s - 0.045), max(0.0, y - 1.215)) - 0.058, 0.0022) * step(1.16, 1.18, y)
        d -= 0.0028 * step(0.0230, 0.0215, max(s, abs(y - 1.052) * 1.3))  # a patch
        d += 0.0010 * bell(max(s, abs(y - 1.052) * 1.3) - 0.0190, 0.0011)
    return d + 0.0014 * bell(z + 0.196, 0.0016) * step(0.10, 0.12, max(s, abs(y - 1.135) * 0.8))


UNDER = np.array([(0.128, 1.082, 0.128, 0.0085), (0.180, 1.060, 0.088, 0.0080), (0.200, 1.045, 0.010, 0.0080), (0.182, 1.020, -0.085, 0.0080), (0.120, 1.000, -0.175, 0.0080)])


@fast
def strap(x, y, z):
    """Over the shoulder, close to a thick top, and back under the arm."""
    x = abs(x)
    d = min(tube(CHUNKY, y, x, z - 0.006 * step(1.2, 1.36, y), 2.35), 9.0)
    d = smax(d, (y + 0.40 * x - 1.424) * 0.93, 0.035)
    d = abs(d - 0.0075) - 0.0062
    a = x - (0.100 + 0.05 * max(0.0, 1.30 - y) * 1.6)
    side = max(abs(a) - 0.0215, 1.075 - y)
    if z < 0.0:
        side = max(abs(x - 0.098) - 0.0215, 1.21 - y)
    d = smax(d, side, 0.006)
    under = chain(x, y, z, UNDER)
    return smin(d, under, 0.010)


@fast
def strap_fine(x, y, z):
    s = abs(x)
    a = s - (0.100 + 0.05 * max(0.0, 1.30 - y) * 1.6)
    return strap(x, y, z) + 0.0012 * bell(abs(a) - 0.0165, 0.0014) * step(1.075, 1.09, y)


@fast
def wrap(x, y, z):
    """A thick scarf, twice round the neck, with an end that hangs down in front."""
    a = math.atan2(x, z + 0.010)
    r = math.hypot(x / 1.10, z + 0.010)
    c = math.cos(a)
    one = math.hypot((r - 0.103) * 0.80, y - 1.365 + 0.026 * c + 0.012 * math.sin(a)) - 0.0290
    two = math.hypot((r - 0.094) * 0.85, y - 1.405 + 0.012 * c - 0.016 * math.sin(a)) - 0.0255
    d = smin(one, two, 0.006)
    t = max(0.0, 1.345 - y)
    zz = 0.128 + 0.030 * step(0.0, 0.12, t) - 0.006 * step(0.2, 0.42, t)
    tail = slab(x - 0.052 - 0.05 * t, y, z, 0.0, 1.190, zz, 0.040 + 0.02 * t, 0.165, 0.0110, 0.0100)
    knot = egg(x, y, z, 0.046, 1.338, 0.126, 0.040, 0.034, 0.026)
    return smin(smin(d, tail, 0.012), knot, 0.014)


@fast
def wrap_fine(x, y, z):
    d = wrap(x, y, z)
    if y > 1.33:
        a = math.atan2(x, z + 0.010)
        r, c = math.hypot(x / 1.10, z + 0.010), math.cos(a)
        up = y - 1.365 + 0.026 * c + 0.012 * math.sin(a)
        if y - 1.386 + 0.018 * c < 0:
            p = math.atan2(up, r - 0.103)
        else:
            p = math.atan2(y - 1.405 + 0.012 * c - 0.016 * math.sin(a), r - 0.094) + 1.0
        k = 0.7 + 0.3 * math.sin(3 * a + 1)
        return d - 0.0030 * k * math.sin(5 * p + 1.2 * math.sin(2 * a)) - 0.0012 * math.sin(11 * p - 2 * a)  # gathered along its length
    s = x - 0.052 - 0.05 * max(0.0, 1.345 - y)
    d -= 0.0018 * math.sin(s * 640) * step(1.33, 1.30, y)
    return d + 0.0050 * bell(math.sin(s * 330) * 0.004, 0.0012) * step(1.055, 1.045, y)  # a fringe


@fast
def cloak_plain(x, y, z):
    """A cape from the shoulders to the knees, closed by a clasp."""
    s = math.sqrt(x * x + 1e-6)
    top_ = tube(BLOUSED, max(y, 1.16), s, z - 0.006 * step(1.2, 1.36, y), 2.35)
    top_ = smax(top_, (y + 0.40 * s - 1.424) * 0.93, 0.035) - 0.017
    return top_


# From the top: how far the cape is to the back, how wide, and how deep its waves are
HANG = np.array([(0.500, 0.285, 0.265, 0.030), (0.700, 0.262, 0.252, 0.026), (0.900, 0.236, 0.236, 0.020), (1.050, 0.212, 0.222, 0.014), (1.150, 0.190, 0.212, 0.009), (1.230, 0.165, 0.205, 0.004), (1.300, 0.135, 0.180, 0.000), (1.370, 0.094, 0.098, 0.000), (1.420, 0.090, 0.086, 0.0)])


@fast
def cloak_form(x, y, z):
    s = math.sqrt(x * x + 1e-6)
    wave = curve(HANG, y, 3) * math.cos(s / curve(HANG, y, 2) * 3 * math.pi)
    back, wide = curve(HANG, y, 1), curve(HANG, y, 2)
    d = oval(s, z, wide, 0.105 + 0.02 * step(1.35, 1.2, y), back, 2.3) - wave * step(0.02, -0.06, z)
    d = smin(d, cloak_plain(x, y, z), 0.02) if y > 1.20 else d
    d = abs(d) - 0.0034
    front = z - 0.012 - 0.075 * step(1.24, 1.345, y) - 0.05 * step(1.30, 1.37, y)  # open in front
    d = smax(d, front, 0.004)
    d = smax(d, 0.052 - math.hypot(x, z + 0.012) + 0.012 * step(1.36, 1.40, y), 0.003)
    d = smax(d, max(0.520 - y, y - neck_edge(x, z)), 0.004)
    col = abs(math.hypot(x, z + 0.012) - 0.0800 - 0.15 * max(0.0, y - 1.38)) - 0.0042  # a collar that stands
    col = smax(col, max(abs(y - 1.402) - 0.026, z - 0.050), 0.004)
    return smin(d, col, 0.008)


@fast
def neck_edge(x, z):
    return 1.392 - 0.030 * step(-0.06, 0.07, z)


@fast
def cloak(x, y, z):
    return cloak_form(x, y, z) + 0.0014 * bell(y - 0.542, 0.0016)


@fast
def clasp(x, y, z):
    d = egg(abs(x), y, z, 0.040, 1.352, 0.0890, 0.0140, 0.0140, 0.0065)
    return min(d, cone(abs(x), y, z, 0.0, 1.343, 0.1000, 0.040, 1.352, 0.0930, 0.0032, 0.0032))
