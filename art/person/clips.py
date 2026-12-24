"""How they stand, sit, walk and lie in a heap. Every pose says where hands and feet are; two-bone reach does the rest.

Angles in degrees. A turn is (forward, to their left, over to their right side): head down is +, looking to +x is +.
"""
import math

import numpy as np

from body import ANKLE, AX, AY, FORE, HIP, KNEE, SHOULDER, UPPER
from bones import BONES, JOINTS, NAMES, PARENTS

FPS = 12
J = {n: np.array(BONES[n][1], float) for n in NAMES}
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-12)
MIRROR = np.diag([-1.0, 1, 1])


def rot(pitch=0.0, yaw=0.0, roll=0.0):
    a, b, c = np.radians([pitch, yaw, -roll])
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Y @ X @ Z


def frame(a, b):
    """Axes from a direction and roughly another one."""
    a = unit(a)
    b = unit(np.asarray(b, float) - a * (a @ np.asarray(b, float)))
    return np.column_stack([a, b, np.cross(a, b)])


def spin(axis, degrees):
    x, y, z = unit(axis)
    a = math.radians(degrees)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


def reach(start, goal, l1, l2, pole):
    """Where the elbow or the knee is, and where the hand gets to."""
    d = goal - start
    far = min(np.linalg.norm(d), (l1 + l2) * 0.9985)
    d = unit(d)
    a = (l1 * l1 - l2 * l2 + far * far) / (2 * far)
    h = math.sqrt(max(0.0, l1 * l1 - a * a))
    side = np.asarray(pole, float) - d * (d @ np.asarray(pole, float))
    return start + d * a + unit(side) * h, start + d * far


D0 = np.array([AX, AY, 0.0])  # the left arm at rest
PALM0, HINGE = np.array([AY, -AX, 0.0]), np.cross(D0, (0, 0, 1.0))
THIGH, SHIN = np.array(KNEE) - HIP, np.array(ANKLE) - KNEE


def solve(q):
    """Turns of all bones, in the world, and where the hips are."""
    G = {}
    base = rot(*q.get("turn", (0, 0, 0)))
    G["hips"] = base
    b = q.get("bend", (0, 0, 0))
    G["spine"] = base @ rot(*(0.45 * v for v in b))
    G["chest"] = G["spine"] @ rot(*(0.55 * v for v in b))
    look = base @ rot(*q["nod"]) if "nod" in q else rot(*q.get("look", (0, 0, 0)))
    # The neck takes half of the way from the chest to the head
    rel = G["chest"].T @ look
    G["neck"], G["head"] = G["chest"] @ half(rel, 0.45), look
    place = {"hips": np.array(q.get("hips", (0, 0.872, 0)), float)}

    def at(name):
        if name not in place:
            up = NAMES[PARENTS[NAMES.index(name)]]
            place[name] = at(up) + G[up] @ (J[name] - J[up])
        return place[name]

    for tag, M in (("L", np.eye(3)), ("R", MIRROR)):
        get = lambda key, usual=None: M @ np.asarray(q[key + tag], float) if key + tag in q else np.asarray(q.get(key, usual), float) if q.get(key, usual) is not None else None
        own = lambda key, usual: q.get(key + tag, q.get(key, usual))
        flip = lambda R: M @ R @ M  # everything below is worked out for a left limb
        chest = flip(G["chest"])
        lift, fwd = own("clav", (0, 0))
        clav = chest @ rot(0, -fwd, -lift)
        G["clav" + tag] = flip(clav)
        s = M @ at("upperArm" + tag)
        elbow, wrist = reach(s, get("hand", (0.255, 0.83, 0.05)), UPPER, FORE, get("elbow", (0.3, 0, -1)))
        d1, d2 = unit(elbow - s), unit(wrist - elbow)
        axis = np.cross(d1, d2)
        axis = unit(axis) if np.linalg.norm(axis) > 0.02 else unit(np.cross(d1, -np.asarray(get("elbow", (0.3, 0, -1)))))
        rest = frame(D0, HINGE)
        G["upperArm" + tag] = flip(frame(d1, axis) @ rest.T)
        fore = frame(d2, axis) @ rest.T
        fingers = unit(get("fingers", (0.1, -1, 0.15)))
        hand = frame(fingers, get("palm", (-1, 0, 0.1))) @ frame(D0, PALM0).T
        # Half of the turn of the hand is in the forearm
        t = fore.T @ hand
        a = twist(t, D0)
        fore = fore @ spin(D0, max(-80, min(80, a)) * 0.5)
        G["foreArm" + tag], G["hand" + tag] = flip(fore), flip(hand)
        g, p = own("grip", 0.12), own("point", None)
        p = g if p is None else p
        thumb = own("thumb", g)
        curl = lambda deg: spin((0, 0, -1), deg)
        for name, k in (("fist", g), ("point", p)):
            G[name + tag] = flip(hand @ curl(78 * k - 4))
            G[name + "Tip" + tag] = flip(hand @ curl(178 * k - 6))
        G["thumb" + tag] = flip(hand @ spin(D0, -42 * thumb) @ spin((0, 0, -1), 26 * thumb) @ spin(np.cross(D0, PALM0) * 0 + PALM0, 18 * thumb))
        # Legs
        h = M @ at("thigh" + tag)
        knee, ankle = reach(h, get("foot", (0.10, 0.085, -0.012)), np.linalg.norm(THIGH), np.linalg.norm(SHIN), get("knee", (0.12, 0, 1)))
        d1, d2 = unit(knee - h), unit(ankle - knee)
        axis = np.cross(d1, d2)
        axis = unit(axis) if np.linalg.norm(axis) > 0.02 else unit(np.cross(d1, -np.asarray(get("knee", (0.12, 0, 1)))))
        if axis @ np.cross(d1, -np.asarray(get("knee", (0.12, 0, 1)))) < 0:
            axis = -axis
        G["thigh" + tag] = flip(frame(d1, axis) @ frame(THIGH, (1, 0, 0)).T)
        shin = frame(d2, axis) @ frame(SHIN, (1, 0, 0)).T
        G["shin" + tag] = flip(shin)
        foot = shin @ rot(own("ankle", 0)) if own("ankle", None) is not None else rot(*own("sole", (0, 8, 0)))
        G["foot" + tag] = flip(foot)
        G["toe" + tag] = flip(foot @ rot(own("toe", 0)))
    # What hangs on them: angles against the body
    for name, up in (("cape1", "chest"), ("cape2", "cape1"), ("cape3", "cape2"), ("hair1", "head"), ("hair2", "hair1")):
        G[name] = G[up] @ rot(*q.get(name, (0, 0, 0)))
    return G, place["hips"]


