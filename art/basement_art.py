# Everything printed, chalked and lit in the basement, on one sheet: python art/basement_art.py [out=public]
# Writes textures/basement-art.webp, once more as -small for phones, and prints where on it each picture is (ART in basement.ts).
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from page import CREAM, INK, PAPER, UP, Page, noise, pack

HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else HERE.parent / "public")
RUST, OCHRE, TEAL, GREEN, PLUM, NIGHT = "#a8503a", "#d49a35", "#2f6a6c", "#3f5a48", "#4a2b3e", "#161320"
rng = random.Random(9)


def glow(p, r, strength=0.8):
    """Bright things shine a little into what is round them, like on an old tube."""
    soft = np.asarray(p.im.filter(ImageFilter.GaussianBlur(r * UP)), float)
    p.im = Image.fromarray((np.asarray(p.im, float) + soft * strength).clip(0, 255).astype(np.uint8))
    p.d = ImageDraw.Draw(p.im)


def tube(p):
    """Lines and dark corners of a screen."""
    glow(p, 3, 0.45)
    p.array(lambda x, y, a: a * (0.86 + 0.14 * np.cos(y * p.h / 2 * math.tau))[..., None] * (1 - 0.55 * (np.abs(x * 2 - 1) ** 4 + np.abs(y * 2 - 1) ** 4) / 2)[..., None])


def chalked(p, seed):
    p.array(lambda x, y, a: a * (0.86 + 0.3 * noise(a.shape[1], a.shape[0], 160, seed, 5))[..., None] + 9 * (noise(a.shape[1], a.shape[0], 400, seed + 1, 3)[..., None] > 0.55))


# ---------- the field of the air hockey table: 1.1 by 2.1 m ----------
p = Page("field", 380, 726, "#eef1ee")
for i in range(1, 38):
    for k in range(1, 73):
        p.circle(i * 10, k * 10 - 2, 0.7, "#c3c9c8")
BLUE, RED = "#2c5f8a", "#c04434"
p.line([(0, 363), (380, 363)], RED, 7)
for i in range(19):
    p.rect(5 + i * 20, 361.6, 10, 2.8, "#f2e7e2")
for y in (246, 480):
    p.line([(0, y), (380, y)], BLUE, 5)
for y, a in ((0, (0, 180)), (726, (180, 360))):
    p.d.pieslice(p.s(190 - 92, y - 92, 190 + 92, y + 92), *a, "#d5e3ea", BLUE, 4 * UP)
for x in (92, 288):
    for y in (150, 576):
        p.circle(x, y, 40, None, RED, 2.6)
        p.circle(x, y, 6, RED)
p.circle(190, 363, 62, "#eef1ee", BLUE, 4)
# A drop of ink with a grin in the middle
p.poly([(190, 306), (176, 340), (204, 340)], NIGHT)
p.circle(190, 366, 33, NIGHT)
for s in (-1, 1):
    p.d.ellipse(p.s(190 + s * 12 - 7, 350, 190 + s * 12 + 7, 368), "#f3e9c9")
    p.circle(190 + s * 10, 361, 3, NIGHT)
p.d.chord(p.s(172, 362, 208, 392), 0, 180, "#f3e9c9")
for i in range(5):
    p.line([(177 + i * 6.5, 377), (177 + i * 6.5, 391)], NIGHT, 1.1)
for i in range(90):  # scratches
    x, y, a, r = rng.random() * 380, rng.random() * 726, rng.random() * 7, 8 + rng.random() * 40
    p.line([(x, y), (x + math.cos(a) * r, y + math.sin(a) * r)], "#dde2e0", 0.4)
p.array(lambda x, y, a: a * (0.95 + 0.06 * noise(a.shape[1], a.shape[0], 200, 3, 4))[..., None])

# ---------- the three machines: snake, 2048 and mines ----------
marquees = [("snake", "SNAKE", "#1d3b2a", "#f2c14b", "#7fbf4d"), ("twos", "2048", "#5a2230", "#f6e2b5", "#e98b3a"), ("mines", "MINES", "#1e2f4d", "#f3ead2", "#d2503c")]
for key, word, back, front, extra in marquees:
    p = Page(f"{key}-sign", 200, 72, back)
    for i in range(14):
        a = i / 14 * math.tau
        p.poly([(100, 40), (100 + math.cos(a) * 190, 40 + math.sin(a) * 190), (100 + math.cos(a + 0.22) * 190, 40 + math.sin(a + 0.22) * 190)], extra if i % 2 else back)
    p.array(lambda x, y, a: a * (0.45 + 0.35 * np.hypot((x - 0.5) * 1.6, y - 0.5))[..., None])
    p.text(103, 40, word, "round", 50, NIGHT)
    p.text(100, 37, word, "round", 50, front)
    p.array(lambda x, y, a: a * (1.12 - 0.4 * np.abs(x * 2 - 1) ** 3)[..., None])
