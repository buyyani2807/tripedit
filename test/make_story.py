# Test albums for test/e2e-story.cjs: a beach holiday, a mountain hike and a city weekend (photos only, with EXIF time
# and GPS), plus "mixed": the beach photos with three clips (two lively with people, one still view).
# Usage: python3 test/make_story.py /tmp/story
import os, sys, math, random, subprocess, datetime as dt
from fractions import Fraction as F
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1]

def grad(a, y0, y1, c0, c1):
    n = max(1, y1 - y0)
    for c in range(3): a[y0:y1, :, c] = np.linspace(c0[c], c1[c], n)[:, None]

def people(d, w, h, rng, n, y, size):
    for i in range(n):
        cx = int(w * (0.5 + (i - (n - 1) / 2) * 0.16)) + rng.randint(-15, 15); cy = int(h * y); fs = int(min(w, h) * size)
        skin = rng.choice([(224, 172, 138), (198, 134, 96), (141, 85, 56)])
        d.rectangle([cx - fs * .7, cy + fs * .8, cx + fs * .7, cy + fs * 2.8], fill=rng.choice([(200, 60, 60), (40, 90, 170), (240, 200, 40), (250, 250, 250)]))
        d.ellipse([cx - fs * .55, cy - fs * .7, cx + fs * .55, cy + fs * .75], fill=skin)
        d.ellipse([cx - fs * .6, cy - fs * .85, cx + fs * .6, cy - fs * .2], fill=(40, 30, 25))
        d.ellipse([cx - fs * .25, cy - fs * .1, cx - fs * .1, cy + fs * .05], fill=(25, 25, 25)); d.ellipse([cx + fs * .1, cy - fs * .1, cx + fs * .25, cy + fs * .05], fill=(25, 25, 25))
        d.arc([cx - fs * .25, cy + fs * .1, cx + fs * .25, cy + fs * .45], 20, 160, fill=(120, 40, 40), width=max(2, fs // 18))

def beach(w, h, rng, kind):
    a = np.zeros((h, w, 3), np.float32); hz = int(h * rng.uniform(.33, .42)); sh = int(h * rng.uniform(.6, .7))
    if kind == 'sunset':
        grad(a, 0, hz, (250, 150, 80), (255, 200, 120)); grad(a, hz, sh, (200, 120, 90), (120, 90, 110)); grad(a, sh, h, (190, 150, 110), (150, 110, 80))
    else:
        grad(a, 0, hz, (90, 160, 235), (170, 210, 245)); grad(a, hz, sh, (30, 120, 170), (60, 170, 190)); grad(a, sh, h, (235, 215, 170), (215, 190, 140))
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for _ in range(rng.randint(3, 8)):  # waves
        y = rng.randint(hz + 10, sh - 10); d.line([0, y, w, y + rng.randint(-8, 8)], fill=(235, 245, 250), width=rng.randint(2, 5))
    if kind == 'sunset': d.ellipse([w * .45, hz - h * .08, w * .55, hz + h * .02], fill=(255, 230, 150))
    if kind == 'palm':
        x = int(w * rng.uniform(.1, .3)); d.line([x, h, x + w * .08, hz - h * .15], fill=(90, 60, 30), width=int(w * .02))
        for k in range(6): ang = k * math.pi / 3; d.line([x + w * .08, hz - h * .15, x + w * .08 + math.cos(ang) * w * .12, hz - h * .15 + math.sin(ang) * h * .06], fill=(40, 120, 40), width=int(w * .012))
    if kind in ('people', 'group'): people(d, w, h, rng, 1 if kind == 'people' else 4, 0.55, 0.09 if kind == 'people' else 0.06)
    return im

def mountain(w, h, rng, kind):
    a = np.zeros((h, w, 3), np.float32); grad(a, 0, h, (110, 165, 230), (200, 225, 245))
    if kind == 'golden': grad(a, 0, h // 2, (240, 160, 90), (250, 210, 150))
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    base = int(h * rng.uniform(.5, .62))
    for layer, col in enumerate([(120, 125, 135), (85, 100, 80), (55, 85, 50)]):
        pts = [(0, h)]; x = 0
        while x <= w:
            pts.append((x, int(h * rng.uniform(.18, .38) + layer * h * .1))); x += rng.randint(int(w * .12), int(w * .3))
        pts += [(w, h)]
        d.polygon(pts, fill=col)
        if layer == 0:
            for (px, py) in pts[1:-1]: d.polygon([(px, py), (px - w * .05, py + h * .07), (px + w * .05, py + h * .07)], fill=(245, 248, 250))
    d.rectangle([0, base + h * .15, w, h], fill=(60, 95, 45))
    for _ in range(40):  # pines
        x = rng.randint(0, w); y = rng.randint(int(base + h * .1), h); s = rng.randint(10, 30); d.polygon([(x, y - 2 * s), (x - s * .6, y), (x + s * .6, y)], fill=(30, 70, 35))
    if kind in ('people', 'group'): people(d, w, h, rng, 1 if kind == 'people' else 3, 0.62, 0.08 if kind == 'people' else 0.06)
    return im

def city(w, h, rng, kind):
    night = kind in ('night', 'nightpeople')
    a = np.zeros((h, w, 3), np.float32)
    grad(a, 0, h, (20, 25, 45) if night else (175, 185, 200), (35, 35, 50) if night else (200, 205, 210))
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    x = 0
    while x < w:
        bw = rng.randint(int(w * .08), int(w * .18)); top = rng.randint(int(h * .05), int(h * .45)); g = rng.randint(70, 140)
        col = (g // 4, g // 4, g // 3) if night else (g, g, g + 8); d.rectangle([x, top, x + bw, h], fill=col)
        for wy in range(top + 10, h - 20, 22):
            for wx in range(x + 6, x + bw - 10, 16):
                lit = rng.random() < (0.55 if night else 0.2)
                d.rectangle([wx, wy, wx + 8, wy + 12], fill=(250, 220, 140) if lit and night else (60, 70, 85) if not night else (20, 20, 30))
        x += bw + rng.randint(2, 8)
    d.rectangle([0, int(h * .82), w, h], fill=(40, 40, 45) if night else (95, 95, 100))
    if kind in ('people', 'nightpeople'): people(d, w, h, rng, 2, 0.6, 0.08)
    return im

def finish(im, rng):
    arr = np.asarray(im).astype(np.float32) + np.random.normal(0, 5, (im.height, im.width, 3))
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))

def save(im, path, t, lat, lon):
    ex = Image.Exif(); s = t.strftime("%Y:%m:%d %H:%M:%S"); ex[0x0132] = s; ex.get_ifd(0x8769)[0x9003] = s
    def dms(v): v = abs(v); dd = int(v); m = int((v - dd) * 60); se = ((v - dd) * 60 - m) * 60; return (F(dd), F(m), F(int(se * 100), 100))
    g = ex.get_ifd(0x8825); g[1] = 'N' if lat >= 0 else 'S'; g[2] = dms(lat); g[3] = 'E' if lon >= 0 else 'W'; g[4] = dms(lon)
    im.save(path, "JPEG", quality=86, exif=ex.tobytes()); os.utime(path, (t.timestamp(), t.timestamp()))

ALBUMS = {
    'beach': (beach, [(15.55, 73.75), (15.60, 73.74)], ['plain', 'plain', 'people', 'group', 'palm', 'people', 'plain', 'group'], 'sunset', dt.datetime(2026, 11, 20, 9)),
    'mountain': (mountain, [(32.24, 77.19), (32.32, 77.25), (32.37, 77.24)], ['plain', 'plain', 'people', 'plain', 'group', 'plain', 'plain', 'people'], 'golden', dt.datetime(2026, 10, 5, 7)),
    'city': (city, [(18.92, 72.83), (19.06, 72.83)], ['plain', 'people', 'plain', 'plain', 'people', 'plain', 'night', 'nightpeople'], None, dt.datetime(2026, 9, 12, 10)),
}
for name, (fn, places, kinds, endkind, start) in ALBUMS.items():
    D = os.path.join(OUT, name); os.makedirs(D, exist_ok=True); rng = random.Random(hash(name) % 1000); np.random.seed(len(name))
    days = len(places); n = 0
    for day in range(days):
        lat, lon = places[day]; t = start + dt.timedelta(days=day)
        ks = kinds + ([endkind] * 2 if endkind and day == days - 1 else [])
        if name == 'city': ks = kinds  # night shots happen each evening
        for k, kind in enumerate(ks):
            w, h = (1600, 1200) if rng.random() < 0.6 else (1200, 1600)
            hour = 8 + k * (11 / len(ks)) if kind not in ('night', 'nightpeople', 'sunset', 'golden') else 18.5 + rng.random() * 2.5
            tt = t.replace(hour=int(hour), minute=int((hour % 1) * 60))
            n += 1; save(finish(fn(w, h, rng, kind), rng), os.path.join(D, f'IMG_{1000 + day * 100 + k}.jpg'), tt, lat + rng.uniform(-.01, .01), lon + rng.uniform(-.01, .01))
    print(name, n, 'photos')

# mixed: beach photos + clips. Lively clips have people moving; the still clip is an unchanging view.
M = os.path.join(OUT, 'mixed'); os.makedirs(M, exist_ok=True)
for f in os.listdir(os.path.join(OUT, 'beach')): os.system(f'cp -p "{os.path.join(OUT, "beach", f)}" "{M}/"')
def clip(name, when, moving):
    frames = os.path.join(OUT, '_f'); os.makedirs(frames, exist_ok=True); rng = random.Random(name)
    bg = beach(640, 360, rng, 'plain')
    for i in range(75):
        im = bg.copy(); d = ImageDraw.Draw(im)
        if moving: people(d, 640, 360, random.Random(3), 3, 0.5 + 0.05 * math.sin(i / 4), 0.06); im = im.transform(im.size, Image.AFFINE, (1, 0, -i * 3 + 100, 0, 1, 0))
        im.save(f'{frames}/{i:03d}.png')
    p = os.path.join(M, name)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '25', '-i', f'{frames}/%03d.png', '-f', 'lavfi', '-i', 'sine=f=220:d=3', '-shortest', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-b:v', '700k', '-c:a', 'libopus', p], check=True)
    ts = when.timestamp(); os.utime(p, (ts, ts)); os.system(f'rm -rf "{frames}"')
clip('VID_2001.webm', dt.datetime(2026, 11, 20, 11, 5), True)
clip('VID_2002.webm', dt.datetime(2026, 11, 21, 12, 30), True)
clip('VID_2003.webm', dt.datetime(2026, 11, 21, 15, 0), False)
print('mixed ready')

# Reel Studio montages: silent travel clips (a slow pan across a scene, so there is motion) and a few photos per trip
def studio(name, fn, kinds, start, lat, lon):
    D = os.path.join(OUT, 'studio-' + name); os.makedirs(D, exist_ok=True); rng = random.Random(name)
    for k, kind in enumerate(kinds):
        when = start + dt.timedelta(hours=k * 1.5 if kind not in ('night', 'nightpeople', 'sunset', 'golden') else 11 + k * 0.2)
        img = finish(fn(1280, 540, rng, kind), rng); src = os.path.join(OUT, '_s.png'); img.save(src)
        if k % 3 == 2:  # a photo
            p = os.path.join(D, f'IMG_{3000 + k}.jpg'); save(finish(fn(1600, 1200, rng, kind), rng), p, when, lat, lon); continue
        p = os.path.join(D, f'VID_{3000 + k}.webm')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', src, '-vf', "crop=960:540:x='t*50':y=0,scale=640:360", '-t', '6', '-r', '25', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-b:v', '700k', '-an', p], check=True)
        os.utime(p, (when.timestamp(), when.timestamp()))
studio('beach', beach, ['plain', 'people', 'palm', 'group', 'plain', 'people', 'sunset', 'group', 'sunset'], dt.datetime(2026, 11, 20, 9), 15.55, 73.75)
studio('mountain', mountain, ['plain', 'plain', 'people', 'plain', 'group', 'plain', 'golden', 'plain', 'golden'], dt.datetime(2026, 10, 5, 7), 32.24, 77.19)
studio('city', city, ['plain', 'people', 'plain', 'plain', 'people', 'plain', 'night', 'nightpeople', 'night'], dt.datetime(2026, 9, 12, 10), 18.92, 72.83)
print('studio clips ready')
