"""Small things that are built point by point: eyes, brows, the mouth, freckles, a plaster, glasses and the cords of a hood. Left halves where both sides are the same."""
import math

import numpy as np

import bones as B
import head as H
from cloth import hoodie_form
from extra import cap_form
from parts import S
from sculpt import outside, slope

step = B.step
up = lambda p: np.asarray(p, float) * H.BIG + [0, H.CHIN, 0]
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(np.asarray(v, float), axis=-1, keepdims=True) + 1e-12)


def on_face(x, y, off=0.0):
    """The skin at a place on the front of the face, in the head's own metres, and which way it looks."""
    p = np.array(outside(H.skull, x, y, 0.045, 0.0, 0.0, 1.0)) if x >= 0 else np.array(outside(H.skull, -x, y, 0.045, 0.0, 0.0, 1.0)) * [-1, 1, 1]
    n = np.array(slope(H.skull, abs(p[0]), p[1], p[2], 0.0012))
    n[0] *= 1 if x >= 0 else -1
    return p + n * off, n


class Mesh:
    def __init__(self):
        self.p, self.n, self.f, self.uv, self.paint, self.w, self.k = [], [], [], [], [], [], 0

    def add(self, p, n, f, a, b=None, mix=0.0, shade=1.0, bone="head", uv=None):
        p, n, f = np.asarray(p, float), unit(n), np.asarray(f, int)
        flat = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        turn = (flat * (n[f[:, 0]] + n[f[:, 1]] + n[f[:, 2]])).sum(1) < 0
        f[turn] = f[turn][:, ::-1]
        m = len(p)
        self.p.append(p); self.n.append(n); self.f.append(f + self.k); self.uv.append(np.zeros((m, 2)) if uv is None else np.asarray(uv, float))
        self.paint.append(np.column_stack([np.full(m, S[a]), np.full(m, S[b or a]), np.broadcast_to(np.clip(mix, 0, 1) * 255, m), np.broadcast_to(np.clip(shade, 0, 1) * 255, m)]))
        self.w += bone if isinstance(bone, list) else [{bone: 1.0} if isinstance(bone, str) else bone] * m
        self.k += m

    def done(self):
        w = B.Weights()
        for name in {k for d in self.w for k in d}:
            w[name] = np.array([d.get(name, 0.0) for d in self.w])
        b, k = B.four(w)
        return dict(points=np.concatenate(self.p), normals=np.concatenate(self.n), faces=np.concatenate(self.f), uv=np.concatenate(self.uv), paint=np.concatenate(self.paint).round().astype(np.uint8), bones=b, weights=k)


def grid(rows, cols, ring=False):
    f = []
    for i in range(rows - 1):
        for j in range(cols if ring else cols - 1):
            a, b, c, d = i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + j, (i + 1) * cols + (j + 1) % cols
            f += [(a, b, d), (a, d, c)]
    return f


def tube(m, line, r, sides, a, b=None, mix=0.0, bone="head", flat=1.0, ends=True, facing=(0, 0, 1)):
    """A bent rod."""
    line = np.asarray(line, float)
    T = unit(np.gradient(line, axis=0))
    N = np.broadcast_to(np.asarray(facing, float), line.shape)
    N = unit(N - T * (N * T).sum(1, keepdims=True))
    K = np.cross(T, N)
    t = np.arange(sides) / sides * 2 * math.pi + math.pi / sides
    d = N[:, None] * np.cos(t)[None, :, None] + K[:, None] * np.sin(t)[None, :, None]
    r = np.broadcast_to(r, len(line))
    P = line[:, None] + (N[:, None] * np.cos(t)[None, :, None] * flat + K[:, None] * np.sin(t)[None, :, None]) * r[:, None, None]
    f = grid(len(line), sides, True)
    P, d = P.reshape(-1, 3), d.reshape(-1, 3)
    if ends:
        k = len(P)
        P = np.vstack([P, line[0], line[-1]]); d = np.vstack([d, -T[0], T[-1]])
        f += [(k, j, (j + 1) % sides) for j in range(sides)] + [(k + 1, k - sides + j, k - sides + (j + 1) % sides) for j in range(sides)]
    m.add(P, d, f, a, b, mix, 1.0, bone)


