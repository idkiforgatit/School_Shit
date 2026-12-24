"""Hair: a thin layer on the scalp with a hairline, and locks that grow out of it, combed one style at a time."""
import math

import numpy as np
from numba import njit, prange
from scipy.spatial import cKDTree

import bones as B
from cloth import CHUNKY, WARM, curve
from body import along
from extra import ROOM
from head import BIG, CHIN, neck, skull
from parts import S
from sculpt import ball, egg, fast, openness, outside, settle, slope, smin, smax, step, tube

MIDDLE = np.array([0.0, 1.598, -0.014])
TILE = (0.050, 0.150)  # metres of hair in one tile of strands: across, along
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-12)


@fast
def bare(x, y, z):
    """The head without ears, and the neck."""
    x = math.sqrt(x * x + 4e-6)
    return smin(BIG * skull(x / BIG, (y - CHIN) / BIG, z / BIG), neck(x, y, z), 0.018)


@fast
def solid(x, y, z):
    """What hanging hair lies on: the head, the ears and the shoulders in a thick jumper."""
    s = abs(x)
    d = min(bare(x, y, z), egg(s, y, z, 0.112, 1.540, -0.016, 0.022, 0.040, 0.030))
    if y < 1.46:
        t = smax(tube(CHUNKY, y, s, z - 0.006 * step(1.2, 1.36, y), 2.35), (y + 0.40 * s - 1.424) * 0.93, 0.035)
        u, v, w = along(s, y, z)
        d = min(d, smin(t, tube(WARM, u, v, w, 2.1), 0.05))
    return d


LINE = np.array([(0, .236), (22, .231), (40, .219), (52, .197), (60, .165), (66, .125), (72, .116), (78, .150), (86, .165), (100, .163), (112, .135), (126, .095), (145, .050), (165, .030), (180, .024), (181, .024)], float)


def aim(az, el):
    a, e = np.radians(az), np.radians(el)
    return np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])


def touch(d, field=bare):
    return np.array(outside(field, *MIDDLE, *d))


class Head:
    """Finds places on the scalp: `az` round the head (0 in front, 90 on their left), `t` from the crown (0) to the hairline (1)."""

    def __init__(self, crown=(180, 74), line=LINE, wave=0.0):
        self.crown = aim(*crown)
        self.az = np.arange(-180, 181, 4.0)
        self.low = []
        rnd = np.random.default_rng(4)
        for a in self.az:
            want = CHIN + BIG * np.interp(abs(a), line[:, 0], line[:, 1]) + rnd.uniform(-1, 1) * wave
            es = np.linspace(-62, 85, 60)
            ys = [touch(aim(a, e))[1] for e in es]
            self.low.append(np.interp(want, ys, es))
        self.low[-1] = self.low[0]

    def at(self, az, t):
        az = (az + 180) % 360 - 180
        end = aim(az, np.interp(az, self.az, self.low))
        o = math.acos(np.clip(self.crown @ end, -1, 1))
        d = (math.sin((1 - t) * o) * self.crown + math.sin(t * o) * end) / math.sin(o)
        p = touch(unit(d))
        return p, np.array(slope(bare, *p, 0.002))