def twist(R, axis):
    """How far a turn goes round an axis."""
    w = math.sqrt(max(0.0, 1 + np.trace(R))) / 2
    v = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / (4 * max(w, 1e-4))
    a = math.degrees(2 * math.atan2(v @ axis, w))
    return (a + 180) % 360 - 180


def quat(R):
    m = R
    t = np.trace(m)
    if t > 0:
        s = math.sqrt(t + 1) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = math.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2
        q = [0, 0, 0, (m[k, j] - m[j, k]) / s]
        q[i], q[j], q[k] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    return unit(q)


def half(R, k):
    q = quat(R)
    q = q if q[3] >= 0 else -q
    a = 2 * math.acos(min(1, q[3]))
    return spin(q[:3], math.degrees(a * k)) if a > 1e-5 else np.eye(3)


# ---------------------------------------------------------------- the poses; t goes from 0 to 1 and round again

S, C_ = lambda t, k=1, o=0.0: math.sin(2 * math.pi * (k * t + o)), lambda t, k=1, o=0.0: math.cos(2 * math.pi * (k * t + o))
bump = lambda t, a, b: math.sin(math.pi * min(1, max(0, (t - a) / (b - a)))) ** 2 if a < t < b else 0.0


def ease(t, a, b):
    k = min(1, max(0, (t - a) / (b - a)))
    return k * k * (3 - 2 * k)


