# Photos for test/e2e-travel.cjs: a four-day Kerala trip (Kochi, Munnar, Alleppey) with real EXIF dates and locations, and the
# same photos with nothing saved in them ("bare"). Re-dates the pictures made by make_story.py.
# Usage: python3 test/make_story.py /tmp/story && python3 test/make_travel.py /tmp/story /tmp/travel
import os, sys, glob, datetime as dt
from fractions import Fraction as F
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]
dms = lambda v: (F(int(v)), F(int(v % 1 * 60)), F(int((v * 60 % 1) * 6000), 100))
beach, hill = sorted(glob.glob(f'{SRC}/beach/*.jpg')), sorted(glob.glob(f'{SRC}/mountain/*.jpg'))
STOPS = [(9.97, 76.28, beach[:5], 0), (10.09, 77.06, hill[:7], 1), (10.09, 77.06, hill[7:11], 2), (9.50, 76.34, beach[8:14], 3)]
for k in ('trip', 'bare'): os.makedirs(f'{OUT}/{k}', exist_ok=True)
n = 0
for lat, lon, files, day in STOPS:
    for i, f in enumerate(files):
        im = Image.open(f).convert('RGB'); im.thumbnail((1400, 1400)); t = dt.datetime(2026, 11, 20, 6, 10) + dt.timedelta(days=day, minutes=95 * i)
        im.save(f'{OUT}/bare/pic{n:02d}.jpg', quality=85)
        ex = Image.Exif(); s = t.strftime('%Y:%m:%d %H:%M:%S'); ex[0x0132] = s; ex.get_ifd(0x8769)[0x9003] = s
        g = ex.get_ifd(0x8825); g[1] = 'N'; g[2] = dms(lat); g[3] = 'E'; g[4] = dms(lon)
        p = f'{OUT}/trip/pic{(n * 7) % 22:02d}.jpg'; im.save(p, quality=85, exif=ex.tobytes()); os.utime(p, (1766500000, 1766500000)); n += 1  # shuffled names, all with the same file date, as an iPhone hands them over
print(n, 'photos')
