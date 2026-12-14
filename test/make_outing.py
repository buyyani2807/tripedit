# Test album for test/e2e-outing.cjs: a Friday dinner in Bengaluru, 8:10pm to 11:30pm on 11 Dec 2026, in dim warm
# restaurant light. Group shots, couples, food close-ups (more than the album should keep), a few blurry frames,
# and two clips of the table laughing. Usage: python3 test/make_outing.py /tmp/outing
import os, sys, math, random, subprocess, datetime as dt
from fractions import Fraction as F
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1]; D = os.path.join(OUT, 'dinner'); os.makedirs(D, exist_ok=True)

def save(im, path, t, lat, lon):
    ex = Image.Exif(); s = t.strftime("%Y:%m:%d %H:%M:%S"); ex[0x0132] = s; ex.get_ifd(0x8769)[0x9003] = s
    def dms(v): v = abs(v); dd = int(v); m = int((v - dd) * 60); se = ((v - dd) * 60 - m) * 60; return (F(dd), F(m), F(int(se * 100), 100))
    g = ex.get_ifd(0x8825); g[1] = 'N'; g[2] = dms(lat); g[3] = 'E'; g[4] = dms(lon)
    im.save(path, "JPEG", quality=86, exif=ex.tobytes()); os.utime(path, (t.timestamp(), t.timestamp()))

def room(w, h, rng):
    # a dim restaurant: dark warm walls, a few bright lamps, a wooden table at the bottom
    a = np.zeros((h, w, 3), np.uint8); a[:] = (38 + rng.randint(-6, 6), 26, 18)
    im = Image.fromarray(a); d = ImageDraw.Draw(im)
    for _ in range(rng.randint(2, 4)):
        x, y, r = rng.randint(0, w), rng.randint(0, h // 3), rng.randint(8, 18); d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 225, 160))
    d.rectangle([0, int(h * .72), w, h], fill=(70, 44, 26))
    return im

def people(d, w, h, rng, n, size):
    for i in range(n):
        cx = int(w * (0.5 + (i - (n - 1) / 2) * 0.17)) + rng.randint(-10, 10); cy = int(h * 0.42); fs = int(min(w, h) * size)
        skin = rng.choice([(150, 100, 72), (130, 84, 58), (100, 62, 42)])
        d.rectangle([cx - fs * .7, cy + fs * .8, cx + fs * .7, cy + fs * 2.6], fill=rng.choice([(110, 30, 40), (30, 50, 100), (120, 110, 30), (140, 140, 140)]))
        d.ellipse([cx - fs * .55, cy - fs * .7, cx + fs * .55, cy + fs * .75], fill=skin)
        d.ellipse([cx - fs * .6, cy - fs * .85, cx + fs * .6, cy - fs * .2], fill=(20, 15, 12))
        d.ellipse([cx - fs * .25, cy - fs * .1, cx - fs * .1, cy + fs * .05], fill=(10, 10, 10)); d.ellipse([cx + fs * .1, cy - fs * .1, cx + fs * .25, cy + fs * .05], fill=(10, 10, 10))
        d.arc([cx - fs * .25, cy + fs * .1, cx + fs * .25, cy + fs * .45], 20, 160, fill=(90, 30, 30), width=max(2, fs // 18))

def food(w, h, rng):
    # a plate from above: dark table, white plate, a colourful dish in the middle, sharp centre
    a = np.zeros((h, w, 3), np.uint8); a[:] = (52, 34, 22); im = Image.fromarray(a); d = ImageDraw.Draw(im)
    cx, cy, r = w // 2 + rng.randint(-20, 20), h // 2 + rng.randint(-20, 20), int(min(w, h) * .36)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(200, 192, 180))
    dish = rng.choice([(220, 110, 30), (200, 60, 30), (230, 170, 40), (150, 190, 60)])
    for _ in range(60):
        x, y, s = cx + rng.randint(-r // 2, r // 2), cy + rng.randint(-r // 2, r // 2), rng.randint(6, 20)
        c = tuple(max(0, min(255, v + rng.randint(-40, 40))) for v in dish); d.ellipse([x - s, y - s, x + s, y + s], fill=c)
    im = im.filter(ImageFilter.GaussianBlur(4)); centre = im.crop((w // 4, h // 4, 3 * w // 4, 3 * h // 4))
    sharp = Image.new('RGB', centre.size); sd = ImageDraw.Draw(sharp); sharp.paste(centre)
    for _ in range(300):
        x, y = rng.randint(0, centre.size[0] - 1), rng.randint(0, centre.size[1] - 1); sd.point((x, y), fill=(255, 240, 200) if rng.random() < .5 else (30, 20, 10))
    im.paste(sharp, (w // 4, h // 4)); return im

def grain(im, rng, amt=10):
    a = np.asarray(im).astype(np.int16); a += np.random.default_rng(rng.randint(0, 9999)).integers(-amt, amt + 1, a.shape, dtype=np.int16)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

rng = random.Random(7); lat, lon = 12.979, 77.640  # Indiranagar, Bengaluru
t0 = dt.datetime(2026, 12, 11, 20, 10)
plan = ['group', 'couple', 'food', 'food', 'group', 'single', 'food', 'food', 'group', 'blur', 'couple', 'food', 'single', 'group', 'blur', 'group', 'couple', 'single', 'group', 'food', 'group', 'couple']
for k, kind in enumerate(plan):
    w, h = (1600, 1200); r = random.Random(k * 13 + 1)
    if kind == 'food': im = food(w, h, r)
    else:
        im = room(w, h, r); d = ImageDraw.Draw(im); people(d, w, h, r, {'group': 5, 'couple': 2, 'single': 1, 'blur': 3}[kind], 0.07 if kind != 'single' else 0.11)
        if kind == 'blur': im = im.filter(ImageFilter.GaussianBlur(9))
    im = grain(im, r)
    save(im, os.path.join(D, f'IMG_{4000 + k}.jpg'), t0 + dt.timedelta(minutes=9 * k), lat + r.uniform(-.0005, .0005), lon + r.uniform(-.0005, .0005))

def clip(name, when):
    frames = os.path.join(OUT, '_f'); os.makedirs(frames, exist_ok=True); r = random.Random(name)
    bg = room(640, 360, r)
    for i in range(75):
        im = bg.copy(); d = ImageDraw.Draw(im); people(d, 640, 360, random.Random(3), 4, 0.07 + 0.01 * math.sin(i / 3))
        im = im.transform(im.size, Image.AFFINE, (1, 0, -i * 2 + 60, 0, 1, 0)); im.save(f'{frames}/{i:03d}.png')
    p = os.path.join(D, name)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '25', '-i', f'{frames}/%03d.png', '-f', 'lavfi', '-i', 'sine=f=220:d=3', '-shortest', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-b:v', '600k', '-c:a', 'libopus', p], check=True)
    ts = when.timestamp(); os.utime(p, (ts, ts)); os.system(f'rm -rf "{frames}"')
clip('VID_4101.webm', t0 + dt.timedelta(minutes=50))
clip('VID_4102.webm', t0 + dt.timedelta(minutes=150))
print('outing ready', len(plan), 'photos + 2 clips')
