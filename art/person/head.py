"""The head, the neck and what shows of the chest in a collar. Drawn in the head's own metres, from the chin up, then grown by BIG."""
import math

from sculpt import cone, egg, fast, smax, smin, step

BIG = 1.12
CHIN = 1.408
EX, EY, EZ = 0.0445, 0.1180, 0.0930  # the middle of the left eye
MW, MY = 0.0240, 0.0520  # half the mouth's width, and how high it is


@fast
def ear(x, y, z):
    x, y, z = x - 0.1020, y - 0.1140, z + 0.0080
    c, s = math.cos(0.16), math.sin(0.16)
    y, z = y * c + z * s, z * c - y * s  # leans back
    c, s = math.cos(0.42), math.sin(0.42)
    out, back = x * c + z * s, x * s - z * c  # stands off the head: `out` is where the shell looks
    d = egg(back, y, out, 0.0060, 0.0, 0.0, 0.0215, 0.0300, 0.0110)
    return smax(d, -egg(back, y, out, 0.0050, 0.0010, 0.0110, 0.0120, 0.0185, 0.0080), 0.007)  # one plain dish


@fast
def skull(x, y, z):
    """One smooth shape with a button for a nose. Eyes, brows and mouth lie on it, see face.py."""
    d = egg(x, y, z, 0, 0.1780, -0.0130, 0.1080, 0.1130, 0.1170)
    slim = 1 - 0.10 * step(0.110, -0.010, y)  # the face gets narrow towards the chin
    d = smin(d, egg(x / slim, y, z, 0, 0.1040, 0.0040, 0.0985, 0.1010, 0.0910) * slim, 0.060)
    d = smin(d, egg(x, y, z, 0, 0.0240, 0.0440, 0.0420, 0.0220, 0.0310), 0.050)  # chin
    d = smin(d, egg(x, y, z, 0.0420, 0.0660, 0.0500, 0.0420, 0.0360, 0.0330), 0.056)  # cheeks
    return smin(d, egg(x, y, z, 0, 0.0890, 0.1040, 0.0125, 0.0105, 0.0110), 0.018)


@fast
def head(x, y, z):
    """In its own metres."""
    x = math.sqrt(x * x + 4e-6)  # not quite |x|, so that the halves meet without a crease
    return smin(skull(x, y, z), ear(x, y, z), 0.007)


@fast
def neck(x, y, z):
    x = math.sqrt(x * x + 6e-5)
    d = cone(x, y, z, 0, 1.470, -0.026, 0, 1.335, -0.022, 0.0450, 0.0490)
    d = smin(d, cone(x, y, z, 0, 1.352, -0.040, 0.150, 1.300, -0.018, 0.040, 0.046), 0.050)
    d = smin(d, egg(x, y, z, 0, 1.225, -0.004, 0.150, 0.125, 0.092), 0.040)
    d = smin(d, cone(x, y, z, 0.052, 1.462, -0.020, 0.013, 1.347, 0.026, 0.010, 0.006), 0.036)  # the muscle from ear to collarbone
    d = smin(d, cone(x, y, z, 0.016, 1.334, 0.038, 0.140, 1.345, -0.002, 0.006, 0.008), 0.030)
    return smax(d, 1.262 - y, 0.006)


@fast
def whole(x, y, z):
    h = BIG * head(x / BIG, (y - CHIN) / BIG, z / BIG)
    return smin(h, neck(x, y, z), 0.018)
