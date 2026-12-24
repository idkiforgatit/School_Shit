# Everything printed or painted in the school, on one sheet: python art/props/sheet.py writes sheet.jpg next to this file.
# Blender imports CELLS from here to know what is where (make.py).
import math
import random
from pathlib import Path

SIDE = 3072
SIZES = {
    "world": (1240, 620), "elements": (1240, 720), "timeline": (1800, 230), "rug": (620, 430), "spines-a": (820, 230), "spines-b": (820, 230),
    "cell": (420, 590), "pythagoras": (420, 590), "planets": (420, 590), "flower": (420, 590),
    **{f"art-{i}": (300, 390) for i in range(1, 9)},
    "football": (260, 360), "chess": (260, 360), "play": (260, 360), "band": (260, 360), "menu": (260, 360), "hours": (360, 260), "cat": (260, 330), "fair": (260, 360),
    "team": (480, 330), "award": (360, 260), "page-text": (280, 380), "page-sum": (280, 380), "page-test": (280, 380), "month": (300, 380), "fire": (260, 340),
    "class": (460, 130), "lounge": (460, 130), "exit": (420, 150), "lost": (360, 200), "water": (260, 120), "danger": (170, 170), "title": (620, 80),
    **{f"no-{i}": (120, 70) for i in range(1, 13)},
    **{f"sticker-{i}": (110, 110) for i in range(8)},
    **{f"photo-{i}": (150, 180) for i in range(3)},
}


def pack():
    """Rows of cells, the tall ones first."""
    cells, x, y, high = {}, 8, 8, 0
    for name, (w, h) in sorted(SIZES.items(), key=lambda c: (-c[1][1], -c[1][0])):
        if x + w + 8 > SIDE:
            x, y, high = 8, y + high + 10, 0
        cells[name] = (x, y, w, h)
        x, high = x + w + 10, max(high, h)
    assert y + high < SIDE, "the sheet is full"
    return cells


CELLS = pack()


def widths(row):
    """How much of a row of books each one takes, from 0 to 1 in all."""
    r = random.Random(row)
    w = [0.6 + r.random() ** 2 for _ in range(21)]
    return [v / sum(w) for v in w]