for frame in (0, 1):
    p = Page(f"snake-{frame}", 200, 148, "#0d1f16")
    for i in range(20):
        for k in range(14):
            p.rect(3 + i * 9.8, 14 + k * 9.4, 8.6, 8.2, "#12291d")
    cells = [(3, 9), (4, 9), (5, 9), (6, 9), (7, 9), (7, 8), (7, 7), (7, 6), (8, 6), (9, 6), (10, 6), (11, 6), (12, 6), (12, 5), (12, 4), (13, 4), (14, 4)]
    for n, (i, k) in enumerate(cells[frame:16 + frame]):
        p.rect(3 + i * 9.8, 14 + k * 9.4, 9.6, 9.2, "#e9f59a" if n == 15 else "#8fd14f", round_=2)
    p.circle(3 + 16.5 * 9.8, 14 + 4.5 * 9.4, 4.6, "#ef5b45")
    p.text(6, 7, "SCORE 0340", "code", 9, "#e9f59a", "lm")
    p.text(194, 7, "BEST BLOT", "code", 9, "#f2c14b", "rm")
    tube(p)
    p = Page(f"twos-{frame}", 200, 148, "#231a1c")
    tiles = [[2, 8, 64, 512], [4, 32, 256, 1024], [2, 16, 64, 128], [0, 2, 8, 4]] if frame else [[2, 8, 64, 512], [4, 32, 256, 1024], [0, 16, 64, 128], [2, 0, 8, 4]]
    tone = {0: "#3a2d2f", 2: "#b9ad99", 4: "#b8a57c", 8: "#c98a45", 16: "#c8702f", 32: "#c45434", 64: "#b83a20", 128: "#c79a2e", 256: "#b98a1e", 512: "#a87a12", 1024: "#c98a10"}
    for r, row in enumerate(tiles):
        for c, n in enumerate(row):
            p.rect(36 + c * 32.5, 9 + r * 33, 30, 30.5, tone[n], round_=3)
            if n:
                p.text(51 + c * 32.5, 24.5 + r * 33, str(n), "sans", 17 if n < 100 else 14 if n < 1000 else 11.5, "#2c211d" if n < 8 else "#fff0d2")
    tube(p)
    p = Page(f"mines-{frame}", 200, 148, "#101a2c")
    for i in range(12):
        for k in range(8):
            x, y = 7 + i * 15.6, 14 + k * 16.2
            open_ = (i * 7 + k * 5) % 11 < 6 and i > 2
            p.rect(x, y, 14.4, 15, "#24344f" if open_ else "#5b7ba6", round_=1.5)
            n = (i * 3 + k * 7) % 5
            if open_ and n:
                p.text(x + 7.2, y + 7.8, str(n), "code", 13, ["", "#7cc0f2", "#8fd18a", "#f28a6c", "#e6c25c"][n])
            elif not open_ and (i + k * 3) % 7 == 0:
                p.line([(x + 6, y + 12), (x + 6, y + 3)], CREAM, 1.2)
                p.poly([(x + 6, y + 2.5), (x + 12, y + 5), (x + 6, y + 8)], "#ef5b45")
    p.text(6, 7, "MINES 17", "code", 9, "#f3ead2", "lm")
    p.text(194, 7, f"0:4{frame + 1}", "code", 9, "#f3ead2", "rm")
    tube(p)
# Their sides: a snake that climbs, and numbers that fall
p = Page("side-a", 150, 324)
p.blend([(0, "#122a1f"), (0.6, "#1f4a33"), (1, "#d49a35")])
body = [(75 + 46 * math.sin(k / 9), 330 - k * 6.2) for k in range(44)]
for w, c in ((34, NIGHT), (28, "#7fbf4d")):
    for x, y in body:
        p.circle(x, y, w / 2, c)
for n, (x, y) in enumerate(body[::4]):
    p.circle(x, y, 7, "#cfe08a" if n % 2 else "#4f8f3a")
x, y = body[-1]
p.d.ellipse(p.s(x - 27, y - 27, x + 27, y + 17), "#7fbf4d", NIGHT, 3 * UP)
for s in (-1, 1):
    p.circle(x + s * 11, y - 11, 7, PAPER, NIGHT, 1.6)
    p.circle(x + s * 11, y - 13, 3, NIGHT)
p.wear(5, 0.12, 0.2)
p = Page("side-b", 150, 324)
p.blend([(0, "#1a2742"), (0.7, "#2f4d78"), (1, "#c9573f")])
for i in range(8):
    p.circle(75, 210, 190 - i * 24, ("#24365a", "#2c436c")[i % 2])
p.circle(75, 210, 48, NIGHT)
for i in range(8):
    a = i / 8 * math.tau
    p.line([(75 + math.cos(a) * 40, 210 + math.sin(a) * 40), (75 + math.cos(a) * 62, 210 + math.sin(a) * 62)], NIGHT, 9)
