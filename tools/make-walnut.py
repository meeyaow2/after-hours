"""Generates the After Hours walnut texture set (colour, roughness, normal).

Original work: a simulated slice through warped growth rings, plus pores and
fibres. No photographs or third-party images are used.
Run: python3 tools/make-walnut.py   (needs numpy and Pillow)
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

W, H = 2048, 512
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'textures'
rng = np.random.default_rng(1974)


def noise(cx, cy):
    """Tileable-in-x smooth value noise with cx by cy cells."""
    g = rng.random((cy + 3, cx))
    x = np.arange(W) * cx / W
    y = np.arange(H) * cy / H
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), (fy * fy * (3 - 2 * fy))[:, None]
    a = g[yi][:, xi % cx] * (1 - fx) + g[yi][:, (xi + 1) % cx] * fx
    b = g[yi + 1][:, xi % cx] * (1 - fx) + g[yi + 1][:, (xi + 1) % cx] * fx
    return (a * (1 - fy) + b * fy) * 2 - 1


Y = np.linspace(0, 1, H)[:, None] * np.ones((1, W))
# Distance from a pith that wanders along the board gives cathedral figure.
warp = noise(3, 2) * .16 + noise(7, 4) * .045 + noise(18, 9) * .012 + noise(40, 60) * .003
depth = .20 + .13 * noise(2, 1)
r = np.sqrt((Y - .42 + warp) ** 2 + depth ** 2)
rings = r * 30 + noise(5, 20) * .10
frac = rings % 1
late = np.clip((frac - .30) / .62, 0, 1) ** 2.1 * np.clip((1 - frac) / .07, 0, 1)
width = np.array(rng.random(80))[(rings.astype(int)) % 80]
band = noise(2, 5) * .5 + noise(4, 11) * .5
fibre = noise(26, 256) * .5 + noise(60, 512) * .5
fine = noise(140, 512)

# Pores: short, dark, grain-aligned vessels, denser in early wood.
pores = np.zeros((H, W))
for _ in range(15000):
    x, y = rng.integers(W), rng.integers(H)
    if rng.random() < .28 + .72 * (1 - late[y, x]):
        n = int(rng.integers(8, 46))
        pores[y, np.arange(x, x + n) % W] = np.maximum(
            pores[y, np.arange(x, x + n) % W], np.sin(np.linspace(.2, 3, n)) * rng.uniform(.35, 1))

tone = .60 - late * (.24 + .20 * width) + band * .15 + fibre * .085 + fine * .03
tone = np.clip(tone, 0, 1)
stops = np.array([0, .22, .45, .68, 1.])
cols = np.array([[43, 27, 19], [72, 46, 31], [107, 72, 48], [139, 98, 67], [172, 129, 92]], float)
rgb = np.stack([np.interp(tone, stops, cols[:, i]) for i in range(3)], -1)
rgb[..., 0] += noise(3, 6) * 5          # slow colour drift, plum to olive
rgb[..., 2] += noise(4, 5) * 4
rgb *= (1 - pores * .46)[..., None]
Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).save(OUT / 'walnut-color.jpg', quality=86)

rough = .47 + late * .08 + pores * .30 + fibre * .06 + noise(5, 4) * .05
Image.fromarray((np.clip(rough, 0, 1) * 255).astype('uint8')).resize((1024, 256), Image.LANCZOS).save(OUT / 'walnut-rough.jpg', quality=84)

h = np.array(Image.fromarray(((-pores * .8 - late * .12 + fibre * .10) * 90 + 128).clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6)), float) / 255
dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * 1.3
dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.3
n = np.stack([dx, dy, np.ones_like(h)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(((n * .5 + .5) * 255).astype('uint8')).resize((1024, 256), Image.LANCZOS).save(OUT / 'walnut-normal.jpg', quality=88)