def stand(t):
    """The weight goes from one leg to the other and back, with a look round."""
    k = ease(t, 0.40, 0.50) - ease(t, 0.90, 1.0)  # 0 on their right leg, 1 on the left
    w = 2 * k - 1
    air = S(t, 3)
    look = 14 * bump(t, 0.12, 0.34) - 12 * bump(t, 0.60, 0.80)
    return {
        "hips": (0.024 * w, 0.866 - 0.006 * bump(t, 0.38, 0.52) - 0.006 * bump(t, 0.88, 1.0), 0.004), "turn": (0, -4 * w, -3.0 * w), "bend": (1.5 - 1.2 * air, 5 * w, 4.6 * w),
        "look": (1 + 1.5 * bump(t, 0.12, 0.34), look - 1.5 * w, -1.6 * w), "clav": (1.0 + 1.4 * air, 0),
        "footL": (0.108, 0.085, -0.006 + 0.030 * (1 - k)), "footR": (-0.108, 0.085, -0.006 + 0.030 * k), "soleL": (0, 9 + 5 * (1 - k), 0), "soleR": (0, 9 + 5 * k, 0), "knee": (0.18, 0, 1),
        "handL": (0.262 + 0.014 * w + 0.002 * air, 0.842 + 0.003 * air, 0.045 + 0.012 * (1 - k)), "handR": (-0.262 + 0.014 * w - 0.002 * air, 0.842 + 0.003 * air, 0.045 + 0.012 * k),
        "elbow": (0.55, 0, -1), "fingers": (-0.10, -1, 0.20), "palm": (-1, 0.05, -0.18), "grip": 0.24, "point": 0.16,
    }


def sofa(t):
    air = S(t, 2)
    return {
        "hips": (0, 0.548, -0.030), "turn": (-17, 0, 0), "bend": (9 + 1.2 * air, 2, 0), "look": (3 - air, 9 * bump(t, 0.2, 0.5) - 5 * bump(t, 0.6, 0.9), 2.5),
        "foot": (0.125, 0.085, 0.470), "footL": (0.150, 0.085, 0.520), "knee": (0.20, 1, 0.35), "sole": (0, 9, 0), "soleL": (-3, 13, 0),
        "hand": (0.128, 0.652, 0.215), "handL": (0.150, 0.652 + 0.002 * air, 0.235), "elbow": (1, -0.35, -0.6), "fingers": (-0.22, -0.20, 1), "palm": (-0.10, -1, -0.15), "grip": 0.17, "clav": (1.5 * air, 3), "cape1": (-8, 0, 0), "cape2": (20, 0, 0), "cape3": (50, 0, 0),
    }


def beanbag(t):
    air = S(t, 2)
    return {
        "hips": (0, 0.360, -0.050), "turn": (-42, 0, 0), "bend": (24 + 1.4 * air, 0, 0), "look": (-6 - air, -8 * bump(t, 0.25, 0.6), -4),
        "foot": (0.135, 0.085, 0.560), "footR": (-0.120, 0.085, 0.500), "knee": (0.22, 1, 0.25), "sole": (0, 12, 0),
        "handL": (0.150, 0.535, 0.215), "handR": (-0.120, 0.515, 0.180), "elbow": (1, -0.4, -0.6), "fingers": (-0.35, 0.05, 1), "palm": (-0.1, -1, 0.05), "grip": 0.20, "clav": (2 + air, 4), "cape1": (-14, 0, 0), "cape2": (30, 0, 0), "cape3": (50, 0, 0),
    }


TAPS = np.random.default_rng(4).uniform(0, 1, (48, 2))


def desk(t):
    i = int(round(t * 48)) % 48
    l, r = (TAPS[i] ** 2 * 0.016) if i % 13 < 9 else (0, 0)
    return {
        "hips": (0, 0.565, -0.050), "turn": (4, 0, 0), "bend": (10 + 0.8 * S(t, 2), 1.5 * S(t), 0), "look": (17 - 9 * bump(t, 0.68, 0.92), 3 * S(t) + 7 * bump(t, 0.68, 0.92), 1.5),
        "foot": (0.110, 0.085, 0.280), "footR": (-0.125, 0.105, 0.215), "knee": (0.15, 1, 0.5), "sole": (0, 8, 0), "soleR": (22, 6, 0), "toeR": -22,
        "handL": (0.098, 0.802 + l, 0.352), "handR": (-0.092, 0.802 + r, 0.362), "elbow": (1, -0.45, -0.5), "fingers": (-0.24, -0.10, 1), "palm": (-0.02, -1, -0.10), "grip": 0.24, "point": 0.17, "clav": (1, 4), "cape2": (24, 0, 0), "cape3": (40, 0, 0),
    }


