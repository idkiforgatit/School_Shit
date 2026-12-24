"""Bare arms, hands and legs, and the joints that everything hangs on."""
import math

import numpy as np

from sculpt import cone, curve, egg, fast, slab, smax, smin, step, tube

# Joints, on the person's left (+x)
SHOULDER = (0.168, 1.318, -0.005)
_L = math.hypot(1, 1.15)
AX, AY = 1 / _L, -1.15 / _L  # down the arm
UPPER, FORE, HAND = 0.265, 0.235, 0.16
HIP, KNEE, ANKLE = (0.090, 0.86, 0.0), (0.100, 0.47, 0.004), (0.102, 0.085, -0.012)
# Fingers from the little one to the first: where they start (down the hand, to the front), how long, how thick
FINGERS = np.array([(0.0760, -0.0285, 0.050, 0.0074), (0.0815, -0.0100, 0.064, 0.0081), (0.0830, 0.0090, 0.069, 0.0084), (0.0800, 0.0280, 0.062, 0.0082)])
BENDS = (0.10, 0.36, 0.62)  # how far each piece of a finger is turned to the palm, relaxed
PIECES = (0.44, 0.31, 0.25)


@fast
def along(x, y, z):
    """A point as seen from the left arm: down it, to the front, and off the body."""
    x, y, z = x - SHOULDER[0], y - SHOULDER[1], z - SHOULDER[2]
    return x * AX + y * AY, z, -x * AY + y * AX


@fast
def hand(u, v, w):
    """From the wrist: down the hand, to the front, and to the back of the hand."""
    d = slab(u, v / (1 + 1.4 * max(0.0, u - 0.02)), w - 0.0015, 0.045, 0.0, 0.0, 0.041, 0.0335, 0.0132, 0.0125)
    d = smin(d, egg(u, v, w, 0.036, 0.021, -0.008, 0.030, 0.0145, 0.0125), 0.012)  # the ball of the thumb
    d = smin(d, egg(u, v, w, 0.044, -0.022, -0.007, 0.032, 0.0110, 0.0105), 0.012)
    d = smin(d, cone(u, v, w * 1.12, -0.060, 0, 0, 0.012, 0, 0, 0.0235, 0.0225), 0.022)  # the wrist
    f = 9.0
    for i in range(4):
        a, b, long, r = FINGERS[i]
        fan = (i - 1.5) * 0.045
        c = 0.0
        one = 9.0
        for k in range(3):
            turn, l = BENDS[k] + (0.05 if i == 0 else 0.0), long * PIECES[k]
            a2, b2, c2 = a + l * math.cos(turn), b + l * fan, c - l * math.sin(turn)
            r2 = r * (0.95, 0.88, 0.80)[k]
            one = min(one, cone(u, v, w, a, b, c, a2, b2, c2, r * (1.0, 0.95, 0.88)[k], r2))
            if k < 2:
                one = smin(one, egg(u, v, w, a2, b2, c2, r2 * 1.05, r2 * 1.03, r2 * 1.03), 0.004)  # joints
            else:  # a nail
                m = 0.55
                one += 0.0007 * step(0.0020, 0.0012, abs(math.hypot((u - a2 * m - a * (1 - m)) * 0.75, v - b2) - r * 0.62)) * (1.0 if w > c2 else 0.0)
            a, b, c = a2, b2, c2
        f = smin(f, one, 0.0022)
    d = smin(d, f, 0.011)
    t = cone(u, v, w, 0.018, 0.018, -0.004, 0.046, 0.0420, -0.010, 0.0135, 0.0108)
    t = smin(t, cone(u, v, w, 0.046, 0.0420, -0.010, 0.069, 0.0520, -0.015, 0.0105, 0.0094), 0.005)
    t = smin(t, cone(u, v, w, 0.069, 0.0520, -0.015, 0.086, 0.0550, -0.019, 0.0092, 0.0076), 0.004)
    return smin(d, t, 0.010)


ARM = np.array([(-0.05, 0.030, 0.030, 0.030), (0.0, 0.0480, 0.046, 0.046), (0.07, 0.0460, 0.044, 0.044), (0.15, 0.0420, 0.041, 0.040), (0.225, 0.0365, 0.036, 0.0355), (0.268, 0.0350, 0.034, 0.0355),
                (0.320, 0.0375, 0.036, 0.0350), (0.385, 0.0340, 0.032, 0.0310), (0.450, 0.0272, 0.0245, 0.0240), (0.495, 0.0245, 0.0205, 0.0205), (0.53, 0.026, 0.019, 0.019)])
# Height, half width, front, back, and where the middle is: x, z
LIMB = np.array([(0.05, 0.030, 0.034, 0.036, 0.102, -0.012), (0.100, 0.0305, 0.034, 0.036, 0.102, -0.014), (0.160, 0.0330, 0.034, 0.041, 0.102, -0.014), (0.240, 0.0420, 0.038, 0.054, 0.103, -0.012),
                 (0.320, 0.0480, 0.042, 0.062, 0.103, -0.008), (0.400, 0.0465, 0.044, 0.056, 0.101, -0.002), (0.450, 0.0460, 0.050, 0.048, 0.100, 0.002), (0.485, 0.0480, 0.054, 0.047, 0.100, 0.003),
                 (0.540, 0.0540, 0.056, 0.053, 0.099, 0.003), (0.640, 0.0640, 0.066, 0.064, 0.097, 0.002), (0.760, 0.0740, 0.076, 0.076, 0.094, 0.0), (0.900, 0.0800, 0.082, 0.088, 0.091, -0.003)])


@fast
def arm(x, y, z):
    """The left arm with its hand."""
    u, v, w = along(x, y, z)
    d = smax(tube(ARM, u, v, w, 2.0), max(-0.05 - u, u - 0.52), 0.01)
    return smin(d, hand(u - UPPER - FORE, v, w), 0.010)


@fast
def limb(x, y, z):
    """The left leg down to the ankle, without a foot."""
    return tube(LIMB, y, x - curve(LIMB, y, 4), z - curve(LIMB, y, 5), 2.0) * 0.96


@fast
def skin(x, y, z):
    x = abs(x)
    return min(arm(x, y, z), limb(x, y, z))


@fast
def clay(x, y, z):
    return 0.72, 0.42, 0.27, 0.12
