"""People fixture for test/e2e-people.cjs: a two-day trip of 22 photos built from public sample portraits
(face_recognition examples, MIT) plus scenery. One person ("obama") is in 8 photos, the others in 2-4, so the test can
check that matching finds each person, that nobody fills the album, and that favourites count.
usage: python3 make_people.py FACES_DIR OUT_DIR   (FACES_DIR = the files curl'd as in make_bestshot.py, plus the
knn_examples train/test images saved as train_<name>_<file> and test_<file>)
truth.json maps each photo to the people in it."""
import os, sys, json, random, datetime as dt
import numpy as np
from PIL import Image, ImageOps, ImageFilter, ImageDraw
FD, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
rng = random.Random(5)
SRC = [  # file, people in it, mirror
  ('obama.jpg', ['obama'], False), ('obama2.jpg', ['obama'], False), ('test_obama1.jpg', ['obama', 'stranger'], False),
  ('obama_small.jpg', ['obama'], False), ('two_people.jpg', ['obama', 'biden'], False), ('test_obama_and_biden.jpg', ['obama', 'biden'], False),
  ('obama2.jpg', ['obama'], True), ('obama.jpg', ['obama'], True),
  ('biden.jpg', ['biden'], False), ('train_biden_biden2.jpg', ['biden'], False),
  ('train_kit_harington_john1.jpeg', ['kit'], False), ('train_kit_harington_john2.jpeg', ['kit'], False), ('test_johnsnow_test1.jpg', ['kit'], False),
  ('test_kit_with_rose.jpg', ['kit', 'rose'], False), ('train_rose_leslie_img1.jpg', ['rose'], False), ('train_rose_leslie_img2.jpg', ['rose'], False),
  ('test_alex_lacamoire1.jpg', ['alex'], False), ('train_alex_lacamoire_img1.jpg', ['alex'], False),
]
order = list(range(len(SRC))); rng.shuffle(order)
t0 = dt.datetime(2026, 11, 14, 8, 0); truth = {}
def save(im, name, t):
  ex = Image.Exif(); s = t.strftime('%Y:%m:%d %H:%M:%S'); ex[0x0132] = s; ex.get_ifd(0x8769)[0x9003] = s
  im.save(os.path.join(OUT, name), quality=90, exif=ex)
for n, k in enumerate(order):
  f, who, mir = SRC[k]
  im = Image.open(os.path.join(FD, f)).convert('RGB')
  if mir: im = ImageOps.mirror(im)
  # each on its own 1600x1200 frame with a blurred, tinted backdrop, so no two photos look like repeated takes
  bg = im.resize((1600, 1200)).filter(ImageFilter.GaussianBlur(40)); tint = Image.new('RGB', (1600, 1200), tuple(rng.randint(40, 220) for _ in range(3)))
  bg = Image.blend(bg, tint, 0.45); s = min(1500 / im.width, 1100 / im.height); fg = im.resize((int(im.width * s), int(im.height * s)))
  bg.paste(fg, ((1600 - fg.width) // 2, (1200 - fg.height) // 2))
  t = t0 + dt.timedelta(hours=(n // 9) * 24, minutes=(n % 9) * 50)
  name = f'p{n:02d}.jpg'; save(bg, name, t); truth[name] = who
for j in range(4):  # scenery
  a = np.zeros((1200, 1600, 3), np.uint8); c0, c1 = [rng.randint(60, 200) for _ in range(3)], [rng.randint(20, 160) for _ in range(3)]
  for c in range(3): a[:, :, c] = np.linspace(c0[c], c1[c], 1200)[:, None]
  im = Image.fromarray(a); d = ImageDraw.Draw(im)
  for _ in range(30): x, y = rng.randint(0, 1600), rng.randint(500, 1200); d.ellipse([x, y, x + rng.randint(20, 120), y + rng.randint(10, 60)], fill=tuple(rng.randint(0, 255) for _ in range(3)))
  name = f's{j}.jpg'; save(im, name, t0 + dt.timedelta(hours=j * 12, minutes=25)); truth[name] = []
json.dump(truth, open(os.path.join(OUT, 'truth.json'), 'w'), indent=1)
print(len(truth), 'photos in', OUT)