@njit(fastmath=True)
def lock_at(x, y, z, L):
    """How far it is to a lock (rows of middle, outwards, sideways, half width, half height, length so far), and where on it: along, round."""
    best, at, u0, v0 = 1e9, 0.0, 0.0, 0.0
    for j in range(len(L) - 1):
        a, b = L[j], L[j + 1]
        ex, ey, ez = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        t = ((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / (ex * ex + ey * ey + ez * ez + 1e-12)
        t = min(1.0, max(0.0, t))
        qx, qy, qz = x - a[0] - ex * t, y - a[1] - ey * t, z - a[2] - ez * t
        s = 1 - t
        w, h = a[9] * s + b[9] * t, a[10] * s + b[10] * t
        nx, ny, nz = a[3] * s + b[3] * t, a[4] * s + b[4] * t, a[5] * s + b[5] * t
        bx, by, bz = a[6] * s + b[6] * t, a[7] * s + b[7] * t, a[8] * s + b[8] * t
        v, u = (qx * nx + qy * ny + qz * nz) / h, (qx * bx + qy * by + qz * bz) / w
        far2 = qx * qx + qy * qy + qz * qz
        e2 = (qx * ex + qy * ey + qz * ez) ** 2 / (ex * ex + ey * ey + ez * ez + 1e-12) / (h * h)  # past an end
        r = math.sqrt(u * u + v * v + e2) + 1e-6
        d = math.sqrt(far2) * (1 - 1 / r) if r > 0.25 else -h
        if d < best:
            best, at, u0, v0 = d, a[11] * s + b[11] * t, u * w, v * h
    return best, at, u0, v0


@njit(fastmath=True)
def line_at(x, z, line):
    """How high the hairline is on this side of the head."""
    a = abs(math.degrees(math.atan2(x, z - MIDDLE[2])))
    i = 0
    while i < len(line) - 2 and line[i + 1, 0] < a:
        i += 1
    k = (a - line[i, 0]) / (line[i + 1, 0] - line[i, 0])
    k = k * k * (3 - 2 * k)
    return CHIN + BIG * (line[i, 1] + (line[i + 1, 1] - line[i, 1]) * k)


FAR = 0.050  # fields are not measured further out than this


@njit(parallel=True, fastmath=True)
def scalp(G, low, v, line, layer, top):
    """A layer all over the scalp, down to the hairline."""
    for i in prange(G.shape[0]):
        x = low[0] + i * v
        for j in range(G.shape[1]):
            y = low[1] + j * v
            for k in range(G.shape[2]):
                z, d = low[2] + k * v, FAR
                if y > 1.42:
                    d = min(FAR, bare(x, y, z))
                    high = y - line_at(x, z, line)
                    d = smax(d - (layer + top * step(1.60, 1.73, y)) * math.sqrt(min(1.0, max(0.0, high / 0.022))), -high, 0.0015)
                G[i, j, k] = min(FAR, d)


@njit(parallel=True, fastmath=True)
def add(G, low, v, L, melt):
    """Melts a lock into it."""
    a, b = np.empty(3, np.int64), np.empty(3, np.int64)
    for c in range(3):
        a[c] = max(0, int((L[:, c].min() - L[:, 9].max() - FAR - low[c]) / v))
        b[c] = min(G.shape[c], int((L[:, c].max() + L[:, 9].max() + FAR - low[c]) / v) + 2)
    for i in prange(a[0], b[0]):
        for j in range(a[1], b[1]):
            for k in range(a[2], b[2]):
                d = lock_at(low[0] + i * v, low[1] + j * v, low[2] + k * v, L)[0]
                if d < G[i, j, k] + melt:
                    G[i, j, k] = smin(G[i, j, k], d, melt)


class Hair:
    """Locks that melt into one mass, with a layer on the scalp under them. `lay` adds a lock, `field` is all of it, `finish` dresses what is left of it after thinning."""

    def __init__(self, name, seed=1, layer=0.007, top=0.0, melt=0.0035, part=None, **head):
        self.name, self.rnd, self.head = name, np.random.default_rng(seed), Head(**head)
        self.layer, self.top, self.melt, self.line = layer, top, melt, head.get("line", LINE)
        self.part = part  # where it is parted: x
        self.rows, self.tones, self.bones = [], [], []
        self.extra = []

    def grow(self, az, t, long, comb, lift=lambda s: 0.008, n=5, stiff=0.6, first=None, hold=0.35, field=solid):
        """The middle line of a lock: starts on the scalp, follows `comb(p, s, out)`, and stays `lift(s)` outside of what it lies on."""
        p, out = self.head.at(az, t)
        p = p + out * 0.001
        d = unit(first if first is not None else comb(p, 0.0, out))
        line, sub = [p.copy()], 5
        for k in range(n * sub):
            s = (k + 1) / (n * sub)
            out = np.array(slope(field, *p, 0.004))
            d = unit(d * stiff + unit(comb(p, s, out)) * (1 - stiff))
            p = p + d * long / (n * sub)
            far, want = field(*p), lift(s)
            if far < want:
                p = p + out * (want - far)
            elif hold:
                p = p - out * (far - want) * hold * 0.3
            line.append(p.copy())
        return np.array(line)

    def lay(self, line, wide, thick, tone=None, field=bare, bone=None, facing=None, side=None):
        """A lock round a line. `wide(s)` is half its width, `thick(s)` half its height."""
        m = 16
        far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        line = np.column_stack([np.interp(np.linspace(0, far[-1], m), far, line[:, i]) for i in range(3)])
        s = np.linspace(0, 1, m)
        T_ = np.gradient(line, axis=0)
        T_ /= np.linalg.norm(T_, axis=1, keepdims=True) + 1e-12
        N = np.array([slope(field, *p, 0.012) for p in line]) if facing is None else np.broadcast_to(np.asarray(facing, float), line.shape).copy()
        if side is not None:  # which way it is wide
            N = np.cross(side, T_)
        for i in range(1, m):  # no sudden turns
            N[i] = unit(N[i] * 0.6 + N[i - 1] * 0.4)
        N -= T_ * (N * T_).sum(1, keepdims=True)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        self.rows.append(np.column_stack([line, N, np.cross(T_, N), [max(0.0012, wide(k)) for k in s], [max(0.0012, thick(k)) for k in s], s * far[-1]]))
        self.tones.append(self.rnd.uniform(0, 0.6) if tone is None else tone)
        self.bones.append(bone)

    def field(self, v=0.0022):
        low, high = (np.array(c, float) for c in self.box())
        G = np.empty(tuple(np.ceil((high - low) / v).astype(int) + 1), np.float64)
        scalp(G, low, v, self.line, self.layer, self.top)
        for row in self.rows:
            add(G, low, v, row, self.melt)
        if self.part is not None:
            x, y, z = (low[c] + np.arange(G.shape[c]) * v for c in range(3))
            G += 0.0075 * np.exp(-(((x - self.part) / 0.0042) ** 2))[:, None, None] * B.step(1.60, 1.66, y)[None, :, None] * B.step(-0.075, -0.03, z)[None, None, :]
        n0, n1, n2 = (c - 2 for c in G.shape)

        @njit(fastmath=True)
        def hair(x, y, z):
            a, b, c = (x - low[0]) / v, (y - low[1]) / v, (z - low[2]) / v
            if a < 0 or b < 0 or c < 0 or a >= n0 or b >= n1 or c >= n2:
                return FAR
            i, j, k = int(a), int(b), int(c)
            a, b, c = a - i, b - j, c - k
            low_ = (G[i, j, k] * (1 - c) + G[i, j, k + 1] * c) * (1 - b) + (G[i, j + 1, k] * (1 - c) + G[i, j + 1, k + 1] * c) * b
            top_ = (G[i + 1, j, k] * (1 - c) + G[i + 1, j, k + 1] * c) * (1 - b) + (G[i + 1, j + 1, k] * (1 - c) + G[i + 1, j + 1, k + 1] * c) * b
            return low_ * (1 - a) + top_ * a

        return hair

    def box(self):
        p = np.concatenate([r[:, :3] for r in self.rows] or [np.array([[0, 1.6, 0.0]])])
        return np.minimum(p.min(0) - 0.04, [-0.16, 1.43, -0.18]), np.maximum(p.max(0) + 0.04, [0.16, 1.79, 0.16])

    def finish(self, p, f, slots=("hair", "hairDark")):
        """Threads that run along the locks, and light and colour, for the thinned mass."""
        field = self.field()
        n = settle(field, p, 0.0, 0.0022)
        rows = np.ascontiguousarray(self.rows) if self.rows else np.zeros((0, 2, 12))
        mid = p[f].mean(1) + n[f].mean(1) * -0.001
        who, wheres = nearest(mid, p, f, rows)
        P, N, UV, M, Sh, F, Bn, own = [], [], [], [], [], np.empty_like(f), [], {}
        light = np.array([openness(field, *q, *m, 0.035) * openness(solid, *(q + m * 0.004), *m, 0.05) for q, m in zip(p, n)])
        skin = np.array([bare(*q) for q in p])
        for t, (face, i) in enumerate(zip(f, who)):
            for c, v in enumerate(face):
                key = (v, i)
                if key not in own:
                    own[key] = len(P)
                    P.append(p[v]); N.append(n[v])
                    q = p[v] - MIDDLE
                    if i >= 0:
                        _, along_, side, high = lock_at(*p[v], rows[i])
                        k = along_ / rows[i][-1, 11]
                        wide, tall = np.interp(k, np.linspace(0, 1, 16), rows[i][:, 9]), np.interp(k, np.linspace(0, 1, 16), rows[i][:, 10])
                        round_ = math.atan2(high / tall, side / wide) - math.pi / 2
                        round_ = (round_ + math.pi) % (2 * math.pi) - math.pi
                        UV.append((i * 0.37 % 1 + round_ * 0.5 * (wide + tall) / TILE[0], i * 0.61 % 1 + along_ / TILE[1]))
                        M.append(self.tones[i] * (1 - 0.6 * k) + 0.35 * (1 - k) ** 3)
                    else:
                        UV.append((math.atan2(q[0], q[2]) * 0.13 / TILE[0], (q[1] + abs(q[2]) * 0.3) / TILE[1]))
                        M.append(0.55)
                    Sh.append(0.30 + 0.70 * light[v])
                    Bn.append(self.bones[i] if i >= 0 else None)
                F[t, c] = own[key]
        P, N, UV, M, Sh = (np.array(v) for v in (P, N, UV, M, Sh))
        # Round the back the threads of the layer jump; so does the light on them, under the locks nobody sees it
        out = np.column_stack([np.full(len(P), S[slots[0]]), np.full(len(P), S[slots[1]]), np.clip(M, 0, 1) * 255, np.clip(Sh, 0, 1) * 255])
        thin = np.array([bare(*q) for q in P])
        edge = np.array([q[1] - line_at(q[0], q[2], self.line) for q in P])
        soft = (thin < 0.0045) & (edge < 0.02) & (who_of(own, len(P)) < 0)  # hair gets thinner towards the hairline
        out[soft, 1] = S["skin"]
        out[soft, 2] = 255 * 0.85 * np.clip(1 - thin[soft] / 0.0045, 0, 1)
        out[soft, 3] = 255
        for q, m, g, uv, paint, bone in self.extra:
            F = np.concatenate([F, np.asarray(g) + len(P)])
            P, N, UV, out = np.concatenate([P, q]), np.concatenate([N, m]), np.concatenate([UV, uv]), np.concatenate([out, paint])
            Bn += [bone] * len(q)
        w = self.weigh(P, Bn)
        b, k = B.four(w)
        print(f"{self.name}: {len(F)} triangles, {len(P)} points", flush=True)
        return dict(points=P, normals=N, faces=F, uv=UV, paint=out.round().astype(np.uint8), bones=b, weights=k)

    def weigh(self, p, bones):
        """The head holds it down to the ears; what hangs lower lies on the neck and the chest."""
        w = B.Weights(head=np.ones(len(p)))
        w.take("head", "neck", 0.55 * step2(1.47, 1.38, p[:, 1]))
        w.take("head", "chest", step2(1.43, 1.30, p[:, 1]))
        w.take("neck", "chest", step2(1.43, 1.30, p[:, 1]))
        own = np.array([b is not None for b in bones])
        if own.any():
            for k in list(w):
                w[k] = np.where(own, 0, w[k])
            for name in ("head", "hair1", "hair2", "chest"):
                more = np.array([(b(q) if callable(b) else b).get(name, 0) if b else 0 for q, b in zip(p, bones)])
                w[name] = w.get(name, np.zeros(len(p))) + more
        return w


def who_of(own, n):
    out = np.empty(n, int)
    for (_, i), k in own.items():
        out[k] = i
    return out


@njit
def nearest(mid, p, f, rows):
    """Which lock each triangle belongs to; -1 is the layer on the scalp."""
    who = np.empty(len(mid), np.int64)
    for t in range(len(mid)):
        x, y, z = mid[t]
        best, who[t] = bare(x, y, z) - 0.0065 if y > 1.44 else 9.0, -1
        for i in range(len(rows)):
            d = lock_at(x, y, z, rows[i])[0]
            if d < best:
                best, who[t] = d, i
    return who, 0


step2 = B.step
smooth = lambda a, b, x: float(B.step(a, b, x))
taper = lambda w, tip=0.12, belly=0.35: (lambda s: w * (0.62 + 0.38 * math.sin(math.pi * min(1, s / (2 * belly)))) * (1 - (1 - tip) * max(0.0, (s - 0.45) / 0.55) ** 1.7))
DOWN = np.array([0, -1.0, 0])


def away(h, p, out):
    """Along the scalp, away from the crown."""
    d = p - (MIDDLE + h.head.crown * 0.13)
    return unit(d - out * (d @ out))


def stream(h, rows, comb, high, over, thick=0.0085):
    """Long locks from the crown to the hairline, which end in points there. Rows of: how far down they start, how many round the head, half width."""
    for r, (t, count, w) in enumerate(rows):
        for i in range(count):
            az = 360 * (i + 0.5 * (r % 2)) / count + h.rnd.uniform(-3, 3) - 180
            p, _ = h.head.at(az, t)
            q, _ = h.head.at(az, 1.0)
            long = np.linalg.norm(q - p) * 1.10 + over(az) * h.rnd.uniform(0.7, 1.3)
            up = high(az) * h.rnd.uniform(0.9, 1.12) * (1 - 0.22 * r)
            line = h.grow(az, t, long, comb(az), lambda s: 0.0055 + up * math.sin(math.pi * min(1, 0.10 + 0.86 * s)) ** 0.8, n=10, stiff=0.5, hold=0.6)
            w1 = w * h.rnd.uniform(0.9, 1.12)
            h.lay(line, lambda s: w1 * (0.45 + 0.55 * smooth(0, 0.55, s)) * (1 - 0.92 * max(0.0, (s - 0.62) / 0.38) ** 1.35), lambda s: thick * (1 - 0.7 * max(0.0, (s - 0.62) / 0.38)))


front = lambda az, a, b: 1 - smooth(a, b, abs((az + 180) % 360 - 180))


def short():
    h = Hair("short", 3, layer=0.0080, top=0.006, crown=(170, 66))

    def comb(az):
        f = front(az, 50, 95)
        # Over to their right and forward on top, back over the ears, down behind
        return lambda p, s, out: away(h, p, out) + f * np.array([-0.75, -0.25 * s, 0.25]) + (1 - f) * np.array([0.25, -0.2, -0.45 * front(az, 80, 130)])

    stream(h, ((0.10, 13, 0.0260), (0.36, 19, 0.0220), (0.66, 25, 0.0175)), comb, lambda az: 0.007 + 0.018 * front(az, 35, 100), lambda az: 0.004 + 0.034 * front(az, 30, 75))
    return h


def spiky():
    h = Hair("spiky", 5, layer=0.0080, top=0.010, crown=(180, 70))
    stream(h, ((0.30, 17, 0.0220), (0.62, 23, 0.0175)), lambda az: lambda p, s, out: away(h, p, out) + front(az, 80, 130) * np.array([0, -0.2, -0.6]), lambda az: 0.006, lambda az: 0.004)
    for t, count, long, w in ((0.08, 5, 0.105, 0.030), (0.34, 8, 0.118, 0.033), (0.62, 10, 0.108, 0.030), (0.90, 11, 0.078, 0.024)):
        for i in range(count):
            az = -90 + 180 * (i + 0.5) / count + h.rnd.uniform(-4, 4) if t > 0.1 else 72 * i + 20
            to = np.array([0.12, 0.85, 0.38])
            comb = lambda p, s, out: away(h, p, out) * (0.95 - 0.8 * s) + out * (0.18 + 0.85 * s) + to * (0.2 + 0.9 * s)
            line = h.grow(az, t, long * h.rnd.uniform(0.85, 1.15) * (1 - 0.45 * smooth(35, 85, abs(az)) * (t > 0.1)), comb, lambda s: 0.0045 + 0.004 * s, n=8, stiff=0.72, hold=0)
            _, out = h.head.at(az, t)
            w1 = w * h.rnd.uniform(0.9, 1.1)
            h.lay(line, lambda s: w1 * (0.55 + 0.45 * smooth(0, 0.3, s)) * (1 - s) ** 0.62 + 0.0014, lambda s: 0.0150 * (1 - s) ** 0.70 + 0.0014, side=unit(np.cross(line[3] - line[0], out)))
    return h


def buzz():
    return Hair("buzz", 7, layer=0.0048)


def curls():
    """Every curl is a snail, thickest in the middle, and they lie half over each other."""
    h = Hair("curls", 11, layer=0.016, top=0.010, melt=0.0022)
    for t, count, high, size in ((0.06, 3, 0.031, 0.030), (0.28, 8, 0.031, 0.031), (0.50, 12, 0.028, 0.030), (0.72, 14, 0.022, 0.027), (0.93, 14, 0.013, 0.022)):
        for i in range(count):
            az = 360 * (i + 0.5 * (count % 2)) / count + h.rnd.uniform(-7, 7)
            x = abs((az + 180) % 360 - 180)
            if t > 0.8 and 72 < x < 108:
                continue
            p, out = h.head.at(az, t)
            up = unit(out + h.rnd.normal(0, 0.28, 3))
            d = unit(np.cross(up, h.rnd.normal(0, 1, 3)))
            e = np.cross(up, d) * h.rnd.choice((-1, 1))
            s = np.linspace(0, 1, 30)
            a = 2 * math.pi * 1.75 * s
            far = size * h.rnd.uniform(0.9, 1.12) * (0.10 + 0.72 * s ** 0.8)
            line = p + out * (high * h.rnd.uniform(0.9, 1.1)) + d * (far * np.cos(a))[:, None] + e * (far * np.sin(a))[:, None] + up * (0.016 * (1 - s) ** 1.2 - 0.004)[:, None]
            if x < 60 and t > 0.6:
                line[:, 1] = np.maximum(line[:, 1], CHIN + BIG * 0.205)
            h.lay(line, lambda q: size * 0.36 * (0.75 + 0.35 * math.sin(math.pi * q)) * (1 - 0.6 * max(0, q - 0.8) / 0.2), lambda q: size * 0.33 * (1 - 0.6 * max(0, q - 0.8) / 0.2), facing=up)
    return h


def ball_uv(p, scale, doubled):
    d = p - MIDDLE
    a = np.arctan2(d[:, 0], d[:, 2])
    a[len(a) - doubled:] += 2 * math.pi
    r = np.linalg.norm(d, axis=1)
    return np.column_stack([a * 0.17 / scale, np.arcsin(np.clip(d[:, 1] / r, -1, 1)) * 0.17 / scale])


class Afro:
    """A round cloud; no locks, only curls in the picture."""

    def field(self):
        return cloud

    def box(self):
        return (-0.24, 1.40, -0.26), (0.24, 1.92, 0.20)

    def finish(self, p, f):
        n = settle(cloud, p, 0.0, 0.002)
        light = np.array([openness(cloud, *q, *m, 0.06) for q, m in zip(p, n)])
        doubled = len(p)
        f, p, n, light = split_back(p, f, n, light)
        w = B.Weights(head=np.ones(len(p)))
        b, k = B.four(w)
        paint = np.column_stack([np.full(len(p), S["curl"]), np.full(len(p), S["curlDark"]), np.full(len(p), 64), 255 * (0.35 + 0.65 * light)]).round().astype(np.uint8)
        return dict(points=p, normals=n, faces=f, uv=ball_uv(p, 0.085, len(p) - doubled), paint=paint, bones=b, weights=k)


def split_back(p, f, n, open_):
    """Doubles the points where the angle round the head jumps, behind."""
    a = np.arctan2(p[:, 0], p[:, 2] + 0.014)
    q = a[f]
    wrap = q.max(1) - q.min(1) > math.pi
    f = f.copy()
    extra = {}
    P, N, O = list(p), list(n), list(open_)
    for t in np.nonzero(wrap)[0]:
        for c in range(3):
            i = f[t, c]
            if a[i] < 0:
                if i not in extra:
                    extra[i] = len(P)
                    P.append(p[i]); N.append(n[i]); O.append(open_[i])
                f[t, c] = extra[i]
    return f, np.array(P), np.array(N), np.array(O)


_r = np.random.default_rng(2)
PUFFS = []
for _i in range(210):
    _y = 1 - 2 * (_i + 0.5) / 210
    _a = _i * 2.399963
    _d = np.array([math.sqrt(1 - _y * _y) * math.cos(_a), _y, math.sqrt(1 - _y * _y) * math.sin(_a)])
    _q = np.array([0, 1.640, -0.030]) + _d * np.array([0.190, 0.182, 0.184]) * _r.uniform(0.955, 1.02)
    if _q[1] > 1.455:
        PUFFS.append((*_q, _r.uniform(0.020, 0.030)))
PUFFS = np.array(PUFFS)


@fast
def cloud(x, y, z):
    d = egg(x, y, z, 0, 1.640, -0.030, 0.193, 0.185, 0.187)
    if abs(d) < 0.05:
        for q in PUFFS:
            d = smin(d, ball(x, y, z, q[0], q[1], q[2], q[3]), 0.012)
    s = abs(x)
    # The face and the ears stay free, and the neck
    face = egg(s, y, z, 0, 1.560, 0.150, 0.112, 0.112, 0.130)
    d = smax(d, -face, 0.022)
    d = smax(d, -egg(s, y, z, 0.150, 1.525, 0.004, 0.060, 0.056, 0.050), 0.020)
    d = smax(d, 1.440 + 0.25 * max(0.0, z + 0.05) - y, 0.030)
    return d


def hang(h, part, rows, long, wide, thick=0.009, wave=0.0, spread=0.128, back=-0.115, high=0.010, front=1.20, body=0.0):
    """Hair that is parted at x = `part` and falls over the shoulders."""
    for t, count, layer in rows:
        for i in range(count):
            az = 360 * (i + 0.5) / count + h.rnd.uniform(-3, 3) - 180
            p0, _ = h.head.at(az, t)
            side = 1.0 if p0[0] > part else -1.0
            x = abs((az + 180) % 360 - 180)
            ahead = x < 70  # these frame the face and fall in front of the shoulder
            goes = np.array([side * (0.95 if ahead else 0.50), -0.35, 0.02 if ahead else -0.45])
            phase = 2.2 * (az / 60) + h.rnd.uniform(-0.5, 0.5)  # neighbours wave together

            def comb(p, s, out, goes=goes, side=side, ahead=ahead, phase=phase):
                k = smooth(1.66, 1.56, p[1])
                d = goes * (1 - k) + DOWN * (0.25 + 1.5 * k)
                d = d + np.array([-side * max(0.0, abs(p[0]) - spread) * 14 * k, 0, 0])
                d = d + np.array([0, 0, (0.075 if ahead else back) - p[2]]) * 9 * smooth(1.60, 1.50, p[1])
                if ahead and p[1] > 1.50 and abs(p[0]) < 0.098:  # out of the face
                    d = d + np.array([side * 2.2, 0, -0.5])
                if wave:
                    d = d + np.array([math.cos(p[1] * 62 + phase) * wave, 0, math.sin(p[1] * 62 + phase) * wave * 0.8]) * smooth(1.72, 1.62, p[1])
                return d

            l = long * h.rnd.uniform(0.95, 1.04) * (front if ahead else 1) + (p0[1] - 1.66) * 0.5
            lift = layer * high + 0.0050
            line = h.grow(az, t, l, comb, lambda s: lift * (0.55 + 0.45 * min(1, s * 4)) + body * math.sin(math.pi * min(1, s * 1.3)), n=9, stiff=0.72, hold=0.5)
            w = wide * h.rnd.uniform(0.88, 1.12)
            h.lay(line, lambda s, w=w: w * (0.60 + 0.40 * min(1, s * 3)) * (1 - 0.85 * max(0, (s - 0.74) / 0.26) ** 1.5), lambda s: thick * (1 - 0.65 * max(0, (s - 0.7) / 0.3)), field=solid)


def long():
    h = Hair("long", 17, layer=0.0095, top=0.006, part=0.0, crown=(180, 82))
    hang(h, 0.0, ((0.16, 9, 1.1), (0.40, 13, 0.8), (0.66, 15, 0.5), (0.90, 15, 0.1)), 0.46, 0.0290, spread=0.120)
    return h


def wavy():
    h = Hair("wavy", 19, layer=0.0095, top=0.008, part=0.030, crown=(170, 80))
    hang(h, 0.030, ((0.14, 8, 1.9), (0.38, 12, 1.4), (0.64, 14, 0.8), (0.90, 14, 0.2)), 0.330, 0.0260, thick=0.0115, wave=0.75, spread=0.140, high=0.013, front=1.0, body=0.008)
    return h


def pulled(h, to, count=26, w=0.0125, lift=0.0080):
    """Everything combed tightly to one place on the head."""
    to = np.asarray(to, float)
    for i in range(count):
        az = 360 * (i + 0.5) / count
        p, _ = h.head.at(az, 0.97)
        far = np.linalg.norm(p - to)
        line = h.grow(az, 0.97, far * 1.12, lambda p, s, out: unit(to - p), lambda s: 0.001 + lift * min(1, s * 3.5), n=5, stiff=0.3, hold=0.7, field=bare)
        line[-1] = to + (line[-1] - to) * 0.45
        h.lay(line, lambda s: w * (1.15 - 0.45 * s), lambda s: 0.0052)


def wisps(h, spots, long=0.085, curl=0.4):
    """A few loose hairs at the temples."""
    for az, out_ in spots:
        side = 1 if az > 0 else -1
        line = h.grow(az, 0.96, long * h.rnd.uniform(0.9, 1.1), lambda p, s, out: np.array([side * (0.62 - 0.9 * s), -0.55 - 0.7 * s, 0.42 - 0.6 * s]), lambda s: 0.004 + out_ * math.sin(math.pi * min(1, s * 1.1)), n=5, hold=0.4)
        h.lay(line, taper(0.0060, 0.15), taper(0.0042, 0.3))


def band(h, at, axis, r, thick=0.0062, bone=None, slots=("second", "second")):
    """A hair band: a ring."""
    axis = unit(axis)
    a = unit(np.cross(axis, (0.3, 0.2, 1.0)))
    b = np.cross(axis, a)
    P, N, U = [], [], []
    for i in range(11):
        t = 2 * math.pi * i / 10
        d = a * math.cos(t) + b * math.sin(t)
        for j in range(5):
            q = 2 * math.pi * j / 4
            m = d * math.cos(q) + axis * math.sin(q)
            P.append(at + d * r + m * thick); N.append(m); U.append((i * 0.3, j * 0.2))
    f = []
    for i in range(10):
        for j in range(4):
            x, y = i * 5 + j, (i + 1) * 5 + j
            f += [(x, y, y + 1), (x, y + 1, x + 1)]
    f, P, N = np.array(f), np.array(P), np.array(N)
    if (np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]) * N[f[:, 0]]).sum() < 0:
        f = f[:, ::-1]
    paint = np.column_stack([np.full(len(P), S[slots[0]]), np.full(len(P), S[slots[1]]), np.zeros(len(P)), np.full(len(P), 255)])
    h.extra.append((P, N, f, np.array(U), paint, bone))