def loop(m, line, r, sides, a, flat=1.0, bone="head"):
    """A closed rod, all of it facing the front."""
    line = np.asarray(line, float)
    T = unit(np.roll(line, -1, 0) - np.roll(line, 1, 0))
    N = np.broadcast_to([0, 0, 1.0], line.shape)
    N = unit(N - T * (N * T).sum(1, keepdims=True))
    K = np.cross(T, N)
    t = np.arange(sides) / sides * 2 * math.pi + math.pi / sides
    d = N[:, None] * np.cos(t)[None, :, None] + K[:, None] * np.sin(t)[None, :, None]
    P = line[:, None] + (N[:, None] * np.cos(t)[None, :, None] * flat + K[:, None] * np.sin(t)[None, :, None]) * r
    n = len(line)
    f = []
    for i in range(n):
        for j in range(sides):
            a_, b_, c_, e_ = i * sides + j, i * sides + (j + 1) % sides, (i + 1) % n * sides + j, (i + 1) % n * sides + (j + 1) % sides
            f += [(a_, b_, e_), (a_, e_, c_)]
    m.add(P.reshape(-1, 3), d.reshape(-1, 3), f, a, bone=bone)


A, B_ = 0.0178, 0.0252  # half as wide and half as high as an eye


def oval(m, x, y, rx, ry, a, b=None, mix=lambda v: 0.0, off=0.0, n=11):
    """A flat oval on the left eye, measured from its middle, in columns. Every point knows how far it is from the upper
    and the lower rim: bone `lid` going down by the height of the eye shuts it from above, bone `low` going up from below."""
    P, Q, W, M = [], [], [], []
    for j in range(n):
        t = math.pi * j / (n - 1)
        for v in (-1, 0, 1):
            px, py = x - rx * math.cos(t), y + ry * math.sin(t) * v
            s = math.sqrt(max(0.0, 1 - (px / A) ** 2))
            p, nrm = on_face(H.EX + px, H.EY + py, 0.0010 + off)
            P.append(up(p)); Q.append(nrm); M.append(mix(py / B_)); W.append({"eyeL": 1 - s, "lidL": (s + py / B_) / 2, "lowL": (s - py / B_) / 2})
    m.add(P, Q, grid(n, 3), a, b, np.array(M), 1.0, W)


def eyes():
    """Dark ovals with a glow of the eye's own colour below and a spot of light."""
    m = Mesh()
    oval(m, 0, 0, A, B_, "black")
    oval(m, 0, -0.0012, 0.0146, 0.0214, "iris", "irisDark", lambda v: 0.55 + 0.75 * v, 0.0003)
    oval(m, 0, 0.0010, 0.0080, 0.0122, "black", off=0.0006, n=9)
    oval(m, -0.0052, 0.0098, 0.0050, 0.0062, "glint", off=0.0009, n=7)
    oval(m, 0.0062, -0.0108, 0.0022, 0.0027, "glint", off=0.0009, n=5)
    # The upper rim, a little thicker. It comes down with the lid and covers the rest: a shut eye is one dark line
    P, Q, W, n = [], [], [], 11
    for j in range(n):
        t = math.pi * j / (n - 1)
        s = math.sin(t)
        for y in (B_ * s + 0.0006, B_ * s - 0.0036 * s ** 0.6):
            p, nrm = on_face(H.EX - (A + 0.0004) * math.cos(t), H.EY + y, 0.0024)
            P.append(up(p)); Q.append(nrm); W.append({"eyeL": 1 - s, "lidL": s})
    m.add(P, Q, grid(n, 2), "black", bone=W)
    return m.done()


