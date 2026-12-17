# Fixtures for test/e2e-smart-video.cjs: a shaky clip and a steady one (known camera shake, so the steadying can be
# checked), and a wide panorama with a "face" near its left edge (to check pans keep faces in frame).
# Usage: python3 test/make_smart.py /tmp/smart   (needs ffmpeg with libvpx)
import os, sys, math, random, subprocess
import numpy as np
from PIL import Image, ImageDraw
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
rng = random.Random(7)
# a busy street-ish texture: blocks and lines, so frame matching has something to hold on to
W, H = 1600, 1000
im = Image.new('RGB', (W, H), (120, 140, 160)); d = ImageDraw.Draw(im)
for _ in range(260):
    x, y, s = rng.randint(0, W), rng.randint(0, H), rng.randint(20, 120)
    d.rectangle([x, y, x + s, y + s * rng.uniform(.4, 2)], fill=tuple(rng.randint(30, 230) for _ in range(3)))
for _ in range(80): d.line([rng.randint(0, W), rng.randint(0, H), rng.randint(0, W), rng.randint(0, H)], fill=(250, 250, 250), width=3)
im.save(f'{OUT}/texture.png')
# 30 fps, 5 s, 960x540 window; shake (2-5 Hz, like a hand): x = 16 sin(0.55n) + 8 sin(1.1n+1), y = 10 cos(0.7n); plus a slow pan of 1 px a frame
def clip(name, shake):
    xs = f"(iw-ow)/2-75+n*1+{'16*sin(n*0.55)+8*sin(n*1.1+1)' if shake else '0'}"
    ys = f"(ih-oh)/2+{'10*cos(n*0.7)' if shake else '0'}"
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-framerate', '30', '-i', f'{OUT}/texture.png', '-t', '5', '-vf', f"crop=960:540:x='{xs}':y='{ys}',format=yuv420p",
                    '-c:v', 'libvpx', '-b:v', '3M', '-r', '30', f'{OUT}/{name}.webm'], check=True)
clip('VID_shaky', True); clip('VID_steady', False)
# panorama 3:1 with a face-coloured block at the far left
p = Image.new('RGB', (2400, 800), (90, 160, 220)); d = ImageDraw.Draw(p)
d.rectangle([0, 500, 2400, 800], fill=(60, 120, 60))
d.rectangle([150, 300, 290, 460], fill=(255, 0, 255))
p.save(f'{OUT}/pano.jpg', quality=92)
print('smart fixtures in', OUT)
