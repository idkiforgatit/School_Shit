"""The skeleton, and which bones a point follows. All bones rest unturned, so a turn of the app is a turn in the world."""
import math

import numpy as np

import head as H
from body import ANKLE, AX, AY, BENDS, FINGERS, FORE, HIP, KNEE, PIECES, SHOULDER, UPPER

up = lambda x, y, z: (x * H.BIG, H.CHIN + y * H.BIG, z * H.BIG)  # from the head's own metres


def on_arm(u, v=0.0, w=0.0):
    return SHOULDER[0] + AX * u - AY * w, SHOULDER[1] + AY * u + AX * w, SHOULDER[2] + v


END = UPPER + FORE
BONES = {  # name: (parent, joint)
    "hips": (None, (0, 0.88, 0)), "spine": ("hips", (0, 1.0, 0)), "chest": ("spine", (0, 1.15, 0)), "neck": ("chest", (0, 1.37, -0.015)), "head": ("neck", (0, 1.43, -0.012)),
    "jaw": ("head", up(0, 0.082, -0.004)), "lipTop": ("head", up(0, 0.058, 0.088)), "hair1": ("head", (0, 1.52, -0.115)), "hair2": ("hair1", (0, 1.37, -0.150)),
    "cape1": ("chest", (0, 1.30, -0.10)), "cape2": ("cape1", (0, 1.02, -0.165)), "cape3": ("cape2", (0, 0.78, -0.19)),
}
flip = lambda p: (-p[0], p[1], p[2])
for tag, m in (("L", lambda p: p), ("R", flip)):
    finger = lambda i, k: on_arm(END + FINGERS[i][0] + (FINGERS[i][2] * PIECES[0] * math.cos(BENDS[0]) if k else 0), FINGERS[i][1] + (0.02 * (i - 1.5) * 0.045 if k else 0), -0.003 if k else 0.0)
    BONES |= {
        "lip" + tag: ("head", m(up(H.MW, H.MY + 0.006, 0.080))), "lid" + tag: ("head", m(up(H.EX, H.EY, H.EZ))), "low" + tag: ("head", m(up(H.EX, H.EY, H.EZ))), "eye" + tag: ("head", m(up(H.EX, H.EY, H.EZ))),
        "brow" + tag: ("head", m(up(0.046, 0.163, 0.088))),
        "clav" + tag: ("chest", m((0.035, 1.335, 0.0))), "upperArm" + tag: ("clav" + tag, m(SHOULDER)), "foreArm" + tag: ("upperArm" + tag, m(on_arm(UPPER))), "hand" + tag: ("foreArm" + tag, m(on_arm(END))),
        "thumb" + tag: ("hand" + tag, m(on_arm(END + 0.022, 0.021, -0.005))), "point" + tag: ("hand" + tag, m(finger(3, 0))), "pointTip" + tag: ("point" + tag, m(finger(3, 1))),
        "fist" + tag: ("hand" + tag, m(finger(1, 0))), "fistTip" + tag: ("fist" + tag, m(finger(1, 1))),
        "thigh" + tag: ("hips", m(HIP)), "shin" + tag: ("thigh" + tag, m(KNEE)), "foot" + tag: ("shin" + tag, m(ANKLE)), "toe" + tag: ("foot" + tag, m((0.113, 0.024, 0.090))),
    }
NAMES = list(BONES)
JOINTS = np.array([BONES[n][1] for n in NAMES], float)
PARENTS = [NAMES.index(p) if p else -1 for p, _ in BONES.values()]

step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
bell = lambda x, w: np.exp(-(np.asarray(x) / w) ** 2)
many = lambda f, p: np.array([f(*q) for q in np.asarray(p, float)])


class Weights(dict):
    """Bone name: how much of each point it moves. `take` gives part of what a bone holds to others."""

    def take(self, source, target, k):
        self[target] = self.get(target, 0) + self[source] * k
        self[source] = self[source] * (1 - k)
        return self


def left(p):
    return p[:, 0] >= 0


def share(w, source, name, k, side):
    for tag, mine in (("L", side), ("R", ~side)):
        w.take(source, name + tag, k * mine)