def step_(t, run):
    """A walking or running step on the spot, a left and a right one."""
    long, ground = (1.60, 0.36) if run else (0.97, 0.60)  # metres the floor goes back in one round
    s = C_(t)  # 1 when the left foot lands in front
    q = {
        "turn": (9 if run else 2, (-9 if run else -7) * s, (2.4 if run else 3.0) * S(t, 1, 0.04)), "bend": (6 if run else 1, (20 if run else 13) * s, (-2.5 if run else -3.2) * S(t, 1, 0.04)), "look": ((3 if run else 1) + 1.5 * C_(t, 2, 0.1), -1.5 * s, 0),
        "hips": (0.006 * S(t, 1, 0.04) * (1 if run else 2.4), 0.832 - 0.030 * C_(t, 2, -0.18 * 2), 0.0) if run else (0.014 * S(t, 1, 0.04), 0.842 + 0.013 * C_(t, 2, -0.30 * 2), 0.0),
        "cape1": (34 + 4 * S(t, 2), 3 * s, 0) if run else (9 + 2 * S(t, 2), 2 * s, 0), "cape2": (10 + 9 * S(t, 2, -0.12), 0, 0) if run else (3 + 4 * S(t, 2, -0.12), 0, 0), "cape3": (6 + 14 * S(t, 2, -0.25), 0, 0) if run else (3 + 6 * S(t, 2, -0.25), 0, 0),
        "hair1": (22 + 12 * S(t, 2, -0.1), 5 * s, 0) if run else (4 + 4 * S(t, 2, -0.1), 4 * s, 0), "hair2": (12 + 16 * S(t, 2, -0.25), 0, 0) if run else (2 + 6 * S(t, 2, -0.25), 4 * s, 0),
    }
    for side, tag, ph in ((1, "L", t % 1), (-1, "R", (t + 0.5) % 1)):
        front = (0.26 if run else 0.345)  # where the ball of the foot lands, and the ground takes it back from there
        if ph < ground:
            k = ph / ground
            ball = np.array([0, 0.026, front - long * ph])
            pitch = -17 * max(0, 1 - k * (3.5 if run else 4.5)) + (52 if run else 40) * ease(k, 0.50, 1.0) ** 1.15
            toe = -max(0, pitch) * 0.85
        else:
            k = (ph - ground) / (1 - ground)
            e = k * k * (3 - 2 * k)
            ball = np.array([0, 0.026 + (0.30 * math.sin(math.pi * k ** 0.72) if run else 0.052 * math.sin(math.pi * k ** 0.80)) + 0.0, front - long * ground * (1 - e)])
            pitch = (52 + 45 * math.sin(math.pi * min(1, k * 1.6)) * (k < 0.63)) * (1 - e) - 17 * e if run else 40 * (1 - k) ** 1.4 - 17 * k ** 1.5
            toe = -max(0, pitch) * 0.85 * (1 - k) ** 2
        pivot = np.array([0, 0.004, -0.062]) if pitch < 0 else np.array([0, 0.024, 0.102])  # rolls over the heel, then over the ball
        point = ball + (np.array([0, -0.020, -0.164]) if pitch < 0 else np.zeros(3))
        ankle = point + rot(pitch) @ (np.array([0, 0.085, 0.0]) - pivot)
        q["foot" + tag] = (side * (0.070 if run else 0.080), ankle[1], ankle[2] - 0.012)
        q["sole" + tag], q["toe" + tag] = (pitch, 5, 0), toe
        a = s * side  # the arm goes back when the leg on its side goes forward
        upper = math.radians(12 + 40 * a if run else -1 + 22 * a)
        lower = upper - math.radians((92 + 12 * -a) if run else (20 - 12 * a))
        down = lambda angle, l: np.array([0, -math.cos(angle), -math.sin(angle)]) * l
        shoulder = np.array([side * SHOULDER[0], SHOULDER[1] - 0.88 + q["hips"][1] - (0.030 if run else 0.008), 0.075 if run else 0.012])
        q["hand" + tag] = shoulder + down(upper, UPPER) + down(lower, FORE) + np.array([side * (0.0 if run else 0.072), 0, 0])
        q["elbow" + tag], q["palm" + tag] = (side * 0.35, 0.3, -1), (-side, 0, 0.12)
        q["fingers" + tag] = down(lower - 0.12, 1) + np.array([side * (-0.22 if run else -0.06), 0, 0])
    q["grip"], q["point"], q["clav"], q["knee"] = (0.80, 0.80, (2, 0), (0.10, 0, 1)) if run else (0.26, 0.20, (0.5, 0), (0.12, 0, 1))
    return q