p.circle(58, 193, 11, "#e9e2cf")
p.line([(75, 160), (84, 128), (70, 108), (82, 88)], CREAM, 3)
for i in range(9):
    a = i / 9 * math.tau
    p.poly([(82 + math.cos(a) * 24, 84 + math.sin(a) * 24), (82 + math.cos(a + 0.3) * 8, 84 + math.sin(a + 0.3) * 8), (82 + math.cos(a - 0.3) * 8, 84 + math.sin(a - 0.3) * 8)], "#f2c14b")
p.wear(6, 0.12, 0.2)

# ---------- television: a cart on rails, and what is behind it ----------
for frame in (0, 1):
    p = Page(f"tv-{frame}", 180, 144)
    p.blend([(0, "#2a1c3c"), (0.5, "#6a3350"), (0.62, "#1b1424"), (1, "#0f0c16")])
    p.circle(134, 44, 15, "#f0cf8a")
    for i in range(9):
        h = 14 + (i * 13) % 22
        p.rect(i * 22 - 6 - frame * 5, 86 - h, 17, h, "#241834")
    p.rect(0, 100, 180, 3, "#a8a2b8")
    for i in range(12):
        p.rect(i * 17 - frame * 8, 103, 7, 5, "#6b5140")
    p.rect(94, 80 - frame, 40, 15, "#d2503c", round_=2)
    p.rect(98, 74 - frame, 9, 8, "#efc39a")
    p.rect(98, 71 - frame, 9, 4, "#3b2a24")
    for x in (102, 126):
        p.circle(x, 97, 5, "#d9d2c0")
        p.circle(x, 97, 2, NIGHT)
    p.poly([(14, 100), (18, 66 - frame * 3), (28, 54), (40, 60 + frame * 3), (52, 74), (60, 100)], NIGHT)
    for x in (28, 39):
        p.circle(x, 72, 3.6, "#f6e7a0")
    p.text(8, 12, f"1UP 0{4210 + frame * 10}", "code", 11, CREAM, "lm")
    p.text(172, 12, "x3", "code", 11, "#f0cf8a", "rm")
    p.text(90, 128, "7 x 8 = ?", "code", 15, "#f6e7a0")
    tube(p)

# ---------- the light behind the glass of the jukebox: 0.72 by 1.36 m ----------
p = Page("jukebox", 220, 416, "#2a1210")
def arch(inset, color):
    r = 110 - inset
    p.d.pieslice(p.s(inset, inset, 220 - inset, inset + 2 * r * 1.288), 180, 360, color)
    p.rect(inset, 5 + inset + r * 1.288, 220 - inset * 2, 416 - inset * 2 - r * 1.288 + 20, color)
for inset, color in ((0, "#c0392b"), (7, "#ef7d33"), (15, "#f9c64f"), (23, "#fbe6a4"), (29, "#f0a23c"), (35, "#7a2b20"), (39, "#f4d79a")):
    arch(inset, color)
p.rect(44, 176, 132, 12, "#7a2b20")
for i in range(3):  # records in their rack
    p.circle(76 + i * 34, 128, 27, "#1b1516")
    p.circle(76 + i * 34, 128, 10, ["#c9573f", "#2f6f73", "#d49a35"][i])
    p.circle(76 + i * 34, 128, 2, CREAM)
p.text(110, 84, "Hi-Fi", "brush", 34, "#8e2f25")
for r in range(5):  # the titles
    for c in range(2):
        p.rect(47 + c * 65, 193 + r * 10, 61, 8, "#fff3d4", round_=1)
        p.line([(51 + c * 65, 197 + r * 10), (51 + c * 65 + 30 + (r * 7 + c * 11) % 22, 197 + r * 10)], "#8e2f25", 1.3)
p.rect(40, 250, 140, 166, "#5a1f18")
for i in range(12):
    p.line([(40, 262 + i * 14), (110, 248 + i * 14), (180, 262 + i * 14)], ("#ef9a3c", "#c0472e")[i % 2], 5)
p.array(lambda x, y, a: a * (0.72 + 0.4 * np.exp(-((x - 0.5) * 2.2) ** 2))[..., None])
glow(p, 5, 0.18)