def brows():
    m = Mesh()
    P, Q, n = [], [], 9
    for i in range(n):
        u = 2 * i / (n - 1) - 1  # from the nose outwards
        x, y = 0.0455 + 0.0195 * u, 0.1560 + 0.0030 * (1 - u * u) - 0.0010 * u
        h = 0.0043 * math.sqrt(1 - (0.97 * u) ** 2) * (1 - 0.22 * u)
        for v in (-1, 0, 1):
            p, nrm = on_face(x, y + v * h, 0.0020 if v == 0 else 0.0004)
            P.append(up(p)); Q.append(unit(nrm + np.array([0, v * 0.5, 0])))
    m.add(P, Q, grid(n, 3), "brow", bone="browL")
    return m.done()


def mouth():
    """A line with a small smile. Bone `jaw` going down pulls its lower rim into an open mouth, where teeth and a tongue
    unfold; `lipL` and `lipR` move the corners."""
    m = Mesh()

    def sheet(xs, shares, a, off, shut=None):
        """Rows from the upper to the lower rim: how much of each follows the jaw, across the mouth. `shut` is where they all lie in a closed one."""
        P, Q, W = [], [], []
        for x in xs:
            s = math.sqrt(max(0.0, 1 - x * x))
            for k in shares(x):
                p, nrm = on_face(x * H.MW, H.MY + 0.0034 * x * x + (1 - 2 * (k if shut is None else shut)) * (0.0014 * s + 0.0006), 0.0011 + off)
                P.append(up(p)); Q.append(nrm); W.append({"jaw": s * k, "lipTop": s * (1 - k), "lipL" if x > 0 else "lipR": 1 - s})
        m.add(P, Q, grid(len(xs), len(shares(0))), a, bone=W)

    round_ = lambda n, w=1.0: [-w * math.cos(math.pi * i / (n - 1)) for i in range(n)]
    sheet(round_(17), lambda x: (0.0, 1.0), "mouth", 0.0)
    sheet(round_(17)[4:-4], lambda x: (0.06, 0.30), "teeth", 0.0003, 0.5)
    sheet(round_(9, 0.64), lambda x: (0.96 - 0.42 * math.sqrt(max(0.0, 1 - (x / 0.64) ** 2)), 0.96), "tongue", 0.0003, 0.5)
    return m.done()


def freckles():
    m = Mesh()
    rnd = np.random.default_rng(8)
    spots = []
    for _ in range(4000):
        x, y = (rnd.uniform(0, 0.011), rnd.uniform(0.098, 0.108)) if rnd.uniform() < 0.2 else (rnd.normal(0.058, 0.010), rnd.normal(0.0805, 0.0060))
        q = np.array([rnd.choice((-1, 1)) * x, y])
        if (y < 0.0885 or x < 0.012) and x < 0.078 and all(np.linalg.norm(q - s[:2]) > 0.0072 for s in spots):
            spots.append(np.array([*q, rnd.uniform(0.0014, 0.0021)]))
        if len(spots) == 22:
            break
    for x, y, r in spots:
        P, Q = [], []
        a0 = rnd.uniform(0, 6)
        for t in np.arange(5) * 2 * math.pi / 5 + a0:
            p, nrm = on_face(x + r * math.cos(t), y + r * math.sin(t) * 0.9, 0.0009)
            P.append(up(p)); Q.append(nrm)
        m.add(P, Q, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], "freckle", bone="head")
    return m.done()


def plaster():
    m = Mesh()
    P, Q, M = [], [], []
    us, vs = np.linspace(-1, 1, 13), np.linspace(-1, 1, 5)
    for u in us:
        for v in vs:
            r = 1 - 0.35 * max(0, abs(u) - 0.82) / 0.18
            p, nrm = on_face(u * 0.0225, 0.0985 + 0.0062 * v * r + 0.0018 * u, 0.0003 + 0.0013 * (abs(v) < 0.9 and abs(u) < 0.98) - 0.0002 + 0.0006 * (abs(u) < 0.34 and abs(v) < 0.9))
            P.append(up(p)); Q.append(unit(nrm + np.array([0, 0.5 * v, 0]))); M.append(1.0 if abs(u) < 0.34 and abs(v) < 0.8 else 0)
    m.add(P, Q, grid(13, 5), "plaster", "white", np.array(M) * 0.55)
    return m.done()


