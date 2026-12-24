"""What they wear. Every garment is a field with its folds, seams and ribs in it."""
import math
import random

import numpy as np
from numba import njit

from body import AX, AY, FORE, KNEE, SHOULDER, UPPER, along, limb
from sculpt import bell, chain, cone, curve, egg, fast, fold, folds, outside, oval, slab, smax, smin, step, tube

END = UPPER + FORE


def places(field):
    """Points on a garment: `trunk(turn, y)` from its middle, turn 0 in front and 90 on their left; `sleeve(u, turn)` down the left arm, turn 0 off the body and 90 in front."""

    def trunk(turn, y, side=1):
        a = math.radians(turn)
        return outside(field, 0.0, y, 0.0, side * math.sin(a), 0.0, math.cos(a))

    def sleeve(u, turn):
        a = math.radians(turn)
        v, w = math.sin(a), math.cos(a)
        return outside(field, SHOULDER[0] + AX * u, SHOULDER[1] + AY * u, SHOULDER[2], -AY * w, AX * w, v)

    return trunk, sleeve


def smooth(points):
    """A line through a few points, as the seven that a fold has."""
    p = np.asarray(points, float)
    t = np.linspace(0, len(p) - 1, 7)
    table = np.column_stack([np.arange(len(p), dtype=float), p])
    return [[curve(table, k, 1), curve(table, k, 2)] for k in t]


mirrored = lambda points: [(-x, y, z) for x, y, z in points]


# ---------------------------------------------------------------- tops

@fast
def neckline(x, z, low, high, vee):
    """How high a collar is: `low` in front, `high` behind, and how steep its V."""
    k = step(-0.075, 0.070, z)
    front = min(low + vee * abs(x), max(low, 1.354)) if vee > 0 else low
    return high + (front - high) * k


@fast
def top(x, y, z, trunk, sleeve, hem, end, room, low, high, vee, soft):
    """A plain top on the left half: a trunk and a sleeve that melt together, open at the neck."""
    x = math.sqrt(x * x + 1e-6)
    body = tube(trunk, y, x, z - 0.006 * step(1.2, 1.36, y), 2.35)
    body = smax(body, (y + 0.40 * x - 1.424) * 0.93, 0.035)  # the shoulders go down
    u, v, w = along(x, y, z)
    d = smin(body, smax(tube(sleeve, u, v, w, 2.1), u - end, 0.005), soft)
    d = smax(d, hem - y, 0.005)
    line = neckline(x, z, low, high, vee)
    d = smax(d, (y - line) * 0.9, 0.006)
    if y > 1.2:
        d = smax(d, -smax(math.hypot(x, z + 0.012) - room, line - 0.05 - y, 0.01), 0.005)
    return d


@fast
def open_ends(x, y, z, d, trunk, sleeve, hem, end, thick):
    """Hollows the hem and the sleeve, so one sees that the cloth is thin."""
    x = abs(x)
    u, v, w = along(x, y, z)
    k = 1 / (1 - thick / 0.055)
    d = smax(d, -max(tube(sleeve, u, v * k, w * k, 2.1) / k, end - 0.022 - u), 0.002)
    k = 1 / (1 - thick / 0.13)
    return smax(d, -max(tube(trunk, y, x * k, z * k, 2.35) / k, y - hem - 0.018), 0.002)


@fast
def armhole(x, y, z, trunk, sleeve):
    """Distance to the line where the sleeve is sewn on."""
    x = abs(x)
    u, v, w = along(x, y, z)
    return tube(sleeve, u, v, w, 2.1) - tube(trunk, y, x, z, 2.35)


@fast
def ribs(angle, count, deep):
    return deep * (abs(math.sin(angle * count * 0.5)) - 0.5)


def pulled(plain, seed, end, hem, long=True, big=1.0):
    """The folds of a top: at the elbow, over the cuff, from the armpit and over the hem."""
    rnd = random.Random(seed)
    j = lambda v: rnd.uniform(-v, v)
    trunk, sleeve = places(plain)
    rows = []
    for side in (1, -1):
        m = (lambda p: p) if side > 0 else mirrored
        arms = lambda points, high, wide: rows.append(fold(m([sleeve(u, a) for u, a in smooth(points)]), high * big, wide))
        body = lambda points, high, wide: rows.append(fold([trunk(a, y, side) for a, y in smooth(points)], high * big, wide))
        if long:
            for i, u in enumerate((0.188, 0.224, 0.262, 0.302)):  # they meet in the crook of the elbow, which looks in and to the front
                lean, mid = j(0.016), 122 + j(14)
                arms([(u - 0.022 + lean, mid - 118), (u - 0.004, mid - 62), (u + 0.004, mid), (u - 0.002, mid + 62), (u - 0.022 - lean, mid + 112)], 0.0100 + j(0.002), 0.0135 + j(0.002))
            for i in range(5):  # cloth that piles up over the cuff
                a, u = i * 75 + j(20), end - 0.075 - (i % 2) * 0.030 + j(0.006)
                arms([(u - 0.016, a - 80), (u - 0.004, a - 38), (u + 0.006, a), (u - 0.004, a + 38), (u - 0.018, a + 80)], 0.0092 + j(0.002), 0.0125)
            for u0, a0, u1, a1 in ((0.02, 80, 0.17, 128), (0.03, 28, 0.19, 78), (0.02, -75, 0.17, -128), (0.05, -30, 0.20, -72)):  # pulled from the shoulder
                arms([(u0 + j(0.01), a0 + j(8)), ((u0 + u1) / 2, (a0 + a1) / 2 + 10), (u1 + j(0.02), a1 + j(8))], 0.0085, 0.0150)
        else:
            for u0, a0, u1, a1 in ((0.02, 75, end - 0.02, 105), (0.04, 25, end - 0.01, 52), (0.02, -72, end - 0.02, -112), (0.05, -25, end - 0.01, -50), (0.07, 175, end - 0.01, 160)):
                arms([(u0 + j(0.01), a0 + j(8)), ((u0 + u1) / 2, (a0 + a1) / 2 + 8), (u1, a1 + j(8))], 0.0085, 0.0145)
        for points, high in (([(52, 1.265), (40, 1.215), (24, 1.160), (10, 1.115)], 0.0095), ([(62, 1.235), (54, 1.165), (40, 1.090), (28, 1.035)], 0.0095), ([(74, 1.200), (73, 1.120), (64, 1.030), (56, 0.965)], 0.0085),
                             ([(128, 1.265), (142, 1.210), (160, 1.150), (176, 1.110)], 0.0095), ([(116, 1.225), (124, 1.150), (138, 1.070), (150, 1.010)], 0.0095), ([(100, 1.190), (102, 1.100), (110, 1.010), (118, 0.96)], 0.0085)):  # from the armpit
            body([(a + j(4), y + j(0.012)) for a, y in points], high + j(0.002), 0.0175 + j(0.003))
        for i, a in enumerate((20, 46, 72, 98, 124, 150)):  # the bag over the hem
            a += j(8)
            y = hem + (0.100 if i % 2 else 0.080) + j(0.008)
            body([(a - 26, y + 0.022), (a - 10, y), (a + 6, y - 0.004), (a + 24, y + 0.020)], 0.0085, 0.0145)
    return np.array(rows)


