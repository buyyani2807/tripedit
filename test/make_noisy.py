"""Night-photo stand-in for e2e-retouch.cjs: camera-like grain and colour specks on a clean photo.
usage: python3 make_noisy.py clean.jpg OUT_DIR   (writes clean.jpg and noisy.jpg, 1600 px or less)"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
im = Image.open(sys.argv[1]).convert('RGB'); im.thumbnail((1600, 1600)); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7); a = np.asarray(im).astype(np.float32) * 0.8; h, w = a.shape[:2]
def grain(s, r):
    g = Image.fromarray((128 + rng.normal(0, 1, (h, w)) * 40).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
    g = np.asarray(g).astype(np.float32); g -= g.mean(); return g / g.std() * s
dark = 1.25 - 0.5 * a.mean(2) / 255
y = grain(11, 0.5) * dark
n = a + y[..., None] + np.stack([grain(9, 1.1), grain(4, 1.1), grain(11, 1.1)], 2) * dark[..., None]
Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(f'{out}/clean.jpg', quality=95)
Image.fromarray(n.clip(0, 255).astype(np.uint8)).save(f'{out}/noisy.jpg', quality=92)
