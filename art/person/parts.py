"""Every part that is sculpted as a field: its shape, its fine relief, how many triangles it gets, how it is cut into charts, what moves it and what it is made of."""
import math

import numpy as np

import bones as B
import body, cloth as C, extra as X, head as H
from sculpt import openness

step, bell, many = B.step, B.bell, B.many

# What a point can be made of. person.ts knows the colour of each (the same order there)
SLOTS = ["skin", "lip", "blush", "hair", "hairDark", "top", "second", "trim", "pants", "cuff", "shoe", "sole", "hat", "hatDark", "extra", "extraDark", "iris", "irisDark", "white", "black", "gold", "steel", "mouth", "sock", "leather", "freckle", "plaster", "nail", "lens", "lace", "lash", "curl", "curlDark", "brow", "teeth", "tongue", "glint", "veil", "sports"]
S = {n: i for i, n in enumerate(SLOTS)}


def flat(a, b=None, mix=None, shade=None):
    """One material, or two mixed by a function of the points."""
    def paint(p, n):
        k = np.zeros(len(p)) if mix is None else np.clip(mix(p, n), 0, 1)
        s = np.ones(len(p)) if shade is None else np.clip(shade(p, n), 0, 1)
        return np.column_stack([np.full(len(p), S[a]), np.full(len(p), S[b or a]), k * 255, s * 255])
    return paint


def skin_paint(p, n):
    """Warmer cheeks, nose and ears. The head is so smooth that it needs no picture of its relief (see bake.py)."""
    x, y, z = np.abs(p[:, 0]) / H.BIG, (p[:, 1] - H.CHIN) / H.BIG, p[:, 2] / H.BIG
    out = np.column_stack([np.zeros(len(p)), np.full(len(p), S["blush"]), np.zeros(len(p)), np.full(len(p), 255.0)])
    blush = 0.75 * bell(np.hypot(x - 0.066, y - 0.076), 0.020) * (z > 0.02) + 0.30 * bell(np.hypot(x, y - 0.089), 0.013) * step(0.09, 0.105, z) + 0.40 * step(0.098, 0.114, x) * (y > 0.05)
    out[:, 2] = np.clip(blush, 0, 1) * 255
    out[:, 3] = 255 * np.array([0.35 + 0.65 * openness(H.whole, *q, *m, 0.07) for q, m in zip(p, n)])  # darker under the chin and in the ears
    return out


def arm_paint(p, n):
    u, v, w = B.arm_of(p)
    out = np.column_stack([np.zeros(len(p)), np.full(len(p), S["blush"]), 60 * step(B.END + 0.05, B.END + 0.16, u), np.full(len(p), 255.0)])
    return out


# --- charts: a number for each triangle, from its middle and the way it faces ---
def front_back(p, n):
    return (n[:, 2] < 0).astype(int)


def sleeves(hole):
    def label(p, n):
        u, v, w = B.arm_of(p)
        far = many(hole, p) < 0
        back = np.where(far, n[:, 2] < 0, n[:, 2] < 0)
        return back + 2 * far * (1 + (p[:, 0] < 0))
    return label


def trousers(p, n):
    return (n[:, 2] < 0) + 2 * (p[:, 0] < 0)


def arm_charts(p, n):
    u, v, w = B.arm_of(p)
    nw = -n[:, 0] * B.AY + n[:, 1] * B.AX
    return (nw < 0) + 2 * (u > B.END - 0.02)


def around(p, n):
    """Sides of a thing that stands upright, its top and its bottom."""
    lab = np.where(np.abs(n[:, 2]) > np.abs(n[:, 0]), (n[:, 2] < 0).astype(int), 2 + (n[:, 0] < 0))
    lab[n[:, 1] > 0.8] = 4
    lab[n[:, 1] < -0.7] = 5
    return lab


def shoe_charts(p, n):
    lab = np.where(n[:, 0] > 0, 0, 1)
    lab[n[:, 1] < -0.75] = 2
    return lab


def hat_charts(p, n):
    out = ((p - np.array([0, 1.60, -0.014])) * n).sum(1) > 0
    return (n[:, 2] < 0) + 2 * ~out