def ponytail():
    h = Hair("ponytail", 23, layer=0.0080, crown=(180, 45))
    knot = np.array([0, 1.662, -0.158])
    pulled(h, knot)
    wisps(h, ((38, 0.012), (-44, 0.010)))
    band(h, knot + np.array([0, 0.004, -0.010]), (0, 0.35, -1), 0.0175, bone={"hair1": 0.7, "head": 0.3})
    for i in range(9):
        a = 2 * math.pi * i / 8
        out = np.array([math.cos(a), math.sin(a) * 0.9, -0.25]) * (i < 8)
        s = np.linspace(0, 1, 17)
        long = 0.40 * (0.93 + 0.07 * math.sin(i * 2.3)) * (1.05 if i == 8 else 1)
        # Up and back, over, and down, with a swing at the end
        mid = knot + np.array([0, 0, -0.008]) + np.column_stack([0.010 * np.sin(s * 6 + 0.4), 0.050 * np.sin(np.minimum(1, s * 3) * math.pi / 2) - long * np.clip(s - 0.10, 0, 1) ** 1.25, -0.066 * np.sin(np.minimum(1, s * 2.2) * math.pi / 2) + 0.014 * s - 0.022 * s ** 5])
        fat = 0.009 + 0.021 * np.sin(np.minimum(1, s * 1.7) * math.pi / 2) - 0.026 * np.clip(s - 0.45, 0, 1) ** 1.2
        h.lay(mid + out * fat[:, None], lambda q: 0.0170 * (0.5 + 0.5 * min(1, q * 3.5)) * (1 - 0.88 * max(0, (q - 0.6) / 0.4) ** 1.4), lambda q: 0.0135 * (0.7 + 0.3 * min(1, q * 3.5)) * (1 - 0.82 * max(0, (q - 0.6) / 0.4) ** 1.3), facing=out if i < 8 else (0, 0.3, -1.0), bone=lambda p: {"hair1": 1 - smooth(1.62, 1.44, p[1]), "hair2": smooth(1.62, 1.44, p[1])})
    return h