# The trunk: height, half width, front, back. The sleeve: how far down the arm, half width, to the body's front, to the outside
LOOSE = np.array([(0.835, 0.181, 0.124, 0.131), (0.900, 0.178, 0.122, 0.127), (0.985, 0.168, 0.117, 0.113), (1.085, 0.166, 0.119, 0.107), (1.180, 0.174, 0.124, 0.112), (1.255, 0.175, 0.116, 0.115), (1.315, 0.154, 0.095, 0.103), (1.360, 0.112, 0.076, 0.088), (1.410, 0.080, 0.066, 0.076)])
SHORT = np.array([(-0.06, 0.054, 0.056, 0.056), (0.0, 0.064, 0.062, 0.066), (0.08, 0.063, 0.058, 0.064), (0.150, 0.064, 0.058, 0.061), (0.195, 0.066, 0.060, 0.062)])
BLOUSED = np.array([(0.855, 0.166, 0.110, 0.121), (0.868, 0.169, 0.113, 0.124), (0.902, 0.170, 0.114, 0.125), (0.922, 0.188, 0.131, 0.140), (0.950, 0.191, 0.134, 0.141), (1.000, 0.181, 0.128, 0.127), (1.085, 0.172, 0.123, 0.114),
                    (1.180, 0.178, 0.126, 0.116), (1.255, 0.178, 0.117, 0.118), (1.315, 0.156, 0.095, 0.104), (1.360, 0.112, 0.076, 0.088), (1.410, 0.080, 0.066, 0.076)])
LONG = np.array([(-0.06, 0.056, 0.058, 0.058), (0.0, 0.068, 0.066, 0.070), (0.08, 0.066, 0.062, 0.070), (0.18, 0.060, 0.058, 0.062), (0.265, 0.058, 0.056, 0.057), (0.34, 0.057, 0.055, 0.056), (0.415, 0.058, 0.055, 0.056),
                 (0.445, 0.055, 0.052, 0.053), (0.462, 0.0375, 0.0345, 0.0350), (0.478, 0.0360, 0.0330, 0.0335), (0.508, 0.0350, 0.0320, 0.0325)])


# A T-shirt
@fast
def tee_plain(x, y, z):
    return top(x, y, z, LOOSE, SHORT, 0.835, 0.186, 0.064, 1.352, 1.396, 0.0, 0.035)


TEE_FOLDS = pulled(tee_plain, 3, 0.186, 0.80, False)


@fast
def collar(x, y, z, room, low, high, vee, thick, tall):
    """A knitted band round the neck."""
    line = neckline(x, z, low, high, vee)
    a = abs(math.hypot(x, z + 0.012) - room - thick * 0.6)
    return math.hypot(max(0.0, a - thick * 0.35), max(0.0, abs(y - line + tall * 0.4) - tall * 0.5)) - thick * 0.65


@fast
def tee_form(x, y, z):
    d = tee_plain(x, y, z)
    if d > 0.03:
        return d
    return open_ends(x, y, z, d - folds(x, y, z, TEE_FOLDS), LOOSE, SHORT, 0.835, 0.186, 0.004)


@fast
def tee(x, y, z):
    d = tee_form(x, y, z)
    if d > 0.03:
        return d
    u, v, w = along(abs(x), y, z)
    d += 0.0010 * (bell(y - 0.853, 0.0011) + bell(u - 0.168, 0.0011) * step(0.02, 0.01, tube(SHORT, u, v, w, 2.1)))
    d += 0.0015 * bell(armhole(x, y, z, LOOSE, SHORT), 0.0016) * step(1.14, 1.18, y)
    return d


@fast
def tee_collar(x, y, z):
    return collar(x, y, z, 0.064, 1.352, 1.396, 0.0, 0.0065, 0.017)


@fast
def tee_collar_fine(x, y, z):
    return tee_collar(x, y, z) - ribs(math.atan2(x, z), 110, 0.0010)


# A hoodie
@fast
def hood(x, y, z):
    """The hood, folded on the back: a soft bag with a thick edge that comes round the neck and meets in front."""
    a = math.atan2(x, -z - 0.010)  # 0 behind
    k = 0.5 + 0.5 * math.cos(a)  # 1 behind, 0 in front
    r = math.hypot(x, z + 0.010)
    y0 = 1.402 - 0.060 * (1 - k) ** 1.3 - 0.004 * k
    edge = math.hypot(r - 0.074 - 0.014 * k, (y - y0) * 0.85) - 0.0125 - 0.006 * k
    bag = math.hypot((r - 0.092 - 0.034 * k) * 0.95, (y - y0 + 0.030 + 0.010 * k) * 0.72) - 0.012 - 0.022 * k ** 1.3
    bag = smin(bag, egg(x, y, z, 0, 1.322, -0.132, 0.084 - 0.25 * max(0.0, 1.32 - y), 0.080, 0.034), 0.030)
    return smin(edge, bag, 0.006)


@fast
def hoodie_plain(x, y, z):
    d = top(x, y, z, BLOUSED, LONG, 0.855, 0.508, 0.060, 1.345, 1.385, 0.0, 0.045)
    return smin(d, hood(abs(x), y, z), 0.008) if y > 1.18 else d


def hoodie_folds():
    rows = list(pulled(hoodie_plain, 11, 0.508, 0.855))
    for side in (1, -1):
        behind = lambda points, high, wide: rows.append(fold([outside(hoodie_plain, 0, 1.33, -0.03, side * a, b, -1.0) for a, b in smooth(points)], high, wide))
        behind([(0.05, -0.45), (0.45, -0.25), (0.75, 0.10), (0.85, 0.4)], -0.0080, 0.0085)
        behind([(0.03, -0.12), (0.35, 0.02), (0.6, 0.30)], -0.0075, 0.0085)
    return np.array(rows)


HOODIE_FOLDS = hoodie_folds()


@fast
def pocket(x, y):
    """Inside the pouch in front: how far from its edge."""
    slope = 0.112 - 0.62 * max(0.0, y - 0.955)
    return min(min(slope - abs(x), 1.055 - y), y - 0.914)