# ---------- the drinks cooler: 0.6 by 1.25 m, and the sign on top ----------
p = Page("cooler", 190, 396)
p.blend([(0, "#fbf3dc"), (0.2, "#efe2c2"), (1, "#b9ab8d")])
drinks = [("#c0392b", "#f4ecd9"), ("#e08a2e", "#4a2b3e"), ("#3f7a4d", "#f2d36b"), ("#2f6f9a", "#f4ecd9"), ("#7a3b5e", "#f2c14b"), ("#d9b23c", "#a8332b")]
for s in range(5):
    foot = 76 + s * 78
    kind = [drinks[(s * 2 + i // 2) % 6] for i in range(7)]
    for i in range(7):
        if (s, i) in ((1, 5), (1, 6), (3, 2), (4, 6), (2, 6)):
            continue
        x, (color, band) = 15 + i * 26.7, kind[i]
        if s % 2:  # bottles
            p.poly([(x - 9, foot), (x - 9, foot - 34), (x - 4, foot - 46), (x - 4, foot - 60), (x + 4, foot - 60), (x + 4, foot - 46), (x + 9, foot - 34), (x + 9, foot)], color)
            p.rect(x - 9, foot - 30, 18, 15, band)
            p.rect(x - 5, foot - 63, 10, 5, "#e9e2cf")
        else:
            p.rect(x - 10.5, foot - 42, 21, 42, color, round_=3)
            p.rect(x - 10.5, foot - 31, 21, 16, band)
            p.rect(x - 9, foot - 43, 18, 3, "#dfe0dc")
        p.rect(x - 7, foot - 40, 2.6, 36, "#ffffff")
        p.d.rectangle(p.s(x + 6, foot - 38, x + 9.4, foot - 1), "#3a2a24")
    p.rect(0, foot, 190, 5, "#8f8a7e")
    p.rect(0, foot + 5, 190, 9, "#8a7d64")
    for i in range(7):
        p.rect(6 + i * 26.7, foot - 0.5, 18, 6, "#f7f0dc")
p.im = p.im.filter(ImageFilter.GaussianBlur(0.6 * UP))
p.d = ImageDraw.Draw(p.im)
p.array(lambda x, y, a: a * (0.78 + 0.3 * np.exp(-((x - 0.5) * 2) ** 2))[..., None] + 26 * ((x * 0.6 + y * 1.3) % 1.0 > 0.86)[..., None])
p = Page("cooler-sign", 200, 70, "#f1e3bd")
p.fit(100, 28, "COLD ONES", "brush", 176, "#a8332b")
p.text(100, 58, "ONE CORRECT ANSWER EACH", "sans", 12, INK)
p.array(lambda x, y, a: a * (0.85 + 0.2 * np.exp(-((x - 0.5) * 2) ** 2))[..., None])

# ---------- on the walls ----------
p = Page("banner", 384, 140, "#e6dcc5")  # an old bed sheet and a tin of paint
for i, (dx, dy, c) in enumerate(((3, 3, "#c9a23a"), (0, 0, "#7a2f2c"))):
    p.fit(192 + dx, 60 + dy, "THE CELLAR", "print", 330, c)
for x, long in ((76, 34), (158, 22), (262, 36), (316, 18)):
    p.line([(x, 78), (x + 0.6, 80 + long)], "#7a2f2c", 2)
    p.circle(x + 0.6, 80 + long, 1.9, "#7a2f2c")
p.text(192, 116, "est. last tuesday · members: everyone", "print", 14, "#35505a")
p.array(lambda x, y, a: a * (0.9 + 0.2 * noise(a.shape[1], a.shape[0], 260, 12, 5) - 0.07 * (np.abs(x - 0.5) < 0.003) - 0.07 * (np.abs(y - 0.5) < 0.006))[..., None])

p = Page("score", 300, 200, "#25302c")
chalked(p, 21)
WHITE = "#e6e6da"
p.text(150, 22, "AIR HOCKEY LEAGUE", "print", 21, "#f0d27a")
p.line([(24, 37), (276, 39)], WHITE, 1.4)
for i, (who, won) in enumerate((("Michael", 14), ("Blot", 13), ("The cat", 11), ("You", 0))):
    y = 58 + i * 28
    p.text(28, y, f"{i + 1}. {who}", "print", 19, WHITE if who != "You" else "#9fd0c4", "lm")
    for n in range(won):
        x = 138 + n * 7 + n // 5 * 8
        p.line([(x - 21, y + 8), (x + 3, y - 8)] if n % 5 == 4 else [(x, y - 9), (x + 1, y + 9)], WHITE, 1.7)
p.text(138, 142, "come on then", "hand", 19, "#9fd0c4", "lm")
p.line([(24, 162), (276, 160)], WHITE, 1)
p.text(150, 179, "last place buys the crisps", "hand", 17, "#eaa58e")

p = Page("line", 380, 196, "#efe8d3")  # the map of the line, with what somebody added
p.rect(0, 0, 380, 32, "#22375c")
p.text(14, 17, "UNDERGROUND", "sans", 20, "#f3ead2", "lm")
p.text(366, 17, "Cellar Line", "sans", 14, "#f2c14b", "rm")
way = [(38, 120), (92, 120), (122, 90), (200, 90), (232, 122), (300, 122), (340, 82)]
p.line(way, "#c04434", 8)
for (x, y), name, up in (((38, 120), "Basement", 1), ((122, 90), "Boiler Lane", -1), ((200, 90), "", 1), ((262, 122), "Low Bridge", 1), ((340, 82), "Old Street", -1)):
    p.circle(x, y, 8, "#f7f2e2", INK, 2.6)
    p.text(x, y + up * 21, name, "sans", 13, INK)
p.line([(170, 72), (232, 108)], INK, 1.6)
p.line([(232, 72), (170, 108)], INK, 1.6)
p.text(172, 113, "Inkworks", "sans", 13, INK)
p.text(172, 129, "closed since 1974", "italic", 10.5, "#8a3b30")
p.text(224, 58, "he lives HERE", "print", 14, "#2b6f8c", turn=5)
p.text(12, 164, "you are here", "print", 13, "#2b6f8c", "lm")
p.line([(38, 153), (38, 146)], "#2b6f8c", 1.6)
p.text(368, 184, "next train: when you know the answer", "italic", 11.5, INK, "rm")
p.wear(24, 0.12, 0.16)

p = Page("rules", 160, 212, "#b58f62")
p.array(lambda x, y, a: a * (0.92 + 0.1 * noise(a.shape[1], a.shape[0], 300, 31, 3) + 0.03 * np.sin(y * 150))[..., None])
p.text(80, 24, "HOUSE RULES", "print", 18, "#5e1f1a")
for i, line in enumerate(("1. shoes OFF the sofa", "2. loser gets the snacks", "3. homework counts", "    as a password", "4. nobody rides alone", "5. if you hear", "    dripping: RUN")):
    p.text(12, 52 + i * 22, line, "print", 11.6, "#5e1f1a" if i > 4 else INK, "lm")

p = Page("wanted", 160, 220, "#e9dcbb")
p.fit(80, 24, "HAVE YOU SEEN", "slab", 138)
p.fit(80, 48, "THIS INK?", "slab", 118, "#8a2f26")
p.rect(22, 64, 116, 104, "#cdbf9c")
for x, y, r in ((80, 118, 34), (60, 140, 22), (100, 142, 24), (80, 146, 26), (52, 160, 10), (112, 160, 12), (80, 92, 18)):
    p.circle(x, y, r, NIGHT)
for x, w in ((46, 5), (64, 4), (94, 6), (118, 4)):
    p.line([(x, 146), (x, 172)], NIGHT, w)
for s in (-1, 1):
    p.circle(80 + s * 12, 106, 7.5, "#f6e7a0")
    p.circle(80 + s * 10, 107, 3, NIGHT)
p.d.chord(p.s(58, 108, 102, 142), 0, 180, "#f3e9c9")
for i in range(6):
    p.line([(63 + i * 7, 125), (63 + i * 7, 141)], NIGHT, 1.4)
p.text(80, 183, "answers to: BLOT", "slab2", 12)
p.text(80, 198, "hates: right answers", "slab2", 11)
p.text(80, 212, "do not feed. do not stop.", "italic", 9.5, "#8a2f26")
p.wear(33, 0.16, 0.24)

p = Page("disco", 160, 226)
p.blend([(0, "#2f1d3d"), (0.55, "#7a2f52"), (1, "#e08a3c")])
for i in range(16):
    a = math.radians(i * 22.5 + 6)
    p.poly([(80, 92), (80 + math.cos(a) * 220, 92 + math.sin(a) * 220), (80 + math.cos(a + 0.13) * 220, 92 + math.sin(a + 0.13) * 220)], "#96405a")
for k in range(-6, 7):
    for i in range(-8, 9):
        y, half = k / 6.6, math.sqrt(max(0, 1 - (k / 6.6) ** 2))
        a, b = math.sin(i / 8.5 * math.pi / 2) * half, math.sin((i + 1) / 8.5 * math.pi / 2) * half
        if i < 8 and b - a > 0.03:
            light = 0.35 + 0.65 * rng.random() * max(0.2, 1 - math.hypot((a + 0.3), y + 0.35) * 0.7)
            p.d.rectangle(p.s(80 + a * 44, 92 + y * 44 - 3, 80 + b * 44 - 0.8, 92 + y * 44 + 2.8), tuple(round(v * light) for v in (255, 226, 196)))
p.line([(80, 0), (80, 48)], "#e9d8c0", 1.2)
p.fit(80, 164, "SOCK DISCO", "round", 146, "#f8dc8a")
p.text(80, 188, "friday · the cellar · floor is slippery", "sans", 8.8, CREAM)
p.text(80, 208, "no shoes, no problem", "italic", 11, CREAM)
p.wear(36)

p = Page("chess", 160, 226, "#d7c9a4")
for r in range(8):
    for c in range(8):
        if (r + c) % 2:
            p.poly([(80 + (c - 4) * (8 + r * 3.4), 100 + r * r * 1.7), (80 + (c - 3) * (8 + r * 3.4), 100 + r * r * 1.7), (80 + (c - 3) * (8 + (r + 1) * 3.4), 100 + (r + 1) ** 2 * 1.7), (80 + (c - 4) * (8 + (r + 1) * 3.4), 100 + (r + 1) ** 2 * 1.7)], "#6d3b2c")
p.poly([(58, 170), (62, 132), (54, 108), (62, 78), (80, 62), (84, 52), (90, 64), (106, 84), (110, 104), (98, 108), (88, 100), (96, 128), (102, 170)], "#22242c")
p.circle(88, 80, 3, "#d7c9a4")
p.rect(50, 168, 60, 14, "#22242c", round_=4)
p.fit(80, 24, "KNIGHT CLUB", "slab", 142, "#6d2a22")
p.text(80, 214, "chess · mondays · bring your own horse", "sans", 8.6, "#22242c")
p.wear(37, 0.14, 0.2)

p = Page("wheel", 230, 230, "#6b4027")  # what the loser has to do
for i, (word, color) in enumerate((("sing it", "#a8332b"), ("free pass", "#efe5cd"), ("buy crisps", "#2f6a6c"), ("7 x 8 = ?", "#d49a35"), ("swap socks", "#4a2b3e"), ("truth", "#efe5cd"), ("tidy up", "#3f5a48"), ("spin again", "#d49a35"), ("hug a friend", "#2f5f86"), ("walk like Blot", "#22242c"))):
    p.d.pieslice(p.s(5, 5, 225, 225), i * 36 - 18, i * 36 + 18, color, "#3a2216", 2 * UP)
    a = i * 36
    p.text(115 + math.cos(math.radians(a)) * 70, 115 + math.sin(math.radians(a)) * 70, word, "print", 12, INK if color in ("#efe5cd", "#d49a35") else CREAM, turn=-a if a < 91 or a > 269 else 180 - a)
p.circle(115, 115, 15, "#c7a56a", "#3a2216", 2)
p.wear(38, 0.14, 0)

p = Page("spin", 190, 120, "#c0a273")
p.array(lambda x, y, a: a * (0.92 + 0.1 * noise(a.shape[1], a.shape[0], 300, 39, 3) + 0.03 * np.sin(y * 90))[..., None])
p.fit(95, 32, "SPINNING IS", "slab", 160, "#5e1f1a")
p.fit(95, 66, "CHEATING", "slab", 160, "#5e1f1a")
p.text(95, 98, "(yes, Blot, we mean you)", "hand", 16, INK)

p = Page("underground", 420, 84, "#1f355c")
p.rect(5, 5, 410, 74, None, "#efe6cd", 2.4, 6)
p.fit(176, 44, "UNDERGROUND", "sans", 280, "#f3ead2")
p.line([(338, 42), (392, 42)], "#f2c14b", 8)
p.poly([(380, 22), (404, 42), (380, 62)], "#f2c14b")
p.array(lambda x, y, a: np.where((noise(a.shape[1], a.shape[0], 90, 44, 5) + 0.35 * np.exp(-np.minimum(np.minimum(x, 1 - x) * 5, np.minimum(y, 1 - y)) * 18) > 0.93)[..., None], np.array([88, 52, 36]), a))

# ---------- what lies about ----------
p = Page("boxes", 160, 144)  # six games from the side
for i, (word, color, ink) in enumerate((("LABYRINTH", "#8a332b", CREAM), ("TRAIN BARONS", "#2f5f73", "#f2c14b"), ("Who Knows?", "#d49a35", INK), ("STACKER", "#3f5a48", CREAM), ("WORD FIGHT", "#4a2b3e", "#f0b06a"), ("ORBIT", "#22304a", "#e9dfc8"))):
    p.rect(0, i * 24, 160, 24, color)
    p.text(80, i * 24 + 12.5, word, ("slab", "impact", "round", "sans", "slab", "impact")[i], 14, ink)
    p.line([(0, i * 24 + 0.6), (160, i * 24 + 0.6)], CREAM, 1)
p = Page("cover", 110, 110, "#d49a35")
for i in range(7):
    p.circle(55, 66, 62 - i * 9, ("#e2b04e", "#c9573f")[i % 2])
p.text(55, 68, "?", "slab", 58, CREAM)
p.fit(55, 15, "WHO KNOWS", "round", 98, INK)
p.wear(51, 0.12, 0.2)
p = Page("board", 130, 130, "#e4d5ae")
p.rect(4, 4, 122, 122, None, "#7d2f2b", 2)
spiral = [(65 + math.cos(k * 0.36) * (54 - k * 0.92), 65 + math.sin(k * 0.36) * (54 - k * 0.92)) for k in range(50)]
for k, (x, y) in enumerate(spiral):
    p.circle(x, y, 5.6 - k * 0.05, ("#c9573f", "#2f6f73", "#d49a35", "#efe5cd")[k % 4], "#5a3a2a", 0.7)
p.circle(65, 65, 9, "#7d2f2b")
p.wear(52, 0.1, 0.16)
for key, word, color, ink in (("crisps-a", "ZING", "#d9a02e", "#8e2f25"), ("crisps-b", "KRUNCH", "#b8452f", "#4a1512")):
    p = Page(key, 74, 104, color)
    for i in range(12):
        a = i / 12 * math.tau
        p.poly([(37, 56), (37 + math.cos(a) * 90, 56 + math.sin(a) * 90), (37 + math.cos(a + 0.26) * 90, 56 + math.sin(a + 0.26) * 90)], ink if i % 2 else color)
    p.array(lambda x, y, a: a * 0.35 + np.array([int(color[k:k + 2], 16) for k in (1, 3, 5)]) * 0.65)
    p.d.ellipse(p.s(7, 34, 67, 66), "#f6ecd2", ink, 2 * UP)
    p.fit(37, 50, word, "round", 46, ink)
    for x, y, t in ((26, 80, 0.3), (44, 84, -0.4), (36, 74, 0.1)):
        p.poly([(x + math.cos(k / 14 * math.tau + t) * 11, y + math.sin(k / 14 * math.tau + t) * 7) for k in range(14)], "#f0c65a")
    for y in (0, 98):  # the seams, and light on the foil
        for x in range(0, 74, 3):
            p.line([(x, y), (x, y + 6)], "#e9e2cf", 0.8)
    p.array(lambda x, y, a: a * (0.86 + 0.3 * noise(a.shape[1], a.shape[0], 70, 71, 3))[..., None] + 34 * (np.abs(x - 0.24 - 0.05 * np.sin(y * 9)) < 0.03)[..., None])
for key, mark, color in (("card-a", "A", "#a8332b"), ("card-k", "K", INK)):
    p = Page(key, 40, 56, "#f7f1e2")
    p.rect(0.8, 0.8, 38.4, 54.4, None, "#b8ab8e", 0.8, 3)
    p.text(8, 10, mark, "slab", 11, color)
    p.text(32, 46, mark, "slab", 11, color, turn=180)
    if mark == "A":
        p.poly([(20, 41), (10, 27), (20, 30), (30, 27)], color)
        p.circle(15, 25, 5.6, color)
        p.circle(25, 25, 5.6, color)
    else:
        p.poly([(20, 14), (32, 28), (20, 42), (8, 28)], color)
p = Page("card-back", 40, 56, "#8e3b33")
for i in range(-6, 10):
    p.line([(i * 6, 0), (i * 6 + 40, 56)], "#c9796a", 0.8)
    p.line([(i * 6 + 6, 0), (i * 6 - 34, 56)], "#c9796a", 0.8)
p.rect(1, 1, 38, 54, None, CREAM, 2.4, 3)
p = Page("comic", 100, 136, "#f2c14b")
for i in range(18):
    a = i / 18 * math.tau
    p.poly([(50, 76), (50 + math.cos(a) * 130, 76 + math.sin(a) * 130), (50 + math.cos(a + 0.17) * 130, 76 + math.sin(a + 0.17) * 130)], "#ec8f3a")
p.circle(50, 84, 27, NIGHT)
p.poly([(50, 40), (38, 64), (62, 64)], NIGHT)
for s in (-1, 1):
    p.circle(50 + s * 10, 78, 6.4, CREAM)
    p.circle(50 + s * 8, 79, 2.6, NIGHT)
p.d.chord(p.s(34, 80, 66, 104), 0, 180, CREAM)
p.fit(50, 17, "INK!", "impact", 62, "#a8332b")
p.text(50, 127, "issue 13 · it drips back", "sans", 7.4, INK)
p.wear(53, 0.1, 0.12)
p = Page("dial", 60, 60, "#2a1408")  # the fire behind the window of the boiler
p.array(lambda x, y, a: np.stack([255 * (k := (noise(a.shape[1], a.shape[0], 60, 61, 4) * 1.25 * (0.55 + 0.6 * y))), 130 * k ** 1.7, 34 * k ** 3], -1))

p = Page("pizza", 150, 150, "#c8a877")
p.array(lambda x, y, a: a * (0.9 + 0.18 * noise(a.shape[1], a.shape[0], 80, 2, 4))[..., None])
bake = noise(*p.im.size, 60, 71, 5)
y, x = np.mgrid[0:p.im.size[1], 0:p.im.size[0]] / UP
r = np.hypot(x - 75, y - 75) + (bake - 0.5) * 7
a = np.asarray(p.im, float).copy()
a[r < 70] = (np.array([196, 134, 66]) * (0.7 + 0.6 * bake)[..., None])[r < 70]
a[r < 60] = (np.array([176, 62, 34]) * (0.85 + 0.3 * bake)[..., None])[r < 60]
cheese = (r < 58) & (noise(*p.im.size, 26, 72, 3) > 0.4)
a[cheese] = (np.array([238, 194, 104]) * (0.82 + 0.34 * bake)[..., None])[cheese]
for i in range(11):
    t, far = i * 2.4, 16 + (i * 17) % 34
    cx, cy = 75 + math.cos(t) * far, 75 + math.sin(t) * far
    q = np.hypot(x - cx, y - cy)
    a[q < 8.2] = np.array([128, 36, 24])
    a[q < 7.2] = (np.array([172, 56, 38]) * (0.8 + 0.4 * bake)[..., None])[q < 7.2]
for k in range(4):  # cut in eight
    t = k * math.pi / 4 + 0.2
    cut = (np.abs((x - 75) * math.sin(t) - (y - 75) * math.cos(t)) < 0.9) & (r < 69)
    a[cut] *= 0.55
gone = (np.arctan2(y - 75, x - 75) % math.tau - 0.2) % math.tau < math.pi / 2  # two pieces are gone
box_ = np.asarray(p.im, float) * (1 - 0.16 * (r < 58))[..., None]
a[gone] = box_[gone]
p.im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
for i, name in enumerate(("friends", "noa", "swings", "school")):
    p = Page(f"photo-{i}", 76, 92, "#f3eee0")
    im = Image.open(HERE / f"lounge-photos/{name}.jpg").convert("RGB")
    p.im.paste(ImageOps.fit(im, (66 * UP, 66 * UP), Image.LANCZOS), (5 * UP, 5 * UP))
    p.d = ImageDraw.Draw(p.im)
    p.text(38, 82, ("the crew", "champion?", "sky high", "upstairs")[i], "hand", 11.5, INK)

# ---------- a quarter of a worn carpet, 3.4 by 2.4 m; mirrored it makes the whole ----------
p = Page("carpet", 306, 216, "#6d2b2a")
p.rect(0, 0, 306, 216, "#22304a")
p.rect(12, 12, 306, 216, "#c7a56a")
p.rect(16, 16, 306, 216, "#7b2f2b")
for i in range(12):  # the border: flowers between vines
    x = 32 + i * 26
    for at in ((x, 30), (30, x)):
        p.circle(*at, 8, "#22304a")
        p.circle(*at, 5.2, "#d8b678")
        p.circle(*at, 2.4, "#7b2f2b")
        for s in (-1, 1):
            q = (at[0] + 13, at[1] + s * 5) if at[1] == 30 else (at[0] + s * 5, at[1] + 13)
            p.circle(*q, 2.4, "#6f8a72")
p.rect(44, 44, 306, 216, "#c7a56a")
p.rect(47, 47, 306, 216, "#22304a")
p.rect(56, 56, 306, 216, "#c7a56a")
p.rect(59, 59, 306, 216, "#8a3830")
for i in range(6):
    for k in range(5):
        x, y = 80 + i * 42 + (k % 2) * 21, 78 + k * 32
        p.poly([(x, y - 9), (x + 7, y), (x, y + 9), (x - 7, y)], ("#22304a", "#c7a56a", "#5f7a66")[(i + k) % 3])
        p.circle(x, y, 2.4, "#e4d2a6")
        p.line([(x - 15, y + 4), (x - 9, y), (x - 15, y - 4)], "#c7a56a", 1.1)
        p.line([(x + 15, y + 4), (x + 9, y), (x + 15, y - 4)], "#c7a56a", 1.1)
for r, c in ((112, "#c7a56a"), (107, "#22304a"), (84, "#c7a56a"), (80, "#8a3830"), (52, "#d8b678"), (47, "#22304a"), (24, "#c7a56a"), (15, "#7b2f2b")):
    p.poly([(306 - r * 1.25 * math.cos(t) * (1 + 0.07 * math.cos(t * 16)), 216 - r * math.sin(t) * (1 + 0.07 * math.cos(t * 16))) for t in np.linspace(0, math.pi / 2, 60)] + [(306, 216)], c)
for t in np.linspace(0.08, math.pi / 2 - 0.08, 7):
    p.circle(306 - 118 * math.cos(t), 216 - 95 * math.sin(t), 5, "#d8b678")
    p.circle(306 - 118 * math.cos(t), 216 - 95 * math.sin(t), 2.4, "#7b2f2b")
p.im = p.im.resize((306, 216), Image.LANCZOS).resize(p.im.size, Image.NEAREST)  # knots
p.array(lambda x, y, a: a * (0.72 + 0.5 * noise(a.shape[1], a.shape[0], 150, 62, 5) + 0.06 * np.sin(y * 216 * math.pi))[..., None] * 0.94 + 12 * (noise(a.shape[1], a.shape[0], 220, 63, 4)[..., None] > 0.6))

pack("basement-art", 1536, 1280, OUT)
