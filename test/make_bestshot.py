"""Best-shot fixture: 8 near-identical group photos of 4 people at one spot (1 s apart, slight hand shake),
each with one flaw except shot 4, plus a candid of two of them at the same spot 25 s later, and a plain view
of the spot 50 s later. Faces come from public sample images (face_recognition examples, MIT); blinks are painted.
usage: python3 make_bestshot.py FACES_DIR OUT_DIR   (FACES_DIR holds obama.jpg alex_lacamoire1.jpg biden.jpg johnsnow_test1.jpg)
Get them with: for f in examples/obama.jpg examples/biden.jpg examples/knn_examples/test/alex_lacamoire1.jpg examples/knn_examples/test/johnsnow_test1.jpg;
  do curl -sLO https://raw.githubusercontent.com/ageitgey/face_recognition/master/$f; done"""
import os, sys, random, datetime as dt
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
FD, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
rng = random.Random(11); np.random.seed(11)
# source file, face box, left eye (corner, top, corner, bottom), right eye: found once with MediaPipe Face Landmarker
PEOPLE = [
  ("obama.jpg", [375, 125, 610, 423], [(424, 217), (442, 209), (467, 217), (445, 219)], [(524, 217), (550, 208), (567, 215), (546, 217)]),
  ("alex_lacamoire1.jpg", [643, 172, 936, 547], [(701, 288), (722, 278), (756, 291), (727, 292)], [(823, 289), (855, 274), (876, 282), (852, 288)]),
  ("biden.jpg", [426, 224, 711, 566], [(509, 321), (533, 317), (561, 332), (533, 331)], [(626, 345), (658, 343), (675, 355), (653, 356)]),
  ("johnsnow_test1.jpg", [262, 174, 441, 365], [(311, 235), (325, 227), (344, 231), (328, 235)], [(384, 225), (401, 216), (413, 220), (400, 224)]),
]
def close_eyes(im, eyes):
  im = im.copy(); d = ImageDraw.Draw(im); a = np.asarray(im)
  for e in eyes:
    xs = [p[0] for p in e]; ys = [p[1] for p in e]; w = max(xs) - min(xs); h = max(6, max(ys) - min(ys))
    cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2
    sy = int(cy + h * 1.6); patch = a[sy:sy + max(3, h), int(cx - w / 3):int(cx + w / 3)].reshape(-1, 3)
    col = tuple(int(v) for v in np.median(patch, 0)); lid = tuple(int(v * 0.8) for v in col)
    d.ellipse([cx - w * 0.68, cy - h * 1.5, cx + w * 0.68, cy + h * 1.2], fill=lid)
    d.ellipse([cx - w * 0.62, cy - h * 0.6, cx + w * 0.62, cy + h * 1.1], fill=col)
    d.arc([cx - w * 0.6, cy - h * 1.6, cx + w * 0.6, cy + h * 0.9], 15, 165, fill=(40, 28, 24), width=max(2, int(h * 0.35)))
  return im
def person(k, blink=False, out_w=230):
  f, box, le, re = PEOPLE[k]; im = Image.open(os.path.join(FD, f)).convert('RGB')
  if blink: im = close_eyes(im, [le, re])
  x0, y0, x1, y1 = box; fw, fh = x1 - x0, y1 - y0; cx = (x0 + x1) / 2
  crop = im.crop((int(cx - fw * 0.95), int(y0 - fh * 0.35), int(cx + fw * 0.95), int(y1 + fh * 0.9)))
  s = out_w / crop.width; crop = crop.resize((out_w, int(crop.height * s)), Image.LANCZOS)
  m = Image.new('L', crop.size, 0); dm = ImageDraw.Draw(m); W, H = crop.size
  dm.ellipse([W * 0.2, 0, W * 0.8, H * 0.72], fill=255); dm.rectangle([W * 0.02, H * 0.6, W * 0.98, H], fill=255)
  return crop, m.filter(ImageFilter.GaussianBlur(6))
