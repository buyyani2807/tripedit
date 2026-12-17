"""Wedding fixture for test/e2e-event.cjs: a two-day wedding of 5 ceremonies, the way a photographer hands it over.
Dec 12: Haldi 9:00-11:30 (yellow), Mehendi 15:00-17:45 (green), Sangeet 21:30-00:30 (dark, lights).
Dec 13: Wedding 10:00-12:45 (red), Reception 19:30-22:15 (dark). Each ceremony has photos of the couple (obama + biden,
from the face_recognition examples, MIT), single guests (kit, rose, alex), posed group lines of four, detail
close-ups, a blurry frame, and Sangeet and Reception each have a dance clip.
usage: python3 make_wedding.py FACES_DIR OUT_DIR   (FACES_DIR: the files curl'd as in the e2e-event.cjs header)"""
import os, sys, random, subprocess, datetime as dt, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
FD, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
rng = random.Random(11)
W, H = 1600, 1200
def face(name, h):
    im = Image.open(os.path.join(FD, name)).convert('RGB'); s = h / im.height; return im.resize((max(1, int(im.width * s)), h))
COUPLE = ['obama.jpg', 'obama2.jpg', 'biden.jpg', 'train_biden_biden2.jpg']
GUESTS = ['kit1.jpeg', 'kit2.jpeg', 'rose1.jpg', 'rose2.jpg', 'alex1.jpg', 'alex2.jpg']
CH = [  # name, start, minutes, background colour, dark
    ('Haldi', dt.datetime(2026, 12, 12, 9, 0), 150, (236, 186, 30), False),
    ('Mehendi', dt.datetime(2026, 12, 12, 15, 0), 165, (40, 150, 60), False),
    ('Sangeet', dt.datetime(2026, 12, 12, 21, 30), 180, (40, 22, 60), True),
    ('Wedding', dt.datetime(2026, 12, 13, 10, 0), 165, (190, 25, 35), False),
    ('Reception', dt.datetime(2026, 12, 13, 19, 30), 165, (30, 26, 40), True),
]
def backdrop(col, dark):
    a = np.zeros((H, W, 3), np.int16); a[:] = col
    a += np.array([rng.randint(-12, 12) for _ in range(3)], np.int16)
    a += (np.random.default_rng(rng.randint(0, 9999)).integers(-8, 8, (H, W, 1))).astype(np.int16)
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    if dark:
        for _ in range(14): x, y, r = rng.randint(0, W), rng.randint(0, H // 3), rng.randint(6, 14); d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 230, 170))
    else:
        for _ in range(40): x, y, r = rng.randint(0, W), rng.randint(0, H), rng.randint(4, 12); c = tuple(min(255, v + 40) for v in col); d.ellipse([x - r, y - r, x + r, y + r], fill=c)
    return im
def people(bg, names, fh, dark):
    tot = sum(face(n, fh).width for n in names) + 20 * (len(names) - 1); x = (W - tot) // 2
    for n in names:
        f = face(n, fh)
        if dark: f = Image.eval(f, lambda v: int(v * 0.75))
        bg.paste(f, (x, (H - fh) // 2 + rng.randint(-20, 20))); x += f.width + 20
    return bg
def detail(col):
    # a close-up: blurred surroundings, a sharp colourful middle (mehendi hands, jewellery, decor)
    bg = backdrop(col, False).filter(ImageFilter.GaussianBlur(12)); d = ImageDraw.Draw(bg)
    cx, cy = W // 2, H // 2
    for _ in range(900):
        x, y = cx + rng.randint(-260, 260), cy + rng.randint(-200, 200); s = rng.randint(2, 7)
        d.ellipse([x - s, y - s, x + s, y + s], fill=rng.choice([(255, 215, 80), (200, 30, 40), (250, 250, 240), (120, 30, 20)]))
    return bg
def save(im, name, t):
    ex = Image.Exif(); s = t.strftime('%Y:%m:%d %H:%M:%S'); ex[0x0132] = s; ex.get_ifd(0x8769)[0x9003] = s
    im.save(os.path.join(OUT, name), 'JPEG', quality=88, exif=ex.tobytes())
def clip(names, col, name, t):
    with tempfile.TemporaryDirectory() as tmp:
        base = people(backdrop(col, True), names, 520, True)
        for k in range(60):  # 2.4 s: the group sways and the lights flash, so there is motion
            z = 1 + 0.08 * np.sin(k / 5); w, h = int(W / z), int(H / z); x0 = int((W - w) / 2 + 60 * np.sin(k / 3))
            fr = base.crop((max(0, x0), (H - h) // 2, max(0, x0) + w, (H - h) // 2 + h)).resize((640, 480))
            if k % 8 < 2: fr = Image.eval(fr, lambda v: min(255, int(v * 1.5)))
            fr.save(f'{tmp}/{k:03d}.png')
        p = os.path.join(OUT, name)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '25', '-i', f'{tmp}/%03d.png', '-f', 'lavfi', '-i', 'sine=f=330:d=2.4', '-shortest',
                        '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-b:v', '700k', '-c:a', 'libopus', p], check=True)
    os.utime(p, (t.timestamp(), t.timestamp()))
n = 0
for ci, (ch, t0, mins, col, dark) in enumerate(CH):
    shots = ['couple'] * 4 + ['guest'] * 3 + ['group'] * 3 + ['detail'] * 2 + ['blur']
    rng.shuffle(shots)
    for k, kind in enumerate(shots):
        t = t0 + dt.timedelta(minutes=int(mins * k / len(shots)) + rng.randint(0, 5))
        bg = backdrop(col, dark)
        if kind == 'couple': im = people(bg, [rng.choice(COUPLE[:2]), rng.choice(COUPLE[2:])], 560, dark)
        elif kind == 'guest': im = people(bg, [rng.choice(GUESTS)], 620, dark)
        elif kind == 'group': im = people(bg, [COUPLE[0], COUPLE[2], rng.choice(GUESTS[:2]), rng.choice(GUESTS[2:])], 360, dark)
        elif kind == 'detail': im = detail(col)
        else: im = people(bg, [rng.choice(GUESTS)], 560, dark).filter(ImageFilter.GaussianBlur(9))
        save(im, f'IMG_{4000 + n}.jpg', t); n += 1
    if dark: clip([COUPLE[0], COUPLE[2], GUESTS[0]], col, f'VID_{ci}.webm', t0 + dt.timedelta(minutes=mins // 2 + 3))
print('wrote', n, 'photos to', OUT)
