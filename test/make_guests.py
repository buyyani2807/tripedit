"""Guest photos for test/e2e-guest-wall.cjs: phone photos from four wedding ceremonies (capture time in EXIF, some with GPS
to check it is stripped), drawn as simple coloured scenes, plus one short clip. Usage: python3 test/make_guests.py /tmp/guests"""
import sys, os, random, datetime as dt, subprocess
from PIL import Image, ImageDraw
from fractions import Fraction as F
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/guests'; os.makedirs(out, exist_ok=True); random.seed(7)
CER = [('haldi', dt.datetime(2027, 2, 12, 10, 0), (246, 190, 40), (255, 236, 150)),
       ('mehendi', dt.datetime(2027, 2, 12, 17, 0), (40, 140, 70), (150, 220, 120)),
       ('sangeet', dt.datetime(2027, 2, 13, 21, 0), (50, 20, 90), (220, 120, 255)),
       ('pheras', dt.datetime(2027, 2, 14, 20, 30), (150, 20, 30), (255, 190, 80))]
def scene(bg, fg, k):
    im = Image.new('RGB', (2400, 1800), bg); d = ImageDraw.Draw(im)
    for _ in range(40):
        x, y, r = random.randint(0, 2400), random.randint(0, 1800), random.randint(20, 90)
        d.ellipse((x - r, y - r, x + r, y + r), fill=tuple(min(255, c + random.randint(-30, 30)) for c in fg))
    d.rectangle((900, 700, 1500, 1500), fill=(240, 200, 170)); d.ellipse((1050, 420, 1350, 720), fill=(230, 190, 160))
    d.text((80, 80), f'{k}', fill=(255, 255, 255))
    return im
def save(im, path, t, gps):
    ex = Image.Exif(); s = t.strftime('%Y:%m:%d %H:%M:%S'); ex[0x0132] = s; ex.get_ifd(0x8769)[0x9003] = s
    if gps: g = ex.get_ifd(0x8825); g[1] = 'N'; g[2] = (F(17), F(23), F(1)); g[3] = 'E'; g[4] = (F(78), F(29), F(1))
    im.save(path, 'JPEG', quality=86, exif=ex.tobytes()); os.utime(path, (t.timestamp(),) * 2)
n = 0
for name, t0, bg, fg in CER:
    for k in range(2):
        n += 1; t = t0 + dt.timedelta(minutes=17 * k)
        save(scene(bg, fg, f'{name} {k + 1}'), f'{out}/IMG_{name}_{k + 1}.JPG', t, gps=(n % 2 == 1))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
                '-t', '6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f'{out}/VID_sangeet.mp4'], check=True)
t = dt.datetime(2027, 2, 13, 21, 40).timestamp(); os.utime(f'{out}/VID_sangeet.mp4', (t, t))
print('made', n, 'photos and 1 clip in', out)