def trunk(p):
    y = p[:, 1]
    w = Weights(hips=np.ones(len(p)))
    w.take("hips", "spine", step(0.90, 1.04, y))
    w.take("spine", "chest", step(1.04, 1.21, y))
    w.take("chest", "neck", 0.35 * step(1.355, 1.41, y))
    return w


def arm_of(p):
    x, y, z = np.abs(p[:, 0]) - SHOULDER[0], p[:, 1] - SHOULDER[1], p[:, 2] - SHOULDER[2]
    return x * AX + y * AY, z, -x * AY + y * AX


def down_arm(w, p, source, mask):
    """Hands what `source` holds inside `mask` to the arm: shoulder, elbow, wrist."""
    u, _, _ = arm_of(p)
    side = left(p)
    for tag, mine in (("L", side), ("R", ~side)):
        w.take(source, "clav" + tag, 0.75 * mine * step(0.05, 0.16, np.abs(p[:, 0])) * step(1.17, 1.29, p[:, 1]))
        w.take(source, "upperArm" + tag, mine * mask * step(-0.035, 0.075, u))
        w.take("clav" + tag, "upperArm" + tag, mine * mask * step(-0.045, 0.070, u))
        w.take("upperArm" + tag, "foreArm" + tag, step(UPPER - 0.042, UPPER + 0.042, u))
        w.take("foreArm" + tag, "hand" + tag, step(END - 0.035, END + 0.020, u))


def top(hole):
    """For tops; `hole` tells the sleeves (below 0) from the trunk."""
    def weigh(p):
        w = trunk(p)
        down_arm(w, p, "chest", step(0.013, -0.013, many(hole, p)))
        if "spine" in w:  # under the arm
            u, _, _ = arm_of(p)
            far = step(0.013, -0.013, many(hole, p)) * step(0.02, 0.09, u)
            for tag, mine in (("L", left(p)), ("R", ~left(p))):
                w.take("spine", "upperArm" + tag, mine * far * step(UPPER + 0.03, UPPER - 0.03, u))
                w.take("spine", "foreArm" + tag, mine * far)
                w.take("hips", "foreArm" + tag, mine * far * step(END + 0.02, END - 0.035, u))
                w.take("hips", "hand" + tag, mine * far)
        return w
    return weigh


def arm(p):
    u, v, w_ = arm_of(p)
    side = left(p)
    w = Weights({"upperArmL": side * 1.0, "upperArmR": ~side * 1.0})
    i = np.argmin([np.hypot(v - (f[1] + (k - 1.5) * 0.045 * np.clip(u - END - f[0], 0, 0.08)), 0) for k, f in enumerate(FINGERS)], 0)
    start = END + FINGERS[i, 0]
    middle = start + FINGERS[i, 2] * PIECES[0]
    # The thumb: what lies along it, off the palm
    a, b = np.array([0.024, 0.024]), np.array([0.086, 0.055])
    q = np.column_stack([u - END, v]) - a
    along = q @ (b - a) / ((b - a) @ (b - a))
    off = np.linalg.norm(q - np.clip(along, 0, 1)[:, None] * (b - a), axis=1)
    thumb = step(0.018, 0.011, off) * step(-0.05, 0.35, along) * step(0.026, 0.034, v + 0.35 * np.clip(0.055 - (u - END), 0, 1))
    for tag in "LR":
        w.take("upperArm" + tag, "foreArm" + tag, step(UPPER - 0.040, UPPER + 0.040, u))
        w.take("foreArm" + tag, "hand" + tag, step(END - 0.030, END + 0.022, u))
        w.take("hand" + tag, "thumb" + tag, thumb)
        for name, mine in (("point", i == 3), ("fist", i < 3)):
            w.take("hand" + tag, name + tag, mine * step(-0.010, 0.006, u - start) * (thumb < 0.3))
            w.take(name + tag, name + "Tip" + tag, step(-0.006, 0.006, u - middle))
    return w