@fast
def ribbed(x, y, z, d, hem, end, trunk, sleeve):
    """Knitted bands at the hem and the cuffs."""
    u, v, w = along(abs(x), y, z)
    if y < hem + 0.050 and abs(x) < 0.2:
        return d - ribs(math.atan2(x, z), 130, 0.0024) * step(hem + 0.050, hem + 0.044, y)
    if u > end - 0.050 and x * x > 0.04:
        return d - ribs(math.atan2(v, w), 40, 0.0022) * step(end - 0.048, end - 0.042, u)
    return d


@fast
def hoodie_form(x, y, z):
    d = hoodie_plain(x, y, z)
    if d > 0.03:
        return d
    d -= folds(x, y, z, HOODIE_FOLDS)
    if z > 0 and 0.90 < y < 1.07 and abs(x) < 0.13:
        d -= 0.0046 * step(-0.001, 0.003, pocket(x, y))
    return d


@fast
def hoodie(x, y, z):
    d = hoodie_form(x, y, z)
    if d > 0.03:
        return d
    d = ribbed(x, y, z, d, 0.855, 0.508, BLOUSED, LONG)
    if z > 0 and 0.90 < y < 1.07 and abs(x) < 0.13:
        d += 0.0012 * bell(pocket(x, y) - 0.0080, 0.0012)
    if 1.14 < y < 1.345:
        d += 0.0016 * bell(armhole(x, y, z, BLOUSED, LONG), 0.0018)
    d += 0.0060 * bell(x - 0.004 - 0.12 * (y - 1.34), 0.0028) * step(1.305, 1.325, y) * step(0.03, 0.05, z)  # the sides of the hood meet in front
    return d


# A sweater with cables, thick, with a collar that is folded over
CHUNKY = BLOUSED * np.array([1, 1.03, 1.04, 1.04])
WARM = LONG * np.array([1, 1.03, 1.03, 1.03])


@fast
def sweater_plain(x, y, z):
    return top(x, y, z, CHUNKY, WARM, 0.855, 0.508, 0.062, 1.372, 1.400, 0.0, 0.050)


SWEATER_FOLDS = pulled(sweater_plain, 23, 0.508, 0.855, True, 0.85)


@fast
def sweater_form(x, y, z):
    d = sweater_plain(x, y, z)
    return d if d > 0.03 else d - folds(x, y, z, SWEATER_FOLDS)


@fast
def cable(x, y, wide, long):
    """Two cords that wind round each other, going up."""
    t = 2 * math.pi * y / long
    a = math.exp(-((x - wide * math.sin(t)) / (wide * 0.72)) ** 2) * (1 + 0.45 * math.cos(t))
    b = math.exp(-((x + wide * math.sin(t)) / (wide * 0.72)) ** 2) * (1 - 0.45 * math.cos(t))
    return max(a, b)


@fast
def sweater(x, y, z):
    d = sweater_form(x, y, z)
    if d > 0.03:
        return d
    s = abs(x)
    d = ribbed(x, y, z, d, 0.855, 0.508, CHUNKY, WARM)
    hole = armhole(x, y, z, CHUNKY, WARM)
    if y > 0.905 and hole > 0:
        k = step(0.905, 0.93, y) * step(0.0, 0.012, hole) * step(1.36, 1.33, y)
        d -= 0.0052 * k * (cable(s - 0.062, y, 0.0105, 0.062) + 0.8 * cable(x, y + 0.02, 0.0140, 0.090))
        d += 0.0028 * k * (bell(s - 0.062, 0.0230) - bell(s - 0.062, 0.018) + bell(s - 0.034, 0.0022) + bell(s - 0.090, 0.0022))
    elif hole < 0:
        u, v, w = along(s, y, z)
        d -= 0.0046 * cable(v, u, 0.0105, 0.062) * step(0.02, 0.05, u) * step(0.452, 0.43, u) * step(0.0, 0.01, w)
    return d + 0.0022 * bell(hole, 0.0022) * step(1.14, 1.18, y)


@fast
def sweater_collar(x, y, z):
    line = neckline(x, z, 1.372, 1.400, 0.0) + 0.012
    r = math.hypot(x, z + 0.012) - 0.0665 - 0.010 * step(0.02, -0.02, y - line)
    return smax(abs(r) - 0.0070, abs(y - line) - 0.021, 0.010)


@fast
def sweater_collar_fine(x, y, z):
    return sweater_collar(x, y, z) - ribs(math.atan2(x, z), 64, 0.0024)


# A football shirt
AIRY = SHORT * np.array([1.06, 1.05, 1.06, 1.04])


@fast
def jersey_plain(x, y, z):
    return top(x, y, z, LOOSE, AIRY, 0.830, 0.202, 0.064, 1.318, 1.394, 0.85, 0.040)


JERSEY_FOLDS = pulled(jersey_plain, 31, 0.202, 0.80, False, 0.9)


@fast
def jersey_form(x, y, z):
    d = jersey_plain(x, y, z)
    if d > 0.03:
        return d
    return open_ends(x, y, z, d - folds(x, y, z, JERSEY_FOLDS), LOOSE, AIRY, 0.830, 0.202, 0.004)


@fast
def jersey_fine(x, y, z):
    d = jersey_form(x, y, z)
    if d > 0.03:
        return d
    u, v, w = along(abs(x), y, z)
    d += 0.0010 * (bell(y - 0.847, 0.0011) + bell(u - 0.186, 0.0011) * step(0.02, 0.01, tube(AIRY, u, v, w, 2.1)))
    return d + 0.0010 * bell(z + 0.006, 0.0012) * step(1.17, 1.15, y)


@fast
def jersey_body(x, y, z):
    return smax(jersey_form(x, y, z), -armhole(x, y, z, LOOSE, AIRY) - 0.001, 0.0008)


@fast
def jersey_sleeves(x, y, z):
    return smax(jersey_form(x, y, z), armhole(x, y, z, LOOSE, AIRY) - 0.001, 0.0008)


@fast
def jersey_collar(x, y, z):
    line = neckline(x, z, 1.318, 1.394, 0.85)
    a = abs(math.hypot(x, z + 0.012) - 0.068)
    return math.hypot(max(0.0, a - 0.002), max(0.0, abs(y - line + 0.004) * 0.85 - 0.008)) - 0.0040


# A college jacket: leather sleeves, press studs, a knitted collar
@fast
def jacket_plain(x, y, z):
    return top(x, y, z, CHUNKY, WARM, 0.860, 0.508, 0.066, 1.350, 1.400, 0.35, 0.040)


JACKET_FOLDS = pulled(jacket_plain, 47, 0.508, 0.860, True, 0.95)