def inside_out(p, n):
    out = p[:, 0] * n[:, 0] + (p[:, 2] + 0.014) * n[:, 2] > 0
    return (p[:, 2] < -0.014) + 2 * ~out


def bib_charts(p, n):
    out = p[:, 0] * n[:, 0] + p[:, 2] * n[:, 2] > 0
    return (p[:, 2] < 0) + 2 * ~out


ALL = {}


def part(name, form, fine, low, high, voxel, want, charts, weights, paint, mirror=False, px=1.0, far=0.05, care=None, strength=1.0, inner=(), **more):
    ALL[name] = dict(form=form, fine=fine or form, low=low, high=high, voxel=voxel, want=want, charts=charts, weights=weights, paint=paint, mirror=mirror, px=px, far=far, care=care, strength=strength, inner=inner, **more)


def face_care(p):
    """Where the thin things of the face lie it has to stay true; the rest may go."""
    x, y, z = np.abs(p[:, 0]) / H.BIG, (p[:, 1] - H.CHIN) / H.BIG, p[:, 2] / H.BIG
    front = np.exp(-(np.hypot((x - 0.030) / 0.045, (y - 0.095) / 0.060)) ** 4) * (z > 0.045)
    nose = np.exp(-(np.hypot(x, y - 0.089) / 0.017) ** 2) * (z > 0.08)
    ear = 0.35 * ((x > 0.088) & (y > 0.075) & (y < 0.165))
    seam = 0.8 * ((x < 0.006) & (y < 0.055) & (z > 0))  # or the halves meet in a ridge under the chin
    return np.clip(np.maximum.reduce([0.25 * front, 0.7 * nose, ear, seam]), 0, 1)


def hand_care(p):
    u, _, _ = B.arm_of(p)
    return 0.85 * step(B.END - 0.02, B.END + 0.05, u)


tops = ((-0.62, 0.80, -0.22), (0.62, 1.45, 0.19))
part("head", H.whole, None, (0, 1.255, -0.17), (0.20, 1.75, 0.145), 0.0011, 1000, None, B.face, skin_paint, mirror=True, care=face_care, strength=3.0)
part("arm", body.arm, None, (0.10, 0.80, -0.08), (0.62, 1.40, 0.09), 0.0011, 1000, arm_charts, B.arm, arm_paint, mirror=True, px=1.5, far=0.03, care=hand_care, strength=2.0)
part("limb", lambda x, y, z: max(body.limb(x, y, z), max(y - 0.80, 0.075 - y)), None, (0.0, 0.07, -0.10), (0.20, 0.81, 0.10), 0.003, 260, lambda p, n: (n[:, 2] < 0) * 1, B.legs, flat("skin"), mirror=True, px=0.8)