def legs(p):
    x, y, z = p.T
    w = Weights(hips=np.ones(len(p)))
    right = step(0.022, -0.022, x) * step(0.72, 0.80, y) + (x < 0) * step(0.80, 0.72, y)
    k = step(0.915, 0.775, y + 0.25 * np.clip(-z, 0, 0.08))
    for tag, mine in (("R", right), ("L", 1 - right)):
        w["thigh" + tag] = k * mine
        w["shin" + tag] = np.zeros(len(p))
        w.take("thigh" + tag, "shin" + tag, step(KNEE[1] + 0.055, KNEE[1] - 0.055, y))
        w["foot" + tag] = np.zeros(len(p))
        w.take("shin" + tag, "foot" + tag, 0.45 * step(0.13, 0.07, y))
    w["hips"] = 1 - k
    return w


def skirt(p):
    x, y, z = p.T
    w = Weights(hips=np.ones(len(p)))
    k = 0.86 * step(0.955, 0.70, y) * (0.55 + 0.45 * step(-0.10, 0.06, z))
    right = step(0.075, -0.075, x)
    w["thighR"], w["thighL"], w["hips"] = k * right, k * (1 - right), 1 - k
    return w


def shoe(p):
    side = left(p)
    w = Weights({"footL": side * 1.0, "footR": ~side * 1.0})
    for tag in "LR":
        w.take("foot" + tag, "shin" + tag, step(0.092, 0.150, p[:, 1]) * step(0.07, 0.03, p[:, 2]))
        w.take("foot" + tag, "toe" + tag, step(0.074, 0.112, p[:, 2]))
    return w


def face(p):
    x, y, z = np.abs(p[:, 0]) / H.BIG, (p[:, 1] - H.CHIN) / H.BIG, p[:, 2] / H.BIG
    side = left(p)
    w = Weights(head=np.ones(len(p)))
    # The neck
    k = step(-0.012, 0.014, many(lambda a, b, c: H.BIG * H.head(a / H.BIG, (b - H.CHIN) / H.BIG, c / H.BIG) - H.neck(a, b, c), p))
    w.take("head", "neck", k * step(1.475, 1.415, p[:, 1]))
    w.take("neck", "chest", step(1.392, 1.335, p[:, 1]))
    w.take("chest", "clavL", side * 0.6 * step(0.03, 0.12, p[:, 0]))
    w.take("chest", "clavR", ~side * 0.6 * step(0.03, 0.12, -p[:, 0]))
    return w


def one(name):
    return lambda p: Weights({name: np.ones(len(p))})


def backpack(p):
    return Weights(chest=np.ones(len(p))).take("chest", "spine", 0.6 * step(1.12, 0.95, p[:, 1]))


def cape(p):
    y = p[:, 1]
    w = Weights(chest=np.ones(len(p)))
    w.take("chest", "clavL", 0.5 * step(0.06, 0.16, p[:, 0]))
    w.take("chest", "clavR", 0.5 * step(0.06, 0.16, -p[:, 0]))
    down = step(1.33, 1.18, y)
    for source in ("chest", "clavL", "clavR"):
        w.take(source, "cape1", down)
    w.take("cape1", "cape2", step(1.08, 0.96, y))
    return w.take("cape2", "cape3", step(0.84, 0.72, y))


def scarf(p):
    y = p[:, 1]
    w = Weights(neck=np.ones(len(p)))
    return w.take("neck", "chest", 0.35 + 0.65 * step(1.38, 1.30, y))


def four(w):
    """The four strongest bones of each point, as whole numbers that add up to 255."""
    table = np.zeros((len(next(iter(w.values()))), len(NAMES)))
    for name, k in w.items():
        table[:, NAMES.index(name)] = k
    bones = np.argsort(-table, 1, kind="stable")[:, :4]
    k = np.take_along_axis(table, bones, 1)
    k[k < 0.02] = 0
    k = k / k.sum(1, keepdims=True) * 255
    whole = np.round(k)
    whole[:, 0] += 255 - whole.sum(1)
    bones[whole == 0] = 0
    return bones.astype(np.uint8), whole.astype(np.uint8)