@fast
def jacket_form(x, y, z):
    d = jacket_plain(x, y, z)
    if d > 0.03:
        return d
    d -= folds(x, y, z, JACKET_FOLDS)
    if z > 0.03 and y > 0.86:
        d -= 0.0030 * step(-0.0165, -0.0145, x) * step(0.0165, 0.0145, x)  # the edge with the studs lies over the other
    return d


@fast
def jacket_fine(x, y, z):
    d = jacket_form(x, y, z)
    if d > 0.03:
        return d
    s = abs(x)
    d = ribbed(x, y, z, d, 0.860, 0.508, CHUNKY, WARM)
    if z > 0.03:
        d += 0.0010 * (bell(s - 0.0115, 0.0010) + bell(y - 0.918, 0.001) * step(0.02, 0.03, s) * step(0.13, 0.12, s))
        a, b = (s - 0.112) * 0.80 + (y - 1.000) * 0.60, (y - 1.000) * 0.80 - (s - 0.112) * 0.60  # pockets with a welt
        e = max(abs(a) - 0.010, abs(b) - 0.052)
        d -= 0.0030 * step(0.0014, -0.0006, e)
        d += 0.0045 * bell(a + 0.0010, 0.0014) * step(0.047, 0.044, abs(b))
    return d + 0.0022 * bell(armhole(x, y, z, CHUNKY, WARM), 0.0020) * step(1.14, 1.18, y)


@fast
def jacket_body(x, y, z):
    return smax(smax(jacket_form(x, y, z), -armhole(x, y, z, CHUNKY, WARM) - 0.001, 0.0008), 0.912 - y, 0.0008)


@fast
def jacket_sleeves(x, y, z):
    u, v, w = along(abs(x), y, z)
    return smax(smax(jacket_form(x, y, z), armhole(x, y, z, CHUNKY, WARM) - 0.001, 0.0008), u - 0.459, 0.0008)


@fast
def jacket_bands(x, y, z):
    u, v, w = along(abs(x), y, z)
    return smax(jacket_form(x, y, z), min(y - 0.9125, 0.4585 - u if abs(x) > 0.3 else 9.0), 0.0008)


@fast
def jacket_collar(x, y, z):
    line = neckline(x, z, 1.350, 1.400, 0.35) + 0.010
    r = abs(math.hypot(x, z + 0.012) - 0.0715 - 0.25 * (line - y))
    d = smax(r - 0.0055, abs(y - line) - 0.019, 0.008)
    return smax(d, 0.007 - abs(x) - 0.5 * (y - line + 0.02) if z > 0 else -9.0, 0.004)


@fast
def jacket_collar_fine(x, y, z):
    return jacket_collar(x, y, z) - ribs(math.atan2(x, z), 80, 0.0018)


STUDS = [outside(jacket_form, 0.0, y, 0.0, 0.0, 0.0, 1.0) for y in (0.885, 0.965, 1.045, 1.125, 1.205, 1.285)]
STUDS = np.array(STUDS)


@fast
def studs(x, y, z):
    d = 9.0
    for p in STUDS:
        d = min(d, egg(x, y, z, p[0], p[1], p[2], 0.0082, 0.0082, 0.0042))
    return d


# Dungarees, over a T-shirt that is tucked in
@fast
def bib_shell(x, y, z):
    s = math.sqrt(x * x + 1e-6)
    d = tee_plain(x, y, z) - 0.0035
    return smin(d, tube(HIPS, y, s, z, 2.35), 0.02) if y < 1.10 else d


HIPS = np.array([(0.800, 0.150, 0.088, 0.106), (0.825, 0.163, 0.102, 0.120), (0.870, 0.170, 0.110, 0.126), (0.930, 0.171, 0.115, 0.120), (0.990, 0.170, 0.118, 0.116), (1.040, 0.160, 0.110, 0.108)])


@fast
def bib_edge(x, y, z):
    """Where the cloth of the bib is, seen from the front and from the back."""
    s = abs(x)
    low = y - 0.995
    if z > 0:
        panel = max(s - 0.098 + 0.10 * max(0.0, y - 1.0), y - 1.205)
        strap = max(abs(s - 0.078) - 0.0155, 1.19 - y)
    else:
        panel = max(s - 0.105 + 0.62 * max(0.0, y - 0.99), y - 1.10)
        c = 0.052 + (y - 1.10) * 0.115
        strap = max(abs(s - c) - 0.0155, 1.02 - y)
    return smin(low, smin(panel, strap, 0.006), 0.03)


@fast
def bib_form(x, y, z):
    d = abs(bib_shell(x, y, z)) - 0.0036
    d = smax(d, bib_edge(x, y, z), 0.003)
    return smax(d, 0.812 - y, 0.004)


@fast
def bib(x, y, z):
    d = bib_form(x, y, z)
    if d > 0.02:
        return d
    e = bib_edge(x, y, z)
    d += 0.0010 * bell(e + 0.0060, 0.0011)
    if z > 0:
        q = min(min(0.062 - abs(x), 1.165 - y), y - 1.060)
        d -= 0.0026 * step(-0.001, 0.001, q)
        d += 0.0009 * (bell(q - 0.0050, 0.0010) + bell(x - 0.018, 0.001) * step(0.0, 0.002, q))
    d += 0.0012 * bell(y - 0.985, 0.0012) + 0.0010 * bell(y - 0.955, 0.0011)
    return d


BUCKLES = np.array([outside(bib_shell, side * 0.078, 1.196, 0.0, 0.0, 0.0, 1.0) for side in (1, -1)])


@fast
def buckles(x, y, z):
    d = 9.0
    for p in BUCKLES:
        a = slab(x, y, z, p[0], p[1] + 0.004, p[2] + 0.003, 0.0185, 0.0165, 0.0030, 0.0028)
        d = min(d, smax(a, -slab(x, y, z, p[0], p[1] + 0.006, p[2], 0.0130, 0.0070, 0.02, 0.002), 0.001))
        d = min(d, egg(x, y, z, p[0], p[1] - 0.010, p[2] + 0.005, 0.0070, 0.0070, 0.0040))
    return d


# ---------------------------------------------------------------- jeans

SEAT = np.array([(0.74, 0.105, 0.055, 0.070), (0.775, 0.146, 0.080, 0.098), (0.81, 0.158, 0.096, 0.116), (0.86, 0.160, 0.102, 0.119), (0.91, 0.152, 0.100, 0.108), (0.955, 0.140, 0.094, 0.097), (0.985, 0.135, 0.092, 0.092), (1.0, 0.134, 0.091, 0.091)])
# Height, half width, front, back, the middle: x, z
LEG = np.array([(0.062, 0.0640, 0.066, 0.071, 0.104, -0.008), (0.090, 0.0650, 0.068, 0.073, 0.104, -0.008), (0.150, 0.0640, 0.066, 0.070, 0.104, -0.008), (0.260, 0.0620, 0.062, 0.068, 0.103, -0.006), (0.380, 0.0620, 0.062, 0.066, 0.102, -0.002),
                (0.470, 0.0630, 0.066, 0.063, 0.100, 0.002), (0.580, 0.0690, 0.071, 0.069, 0.098, 0.002), (0.700, 0.0770, 0.080, 0.082, 0.094, 0.001), (0.800, 0.0810, 0.085, 0.096, 0.088, -0.002), (0.880, 0.076, 0.080, 0.092, 0.080, -0.004)])


