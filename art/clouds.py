# The clouds: python art/clouds.py [out=public/textures]. Takes the blue out of a CC0 photograph of the sky that is already on this
# computer (public/textures/CREDITS.md), so that the app can colour the sky and its clouds for every hour.
# clouds.webp goes all round and from the horizon up to 60 degrees: the upper half is how thick a cloud is, the lower how bright.
import os
import sys

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d

SKY = os.path.expanduser("~/Downloads/snowline/raw/hdri/kloofendal_48d_partly_cloudy_puresky.hdr")
OUT = sys.argv[1] if len(sys.argv) > 1 else "public/textures"
W, UP = 4096, 60

sky = cv2.imread(SKY, cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
sky = cv2.resize(sky, (W, W // 2), interpolation=cv2.INTER_AREA)
part = sky[W // 4 - round(W * UP / 360):W // 4]
red, light = part[..., 0] / np.maximum(part[..., 2], 1e-6), part.mean(2)
# How grey the clear sky itself is: more so towards the horizon and round the sun
clear = np.stack([np.percentile(red[:, x:x + W // 16], 12, axis=1) for x in range(0, W, W // 16)], 1)
clear = gaussian_filter(np.repeat(clear, W // 16, 1), (12, W // 20), mode=("nearest", "wrap"))
thick = np.clip((red - clear * 1.06) / np.maximum(0.93 - clear, 0.12), 0, 1)
y, x = np.unravel_index(gaussian_filter(np.minimum(light, 50), 8).argmax(), light.shape)
dx = (np.arange(W) - x + W / 2) % W - W / 2
far = np.hypot(dx[None] * np.cos(np.radians(48)), np.arange(len(part))[:, None] - y) * 360 / W
thick *= np.clip((far - 9) / 12, 0, 1)  # no sun in here: the app has its own
thick *= np.clip(np.arange(len(part)) / 40, 0, 1)[:, None]  # nothing cut off at the top
rows = np.arange(len(part))[::-1] / len(part)
thick *= np.clip(rows / 0.035, 0, 1)[:, None] ** 0.7
body = np.where(thick > 0.3, light, np.nan)
# Clouds opposite the sun are darker in the picture: compare each with its own part of the sky
range_of = lambda q: gaussian_filter1d(np.nanpercentile(np.stack([np.roll(body, k, 1)[:, ::8] for k in range(-480, 481, 120)]).reshape(-1, W // 8), q, axis=0).repeat(8), 160, mode="wrap")
low, high = range_of(8), range_of(93)
bright = np.clip((light - low) / (high - low), 0, 1) ** 0.8
thick = np.clip((thick - 0.07) / 0.9, 0, 1)  # and no grain
# Brightness goes on past the edges, so that they don't get a rim
near = gaussian_filter(thick, 14, mode=("nearest", "wrap")) + 1e-4
bright = np.nan_to_num(bright) * thick + gaussian_filter(np.nan_to_num(bright) * thick, 14, mode=("nearest", "wrap")) / near * (1 - thick)
# One above the other in grey: next to each other in the colours of one picture, webp would smear them
sheet = np.concatenate([cv2.resize(part.astype(np.float32), (3072, 512), interpolation=cv2.INTER_AREA) for part in (thick, bright)])
path = f"{OUT}/clouds.webp"
cv2.imwrite(path, (np.dstack([sheet] * 3).clip(0, 1) * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
print(path, sheet.shape, os.path.getsize(path) // 1024, "kB")