def jump(t):
    w = S(t)
    return {
        "hips": (0, 0.900 + 0.006 * w, 0), "turn": (-4 + 2 * w, 0, 3 * w), "bend": (-7, 0, -4 * w), "look": (-8, 4 * w, 3 * w), "clav": (22, 4),
        "handL": (0.300 + 0.02 * w, 1.640 + 0.02 * w, 0.045), "handR": (-0.300 + 0.02 * w, 1.640 - 0.02 * w, 0.045), "elbow": (1, 0.1, 0.05), "fingers": (0.25, 1, 0.1), "palm": (-0.2, 0.05, 1), "grip": 0.05,
        "footL": (0.135, 0.330 + 0.02 * w, -0.200), "footR": (-0.125, 0.270 - 0.02 * w, -0.110), "knee": (0.35, 0.1, 1), "ankle": 30, "cape1": (30 + 5 * w, 0, 0), "cape2": (22, 0, 0), "cape3": (16, 0, 0), "hair1": (-20, 0, 0), "hair2": (-25, 0, 0),
    }


def dive(t):
    """A belly flop."""
    w = S(t)
    return {
        "hips": (0, 0.135, 0), "turn": (92, 0, 3 * w), "bend": (-20, 0, -3 * w), "look": (38, 5 * w, 0), "clav": (16, 6),
        "handL": (0.300, 0.250 + 0.03 * w, 0.830), "handR": (-0.300, 0.250 - 0.03 * w, 0.830), "elbow": (1, -0.2, 0), "fingers": (0.28, 0.10, 1), "palm": (0.05, -1, 0.1), "grip": 0.0, "thumb": -0.2,
        "footL": (0.190, 0.330 + 0.05 * w, -0.700), "footR": (-0.190, 0.330 - 0.05 * w, -0.700), "knee": (0.35, -1, 0), "ankle": 42, "cape1": (18 + 6 * w, 0, 0), "cape2": (14, 0, 0), "cape3": (10 + 8 * w, 0, 0), "hair1": (30, 0, 0), "hair2": (20, 0, 0),
    }


def pile(t):
    """Face down on the others, limp, laughing."""
    w, l = S(t, 5), S(t)
    return {
        "hips": (0, 0.128 + 0.004 * w, 0), "turn": (88, 0, 1.5 * l), "bend": (5 + 1.5 * w, 0, 3 * l), "nod": (-8 + 2.5 * w, 62 + 3 * l, 0), "clav": (6 + 2 * w, 6),
        "handL": (0.440, -0.010 + 0.006 * w, 0.560), "handR": (-0.390, -0.040 - 0.006 * w, 0.300), "elbowL": (0.6, 1, 0.3), "elbowR": (-0.7, 0.9, 0.3), "fingersL": (0.75, -0.75, 0.45), "fingersR": (-0.55, -0.9, -0.05), "palmL": (-0.4, -0.8, 0.0), "palmR": (0.5, -0.6, 0.0), "grip": 0.20,
        "footL": (0.270, 0.015 + 0.006 * w, -0.640), "footR": (-0.190, 0.040 + 0.02 * max(0, l), -0.690), "knee": (0.5, -1, 0), "ankle": 34, "cape1": (-10, 0, 0), "cape2": (-6, 0, 0), "hair1": (-18, 0, 20), "hair2": (-10, 0, 0),
    }


def pile_back(t):
    w, l = S(t, 5), S(t)
    return {
        "hips": (0, 0.132 + 0.004 * w, 0), "turn": (-89, 180, 1.5 * l), "bend": (-3 - 1.5 * w, 0, -3 * l), "nod": (-9 + 2 * w, 16 + 9 * l, 4), "clav": (8 + 2 * w, -4),
        "handL": (-0.480, 0.010 + 0.006 * w, 0.500), "handR": (0.150, 0.300 + 0.010 * w, 0.110), "elbowL": (-0.3, -1, -0.2), "elbowR": (1, -0.3, -0.3), "fingersL": (-0.85, -0.55, 0.35), "fingersR": (-0.75, -0.30, -0.35), "palmL": (0.3, 0.8, 0.2), "palmR": (-0.1, -1, 0.1), "grip": 0.22,
        "footL": (-0.250, 0.050 + 0.02 * max(0, l), -0.670), "footR": (0.200, 0.020 + 0.006 * w, -0.690), "kneeL": (-0.35, 1, 0), "kneeR": (0.35, 1, 0), "ankle": 26, "cape1": (0, 0, 0), "cape2": (10, 0, 0), "hair1": (14, 0, 0), "hair2": (0, 0, 0),
    }