@fast
def leg(x, y, z, t):
    return tube(t, y, x - curve(t, y, 4), z - curve(t, y, 5), 2.15)


@fast
def jeans_plain(x, y, z):
    x = math.sqrt(x * x + 1e-6)
    d = smin(smax(leg(x, y, z, LEG), y - 0.86, 0.03), smax(tube(SEAT, y, x, z, 2.3), 0.775 - y, 0.03), 0.020)
    d = smax(d, y - 0.985, 0.005)
    d = smax(d, 0.066 - y, 0.005)
    hollow = tube(LEG, y, (x - 0.104) * 1.13, (z + 0.008) * 1.13, 2.15) / 1.13
    return smax(d, -max(hollow, y - 0.105), 0.003)


def leg_folds(plain, table, seed, shoe):
    """Behind the knee, on the shoe, from the crotch and under the seat."""
    rnd = random.Random(seed)
    j = lambda v: rnd.uniform(-v, v)
    rows = []

    def on(side, y, turn):
        a = math.radians(turn)
        i = curve(table, y, 4), curve(table, y, 5)
        p = outside(plain, i[0], y, i[1], math.sin(a), 0.0, math.cos(a))
        return (side * p[0], p[1], p[2])

    for side in (1, -1):
        put = lambda points, high, wide: rows.append(fold([on(side, y, a) for y, a in smooth(points)], high * 1.7, wide * 1.15))
        for i, y in enumerate((0.555, 0.525, 0.495, 0.462, 0.430, 0.395)):  # behind the knee
            lean = j(0.012)
            put([(y + 0.022 + lean, 95 + j(10)), (y + 0.004, 140), (y - 0.004, 180 + j(10)), (y + 0.004, 220), (y + 0.022 - lean, 268 + j(10))], 0.0050 + j(0.001), 0.0110 + j(0.002))
        for i in range(shoe[0]):  # piled up on the shoe
            y, a = shoe[1] + (i % 5) * 0.026 + j(0.006), i * 67 + j(20)
            put([(y + 0.012 + j(0.006), a - 62), (y - 0.003, a - 20), (y, a + 25), (y + 0.014 + j(0.006), a + 62)], 0.0056 - (i % 5) * 0.0005, 0.0110 + j(0.002))
        for points, high in (([(0.832, -40), (0.812, 0), (0.800, 42)], 0.0050), ([(0.800, -48), (0.775, -8), (0.758, 36)], 0.0050), ([(0.765, -58), (0.728, -20), (0.705, 20)], 0.0042),
                             ([(0.775, 215), (0.755, 180), (0.750, 140)], 0.0060), ([(0.745, 225), (0.722, 180), (0.722, 135)], 0.0045), ([(0.70, 60), (0.62, 74), (0.56, 80)], 0.0035), ([(0.68, -70), (0.60, -64), (0.55, -40)], 0.0035)):  # from the crotch, and under the seat
            put([(y + j(0.006), a + j(5)) for y, a in points], high, 0.0120)
        for y, a in ((0.515, 0), (0.440, 8)):
            put([(y + 0.01, a - 55), (y, a), (y + 0.012, a + 55)], 0.0028, 0.0120)
    return np.array(rows)


JEANS_FOLDS = leg_folds(jeans_plain, LEG, 5, (10, 0.112))


@fast
def patch(x, y, cx, w, top, low):
    """Inside a back pocket: how far from its edge."""
    x = abs(x - cx)
    return min(min(w - x, top - y), y - low - 0.016 + 0.4 * (w - x) - 0.4 * w + 0.016)


@fast
def jeans_form(x, y, z):
    d = jeans_plain(x, y, z)
    if d > 0.03:
        return d
    if y < 0.90:
        d -= folds(x, y, z, JEANS_FOLDS)
    return d - 0.0030 * step(0.941, 0.945, y)  # the waistband


@fast
def jeans(x, y, z):
    s = abs(x)
    d = jeans_form(x, y, z)
    if d > 0.03:
        return d
    d += 0.0010 * bell(y - 0.0885, 0.0012)  # the hem
    lx, lz = s - curve(LEG, y, 4), z - curve(LEG, y, 5)
    if y < 0.93:
        out = 0.0011 * bell(lz + 0.004, 0.0014) * (1.0 if lx > 0 and y > 0.09 else 0.0)  # the seam outside, and the one inside
        d += out + 0.0011 * bell(lz + 0.004, 0.0014) * (1.0 if lx < 0 and y < 0.77 else 0.0)
    if z < 0 and y > 0.76:
        e = patch(s, y, 0.076, 0.040, 0.885, 0.795)
        d -= 0.0028 * step(-0.001, 0.0015, e)
        d += 0.0009 * bell(e - 0.0060, 0.0010)
        yoke = y - 0.905 - 0.10 * s
        d += 0.0013 * bell(yoke, 0.0013) * step(0.942, 0.938, y)
        d += 0.0016 * bell(x, 0.0014)
    if z > 0 and y > 0.80:
        d += 0.0016 * bell(x - 0.002, 0.0014) * step(0.942, 0.938, y)
        j_ = math.hypot(max(0.0, x - 0.002), max(0.0, 0.862 - y)) - 0.030
        if x > 0 and y > 0.835:
            d += 0.0010 * bell(j_, 0.0011) * step(0.942, 0.938, y)
        e = math.hypot((s - 0.150) / 0.062, (y - 0.945) / 0.052) - 1  # front pockets
        d += 0.0022 * bell(e * 0.055, 0.0018) * step(0.942, 0.938, y)
        d += 0.0009 * bell(e * 0.055 + -0.006, 0.0011) * step(0.942, 0.938, y)
    return d


# Tracksuit trousers: narrow at the ankle, with a knitted cuff and a cord at the waist
SPORT = np.array([(0.082, 0.0430, 0.047, 0.051, 0.103, -0.010), (0.118, 0.0440, 0.048, 0.052, 0.103, -0.010), (0.132, 0.0580, 0.062, 0.067, 0.103, -0.009), (0.170, 0.0600, 0.063, 0.070, 0.103, -0.008), (0.260, 0.0590, 0.060, 0.069, 0.103, -0.006), (0.380, 0.0610, 0.061, 0.067, 0.102, -0.002),
                  (0.470, 0.0640, 0.067, 0.064, 0.100, 0.002), (0.580, 0.0710, 0.073, 0.071, 0.098, 0.002), (0.700, 0.0790, 0.082, 0.084, 0.094, 0.001), (0.800, 0.0820, 0.087, 0.098, 0.088, -0.002), (0.880, 0.076, 0.080, 0.092, 0.080, -0.004)])