part("tee", C.tee_form, C.tee, *tops, 0.0026, 1560, sleeves(lambda x, y, z: C.armhole(x, y, z, C.LOOSE, C.SHORT)), B.top(lambda x, y, z: C.armhole(x, y, z, C.LOOSE, C.SHORT)), flat("top"), print=True)
part("teeCollar", C.tee_collar, C.tee_collar_fine, (-0.09, 1.32, -0.10), (0.09, 1.42, 0.08), 0.0016, 180, inside_out, B.trunk, flat("trim"), inner=(2, 3))
part("hoodie", C.hoodie_form, C.hoodie, *tops, 0.0026, 2350, sleeves(lambda x, y, z: C.armhole(x, y, z, C.BLOUSED, C.LONG)), B.top(lambda x, y, z: C.armhole(x, y, z, C.BLOUSED, C.LONG)), flat("top", "trim", lambda p, n: np.maximum(step(0.907, 0.903, p[:, 1]) * (np.abs(p[:, 0]) < 0.21), step(0.456, 0.461, B.arm_of(p)[0]))), print=True)
part("sweater", C.sweater_form, C.sweater, *tops, 0.0026, 2150, sleeves(lambda x, y, z: C.armhole(x, y, z, C.CHUNKY, C.WARM)), B.top(lambda x, y, z: C.armhole(x, y, z, C.CHUNKY, C.WARM)), flat("top"), print=True)
part("sweaterCollar", C.sweater_collar, C.sweater_collar_fine, (-0.10, 1.33, -0.11), (0.10, 1.45, 0.09), 0.0018, 260, inside_out, B.trunk, flat("top"), inner=(2, 3))
jersey_hole = lambda x, y, z: C.armhole(x, y, z, C.LOOSE, C.AIRY)
part("jersey", C.jersey_body, lambda x, y, z: C.jersey_fine(x, y, z), *tops, 0.0026, 1150, front_back, B.top(jersey_hole), flat("top"), print=True)
part("jerseySleeves", C.jersey_sleeves, lambda x, y, z: C.jersey_fine(x, y, z), *tops, 0.0026, 620, sleeves(jersey_hole), B.top(jersey_hole), flat("second"))
part("jerseyCollar", C.jersey_collar, None, (-0.10, 1.29, -0.10), (0.10, 1.42, 0.09), 0.0016, 200, inside_out, B.trunk, flat("second"), inner=(2, 3))
jacket_hole = lambda x, y, z: C.armhole(x, y, z, C.CHUNKY, C.WARM)
part("jacket", C.jacket_body, C.jacket_fine, *tops, 0.0026, 1250, front_back, B.top(jacket_hole), flat("top"), print=True)
part("jacketSleeves", C.jacket_sleeves, C.jacket_fine, *tops, 0.0026, 900, sleeves(jacket_hole), B.top(jacket_hole), flat("second"))
part("jacketBands", C.jacket_bands, C.jacket_fine, *tops, 0.0026, 420, sleeves(jacket_hole), B.top(jacket_hole), flat("trim"))
part("jacketCollar", C.jacket_collar, C.jacket_collar_fine, (-0.11, 1.32, -0.12), (0.11, 1.45, 0.10), 0.0018, 260, inside_out, B.trunk, flat("trim"), inner=(2, 3))
part("jacketStuds", C.studs, None, (-0.015, 0.87, 0.05), (0.015, 1.30, 0.17), 0.0012, 130, lambda p, n: np.zeros(len(p), int), B.trunk, flat("steel"), px=0.5)
part("bib", C.bib_form, C.bib, (-0.20, 0.79, -0.15), (0.20, 1.42, 0.17), 0.0022, 1000, bib_charts, lambda p: bib_weights(p), flat("pants"), inner=(2, 3))
part("bibBuckles", C.buckles, None, (0.04, 1.16, 0.08), (0.12, 1.24, 0.16), 0.0010, 60, front_back, B.trunk, flat("gold"), mirror=True, px=0.8)


def bib_weights(p):
    w = B.trunk(p)
    return w


pants = ((-0.22, 0.05, -0.17), (0.22, 1.0, 0.17))
part("jeans", C.jeans_form, C.jeans, *pants, 0.0028, 1450, trousers, B.legs, flat("pants", "cuff", lambda p, n: step(0.086, 0.076, p[:, 1])))
part("joggers", C.joggers_form, C.joggers, *pants, 0.0028, 1400, trousers, B.legs, flat("pants", "cuff", lambda p, n: 0.6 * step(0.129, 0.124, p[:, 1])))
part("joggerStripes", C.jogger_stripes, None, (0.10, 0.12, -0.05), (0.22, 0.94, 0.05), 0.0014, 150, lambda p, n: np.zeros(len(p), int), B.legs, flat("second"), mirror=True, px=0.4)
part("shorts", C.shorts_form, C.shorts, (-0.23, 0.48, -0.17), (0.23, 1.0, 0.17), 0.0026, 1000, lambda p, n: trousers(p, n) + 4 * (((np.abs(p[:, 0]) - 0.105) * n[:, 0] * np.sign(p[:, 0]) + p[:, 2] * n[:, 2] < 0) & (p[:, 1] < 0.70)), B.legs, flat("pants"), inner=(4, 5, 6, 7))
part("sports", C.sports_form, C.sports, (0.0, 0.57, -0.16), (0.22, 0.96, 0.16), 0.0026, 210, lambda p, n: (n[:, 2] < 0) * 1, B.legs, flat("sports"), mirror=True, px=0.7)
part("skirt", C.skirt_form, C.skirt, (0.0, 0.52, -0.25), (0.26, 1.0, 0.24), 0.0022, 760, lambda p, n: (n[:, 2] < 0) + 2 * (p[:, 0] * n[:, 0] + p[:, 2] * n[:, 2] < 0), B.skirt, flat("pants"), mirror=True, inner=(2, 3))