def glasses(kind):
    m = Mesh()
    cx, cy = H.EX, H.EY + 0.0010
    z = lambda x: 0.1095 - 0.10 * max(0, x - 0.030) - 4.2 * max(0, x - 0.045) ** 2
    if kind == "round":
        shape = lambda t: (0.0300 * math.cos(t), 0.0300 * math.sin(t))
        r, a, flat = 0.00150, "gold", 1.0
    elif kind == "square":
        shape = lambda t: (0.0335 * np.sign(math.cos(t)) * abs(math.cos(t)) ** 0.45, (0.0245 + 0.0022 * math.cos(t)) * np.sign(math.sin(t)) * abs(math.sin(t)) ** 0.45)
        r, a, flat = 0.00260, "black", 1.1
    else:
        shape = lambda t: (0.0345 * np.sign(math.cos(t)) * abs(math.cos(t)) ** 0.62, (0.0250 + 0.0045 * math.cos(t)) * np.sign(math.sin(t)) * abs(math.sin(t)) ** 0.62 - 0.001)
        r, a, flat = 0.00300, "black", 1.2
    ts = np.arange(20) / 20 * 2 * math.pi
    rim = [(cx + shape(t)[0], cy + shape(t)[1]) for t in ts]
    line = np.array([up([x, y, z(x)]) for x, y in rim])
    loop(m, line, r * H.BIG, 4, a, flat)
    if kind == "sun":
        c = line.mean(0) + [0, 0, 0.0035]
        nrm = [unit([(p[0] - c[0]) * 9, (p[1] - c[1]) * 5, 1.0]) for p in line]
        m.add(np.vstack([[c], line]), [np.array([0.12, 0.1, 1.0])] + nrm, [(0, 1 + j, 1 + (j + 1) % 20) for j in range(20)], "lens")
    edge = max(x for x, _ in rim)
    side = [(edge, 0.1300, z(edge)), (edge + 0.0085, 0.1312, z(edge) - 0.011), (0.1010, 0.1330, 0.030), (0.1050, 0.1350, -0.006), (0.1050, 0.1200, -0.027)]
    tube(m, [up(p) for p in side], [r * 1.25 * H.BIG, r * 1.25 * H.BIG, r * H.BIG, r * H.BIG, r * 0.9 * H.BIG], 4, a, facing=(1, 0, 0))
    near = min(x for x, _ in rim)
    # Half of the bridge; its end is closed by the other half
    bridge = [(near + 0.001, 0.1290, z(near)), (near * 0.5, 0.1325, 0.1125), (0.0, 0.1335, 0.1130)]
    tube(m, [up(p) for p in bridge], r * H.BIG, 4, a, ends=False, facing=(0, 0.3, 1))
    return m.done()


def cords():
    m = Mesh()
    line = [np.array([0.024, 1.336, 0.0])] + [np.array([0.030 + 0.010 * k, 1.318 - 0.095 * k, 0.0]) for k in np.linspace(0, 1, 6)]
    line = np.array([np.array(outside(hoodie_form, x, y, 0.02, 0, 0, 1.0)) + [0, 0, 0.0036 if i else -0.002] for i, (x, y, _) in enumerate(line)])
    tube(m, line, 0.0036, 5, "second", bone="chest")
    e = line[-1]
    tube(m, [e + [0, 0.002, 0], e + [0.001, -0.016, 0]], 0.0044, 5, "steel", bone="chest")
    return m.done()


# name: (mesh, is there a mirrored right half)
ALL = {"eyes": (eyes, True), "brows": (brows, True), "mouth": (mouth, False), "freckles": (freckles, False), "plaster": (plaster, False),
       "round": (lambda: glasses("round"), True), "square": (lambda: glasses("square"), True), "sun": (lambda: glasses("sun"), True), "hoodieCords": (cords, True)}

if __name__ == "__main__":
    for name, (make, _) in ALL.items():
        d = make()
        print(name, len(d["faces"]), "triangles", len(d["points"]), "points")