@fast
def joggers_plain(x, y, z):
    x = math.sqrt(x * x + 1e-6)
    d = smin(smax(leg(x, y, z, SPORT), y - 0.86, 0.03), smax(tube(SEAT, y, x, z, 2.3), 0.775 - y, 0.03), 0.022)
    return smax(smax(d, y - 0.985, 0.005), 0.084 - y, 0.006)


JOGGER_FOLDS = leg_folds(joggers_plain, SPORT, 9, (8, 0.150))


@fast
def joggers_form(x, y, z):
    d = joggers_plain(x, y, z)
    return d if d > 0.03 or y > 0.90 else d - folds(x, y, z, JOGGER_FOLDS)


@fast
def joggers(x, y, z):
    d = joggers_form(x, y, z)
    if d > 0.03:
        return d
    s = abs(x)
    lx, lz = s - curve(SPORT, y, 4), z - curve(SPORT, y, 5)
    if y < 0.125:
        d -= ribs(math.atan2(lx, lz), 44, 0.0022) * step(0.125, 0.119, y)
    if y > 0.94:
        d -= ribs(math.atan2(x, z), 80, 0.0024) * step(0.940, 0.946, y)
    e = math.hypot((s - 0.158) / 0.050, (y - 0.930) / 0.105) - 1
    if z > 0:
        d += 0.0024 * bell(e * 0.05, 0.0018) * step(0.938, 0.93, y)
    d += 0.0010 * bell(lx + 0.004, 0.0012) * (1.0 if z > 0 and 0.13 < y < 0.80 else 0.0)  # a crease sewn down the front
    return d


@fast
def jogger_stripes(x, y, z):
    """Two bands down the outside."""
    s = abs(x)
    lz = z - curve(SPORT, y, 5)
    d = abs(joggers_form(x, y, z) - 0.0002) - 0.0014
    e = max(abs(abs(lz + 0.002) - 0.0095) - 0.0058, max(y - 0.930, 0.131 - y))
    return smax(smax(d, e, 0.001), 0.10 - s, 0.002)


# Shorts to just over the knee
WIDE = np.array([(0.505, 0.0860, 0.088, 0.088, 0.106, 0.001), (0.580, 0.0850, 0.088, 0.088, 0.104, 0.001), (0.700, 0.0840, 0.088, 0.092, 0.097, 0.001), (0.800, 0.0830, 0.088, 0.100, 0.089, -0.002), (0.880, 0.076, 0.080, 0.092, 0.080, -0.004)])


@fast
def shorts_plain(x, y, z):
    x = math.sqrt(x * x + 1e-6)
    d = smin(smax(leg(x, y, z, WIDE), y - 0.86, 0.03), smax(tube(SEAT, y, x, z, 2.3), 0.775 - y, 0.03), 0.022)
    return smax(smax(d, y - 0.985, 0.005), 0.520 - y, 0.005)


def shorts_folds():
    rnd = random.Random(8)
    j = lambda v: rnd.uniform(-v, v)
    rows = []
    for side in (1, -1):
        def on(y, turn):
            a = math.radians(turn)
            p = outside(shorts_plain, curve(WIDE, y, 4), y, 0.0, math.sin(a), 0.0, math.cos(a))
            return (side * p[0], p[1], p[2])
        for points, high in (([(0.835, -42), (0.815, 0), (0.802, 45)], 0.0090), ([(0.800, -50), (0.770, -8), (0.752, 38)], 0.0085), ([(0.765, -40), (0.690, -20), (0.600, -8)], 0.0085), ([(0.77, 40), (0.67, 34), (0.56, 44)], 0.0085), ([(0.78, 85), (0.68, 92), (0.56, 84)], 0.0070),
                             ([(0.775, 215), (0.752, 180), (0.750, 140)], 0.0095), ([(0.74, 200), (0.64, 186), (0.55, 192)], 0.0085), ([(0.74, 142), (0.65, 150), (0.55, 140)], 0.0085), ([(0.76, 240), (0.66, 250), (0.55, 236)], 0.0075)):
            rows.append(fold([on(y + j(0.006), a + j(6)) for y, a in smooth(points)], high, 0.0150))
    return np.array(rows)


SHORTS_FOLDS = shorts_folds()


@fast
def shorts_form(x, y, z):
    d = shorts_plain(x, y, z)
    if d > 0.03:
        return d
    if y < 0.90:
        d -= folds(x, y, z, SHORTS_FOLDS)
    s = abs(x)
    hollow = tube(WIDE, y, (s - 0.106) * 1.06, z * 1.06, 2.15) / 1.06
    return smax(d, -max(hollow, y - 0.555), 0.002)


@fast
def shorts(x, y, z):
    d = shorts_form(x, y, z)
    if d > 0.03:
        return d
    s = abs(x)
    d += 0.0011 * bell(y - 0.543, 0.0012) + 0.0010 * bell(z + 0.002, 0.0013) * (1.0 if s > 0.12 and y < 0.94 else 0.0)
    if y > 0.94:
        d -= ribs(math.atan2(x, z), 80, 0.0024) * step(0.940, 0.946, y)
    e = math.hypot((s - 0.158) / 0.050, (y - 0.930) / 0.105) - 1
    if z > 0:
        d += 0.0024 * bell(e * 0.05, 0.0018) * step(0.938, 0.93, y)
        d += 0.0014 * bell(x, 0.0014) * step(0.938, 0.93, y)
    q = min(min(0.050 - abs(z + 0.004), 0.705 - y), y - 0.600) if s > 0.12 else -1.0  # a pocket on the leg
    d -= 0.0040 * step(-0.001, 0.002, q)
    return d + 0.0012 * (bell(q - 0.0060, 0.0011) + bell(y - 0.678, 0.0013) * step(0.0, 0.002, q))


# Tight sports shorts, worn under every skirt
@fast
def sports_form(x, y, z):
    s = math.sqrt(x * x + 1e-6)
    d = smin(smax(limb(s, y, z) - 0.0050, y - 0.88, 0.03), smax(tube(SEAT, y, s, z, 2.3) + 0.0060, 0.778 - y, 0.03), 0.020)
    return smax(smax(d, y - 0.870, 0.004), 0.597 - y, 0.003)