foot = ((0.03, -0.005, -0.12), (0.18, 0.24, 0.20))
part("sneakers", C.sneaker_upper, C.sneaker_fine, *foot, 0.0014, 440, shoe_charts, B.shoe, flat("shoe"), mirror=True, px=1.3, far=0.03)
part("sneakersSole", C.sneaker_sole, C.sneaker_sole_fine, *foot, 0.0014, 220, shoe_charts, B.shoe, flat("sole"), mirror=True, px=1.0, far=0.03)
part("sneakersLaces", C.sneaker_laces, None, *foot, 0.0009, 260, lambda p, n: np.zeros(len(p), int), B.shoe, flat("lace"), mirror=True, px=0.6, far=0.02)
part("sock", C.sock, C.sock_fine, *foot, 0.0014, 110, front_back, B.shoe, flat("sock"), mirror=True)
part("hightops", C.hightop_upper, C.hightop_fine, *foot, 0.0014, 460, shoe_charts, B.shoe, flat("shoe"), mirror=True, px=1.3, far=0.03)
part("hightopsSole", C.hightop_sole, C.hightop_sole_fine, *foot, 0.0014, 260, shoe_charts, B.shoe, flat("sole"), mirror=True, px=1.0, far=0.03)
part("hightopsLaces", C.hightop_laces, None, *foot, 0.0009, 260, lambda p, n: np.zeros(len(p), int), B.shoe, flat("lace"), mirror=True, px=0.6, far=0.02)
part("boots", C.boot_upper, C.boot_fine, *foot, 0.0014, 520, shoe_charts, B.shoe, flat("shoe"), mirror=True, px=1.3, far=0.03)
part("bootsSole", C.boot_sole, C.boot_sole_fine, *foot, 0.0014, 260, shoe_charts, B.shoe, flat("black"), mirror=True, px=1.0, far=0.03)
part("bootsLaces", C.boot_laces, None, *foot, 0.0009, 260, lambda p, n: np.zeros(len(p), int), B.shoe, flat("lace"), mirror=True, px=0.6, far=0.02)