def under(t):
    """At the bottom of the heap, on the belly: looks up, pats the floor, kicks."""
    a, b = max(0, S(t, 2)), max(0, -S(t, 2))
    w = S(t, 4)
    return {
        "hips": (0, 0.126, 0), "turn": (89, 0, 2 * S(t, 2)), "bend": (-19 + 1.5 * w, 0, -3 * S(t, 2)), "look": (13 + 3 * w, 9 * S(t), 5 * S(t, 2)), "clav": (18, 8),
        "handL": (0.235, 0.036 + 0.120 * a, 0.850 - 0.03 * a), "handR": (-0.235, 0.036 + 0.120 * b, 0.850 - 0.03 * b), "elbow": (1, 0.35, 0), "fingersL": (0.10, 0.02 + 0.5 * a, 1), "fingersR": (-0.10, 0.02 + 0.5 * b, 1), "palmL": (0, -1, 0.02 + 0.5 * a), "palmR": (0, -1, 0.02 + 0.5 * b), "grip": 0.04, "thumb": 0.0,
        "footL": (0.120, 0.130 + 0.300 * b, -0.735 + 0.150 * b), "footR": (-0.120, 0.130 + 0.300 * a, -0.735 + 0.150 * a), "knee": (0.15, -1, -0.1), "ankle": 48, "cape1": (-10, 0, 0), "cape2": (-6, 0, 0), "hair1": (-25, 0, 0), "hair2": (-20, 0, 0),
    }


def cheer(t):
    h = abs(S(t, 1))  # two hops
    w = S(t, 1)
    return {
        "hips": (0, 0.835 + 0.060 * h, 0), "turn": (3 - 4 * h, 0, 3 * w), "bend": (-6, 0, -5 * w), "look": (-7 + 4 * h, 6 * w, 4 * w), "clav": (24, 2),
        "handL": (0.285, 1.520 + 0.110 * h + 0.03 * w, 0.055), "handR": (-0.285, 1.520 + 0.110 * h - 0.03 * w, 0.055), "elbow": (1, -0.35, 0.1), "fingers": (-0.10, 1, 0.15), "palm": (-1, -0.1, 0.25), "grip": 0.94, "thumb": 0.9,
        "foot": (0.145, 0.085 + 0.045 * h, -0.012), "knee": (0.35, 0, 1), "sole": (30 * h, 12, 0), "toe": -14 * h, "cape1": (10 * h, 0, 0), "cape2": (8 * h, 0, 0), "hair1": (-14 * w, 0, 0), "hair2": (-16 * w, 0, 0),
    }


def cart(t):
    j = 0.5 * S(t, 5) + 0.5 * S(t, 7, 0.3)
    return {
        "hips": (0, 0.572 + 0.004 * j, -0.010), "turn": (12 + j, 0, 1.5 * S(t)), "bend": (14 + 1.5 * j, 2 * S(t), 2 * S(t)), "look": (-2 + 1.5 * j, 5 * S(t), -2 * S(t)), "clav": (9 + j, 12),
        "hand": (0.215, 0.745, 0.415), "elbow": (1, -0.35, -0.4), "fingers": (-0.10, -0.55, 1), "palm": (-0.1, -1, -0.45), "grip": 0.72, "thumb": 0.65,
        "foot": (0.120, 0.085, 0.330), "knee": (0.25, 1, 0.4), "sole": (0, 6, 0), "cape1": (16 + 4 * j, 0, 0), "cape2": (20 + 8 * j, 0, 0), "cape3": (30, 0, 0), "hair1": (30 + 8 * j, 0, 0), "hair2": (22 + 12 * S(t, 3), 0, 0),
    }


def point(t):
    """One arm out, the other hand at the mouth: shouts."""
    k = abs(S(t, 2)) ** 0.6
    return {
        "hips": (-0.018, 0.852 - 0.010 * k, 0.020), "turn": (3, 10, 2), "bend": (5 + 4 * k, -12, 0), "look": (0 - 5 * k, 2, -3), "clavR": (4 + 3 * k, 12), "clavL": (10, 14),
        "handR": (-0.175, 1.330 + 0.02 * k, 0.520 + 0.012 * k), "elbowR": (-0.6, -1, 0), "fingersR": (0.03, 0.03, 1), "palmR": (0.45, -1, 0), "gripR": 0.92, "pointR": 0.0, "thumbR": 0.7,
        "handL": (0.155, 1.440, 0.150), "elbowL": (0.9, -0.7, 0.1), "fingersL": (-0.42, 0.75, 0.55), "palmL": (-0.72, -0.10, -0.35), "gripL": 0.14, "thumbL": 0.1,
        "footL": (0.120, 0.085, 0.130), "footR": (-0.135, 0.092, -0.170), "soleL": (0, 6, 0), "soleR": (5, 24, 0), "toeR": -5, "knee": (0.2, 0, 1),
    }