def bun():
    h = Hair("bun", 29, layer=0.0080, crown=(180, 62))
    knot = np.array([0, 1.716, -0.108])
    axis = unit([0, 0.62, -0.78])
    pulled(h, knot)
    wisps(h, ((40, 0.012), (-42, 0.012), (150, 0.006), (-158, 0.006)), 0.070)
    c = knot + axis * 0.030
    a = unit(np.cross(axis, (1, 0, 0)))
    b = np.cross(axis, a)
    for i in range(9):  # locks that wind round it
        t0 = 2 * math.pi * i / 9
        s = np.linspace(0, 1, 8)
        turn = t0 + s * 3.0
        r = 0.050 * np.sin(np.linspace(0.62, 2.75, 8)) ** 0.8
        hgt = -0.040 * np.cos(np.linspace(0.55, 2.80, 8)) + 0.004 * (i % 3)
        line = c + (a * np.cos(turn)[:, None] + b * np.sin(turn)[:, None]) * r[:, None] - axis * hgt[:, None] * -1
        h.lay(line, lambda q: 0.0165 * (0.8 + 0.4 * math.sin(math.pi * q)), lambda q: 0.0095, facing=None, field=Knot(c))
    band(h, knot + axis * 0.000, axis, 0.030, 0.0055)
    return h