@fast
def sports(x, y, z):
    d = sports_form(x, y, z)
    return d + 0.0012 * bell(y - 0.612, 0.0013) + 0.0009 * bell(math.hypot(z + 0.004, 0.0), 0.0013) * (1.0 if abs(x) > 0.10 else 0.0)


# A pleated skirt to the knee
FLARE = np.array([(0.520, 0.226, 0.196, 0.202), (0.640, 0.208, 0.172, 0.178), (0.760, 0.186, 0.142, 0.150), (0.860, 0.164, 0.112, 0.122), (0.930, 0.146, 0.098, 0.102), (0.985, 0.136, 0.093, 0.094)])
PLEATS = 22


@fast
def skirt_form(x, y, z):
    k = step(0.955, 0.74, y)
    a = math.atan2(x, z * 1.15) / (2 * math.pi) * PLEATS
    t = a - math.floor(a)
    out = (0.016 * (t if t < 0.80 else (1 - t) * 4) - 0.006) * k  # each pleat lies over the next
    d = (tube(FLARE, y, x, z, 2.1) - out) * 0.86
    d = smax(smax(d, y - 0.985, 0.004), 0.545 - y, 0.003)
    inside = tube(FLARE, y, x, z, 2.1) - out + 0.007
    return smax(d, -max(inside, y - 0.72), 0.002)


@fast
def skirt(x, y, z):
    d = skirt_form(x, y, z)
    if d > 0.03:
        return d
    d += 0.0010 * bell(y - 0.565, 0.0011) + 0.0016 * bell(y - 0.940, 0.0016)
    a = math.atan2(x, z * 1.15) / (2 * math.pi) * PLEATS
    t = a - math.floor(a)
    return d + 0.0040 * bell((t - 0.93) * 0.045, 0.0022) * step(0.945, 0.90, y)


# ---------------------------------------------------------------- shoes

# From the heel to the toe (z going up): half width, height of the upper, sideways
SHAPE = np.array([(-0.092, 0.020, 0.066, 0.0), (-0.080, 0.034, 0.088, 0.0), (-0.050, 0.0400, 0.100, 0.0), (-0.010, 0.0400, 0.106, 0.001), (0.025, 0.0410, 0.096, 0.004), (0.065, 0.0455, 0.078, 0.008), (0.105, 0.0490, 0.064, 0.012), (0.142, 0.0455, 0.056, 0.015), (0.166, 0.0330, 0.050, 0.016), (0.180, 0.018, 0.042, 0.016)])


@fast
def upper(x, y, z, high, room):
    """The shoe over the sole: a foot with an ankle, up to `high`."""
    cx = 0.102 + curve(SHAPE, z, 3)
    w, h = curve(SHAPE, z, 1), curve(SHAPE, z, 2)
    d = oval(x - cx, y - 0.016, w, max(0.01, h - 0.016), 0.05, 2.3)
    d = smax(d, max(-0.088 - z, z - 0.176), 0.020)
    a = oval(x - 0.102, z + 0.026 + 0.10 * (y - 0.1), 0.040 + room, 0.052 + room, 0.058 + room, 2.2)
    return smin(d, smax(a, max(y - high, 0.05 - y), 0.004), 0.030)


@fast
def outline(x, z, grow):
    """A sole from above."""
    cx = 0.102 + curve(SHAPE, z, 3)
    k = (curve(SHAPE, z, 1) + grow)
    d = (abs(x - cx) - k) * 0.85
    toe = math.hypot(x - 0.1175, (z - 0.139) * 1.0) - 0.0445 - grow
    heel = math.hypot(x - 0.102, z + 0.050) - 0.0410 - grow
    if z > 0.139:
        return toe
    return heel if z < -0.050 else d


@fast
def sole(x, y, z, thick, grow, lift):
    """A sole that comes up a little at the toe."""
    up = lift * step(0.09, 0.20, z) ** 2
    return smax(outline(x, z, grow), max(up - y, y - thick - up * 0.7 - 0.004 * step(0.0, -0.08, z)), 0.007)


@fast
def rim(x, y, z, high, room, deep):
    """The hole for the leg."""
    return max(oval(x - 0.102, z + 0.026 + 0.10 * (y - 0.1), 0.034 + room, 0.045 + room, 0.050 + room, 2.2), high - deep - y)


@fast
def lace(x, y, z, z0, y0, half, tilt, r):
    """A lace over the foot: a flat bow."""
    x -= 0.102 + 0.10 * z0 * 0.5
    k = min(1.0, abs(x) / half)
    h = y - y0 + 0.010 * k * k + 0.0
    q = z - z0 - tilt * x
    return math.hypot(math.hypot(h, max(0.0, abs(q) - r * 0.7)), max(0.0, abs(x) - half)) - r


@fast
def sneaker_upper(x, y, z):
    x = abs(x)
    top_ = 0.106 + 0.012 * step(-0.02, -0.08, z)
    d = upper(x, y, z, top_, 0.002)
    d = smax(d, 0.012 - y, 0.003)
    d = smax(d, -rim(x, y, z, top_, 0.002, 0.018), 0.004)
    t = cone(x, y, z, 0.105, 0.080, 0.056, 0.103, 0.122, 0.016, 0.011, 0.013)
    t = smax(t, abs((z - 0.036) * 0.72 + (y - 0.101) * 0.69) - 0.0055, 0.004)  # the tongue
    return min(d, t)


@fast
def sneaker_fine(x, y, z):
    s = abs(x)
    d = sneaker_upper(x, y, z)
    lx = s - 0.102 - curve(SHAPE, z, 3)
    d += 0.0018 * bell(z - 0.118 + 9 * lx * lx, 0.0015) + 0.0014 * bell(math.hypot(z + 0.100, y - 0.055) - 0.062, 0.0014)  # toe cap and heel
    if 0.0 < z < 0.10 and y > 0.05:
        d += 0.0018 * bell(abs(lx) - 0.0195 - 0.05 * (0.09 - z), 0.0014)
    e = (z - 0.012) * 0.80 + (y - 0.052) * 0.60
    if 0.026 < y < 0.086 and abs(lx) > 0.02:  # two bands on the side
        d -= 0.0016 * step(0.0045, 0.0032, abs(abs(e) - 0.0085))
    return d


@fast
def sneaker_sole(x, y, z):
    x = abs(x)
    d = sole(x, y, z, 0.029, 0.0050, 0.013)
    return smax(d, -max(egg(x, y, z, 0.103, 0.0, 0.028, 0.03, 0.004, 0.03), 0.0), 0.004)