def arm_up(t, high):
    w = S(t)
    q = stand(0)
    if high:
        return q | {"handR": (-0.262 - 0.012 * w, 1.795, 0.050), "elbowR": (-1, 0, 0.3), "fingersR": (0.02 - 0.05 * w, 1, 0.05), "palmR": (0.15, 0, 1), "gripR": 0.05, "pointR": 0.02, "thumbR": 0.1, "clavR": (26, 0)}
    return q | {"handR": (-0.352 - 0.070 * w, 1.560 - 0.012 * abs(w), 0.105), "elbowR": (-0.8, -1, -0.2), "fingersR": (-0.12 - 0.42 * w, 1, 0.05), "palmR": (0.05, 0, 1), "gripR": 0.04, "pointR": 0.02, "thumbR": -0.1, "clavR": (10, 0)}


CLIPS = {  # name: (pose, seconds, keys a second)
    "Stand": (stand, 8, 6), "Sofa": (sofa, 6, 3), "Beanbag": (beanbag, 6, 3), "Desk": (desk, 6, 8), "Walk": (lambda t: step_(t, False), 1.0, 24), "Run": (lambda t: step_(t, True), 0.64, 30),
    "Jump": (jump, 0.8, 10), "Dive": (dive, 0.6, 12), "Pile": (pile, 2.5, 12), "PileBack": (pile_back, 2.5, 12), "Under": (under, 1.6, 15), "Cheer": (cheer, 0.9, 20), "Cart": (cart, 2.0, 15), "Point": (point, 1.6, 12),
    "Wave": (lambda t: arm_up(t, False), 0.8, 15), "HandUp": (lambda t: arm_up(t, True), 2.4, 5),
}
ARM_ONLY = ("clavR", "upperArmR", "foreArmR", "handR", "thumbR", "pointR", "pointTipR", "fistR", "fistTipR")


def bake(name):
    """Keys of one clip: times, {bone: turns}, where the hips are."""
    make, long, fps = CLIPS[name]
    n = int(round(long * fps))
    times = np.linspace(0, long, n + 1)
    turns, hips = {b: [] for b in NAMES}, []
    for i in range(n + 1):
        G, at = solve(make((i % n) / n))
        hips.append(at)
        for b, up in zip(NAMES, PARENTS):
            R = G.get(b)
            if R is None:
                continue
            q = quat(G[NAMES[up]].T @ R if up >= 0 else R)
            if turns[b] and q @ turns[b][-1] < 0:
                q = -q
            turns[b].append(q)
    out = {}
    for b, q in turns.items():
        if not q or name in ("Wave", "HandUp") and b not in ARM_ONLY:
            continue
        q = np.array(q)
        if q[0][3] < 0:
            q = -q
        if np.abs(q - [0, 0, 0, 1]).max() < 0.002:
            continue
        out[b] = q[:1] if np.abs(q - q[0]).max() < 0.0015 else q
    return times, out, None if name in ("Wave", "HandUp") else np.array(hips)


if __name__ == "__main__":  # hands and feet get where the poses want them
    for name, (make, _, _) in CLIPS.items():
        worst = 0
        for t in np.linspace(0, 1, 24, endpoint=False):
            q = make(t)
            G, hips = solve(q)
            at = {"hips": hips}
            for b, up in zip(NAMES[1:], PARENTS[1:]):
                up = NAMES[up]
                if b in G and up in at:
                    at[b] = at[up] + G[up] @ (J[b] - J[up])
            for tag, s in (("L", 1), ("R", -1)):
                for key, bone in (("hand", "hand"), ("foot", "foot")):
                    want = np.array(q.get(key + tag, np.array(q.get(key, (0.1, 0.085, -0.012))) * [s, 1, 1]), float)
                    worst = max(worst, np.linalg.norm(at[bone + tag] - want) if key + tag in q or key in q else 0)
        times, out, _ = bake(name)
        print(f"{name}: {len(times)} keys, {len(out)} bones, off by {worst * 100:.1f} cm")