on_head = B.one("head")
hats = ((-0.21, 1.56, -0.23), (0.21, 1.86, 0.24))
part("cap", X.cap_form, X.cap, *hats, 0.0020, 760, lambda p, n: np.where((p[:, 2] > 0.108) & (p[:, 1] < 1.652), 4 + (n[:, 1] < 0), hat_charts(p, n)), on_head, flat("hat", "hatDark", lambda p, n: ((p[:, 2] > 0.112) & (p[:, 1] < 1.650)) * 1.0), px=1.2, inner=(2, 3))
part("beanie", X.beanie_form, X.beanie, *hats, 0.0022, 700, hat_charts, on_head, flat("hat", "hatDark", lambda p, n: 0.7 * step(0.052, 0.046, p[:, 1] - 1.604 - 0.16 * p[:, 2])), px=1.2, inner=(2, 3))
part("beanieBall", lambda x, y, z: X.ball(x, y, z, 0, 1.812, -0.058, 0.030), X.pompom, (-0.04, 1.77, -0.10), (0.04, 1.85, -0.02), 0.0016, 120, front_back, on_head, flat("hatDark"))
part("bucket", X.bucket_form, X.bucket, *hats, 0.0022, 800, lambda p, n: np.where(np.hypot(p[:, 0], p[:, 2] + 0.014) > 0.153, 4 + (n[:, 1] < 0), np.where(p[:, 1] > 1.752, 6, hat_charts(p, n))), on_head, flat("hat"), px=1.2, inner=(2, 3, 5))
part("kippah", X.kippah_form, X.kippah, (-0.10, 1.62, -0.17), (0.10, 1.78, 0.08), 0.0014, 220, lambda p, n: ((p - np.array([0, 1.606, -0.014])) * n).sum(1) < 0, on_head, flat("hat", "hatDark", lambda p, n: 0.8 * step(0.069, 0.073, np.hypot(p[:, 0], (p[:, 2] + 0.014) * math.cos(0.42) + (p[:, 1] - 1.606) * math.sin(0.42)))), px=1.2, inner=(1,))
part("crown", X.crown_form, None, (0.0, 1.62, -0.20), (0.20, 1.76, 0.18), 0.0012, 420, inside_out, on_head, flat("hat"), mirror=True, px=1.2, inner=(2, 3))
part("crownGems", X.gems, None, (0.0, 1.62, -0.20), (0.20, 1.72, 0.18), 0.0012, 100, lambda p, n: np.zeros(len(p), int), on_head, flat("second"), mirror=True, px=0.6)
part("headphones", X.phones_form, X.phones, (0.0, 1.47, -0.07), (0.20, 1.79, 0.05), 0.0013, 380, lambda p, n: np.where(n[:, 0] > 0.75, 0, np.where(n[:, 0] < -0.75, 1, np.where(p[:, 1] < 1.60, 2, 3 + (n[:, 2] < 0)))), on_head, flat("hat", "steel", lambda p, n: ((p[:, 1] > 1.565) & (p[:, 1] < 1.605)) * 1.0), mirror=True, px=1.1)
part("headphonesPads", X.pads, None, (0.08, 1.49, -0.07), (0.15, 1.59, 0.05), 0.0014, 110, lambda p, n: (n[:, 0] < 0) * 1, on_head, flat("black"), mirror=True, px=0.6)
part("veil", X.veil_plain, X.veil, (-0.17, 1.28, -0.19), (0.17, 1.80, 0.16), 0.0022, 1700, lambda p, n: (n[:, 2] < 0) + 2 * (p[:, 0] * n[:, 0] + (p[:, 2] + 0.014) * n[:, 2] < 0), lambda p: veil_weights(p), flat("veil"), px=1.1, inner=(2, 3))


def veil_weights(p):
    w = B.Weights(head=np.ones(len(p)))
    w.take("head", "neck", 0.8 * step(1.47, 1.40, p[:, 1]))
    w.take("head", "chest", step(1.42, 1.33, p[:, 1]))
    return w.take("neck", "chest", step(1.42, 1.33, p[:, 1]))


part("backpack", X.pack_form, X.pack, (0.0, 0.93, -0.32), (0.18, 1.35, -0.11), 0.0022, 440, around, B.backpack, flat("extra", "extraDark", lambda p, n: 0.7 * step(-0.236, -0.240, p[:, 2]) * (p[:, 1] < 1.128)), mirror=True)
part("backpackStrap", X.strap, X.strap_fine, (0.0, 0.97, -0.20), (0.25, 1.45, 0.19), 0.0020, 300, lambda p, n: (p[:, 2] < 0) + 2 * ((p[:, 0] * n[:, 0] + p[:, 2] * n[:, 2]) < 0), B.backpack, flat("extraDark"), mirror=True, px=0.8, inner=(2, 3))
part("scarf", X.wrap, X.wrap_fine, (-0.16, 1.0, -0.16), (0.16, 1.46, 0.18), 0.0022, 1200, lambda p, n: np.where(p[:, 1] < 1.32, 4 + (n[:, 2] < 0), inside_out(p, n)), B.scarf, flat("extra"))
part("cape", X.cloak_form, X.cloak, (0.0, 0.50, -0.33), (0.31, 1.46, 0.15), 0.0024, 900, lambda p, n: (p[:, 0] * n[:, 0] + (p[:, 2] + 0.03) * n[:, 2] < 0) + 2 * (p[:, 1] > 1.33), B.cape, flat("extra", "extraDark", lambda p, n: 0.8 * (p[:, 0] * n[:, 0] + (p[:, 2] + 0.03) * n[:, 2] < 0)), mirror=True, px=0.8, inner=(1, 3))
part("capeClasp", X.clasp, None, (0.0, 1.32, 0.07), (0.06, 1.38, 0.12), 0.0012, 60, front_back, B.trunk, flat("gold"), mirror=True, px=0.8)