@fast
def sneaker_sole_fine(x, y, z):
    d = sneaker_sole(x, y, z)
    up = 0.013 * step(0.09, 0.20, z) ** 2
    d += 0.0016 * bell(y - 0.011 - up, 0.0013) + 0.0010 * bell(y - 0.0235 - up * 0.7, 0.0010)
    return d - 0.0009 * math.sin(z * 520) * step(0.0125 + up, 0.0115 + up, y)


@fast
def sneaker_laces(x, y, z):
    x = abs(x)
    d = 9.0
    for i in range(4):
        z0 = 0.078 - i * 0.0155
        y0 = curve(SHAPE, z0, 2) + 0.0035 + 0.0008 * i + (0.0035 if i == 3 else 0.0)
        d = min(d, lace(x, y, z, z0, y0, 0.0235, 0.0, 0.0030))
    for side in (-1, 1):  # the bow
        d = min(d, cone(x, y, z, 0.105, 0.1035, 0.036, 0.105 + side * 0.030, 0.0970, 0.046, 0.0032, 0.0030))
        d = min(d, cone(x, y, z, 0.105 + side * 0.030, 0.0970, 0.046, 0.105 + side * 0.014, 0.0940, 0.053, 0.0030, 0.0026))
    return d


@fast
def sock(x, y, z):
    """A short sock that comes out of the shoe."""
    x = abs(x)
    d = oval(x - 0.102, z + 0.016 + 0.05 * (y - 0.1), 0.0355, 0.040, 0.044, 2.1)
    return smax(smax(d, y - 0.178, 0.006), 0.085 - y, 0.002)


@fast
def sock_fine(x, y, z):
    return sock(x, y, z) - ribs(math.atan2(abs(x) - 0.102, z + 0.016), 38, 0.0020) * step(0.120, 0.126, y)


# Canvas boots
@fast
def hightop_upper(x, y, z):
    x = abs(x)
    d = upper(x, y, z, 0.166, 0.0045)
    d = smax(d, 0.012 - y, 0.003)
    d = smax(d, -rim(x, y, z, 0.166, 0.0045, 0.016), 0.004)
    t = cone(x, y, z, 0.103, 0.120, 0.030, 0.102, 0.178, 0.022, 0.016, 0.016)
    return smin(d, smax(t, abs(z - 0.030) - 0.0055, 0.004), 0.003)


@fast
def hightop_fine(x, y, z):
    d = hightop_upper(x, y, z)
    s = abs(x)
    lx = s - 0.102 - curve(SHAPE, z, 3)
    d += 0.0010 * (bell(y - 0.158, 0.0010) + bell(lx, 0.0010) * (1.0 if z < -0.05 else 0.0))
    if z > -0.02 and y > 0.05:
        d += 0.0018 * bell(abs(lx) - 0.0190, 0.0014) * step(0.092, 0.086, z)
    r = math.hypot(y - 0.128, z + 0.026)  # a round patch at the ankle
    if lx > 0:
        d -= 0.0022 * step(0.0205, 0.0190, r)
        d += 0.0014 * bell(r - 0.0155, 0.0011)
    return d


@fast
def hightop_sole(x, y, z):
    x = abs(x)
    d = sole(x, y, z, 0.030, 0.0050, 0.010)
    cap = upper(x, y, z, 0.166, 0.0) - 0.0032  # rubber over the toes
    lx = x - 0.102 - curve(SHAPE, z, 3)
    return smin(d, smax(smax(cap, 0.122 - 8 * lx * lx - z, 0.003), 0.010 - y, 0.002), 0.003)


@fast
def hightop_sole_fine(x, y, z):
    d = hightop_sole(x, y, z)
    return d + 0.0014 * bell(y - 0.0215, 0.0012) + 0.0010 * bell(y - 0.0100, 0.0010)


@fast
def hightop_laces(x, y, z):
    x = abs(x)
    d = 9.0
    for i in range(7):
        if i < 4:
            y0, z0 = 0.0790 + 0.0100 * i, 0.0800 - 0.0125 * i
        else:
            y0, z0 = 0.1200 + 0.0140 * (i - 4), 0.0375 - 0.0010 * (i - 4)
        for side in (-1, 1):
            d = min(d, cone(x, y, z, 0.104 + side * 0.022, y0 - 0.006, z0 - 0.006, 0.104, y0 + 0.004, z0 + 0.0025, 0.0028, 0.0028))
    return d


# Heavy boots with a thick sole
@fast
def boot_upper(x, y, z):
    x = abs(x)
    d = upper(x, y - 0.012, z, 0.200, 0.0085)
    d = smax(d, 0.022 - y, 0.003)
    d = smin(d, smax(oval(x - 0.102, z + 0.026 + 0.10 * (y - 0.112), 0.0525, 0.0645, 0.0705, 2.2), abs(y - 0.206) - 0.0085, 0.006), 0.004)  # the padded edge
    d = smax(d, -rim(x, y - 0.012, z, 0.206, 0.0075, 0.016), 0.004)
    t = cone(x, y, z, 0.103, 0.130, 0.036, 0.102, 0.212, 0.026, 0.017, 0.018)
    d = smin(d, smax(t, abs(z - 0.034 + 0.10 * (y - 0.17)) - 0.0060, 0.004), 0.003)
    c = curve(SHAPE, z, 3)
    return smin(d, egg(x, y, z, 0.102 + c, 0.050, 0.130, 0.046, 0.030, 0.046), 0.014)  # a round toe


@fast
def boot_fine(x, y, z):
    d = boot_upper(x, y, z)
    s = abs(x)
    lx = s - 0.102 - curve(SHAPE, z, 3)
    d += 0.0016 * bell(z - 0.102 + 8 * lx * lx, 0.0015) + 0.0010 * bell(z - 0.097 + 8 * lx * lx, 0.0010)
    d += 0.0014 * bell(math.hypot(z + 0.115, (y - 0.06) * 0.8) - 0.075, 0.0014)
    if z > -0.02 and 0.06 < y < 0.195:
        d += 0.0020 * bell(abs(lx) - 0.0215, 0.0015) * step(0.092, 0.086, z)
    return d


@fast
def boot_sole(x, y, z):
    x = abs(x)
    d = sole(x, y, z, 0.034, 0.0070, 0.010)
    return smax(d, -max(abs(z + 0.012) - 0.012, y - 0.010), 0.004)  # the heel


@fast
def boot_sole_fine(x, y, z):
    d = boot_sole(x, y, z)
    a = math.atan2(abs(x) - 0.105, z - 0.04)
    d += 0.0012 * bell(y - 0.0275, 0.0010)
    return d - 0.0022 * step(-0.2, 0.2, math.sin(z * 330 + a)) * step(0.0185, 0.0165, y)


@fast
def boot_laces(x, y, z):
    return hightop_laces(x, y - 0.020 - 0.10 * max(0.0, y - 0.13), z - 0.0085)