def Knot(c):
    x0, y0, z0 = (float(v) for v in c)
    return njit(lambda x, y, z: math.sqrt((x - x0) ** 2 + (y - y0) ** 2 + (z - z0) ** 2) - 0.05)


def braids():
    h = Hair("braids", 31, layer=0.0080, part=0.0, crown=(180, 84))
    for side in (1, -1):
        to = np.array([side * 0.108, 1.478, -0.052])
        for t, count, lift in ((0.10, 6, 0.0085), (0.55, 8, 0.0060), (0.97, 10, 0.0035)):
            for i in range(count):
                az = side * (6 + 170 * (i + 0.5) / count)
                p, _ = h.head.at(az, t)
                if p[0] * side < 0.002:
                    continue
                far = np.linalg.norm(p - to)
                line = h.grow(az, t, far * 1.22, lambda p, s, out: unit(to - p), lambda s: 0.002 + lift, n=6, stiff=0.3, hold=0.7, field=solid)
                line[-1] = to + (line[-1] - to) * 0.4
                h.lay(line, lambda s: 0.0150 * (1 - 0.40 * s), lambda s: 0.0050)
        # The plait: links that overlap left and right
        path = h_path(side)
        n = 11
        for i in range(n * 2):
            s = i / (n * 2)
            p, d = path(s), unit(path(s + 0.03) - path(s))
            out = np.array(slope(solid, *p, 0.02))
            out = unit(out - d * (out @ d))
            across = np.cross(d, out)
            k = 1 if i % 2 else -1
            size = 1.42 - 0.42 * s
            a = p + across * k * 0.0125 * size - d * 0.010
            q = np.linspace(0, 1, 5)[:, None]
            line = a + d * (0.034 * size * q) - across * k * (0.0210 * size * q ** 1.4) + out * (0.0070 * size * np.sin(q * math.pi) - 0.001)
            h.lay(line, lambda v: 0.0118 * size * math.sin(math.pi * (0.16 + 0.70 * v)), lambda v: 0.0092 * size * math.sin(math.pi * (0.18 + 0.68 * v)), facing=out, tone=0.25 * (i % 2))
        e, d = path(1.0), unit(path(1.0) - path(0.96))
        band(h, e, d, 0.0110, 0.0055)
        for j in range(4):
            o = np.array([math.cos(j * 2.1), 0, math.sin(j * 2.1)]) * (j < 3)
            s = np.linspace(0, 1, 9)[:, None]
            h.lay(e + d * (0.062 if j == 3 else 0.052) * s + o * (0.004 + 0.007 * np.sin(s * 2.8)), lambda q: 0.0105 * (0.75 + 0.5 * math.sin(math.pi * min(1, q * 1.4))) * (1 - 0.85 * max(0, (q - 0.4) / 0.6) ** 1.5), lambda q: 0.0095 * (1 - 0.80 * max(0, (q - 0.4) / 0.6) ** 1.5), facing=o if j < 3 else (0, 0.2, 1.0))
    return h


def h_path(side):
    pts = [np.array([side * 0.108, 1.482, -0.050])]
    p, d = pts[0].copy(), unit([side * 0.15, -0.95, 0.25])
    for _ in range(70):
        want = np.array([side * (0.098 - abs(p[0])) * 8, -1.0, (0.10 if p[1] > 1.30 else 0.13) * 6 - p[2] * 6])
        d = unit(d * 0.75 + unit(want) * 0.25)
        p = p + d * 0.005
        far = solid(*p)
        if far < 0.0145:
            p = p + np.array(slope(solid, *p, 0.006)) * (0.0145 - far)
        pts.append(p.copy())
    pts = np.array(pts)
    return lambda s: np.array([np.interp(np.clip(s, 0, 1.05) * (len(pts) - 1), np.arange(len(pts)), pts[:, i]) for i in range(3)])


# How many triangles each keeps
WANT = dict(short=2000, spiky=2100, buzz=420, curls=2600, afro=1700, long=2300, wavy=2400, ponytail=1900, bun=1700, braids=2600)
ALL = dict(short=short, spiky=spiky, buzz=buzz, curls=curls, afro=Afro, long=long, wavy=wavy, ponytail=ponytail, bun=bun, braids=braids)