if __name__ == "__main__":
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter, ImageFont

    K = 2  # drawn this much larger, for smooth edges
    INK, CREAM, PLUM, GREEN, TEAL, CORAL, MUSTARD, BRICK = "#2b2730", "#efe5cf", "#5b2f40", "#2f4f43", "#3b7d80", "#cf6350", "#d9a13c", "#96543f"
    rnd = random.Random(5)
    noise = np.random.default_rng(3)
    FONTS = {"hand": "segoepr", "handb": "segoeprb", "serif": "georgia", "serifb": "georgiab", "slab": "ROCKB", "sans": "bahnschrift", "ink": "Inkfree", "bold": "arialbd"}
    font = lambda name, size: ImageFont.truetype(f"C:/Windows/Fonts/{FONTS[name]}.ttf", int(size * K))

    class Pen:
        """Draws in pixels of the cell; everything is K times larger underneath."""

        def __init__(self, w, h, back=CREAM):
            self.w, self.h = w, h
            self.image = Image.new("RGB", (w * K, h * K), back)
            self.d = ImageDraw.Draw(self.image)

        def box(self, x, y, w, h, fill=None, line=None, width=1, round=0):
            self.d.rounded_rectangle([x * K, y * K, (x + w) * K, (y + h) * K], round * K, fill, line, max(1, int(width * K)))

        def disc(self, x, y, r, fill=None, line=None, width=1, ry=None):
            ry = ry or r
            self.d.ellipse([(x - r) * K, (y - ry) * K, (x + r) * K, (y + ry) * K], fill, line, max(1, int(width * K)))

        def shape(self, points, fill=None, line=None, width=1):
            points = [(x * K, y * K) for x, y in points]
            if fill:
                self.d.polygon(points, fill)
            if line:
                self.d.line(points + [points[0]], line, max(1, int(width * K)), joint="curve")

        def line(self, points, color=INK, width=1.0, wild=0.0):
            """A line; `wild` makes it one that was drawn by hand."""
            if wild:
                points = smooth(points, 6, False)
                points = [(x + rnd.gauss(0, wild), y + rnd.gauss(0, wild)) for x, y in points]
            self.d.line([(x * K, y * K) for x, y in points], color, max(1, int(width * K)), joint="curve")

        def text(self, x, y, words, size, color=INK, face="sans", at="mm", turn=0):
            f = font(face, size)
            if not turn:
                self.d.text((x * K, y * K), words, color, f, at)
                return
            wide, high = (int(v) + 8 for v in f.getbbox(words)[2:])
            mask = Image.new("L", (wide, high))
            ImageDraw.Draw(mask).text((4, 0), words, 255, f)
            mask = mask.rotate(turn, expand=True, resample=Image.BICUBIC)
            self.image.paste(Image.new("RGB", mask.size, color), (int(x * K - mask.width / 2), int(y * K - mask.height / 2)), mask)

        def blur(self, r):
            self.image = self.image.filter(ImageFilter.GaussianBlur(r * K))
            self.d = ImageDraw.Draw(self.image)

        def done(self, age=1.0):
            """Shrunk, with the unevenness of paper and a little dirt on the edges."""
            a = np.asarray(self.image.resize((self.w, self.h), Image.LANCZOS)).astype(float)
            soft = lambda n: np.asarray(Image.fromarray((noise.random((n, n)) * 255).astype(np.uint8)).resize((self.w, self.h), Image.BICUBIC)).astype(float) / 255 - 0.5
            y, x = np.indices((self.h, self.w))
            rim = np.minimum(np.minimum(x, self.w - x), np.minimum(y, self.h - y)) / 14
            shade = 1 + age * (0.09 * soft(4) + 0.05 * soft(24) + 0.03 * (noise.random((self.h, self.w)) - 0.5)) - age * 0.08 * np.exp(-rim)
            return (a * shade[..., None] * np.array([1, 1 - 0.012 * age, 1 - 0.045 * age])).clip(0, 255).astype(np.uint8)

    def smooth(points, n=6, closed=True):
        """A curve through points."""
        p = np.array(points, float)
        out = []
        for i in range(len(p) if closed else len(p) - 1):
            pick = (lambda k: p[k % len(p)]) if closed else (lambda k: p[min(max(k, 0), len(p) - 1)])
            a, b, c, d = pick(i - 1), pick(i), pick(i + 1), pick(i + 2)
            for t in np.linspace(0, 1, n, endpoint=False):
                out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)))
        return out + ([] if closed else [tuple(p[-1])])

    def mix(a, b, t):
        a, b = ([int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in (a, b))
        return "#" + "".join(f"{int(u + (v - u) * t):02x}" for u, v in zip(a, b))

    # ---------- the walls of the class ----------

    LANDS = """-168,66 -162,67 -166,69 -156,71 -141,70 -128,70 -115,68 -108,68 -95,68 -94,72 -85,70 -81,67 -87,64 -94,61 -94,58 -88,56 -82,55 -82,52 -79,51 -79,55 -77,57 -78,62 -73,62 -69,59 -65,60 -62,57 -56,53 -60,50 -66,50 -70,47 -65,48 -64,46 -61,46 -66,43.5 -70,43 -70,41.5 -74,40.5 -76,37 -76,35 -81,31 -80,26 -82,27 -84,30 -90,29 -94,29.5 -97,27 -98,22 -96,19 -91,18.5 -90,21 -87,21 -88,16 -83,15 -83,10 -79,9 -77,8 -80,7.5 -83,8.5 -86,11 -88,13 -94,16 -102,18 -105,20 -106,23 -110,27 -113,31 -114.5,31 -111,25 -110,23 -113,26 -117,32.5 -121,35 -124,40 -124,47 -128,51 -132,55 -139,59.5 -146,61 -151,60 -158,57 -164,54.5 -158,58.5 -165,61 -165,64
-73,78 -60,82 -35,83.5 -20,81 -20,74 -25,70 -40,65 -44,60 -51,63 -54,69 -58,75
-88,73 -78,73 -68,69 -62,66 -66,62 -73,65 -78,70
-124,73 -110,73 -102,70 -115,69 -122,71
-90,77 -75,79 -62,82.5 -90,82 -95,80
-77,8 -72,12 -62,10.5 -52,5 -50,0 -44,-2.5 -35,-6 -35,-9 -39,-14 -40,-21 -48,-26 -49,-29 -54,-34 -58,-35 -57,-38 -62,-39 -65,-42 -66,-46 -68,-50 -66,-55 -72,-53 -75,-48 -73,-40 -71,-30 -70,-19 -76,-14 -81,-6 -80,-2 -78,2 -77,7
-17,15 -16,20 -17,21 -13,28 -9.5,31 -6,35.5 0,36 10,37 11,34 15,32.5 20,31 23,33 30,31 33,31 33,27.5 37,21 39,15.5 43,11.5 51,12 48,5 42,-1.5 39,-6 40.5,-12 40,-16 35,-20 35,-24 32.5,-27 30,-31 26,-34 19,-34.5 17,-29 14,-22 12,-17 13.5,-11 12,-6 9,-1 9.5,4 5,6 -4,5 -8,4.5 -13,8.5
-9,37 -9,43 -2,43.5 -1,46 -4.5,48.3 1.5,50 4,52 8,54 8.5,57 10.5,57.5 10.5,55 14,54 19,54.5 21,57 24,59.3 30,60 23,60 21.5,61.5 22,64 25,65.5 18,62 17,59 16,56.5 13,55.5 11,59 6,58.5 5,61 12,66 18,70 26,71 33,69 41,67 38,65 44,67 54,68.5 60,69 68,69 72,72.5 81,73 88,75.5 104,77.5 113,74 128,73 140,72.5 160,69.7 170,70 180,69 180,65 178,62.5 170,60 163,58 162,55 157,51 156,57 163,61.5 155,59.5 142,59 136,54.5 141,52 140,48 135,44 131,43 129.5,40 129,36 126.5,34.5 126,38 121,39.5 118,39 122,37 119,35 122,31 121,28 117,23.5 110,21 106,20 109,13 105,9 100,13 100,8 104,1.5 101,3 98,8 98,16 94,16.5 91,22.5 87,21 80,15 80,11 77.5,8 73,17 72.5,21 67,25 57,25.5 56,27 50,30 48,30 50,26.5 51.5,24.5 56,26 60,22.5 55,17 45,12.7 43,13 39,21 35,28 35,33 36,36.5 30,36.5 27,37 26,40 30,41 36,42 41.5,41.5 38,45 39,47 35,46 34,44.5 31,46.5 28,44 29,41 26,40.7 23,40 24,38 22,36.5 19.5,41 14,45 12.5,45.3 14,42 18.5,40 16.5,38.5 15.5,38 15,40.5 10,44 7,43.5 3,42.5 0,39.5 -2,37 -5.5,36
-5,50 1,51 1.5,52.5 -1,54.5 -2,57.5 -5,58.5 -5,56 -3,54.5 -4.5,53 -4.5,51.7
-10,52 -6,52.3 -6,55 -10,54
-24,65.5 -15,66.3 -14,64.5 -20,63.4
131,34 136,34 140.5,35.5 142,39.5 141,41.3 139.5,38.5 136,36.5
140,42 145,43.3 142,45.3
130,33.5 131.5,33 131,31.3
49,-12 50,-16 47,-25 44,-23 44.5,-16.5
114,-22 122,-18 129,-15 132,-11.5 136.5,-12 136,-15.5 140.5,-17.5 142.5,-10.8 146,-19 153,-26 152.5,-32 150,-37.5 144,-38.5 138,-35.5 136,-34.8 131,-31.5 124,-33.5 115.5,-34.3 115,-30 113.5,-26
145,-41 148,-41 147,-43.5
173,-35 178,-38 175,-41.5 174,-39
172.5,-40.7 174,-42 168,-46.6 167,-45
131,-1 141,-2.7 147,-6 150.5,-10.5 144,-8 139,-8 133,-4
109,1.5 113,3 117,7 118.5,1 116,-4 110,-3
95.5,5.5 104,-2 106,-5.8 101,-2
105.5,-6.5 114.5,-7.5 114,-8.6 106,-7.5
119.5,1 125,1.5 121,-1 123,-4.5 120,-5.5
120.5,18.5 122.3,18 122,15 124,13 120.3,15
122,8 126,9.5 125.5,6
80,9.7 81.8,7 80.3,6
-85,22 -80,23 -74.3,20.2 -77.5,20
-74,20 -68.5,18.7 -74,18
52,71 56,74 68,77 58,72
12,79.5 27,80 17,76.6
-180,-78 -150,-77 -120,-74 -75,-73 -60,-64 -62,-75 -30,-77 0,-70 50,-67 90,-66.5 135,-66 170,-71 180,-78 180,-90 -180,-90"""

    def world(w, h):
        """The whole world, 2 to 1, so that it also goes round the globe: green lowlands, dry and high places, ice."""
        at = lambda lon, lat: ((lon + 180) / 360 * w, (90 - lat) / 180 * h)
        sea = Pen(w, h, "#9cc3c6")
        mask = Pen(w, h, "#000000")
        for land in LANDS.split("\n"):
            points = [at(*map(float, p.split(","))) for p in land.split()]
            rough = smooth(points, 5)
            mask.shape([(x + rnd.gauss(0, 0.55), y + rnd.gauss(0, 0.55)) for x, y in rough], "#ffffff")
        mask.shape([at(*p) for p in ((47, 45), (52, 46.5), (53, 42), (54, 37), (50, 37.3), (49, 41))], "#000000")
        for lon, lat, r in ((-88, 47.5, 4.4), (-87, 44, 3), (-82, 44.5, 3), (-79, 43, 2), (33, -1, 2.4), (107, 53, 1.6)):
            x, y = at(lon, lat)
            mask.disc(x, y, r * 1.3, "#000000", ry=r * 0.8)
        lon, lat = np.meshgrid(np.linspace(-180, 180, w * K), np.linspace(90, -90, h * K))
        color = np.full((h * K, w * K, 3), [142, 168, 104.0])
        def tone(x, y, rx, ry, c, strength):
            near = strength * np.exp(-(((lon - x) / rx) ** 2 + ((lat - y) / ry) ** 2))
            color[:] += (np.array(c) - color) * near[..., None]
        DRY, HIGH, WOOD, ICE = (226, 200, 134), (176, 128, 84), (98, 142, 92), (244, 243, 236)
        for o in ((5, 24, 34, 9, DRY, 1), (28, 23, 22, 9, DRY, 1), (47, 24, 13, 9, DRY, 0.95), (64, 38, 18, 9, DRY, 0.8), (103, 43, 13, 5, DRY, 0.9), (132, -25, 15, 9, DRY, 0.95), (-111, 34, 10, 8, DRY, 0.7), (19, -24, 8, 7, DRY, 0.8), (-68, -44, 6, 10, DRY, 0.7),
                  (-62, -5, 14, 9, WOOD, 0.9), (20, 0, 14, 7, WOOD, 0.9), (110, 0, 26, 9, WOOD, 0.8), (95, 60, 50, 6, WOOD, 0.8), (-95, 55, 34, 6, WOOD, 0.7),
                  (86, 33, 14, 5, HIGH, 1), (75, 38, 9, 5, HIGH, 0.9), (-116, 48, 6, 13, HIGH, 0.8), (-107, 38, 5, 8, HIGH, 0.8), (-150, 63, 9, 3, HIGH, 0.7), (-71, -20, 4, 24, HIGH, 1), (-77, 0, 4, 9, HIGH, 0.9), (10, 46.5, 6, 2, HIGH, 0.9), (44, 42, 6, 2, HIGH, 0.8), (38, 9, 5, 6, HIGH, 0.8), (50, 33, 8, 5, HIGH, 0.6), (60, 60, 3, 9, HIGH, 0.5), (15, 64, 5, 5, HIGH, 0.4), (120, 65, 18, 6, HIGH, 0.4), (147, -33, 3, 6, HIGH, 0.5),
                  (-40, 75, 19, 13, ICE, 1), (0, 82, 400, 9, ICE, 0.7), (0, -90, 400, 25, ICE, 1)):
            tone(*o)
        grain = noise.random((h * K // 4, w * K // 4)) * 255
        color *= 0.9 + 0.2 * np.asarray(Image.fromarray(grain.astype(np.uint8)).resize((w * K, h * K), Image.BICUBIC))[..., None] / 255
        land = np.asarray(mask.image.convert("L").filter(ImageFilter.GaussianBlur(1)))[..., None] / 255
        shelf = np.asarray(mask.image.convert("L").filter(ImageFilter.GaussianBlur(9 * K)))[..., None] / 255
        base = np.asarray(sea.image).astype(float) + shelf * 34
        coast = np.exp(-(((land - 0.5) / 0.3) ** 2))
        out = base * (1 - land) + color.clip(0, 255) * land
        sea.image = Image.fromarray((out * (1 - 0.45 * coast)).clip(0, 255).astype(np.uint8))
        sea.d = ImageDraw.Draw(sea.image)
        for v in range(-150, 180, 30):
            sea.line([at(v, 88), at(v, -88)], "#6f9ea3", 0.6)
        for v in (-60, -30, 0, 30, 60):
            sea.line([at(-180, v), at(180, v)], CORAL if v == 0 else "#6f9ea3", 1.2 if v == 0 else 0.6)
        for lon, lat, words, size in ((-100, 47, "NORTH AMERICA", 19), (-59, -14, "SOUTH", 17), (-59, -21, "AMERICA", 17), (18, 15, "AFRICA", 22), (17, 51, "EUROPE", 15), (90, 52, "ASIA", 26), (134, -25, "AUSTRALIA", 17), (10, -80, "ANTARCTICA", 17)):
            sea.text(*at(lon, lat), words, size, "#3c2b22", "serifb")
        for lon, lat, words in ((-38, 32, "Atlantic Ocean"), (-140, 5, "Pacific Ocean"), (78, -22, "Indian Ocean"), (160, 18, "Pacific"), (-10, 74, "Arctic Ocean")):
            sea.text(*at(lon, lat), words, 15, "#2f6672", "serif")
        return sea.done(0.8)

    def elements(w, h):
        p = Pen(w, h, "#efe8d6")
        names = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og".split()
        colors = {"alkali": "#d9826a", "earth": "#e3ae62", "metal": "#d6c48f", "poor": "#a9bd9a", "half": "#7fb0a4", "non": "#86b3c9", "halogen": "#8f9fcb", "noble": "#b39ac2", "rare": "#d9b3a6"}
        kinds = {"half": (5, 14, 32, 33, 51, 52), "non": (1, 6, 7, 8, 15, 16, 34), "poor": (13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116)}
        x0, y0, cw, ch = 34, 104, (w - 68) / 18, 62
        p.box(0, 0, w, 78, GREEN)
        p.text(w / 2, 40, "PERIODIC TABLE OF THE ELEMENTS", 40, "#f3ead6", "slab")
        for n, name in enumerate(names, 1):
            row = next(i for i, last in enumerate((2, 10, 18, 36, 54, 86, 118)) if n <= last)
            k = n - (0, 2, 10, 18, 36, 54, 86)[row]
            rare = 57 <= n <= 71 or 89 <= n <= 103
            if rare:
                col, line = 2 + (n - 57 if n < 80 else n - 89), row + 2.35
            else:
                col = (0 if k == 1 else 17) if row == 0 else (k - 1 if k <= 2 else k + 9) if row < 3 else k - 1 if row < 5 else (k - 1 if k <= 2 else k - 15)
                line = row
            kind = "rare" if rare else next((c for c, list_ in kinds.items() if n in list_), None) or ("alkali" if col == 0 else "earth" if col == 1 else "noble" if col == 17 else "halogen" if col == 16 else "metal")
            x, y = x0 + col * cw, y0 + line * ch
            p.box(x + 1.5, y + 1.5, cw - 3, ch - 3, colors[kind], "#5a5046", 1)
            p.text(x + 6, y + 13, str(n), 12, "#3b332e", "sans", "lm")
            p.text(x + cw / 2, y + 38, name, 29, "#241f22", "bold")
        for i, (kind, words) in enumerate((("alkali", "Alkali metals"), ("earth", "Alkaline earth metals"), ("metal", "Transition metals"), ("poor", "Other metals"), ("half", "Metalloids"), ("non", "Non-metals"), ("halogen", "Halogens"), ("noble", "Noble gases"))):
            x, y = 270 + (i % 2) * 250, 116 + (i // 2) * 24
            p.box(x, y, 18, 16, colors[kind], "#5a5046")
            p.text(x + 27, y + 8, words, 17, INK, "sans", "lm")
        return p.done(1.1)

    def timeline(w, h):
        p = Pen(w, h, "#33503f")
        p.box(5, 5, w - 10, h - 10, None, MUSTARD, 3)
        p.line([(0, 116), (w, 116)], MUSTARD, 9)
        facts = [("2560 BC", "Great Pyramid"), ("776 BC", "First Olympics"), ("44 BC", "Caesar killed"), ("476", "Rome falls"), ("1088", "First university"), ("1215", "Magna Carta"), ("1440", "Printing press"), ("1492", "Columbus sails"), ("1687", "Newton: gravity"), ("1789", "French Revolution"), ("1859", "Darwin: evolution"), ("1903", "First flight"), ("1928", "Penicillin"), ("1953", "Shape of DNA"), ("1969", "On the Moon"), ("1989", "World Wide Web")]
        for i, (year, words) in enumerate(facts):
            x, up = 96 + i * (w - 192) / (len(facts) - 1), i % 2 == 0
            color = ("#23585c", "#a83c2c", "#8a5d12", "#5b2f40", "#6e3423")[i % 5]
            y = 52 if up else 180
            p.line([(x, 116), (x, y)], "#fbf5e6", 4)
            p.box(x - 80, y - 41, 160, 78, "#fbf5e6", color, 5, 6)
            p.text(x, y - 16, year, 33, color, "slab")
            p.text(x, y + 18, words, 17.5, INK, "bold")
            p.disc(x, 116, 12, color, "#fbf5e6", 4)
        return p.done(1)

    def cell(w, h):
        p = Pen(w, h, "#e9e2cd")
        p.text(w / 2, 40, "A PLANT CELL", 34, GREEN, "slab")
        p.box(60, 90, 300, 330, "#a9c08a", "#56733f", 9, 50)
        p.box(74, 104, 272, 302, "#d3e0b4", "#7d9a5c", 3, 40)
        p.shape(smooth([(150, 180), (250, 165), (300, 240), (280, 350), (190, 370), (130, 300)]), "#b9d3d8", "#6e9aa4", 3)
        p.disc(130, 160, 40, "#c79ab0", "#7d4c66", 3)
        p.disc(124, 164, 15, "#8d5070")
        for x, y, t in ((110, 250, 1), (300, 150, 0.4), (315, 330, 1.5), (120, 370, 0.2), (225, 135, 0)):
            spot = [(x + 24 * math.cos(a) * math.cos(t) - 11 * math.sin(a) * math.sin(t), y + 24 * math.cos(a) * math.sin(t) + 11 * math.sin(a) * math.cos(t)) for a in np.linspace(0, 6.28, 20)]
            p.shape(spot, "#6d9a4a", "#3f6a2c", 2)
        for i, (words, x, y) in enumerate((("nucleus", 130, 160), ("vacuole", 215, 270), ("chloroplast", 315, 330), ("cell wall", 64, 380))):
            y1 = 450 + i * 32
            p.line([(x, y), (x, 432), (34, y1)] if 0 else [(34, y1), (26, y1), (26, y), (x, y)], "#5a4a3a", 1.4)
            p.text(44, y1, words, 24, INK, "hand", "lm")
        return p.done(1.2)

    def pythagoras(w, h):
        p = Pen(w, h, PLUM)
        a, b, u = 3, 4, 34
        x, y = 150, 330
        A, B, C = (x, y), (x + b * u, y), (x, y - a * u)
        p.shape([A, B, (B[0], B[1] + b * u), (A[0], A[1] + b * u)], "#d9a13c", "#f3e6d0", 3)
        p.shape([A, C, (C[0] - a * u, C[1]), (A[0] - a * u, A[1])], "#3b8a8c", "#f3e6d0", 3)
        p.shape([C, B, (B[0] + a * u, B[1] - b * u), (C[0] + a * u, C[1] - b * u)], "#cf6350", "#f3e6d0", 3)
        p.shape([A, B, C], "#f3e6d0")
        p.line([(x + 16, y), (x + 16, y - 16), (x, y - 16)], PLUM, 2.5)
        p.text(x - 51, y - 51, "a²", 40, "#f3e6d0", "serifb")
        p.text(x + 68, y + 68, "b²", 40, PLUM, "serifb")
        p.text(x + 119, y - 119, "c²", 40, "#f3e6d0", "serifb")
        p.text(w / 2, 522, "a² + b² = c²", 52, "#f0cf86", "serifb")
        p.text(w / 2, 566, "Pythagoras, c. 500 BC", 19, "#e2cdbf", "serif")
        return p.done(1)

    def planets(w, h):
        p = Pen(w, h, "#1f2738")
        for _ in range(170):
            p.disc(rnd.random() * w, rnd.random() * h, rnd.choice((0.7, 0.9, 1.5)), "#d8d6cc")
        p.text(w / 2, 44, "THE SOLAR SYSTEM", 32, "#f0d9a0", "slab")
        p.disc(w / 2, 700, 210, "#efb04a")
        p.disc(w / 2, 700, 196, "#f6cf6c")
        for i, (name, r, color) in enumerate((("Neptune", 24, "#4f74b8"), ("Uranus", 25, "#9ccfd2"), ("Saturn", 32, "#dcc08a"), ("Jupiter", 42, "#c99b70"), ("Mars", 11, "#c4593c"), ("Earth", 15, "#4f8fb0"), ("Venus", 14, "#e2bf7e"), ("Mercury", 8, "#a8a098"))):
            y = (100, 152, 214, 296, 352, 388, 424, 456)[i]
            x = w / 2 + (-70, 60, -40, 55, -70, 30, -50, 40)[i]
            p.disc(x, y, r, color)
            p.disc(x + r * 0.25, y + r * 0.1, r * 0.8, mix(color, "#1f2738", 0.18))
            p.disc(x - r * 0.12, y - r * 0.1, r * 0.74, color)
            if name == "Saturn":
                p.disc(x, y, 58, None, "#e7d6ac", 5, ry=13)
                p.d.pieslice([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], 180, 360, color)
            if name == "Jupiter":
                for k in (-16, 0, 15):
                    p.line([(x - 36, y + k), (x + 36, y + k)], "#a87450", 4)
            p.text(x + (r + 12 if x > w / 2 else -r - (30 if name == "Saturn" else 12)), y, name, 21, "#e8e2d2", "sans", "lm" if x > w / 2 else "rm")
        return p.done(1)

    def flower(w, h):
        p = Pen(w, h, "#f0e7d0")
        p.text(w / 2, 42, "Parts of a flower", 38, BRICK, "serifb")
        p.line([(210, 560), (205, 430), (210, 330)], "#5f8a4a", 13)
        for s in (-1, 1):
            p.shape(smooth([(208, 470), (208 + s * 60, 420), (208 + s * 130, 420), (208 + s * 80, 470)]), "#7aa35c", "#456b33", 3)
        for a in np.linspace(-1.35, 1.35, 6):
            x, y = 210 + math.sin(a) * 105, 270 - math.cos(a) * 95
            t = a
            spot = [(x + 34 * math.cos(v) * math.cos(t) - 66 * math.sin(v) * math.sin(t) * -1, y + 34 * math.cos(v) * math.sin(t) + 66 * math.sin(v) * math.cos(t) * -1) for v in np.linspace(0, 6.28, 26)]
            p.shape(spot, "#d9705c", "#8e3c34", 3)
        for a in (-0.6, -0.3, 0.3, 0.6):
            end = (210 + math.sin(a) * 85, 300 - math.cos(a) * 95)
            p.line([(210, 320), end], "#d8bf6a", 4)
            p.disc(*end, 8, "#d9a13c", "#8a6420", 2)
        p.disc(210, 325, 26, "#8fb56a", "#456b33", 3, ry=34)
        p.line([(210, 300), (210, 195)], "#8fb56a", 9)
        p.disc(210, 192, 10, "#6f9450")
        for words, x, y, x1, y1, side in (("petal", 118, 220, 22, 130, "lm"), ("stigma", 210, 192, 306, 104, "lm"), ("stamen", 262, 222, 304, 330, "lm"), ("ovary", 190, 330, 24, 370, "lm"), ("leaf", 300, 430, 330, 520, "lm")):
            p.line([(x, y), (x1 + 30, y1 + 12)], "#5a4a3a", 1.6)
            p.text(x1, y1, words, 27, INK, "hand", side)
        return p.done(1.3)

    # ---------- what students drew ----------

    def art(i):
        def circles(p):
            for r in range(4):
                for c in range(3):
                    x, y = 12 + c * 93, 12 + r * 93
                    p.box(x, y, 90, 90, rnd.choice(("#c9563f", "#e0b04c", "#2f6d77", "#efe0bb", "#6d4a63", "#7d9a62")))
                    for k in range(4, 0, -1):
                        p.disc(x + 45 + rnd.random() * 4, y + 45 + rnd.random() * 4, k * 10.5, rnd.choice(("#e8c86a", "#b8472f", "#26454f", "#f2e6cb", "#8fb0a0", "#3a2b3d", "#dd8a55")))

        def hills(p):
            p.box(0, 0, 300, 390, "#e9c08a")
            p.disc(205, 110, 38, "#f4e3b0")
            for k, color in enumerate(("#c98f7d", "#a06f78", "#6f5a75", "#46475f", "#2b3348")):
                p.shape([(0, 390)] + smooth([(x, 175 + k * 42 + rnd.gauss(0, 20)) for x in range(0, 330, 42)], 6, False) + [(300, 390)], color)

        def face(p):
            p.box(0, 0, 300, 390, "#3b7d80")
            p.shape([(80, 390), (110, 300), (200, 300), (250, 390)], "#d9a13c")
            p.shape([(120, 330), (125, 270), (180, 270), (190, 330)], "#a5654a")
            p.disc(152, 185, 78, "#c98362", ry=100)
            p.shape([(152, 85), (230, 185), (205, 260), (152, 285)], "#a5654a")
            p.shape(smooth([(70, 190), (80, 80), (160, 58), (240, 90), (236, 190), (210, 120), (120, 118)]), "#2b2030")
            for x in (120, 186):
                p.disc(x, 180, 17, "#f2e6cb", INK, 2, ry=10)
                p.disc(x, 180, 7, INK)
                p.line([(x - 20, 158), (x, 150), (x + 20, 158)], INK, 5)
            p.line([(152, 180), (164, 222), (146, 226)], INK, 3)
            p.shape(smooth([(126, 250), (152, 244), (180, 250), (152, 264)]), "#b8472f")

        def eye(p):
            p.box(0, 0, 300, 390, "#efe6d2")
            for _ in range(260):
                a, r = rnd.random() * 6.28, 60 + rnd.random() * 120
                p.line([(150 + math.cos(a) * r, 195 + math.sin(a) * r * 0.8), (150 + math.cos(a) * (r + 18), 195 + math.sin(a) * (r + 18) * 0.8)], "#b9ac98", 1.2, 0.6)
            p.shape(smooth([(25, 200), (95, 135), (205, 132), (278, 195), (205, 250), (95, 252)]), "#fbf6ea", "#3a3238", 5)
            p.disc(152, 192, 56, "#5c7f73", "#2b2730", 4)
            for a in np.linspace(0, 6.28, 46):
                p.line([(152 + math.cos(a) * 26, 192 + math.sin(a) * 26), (152 + math.cos(a) * 52, 192 + math.sin(a) * 52)], "#9cba9f", 1.6)
            p.disc(152, 192, 25, "#1f1a20")
            p.disc(140, 178, 9, "#fbf6ea")
            for k in range(11):
                x = 50 + k * 20
                p.line([(x, 158 - 24 * math.sin(k / 10 * 3.14)), (x - 14 + k * 2.6, 118 - 36 * math.sin(k / 10 * 3.14))], INK, 4, 0.5)

        def leaf(p):
            p.box(0, 0, 300, 390, "#f2ead6")
            for (x, y, s, color) in ((105, 150, 1.0, "#6f8f56"), (205, 260, 0.85, "#b0693c")):
                side = lambda m: [(x + m * 46 * s * math.sin(t * 3.14) * (1 + 0.16 * math.sin(t * 30)), y - 95 * s + t * 190 * s) for t in np.linspace(0, 1, 40)]
                p.shape(side(1) + side(-1)[::-1], color, mix(color, "#201a18", 0.5), 3)
                p.line([(x, y - 90 * s), (x + 2, y + 128 * s)], mix(color, "#201a18", 0.5), 3, 0.4)
                for k in range(6):
                    v = y - 55 * s + k * 26 * s
                    for m in (-1, 1):
                        p.line([(x, v + 18 * s), (x + m * 34 * s, v - 6 * s)], mix(color, "#f2ead6", 0.45), 1.8, 0.3)
            p.text(196, 60, "Beech, October", 17, "#6a5a50", "ink")

        def grid(p):
            p.box(0, 0, 300, 390, "#f1ead9")
            for x, y, w, h, color in ((0, 0, 82, 150, "#c4432f"), (200, 60, 100, 130, "#e0b23f"), (82, 250, 118, 140, "#2c5a86"), (200, 330, 100, 60, "#c4432f"), (0, 330, 82, 60, "#e0b23f")):
                p.box(x, y, w, h, color)
            for a, b in (((82, 0), (82, 390)), ((200, 0), (200, 390)), ((0, 150), (300, 150)), ((0, 250), (200, 250)), ((82, 60), (300, 60)), ((200, 330), (300, 330)), ((0, 330), (82, 330)), ((250, 150), (250, 330))):
                p.line([a, b], "#1d1a1e", 9)

        def night(p):
            p.box(0, 0, 300, 390, "#28304a")
            p.disc(210, 95, 46, "#f1dfa6")
            for k in range(15):
                p.disc(rnd.random() * 300, rnd.random() * 230, 2.2, "#f1dfa6")
            for k in range(7):
                x, high = k * 44 - 4, 90 + rnd.random() * 120
                p.box(x, 390 - high, 46, high, rnd.choice(("#151a2b", "#1c2338", "#39324d")))
                for a in range(int(high // 26)):
                    for b in range(3):
                        if rnd.random() > 0.42:
                            p.box(x + 7 + b * 12, 398 - high + a * 25, 7, 12, "#efb95a")
            p.shape(smooth([(30, 218), (36, 180), (30, 160), (42, 166), (54, 166), (66, 160), (62, 184), (84, 200), (92, 236), (30, 240)]), "#0d0f18")

        def waves(p):
            p.box(0, 0, 300, 390, "#eadcb8")
            p.disc(80, 90, 34, "#cf6350")
            for k in range(9):
                y = 160 + k * 27
                color = ("#29506b", "#3b7d80", "#e9e2cb", "#1f3a54")[k % 4]
                p.shape([(0, 390)] + [(x, y + 15 * math.sin(x / 33 + k * 1.7) - 8 * abs(math.sin(x / 15 + k))) for x in range(0, 306, 4)] + [(300, 390)], color)
            p.shape([(170, 190), (240, 190), (225, 212), (184, 212)], BRICK)
            p.shape([(205, 185), (205, 95), (250, 180)], "#f6efdd")
            p.shape([(199, 185), (199, 110), (168, 180)], "#e6d5b0")

        def draw(w, h):
            p = Pen(w, h, "#f3ecdc")
            (circles, hills, face, eye, leaf, grid, night, waves)[i](p)
            for _ in range(500):  # the grain of chalk and brush
                x, y = rnd.random() * w, rnd.random() * h
                p.line([(x, y), (x + rnd.gauss(0, 9), y + rnd.gauss(0, 3))], mix("#%02x%02x%02x" % p.image.getpixel((int(x * K), int(y * K))), rnd.choice(("#ffffff", "#201a20")), 0.12), 1.4)
            for x, y, bw, bh in ((0, 0, w, 17), (0, h - 17, w, 17), (0, 0, 17, h), (w - 17, 0, 17, h)):  # on a white card
                p.box(x, y, bw, bh, "#faf6ec")
            return p.done(1.1)
        return draw

    # ---------- the noticeboard ----------

    def notice(back, ink, title, lines, draw=None, face="slab", size=34):
        def paint(w, h):
            p = Pen(w, h, back)
            y = 34
            for part in title.split("\n"):
                p.text(w / 2, y, part, size, ink, face)
                y += size * 1.12
            if draw:
                draw(p)
            for i, line in enumerate(reversed(lines)):
                p.text(w / 2, h - 26 - i * 25, line, 19, ink, "sans")
            return p.done(1.2)
        return paint

    def ball(p):
        p.disc(130, 185, 62, "#f6f1e4", INK, 4)
        p.shape([(130 + 24 * math.sin(a), 185 - 24 * math.cos(a)) for a in np.linspace(0, 6.28, 6)[:5]], INK)
        for a in np.linspace(0, 6.28, 6)[:5]:
            x, y = math.sin(a), -math.cos(a)
            p.line([(130 + x * 24, 185 + y * 24), (130 + x * 45, 185 + y * 45)], INK, 4)
            p.shape([(130 + 60 * math.sin(a + k), 185 - 60 * math.cos(a + k)) for k in (-0.28, 0, 0.28)] + [(130 + 44 * math.sin(a + 0.16), 185 - 44 * math.cos(a + 0.16)), (130 + 44 * math.sin(a - 0.16), 185 - 44 * math.cos(a - 0.16))], INK)

    def knight(p):
        for r in range(8):
            for c in range(8):
                p.box(30 + c * 25, 90 + r * 22, 25, 22, "#f0e3c4" if (r + c) % 2 else "#7d5b45")
        p.shape(smooth([(92, 258), (98, 215), (120, 180), (92, 190), (80, 176), (112, 128), (134, 106), (166, 134), (176, 190), (168, 258)]), "#1f1b20", "#f0e3c4", 3)
        p.disc(124, 146, 4, "#f0e3c4")

    def crown(p):
        p.shape([(60, 235), (48, 130), (92, 180), (130, 105), (168, 180), (212, 130), (200, 235)], "#d9a13c", "#f0d9a0", 3)
        for x, y in ((48, 126), (130, 100), (212, 126)):
            p.disc(x, y, 9, "#cf6350")
        p.line([(130, 180), (130, 296)], "#e9e2d2", 9)
        p.line([(104, 206), (156, 206)], "#e9e2d2", 8)

    def drums(p):
        p.disc(130, 205, 64, "#cf6350", INK, 4)
        p.disc(130, 205, 50, "#f1e6cc", INK, 3)
        p.text(130, 205, "?", 62, PLUM, "slab")
        p.disc(56, 150, 30, "#d9a13c", INK, 3, ry=8)
        p.disc(206, 150, 30, "#d9a13c", INK, 3, ry=8)
        for x in range(10):
            p.box(x * 26, 296, 25, 64, "#fbf6e8", "#8a8078", 1)
            p.text(x * 26 + 13, 328, "Sam 2B", 11, INK, "sans", turn=90)

    def cat_photo(p):
        p.box(35, 74, 190, 160, "#b7a98f")
        p.shape(smooth([(80, 234), (74, 170), (92, 130), (86, 94), (112, 112), (146, 112), (174, 94), (168, 130), (188, 170), (182, 234)]), "#2c2830")
        for x in (112, 148):
            p.disc(x, 140, 8, "#d9c15a")
            p.disc(x, 140, 3, "#101010", ry=7)
        p.shape([(124, 156), (136, 156), (130, 163)], "#c98a80")

    def table(p):
        for i, day in enumerate(("Mon", "Tue", "Wed", "Thu", "Fri")):
            p.text(74 + i * 62, 62, day, 19, PLUM, "slab")
            for k in range(6):
                p.box(46 + i * 62, 76 + k * 28, 58, 25, ("#cfdcd3", "#ecd9a8", "#e6bcae", "#cdd6e4", "#dccbe0", "#e8e2d2")[(i * 5 + k * 2) % 6])
                p.text(75 + i * 62, 89 + k * 28, ("Maths", "Art", "French", "Bio", "Music", "PE")[(i * 5 + k * 2) % 6], 15, INK, "sans")
        for k in range(6):
            p.text(24, 89 + k * 28, str(8 + k), 17, INK, "sans")

    def menu(p):
        for i, (day, food) in enumerate((("Mon", "Tomato soup"), ("Tue", "Curry & rice"), ("Wed", "Pasta bake"), ("Thu", "Jacket potato"), ("Fri", "Fish & chips"))):
            p.text(22, 100 + i * 46, day, 20, CORAL, "slab", "lm")
            p.text(72, 100 + i * 46, food, 23, INK, "hand", "lm")

    def rocket(p):
        p.shape(smooth([(130, 88), (166, 150), (162, 236), (98, 236), (94, 150)]), "#f3ead6", INK, 4)
        p.disc(130, 160, 17, "#3b7d80", INK, 4)
        for s in (-1, 1):
            p.shape([(130 + s * 34, 200), (130 + s * 66, 262), (130 + s * 30, 238)], "#cf6350", INK, 3)
        p.shape(smooth([(110, 240), (130, 296), (150, 240)]), "#e0a83f")

    def photo(i):
        def draw(w, h):
            p = Pen(w, h, "#f7f3ea")
            p.box(9, 9, w - 18, 128, ("#8fb0c0", "#c58f6a", "#4a4560")[i])
            for k, (x, skin, top) in enumerate(((45, "#d9a07c", "#cf6350"), (78, "#7a4a35", "#d9a13c"), (110, "#e6b796", "#3b7d80"))[: 3 - i % 2]):
                y = 74 + (k % 2) * 8
                p.disc(x, y - 15, 20, ("#2b2030", "#1c1518", "#96543f")[(k + i) % 3])
                p.box(x - 22, y + 14, 44, 137 - y - 14, top, None, 1, 8)
                p.disc(x, y - 5, 15, skin, ry=18)
                p.line([(x - 7, y + 3), (x, y + 7), (x + 7, y + 3)], INK, 2)
            p.text(w / 2, 158, ("summer!!", "us", "band 4ever")[i], 21, "#38435f", "hand")
            return p.done(0.8)
        return draw

    def team(w, h):
        p = Pen(w, h, "#d8c8a6")
        p.box(20, 18, w - 40, h - 66, "#a89a7c")
        p.box(20, 190, w - 40, h - 238, "#8b8062")
        for row, (n, y) in enumerate(((7, 82), (6, 122), (5, 168))):
            for i in range(n):
                x = w / 2 + (i - (n - 1) / 2) * 56
                p.box(x - 21, y + 18, 42, 82, ("#4d4634", "#4d4634", "#3b3628")[row], "#e4d8bb" if row == 2 else None, 2, 10)
                p.box(x - 21, y + 34, 42, 9, "#c9ba95")
                p.disc(x, y, 14, "#d9c5a0" if (i * 3 + row) % 4 else "#7d6a4e", ry=17)
                p.d.pieslice([(x - 15) * K, (y - 19) * K, (x + 15) * K, (y + 12) * K], 180, 360, "#3d3526")
        p.disc(w / 2, 262, 13, "#efe6cc", "#3b3628", 2)
        p.text(w / 2, h - 24, "Under 16s, county champions 1987", 20, "#4a3f2e", "serif")
        return p.done(1.6)

    def award(w, h):
        p = Pen(w, h, "#f3ead2")
        p.box(12, 12, w - 24, h - 24, None, BRICK, 3)
        p.box(19, 19, w - 38, h - 38, None, MUSTARD, 2)
        p.text(w / 2, 58, "Certificate", 42, PLUM, "serifb")
        p.text(w / 2, 104, "Science Fair, 1st place", 23, INK, "serif")
        p.text(w / 2, 150, "The potato battery", 28, "#38435f", "hand")
        p.disc(w / 2, 208, 24, "#cf6350", "#8e3c34", 3)
        p.text(w / 2, 208, "1", 28, "#f3ead2", "slab")
        return p.done(1.3)

    # ---------- paper on the desks ----------

    def text_page(w, h):
        p = Pen(w, h, "#f3ecdb")
        p.text(28, 34, "The water cycle", 23, BRICK, "serifb", "lm")
        p.box(28, 56, w - 56, 118, "#cfe0e0")
        p.shape([(28, 174), (90, 100), (130, 140), (165, 110), (200, 174)], "#8f8468")
        p.shape([(150, 174), (252, 160), (252, 174)], "#4f86a0")
        p.disc(200, 86, 22, "#f7f5ec", ry=12)
        p.disc(222, 90, 18, "#f7f5ec", ry=10)
        for i in range(15):
            p.line([(28, 192 + i * 11.5), (w - 28 - (60 if i % 5 == 4 else rnd.random() * 9), 192 + i * 11.5)], "#7b7268", 3)
        return p.done(0.9)

    def lined(p):
        for i in range(15):
            p.line([(0, 52 + i * 23), (p.w, 52 + i * 23)], "#a9c0cf", 1)
        p.line([(40, 0), (40, p.h)], "#d99a92", 1.4)

    def sums(w, h):
        p = Pen(w, h, "#f8f4e9")
        lined(p)
        for i, words in enumerate(("3x + 4 = 19", "3x = 15", "x = 5", "", "2x + 7 = 21", "2x = 14", "x = 7")):
            p.text(54, 64 + i * 34, words, 25, "#2f4478", "hand", "lm")
        p.shape(smooth([(190, 300), (214, 274), (240, 296), (214, 340)]), None, "#2f4478", 2)
        p.text(214, 304, "zzz", 18, "#2f4478", "hand")
        return p.done(0.8)

    def test(w, h):
        p = Pen(w, h, "#f8f4e9")
        p.text(24, 34, "Test 4: Equations", 20, INK, "serifb", "lm")
        for i in range(8):
            p.text(24, 88 + i * 34, f"{i + 1}.  {('x = 5', 'x = 7', 'y = 12', 'x = 3', 'z = 9', 'x = 11', 'y = 4', 'x = 6')[i]}", 21, "#2f4478", "hand", "lm")
            p.line([(150, 88 + i * 34), (158, 96 + i * 34), (176, 76 + i * 34)], "#c23a2c", 3)
        p.text(222, 60, "A+", 52, "#c23a2c", "handb", turn=10)
        p.disc(222, 60, 42, None, "#c23a2c", 3, ry=34)
        return p.done(0.8)

    def month(w, h):
        p = Pen(w, h, "#f5efe0")
        p.box(0, 0, w, 150, "#7fa8a0")
        p.shape([(0, 150), (70, 70), (120, 118), (190, 48), (300, 150)], "#4d6b62")
        p.shape([(190, 48), (170, 68), (188, 76), (204, 64), (222, 78)], "#f5efe0")
        p.text(w / 2, 178, "MARCH", 30, BRICK, "slab")
        for d in range(1, 32):
            x, y = 27 + ((d + 1) % 7) * 41, 215 + ((d + 1) // 7) * 31
            p.text(x, y, str(d), 19, INK, "sans")
            if d < 13:
                p.line([(x - 9, y - 9), (x + 9, y + 9)], "#c23a2c", 2, 0.5)
            if d == 17:
                p.disc(x, y, 15, None, "#2f4478", 2.5)
        return p.done(1)

    def spines(seed):
        """Backs of books, side by side."""
        def draw(w, h):
            p = Pen(w, h, "#2a2024")
            titles = "Algebra,Biology,World Atlas,Physics 2,French,Poems,Dictionary,History,Chemistry,Geometry,Macbeth,Art Now,Ecology,Latin,Music,Ancient Rome,Statistics,Jane Eyre,Space,Dracula".split(",")
            random.Random(seed).shuffle(titles)
            x = 0
            for i, wide in enumerate(widths(seed)):
                color = random.Random(seed * 31 + i).choice(("#8d3f35", "#b98f45", "#2f5a5c", "#cfc1a0", "#54466a", "#66734d", "#3b5672", "#7a4a30", "#a9563f", "#39423c", "#c9a56a"))
                ink = "#33261f" if color in ("#cfc1a0", "#b98f45", "#c9a56a") else "#eadfc4"
                a, b = x * w, (x + wide) * w
                p.box(a, 0, b - a, h, color)
                for k in range(int((b - a) * K)):  # round
                    t = k / ((b - a) * K) * 2 - 1
                    if abs(t) > 0.55:
                        p.d.line([(a * K + k, 0), (a * K + k, h * K)], mix(color, "#120c10", (abs(t) - 0.55) * 0.9))
                for y in ((18, 26, h - 30), (24, h - 46, h - 38), (40, h - 40))[i % 3]:
                    p.box(a, y, b - a, 3, ink)
                p.text((a + b) / 2, h * 0.47, titles[i % len(titles)], min(24, (b - a) * 0.6), ink, ("serifb", "slab", "sans", "serif")[i % 4], turn=-90)
                if i % 3 == 1:
                    p.box(a + 3, h - 28, b - a - 6, 18, "#efe7d2")
                x += wide
            return p.done(1.3)
        return draw

    def rug(w, h):
        p = Pen(w, h, "#6f2f33")
        p.box(12, 12, w - 24, h - 24, None, "#d8b983", 5)
        p.box(26, 26, w - 52, h - 52, "#26414a")
        for i in range(24):
            for y in (48, h - 48):
                x = 45 + i * (w - 90) / 23
                p.shape([(x - 9, y), (x, y - 13), (x + 9, y), (x, y + 13)], ("#c9674c", "#d8b983")[i % 2])
        for i in range(12):
            for x in (48, w - 48):
                y = 80 + i * (h - 160) / 11
                p.shape([(x - 13, y), (x, y - 9), (x + 13, y), (x, y + 9)], ("#c9674c", "#d8b983")[i % 2])
        p.box(72, 72, w - 144, h - 144, "#7d3438", "#d8b983", 4)
        for i, x in enumerate((165, w / 2, w - 165)):
            for r, color in ((88, "#26414a"), (72, "#d8b983"), (62, "#b8553f"), (42, "#26414a"), (26, "#d8b983"), (13, "#7d3438")):
                p.shape([(x - r * 0.72, h / 2), (x, h / 2 - r * 1.25), (x + r * 0.72, h / 2), (x, h / 2 + r * 1.25)], color)
        for x in (238, w - 238):
            for y in (105, h - 105):
                for r, color in ((24, "#d8b983"), (15, "#26414a")):
                    p.shape([(x - r, y), (x, y - r), (x + r, y), (x, y + r)], color)
        for y in range(0, h, 2):
            p.line([(0, y), (w, y)], "#4a2428", 0.25)
        return p.done(2.2)

    # ---------- signs ----------

    def sign(words, back, ink, face="slab", size=70, edge=None):
        def draw(w, h):
            p = Pen(w, h, back)
            p.box(7, 7, w - 14, h - 14, None, edge or ink, 4, 8)
            for i, part in enumerate(words.split("\n")):
                n = words.count("\n")
                p.text(w / 2, h / 2 + (i - n / 2) * size * 1.05, part, size, ink, face)
            return p.done(1.2)
        return draw

    def exit_sign(w, h):
        p = Pen(w, h, "#2f6b4c")
        p.text(150, h / 2 + 3, "EXIT", 84, "#f1ecdc", "slab")
        p.box(286, 20, 110, 110, "#f1ecdc")
        p.disc(330, 42, 10, "#2f6b4c")
        for limb in (((330, 56), (334, 86)), ((334, 86), (314, 100), (310, 122)), ((334, 86), (354, 98), (362, 120)), ((330, 60), (312, 72), (306, 86)), ((330, 60), (350, 72), (364, 66))):
            p.line(limb, "#2f6b4c", 11)
        return p.done(1)

    def danger(w, h):
        p = Pen(w, h, "#dcae34")
        p.shape([(85, 14), (158, 148), (12, 148)], "#e8bb3c", INK, 9)
        p.shape([(92, 48), (68, 98), (84, 98), (74, 134), (106, 84), (88, 84)], INK)
        return p.done(1.6)

    def fire(w, h):
        p = Pen(w, h, "#f3eddc")
        p.box(0, 0, w, 66, "#b23a2c")
        p.text(w / 2, 34, "FIRE ACTION", 33, "#f3eddc", "slab")
        for i, words in enumerate(("Sound the alarm", "Leave by the", "nearest exit", "Meet at the tree", "Do not run")):
            p.text(74, 98 + i * 44, words, 20, INK, "sans", "lm")
            p.disc(40, 98 + i * 44, 14, "#2f6b4c" if i in (1, 3) else "#b23a2c")
        return p.done(1.1)

    def sticker(i):
        def draw(w, h):
            back = ("#d9a13c", "#cf6350", "#28304a", "#3b7d80", "#f1e6cc", "#5b2f40", "#66804f", "#e6dcc4")[i]
            p = Pen(w, h, back)
            c = w / 2
            if i == 0:
                p.disc(38, 45, 6, INK)
                p.disc(72, 45, 6, INK)
                p.d.arc([26 * K, 30 * K, 84 * K, 86 * K], 20, 160, INK, 6 * K)
            if i in (1, 6):
                p.shape([(c + math.sin(k * math.pi / 5) * (44 if k % 2 == 0 else 19), c - math.cos(k * math.pi / 5) * (44 if k % 2 == 0 else 19)) for k in range(10)], "#f1e6cc")
            if i == 2:
                p.disc(c, c, 25, "#e0a83f")
                p.disc(c, c, 47, None, "#e9d9ac", 5, ry=11)
            if i == 3:
                p.shape([(62, 12), (30, 60), (52, 60), (44, 98), (82, 46), (58, 46)], "#f0d06a")
            if i == 4:
                p.shape(smooth([(55, 92), (16, 48), (34, 24), (55, 42), (76, 24), (94, 48)]), "#cf6350")
            if i == 5:
                p.text(c, 40, "LOUD", 29, "#f1e6cc", "slab")
                p.text(c, 72, "BAND", 29, "#e0a83f", "slab")
            if i == 7:
                p.box(14, 28, 82, 54, "#54466a", INK, 2, 6)
                p.box(24, 36, 62, 22, "#f1e6cc")
                p.disc(40, 68, 7, "#f1e6cc")
                p.disc(70, 68, 7, "#f1e6cc")
            return p.done(1.2)
        return draw

    DRAW = {
        "world": world, "elements": elements, "timeline": timeline, "cell": cell, "pythagoras": pythagoras, "planets": planets, "flower": flower, "rug": rug,
        "spines-a": spines(1), "spines-b": spines(2), "team": team, "award": award, "page-text": text_page, "page-sum": sums, "page-test": test, "month": month, "fire": fire,
        "football": notice("#e9dfc4", GREEN, "FOOTBALL\nTRIALS", ["Tuesday 15:30", "bring boots"], ball), "chess": notice("#efe3c6", PLUM, "Chess club", ["Thursdays, room 4", "beginners welcome"], knight),
        "play": notice("#3a2130", "#f0d9a0", "MACBETH", ["14, 15 and 16 May", "in the old gym"], crown, size=44), "band": notice("#d7c06f", INK, "DRUMMER\nWANTED", [], drums),
        "menu": notice("#f3ecdb", GREEN, "Lunch", [], menu, "serifb", 38), "hours": notice("#f3ecdb", PLUM, "Class 2B", [], table), "cat": notice("#f5efe1", "#b23a2c", "LOST CAT", ["answers to Inky", "call Mrs Webb"], cat_photo),
        "fair": notice("#b9d0cc", INK, "SCIENCE\nFAIR", ["Saturday at 11", "it might explode"], rocket),
        "class": sign("Classroom", GREEN, "#efe5cf", size=66), "lounge": sign("Lounge", PLUM, "#efe5cf", size=74), "exit": exit_sign, "lost": sign("LOST &\nFOUND", "#d9a13c", INK, "handb", 58), "water": sign("Drinking water", "#e8e2d2", "#2f5a6b", "sans", 32),
        "danger": danger, "title": sign("THE WORLD", "#e9dcc0", PLUM, "serifb", 46, "#e9dcc0"),
        **{f"art-{i + 1}": art(i) for i in range(8)}, **{f"no-{i}": sign(str(i), "#e4d9bf", INK, "slab", 46) for i in range(1, 13)},
        **{f"sticker-{i}": sticker(i) for i in range(8)}, **{f"photo-{i}": photo(i) for i in range(3)},
    }
    sheet = np.full((SIDE, SIDE, 3), 128, np.uint8)
    for name, (x, y, w, h) in CELLS.items():
        sheet[y - 4 : y + h + 4, x - 4 : x + w + 4] = np.pad(DRAW[name](w, h), ((4, 4), (4, 4), (0, 0)), "edge")
    out = Path(__file__).with_name("sheet.jpg")
    Image.fromarray(sheet).save(out, quality=93, subsampling=0)
    print(out, out.stat().st_size // 1024, "kB")