def backdrop(w, h):
  a = np.zeros((h, w, 3), np.float32); hz = int(h * 0.42)
  for c, (s0, s1, g0, g1) in enumerate([(150, 205, 40, 214), (190, 225, 118, 196), (235, 240, 160, 150)]):
    a[:hz, :, c] = np.linspace(s0, s1, hz)[:, None]; a[hz:, :, c] = np.linspace(g0, g1, h - hz)[:, None]
  im = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(im); r = random.Random(5)
  d.polygon([(w * .62, hz), (w * .7, hz * .45), (w * .74, hz * .3), (w * .78, hz * .45), (w * .86, hz)], fill=(176, 120, 82))  # temple
  d.rectangle([w * .70, hz * .55, w * .78, hz], fill=(160, 104, 70)); d.rectangle([w * .735, hz * .75, w * .755, hz], fill=(60, 40, 30))
  for i in range(7): x = w * (0.04 + i * 0.075); d.rectangle([x, hz * .7, x + 14, hz + 40], fill=(90, 70, 50)); d.ellipse([x - 50, hz * .45, x + 64, hz * .85], fill=(40, 110 + i * 6, 50))  # palms
  for _ in range(40): x = r.randint(0, w); y = r.randint(hz + 20, h); s = r.randint(10, 60); d.ellipse([x, y, x + s, y + s // 2], fill=(190 + r.randint(-20, 20), 165, 120))
  return im
W, H = 1600, 1067
BG = backdrop(W, H)
def shot(people, shift=(0, 0), zoom=1.0, blur=0, expo=1.0, noise_seed=0):
  im = BG.copy()
  for k, x, y, blink, w in people:
    p, m = person(k, blink, w); im.paste(p, (int(x - p.width / 2), int(y)), m)
  big = im.resize((int(W * zoom), int(H * zoom)), Image.LANCZOS); ox = (big.width - W) // 2 + shift[0]; oy = (big.height - H) // 2 + shift[1]
  im = big.crop((ox, oy, ox + W, oy + H))
  a = np.asarray(im).astype(np.float32) + np.random.RandomState(noise_seed).normal(0, 4, (H, W, 3)); a *= expo
  im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
  if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
  return im
def save(im, name, t):
  ex = Image.Exif(); ex[0x0132] = t.strftime('%Y:%m:%d %H:%M:%S'); ex.get_ifd(0x8769)[0x9003] = t.strftime('%Y:%m:%d %H:%M:%S')
  p = os.path.join(OUT, name); im.save(p, 'JPEG', quality=90, exif=ex.tobytes()); os.utime(p, (t.timestamp(),) * 2)
T0 = dt.datetime(2024, 11, 2, 9, 30, 0)
ROW = [(0, 470, 430), (1, 690, 420), (2, 910, 430), (3, 1130, 445)]  # person, x, top
def group(blinks=(), **kw): return shot([(k, x, y, k in blinks, 210) for k, x, y in ROW], **kw)
VARIANTS = [  # what is wrong with each take; take 4 is the keeper
  dict(blinks=(0,), shift=(4, -3)),                  # 1 one person blinking
  dict(blur=3.2, shift=(-6, 2)),                     # 2 camera shake
  dict(blinks=(1, 2), shift=(2, 5)),                 # 3 two people blinking
  dict(shift=(0, 0)),                                # 4 everyone fine, sharp
  dict(expo=0.55, shift=(-3, -4)),                   # 5 too dark
  dict(blinks=(3,), blur=1.4, shift=(7, 1)),         # 6 one blinking + soft
  dict(blinks=(0, 2, 3), shift=(-2, 2)),             # 7 three blinking
  dict(blur=1.8, shift=(5, -6), zoom=1.02),          # 8 slightly soft
]
for i, v in enumerate(VARIANTS): save(group(noise_seed=i, **v), f'IMG_{5001 + i}.jpg', T0 + dt.timedelta(seconds=i))
# candid: two of them, elsewhere in the frame, a bit later at the same spot
save(shot([(3, 330, 470, False, 260), (1, 560, 500, False, 240)], noise_seed=20), 'IMG_5009.jpg', T0 + dt.timedelta(seconds=25))
save(shot([], noise_seed=21), 'IMG_5010.jpg', T0 + dt.timedelta(seconds=50))
print('wrote', len(os.listdir(OUT)), 'photos to', OUT)
