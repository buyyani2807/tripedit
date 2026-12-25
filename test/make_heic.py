# HEIC photos as an iPhone hands them over with Format: Current: date and place in the file's Exif item, three days, three places.
# Needs pillow-heif. Usage: python3 test/make_heic.py /tmp/heic
import os, sys, random
import pillow_heif
from PIL import Image, ImageDraw
pillow_heif.register_heif_opener(); random.seed(5)
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/heic'; os.makedirs(OUT, exist_ok=True)
for i in range(8):
    im = Image.new('RGB', (1600, 1200), (40 + i * 20, 120, 200 - i * 15)); d = ImageDraw.Draw(im)
    for _ in range(60):
        x, y = random.randint(0, 1500), random.randint(0, 1100)
        d.rectangle([x, y, x + random.randint(20, 300), y + random.randint(20, 200)], fill=tuple(random.randint(0, 255) for _ in range(3)))
    ex = Image.Exif(); ex.get_ifd(0x8769)[0x9003] = f'2026:12:{10 + i // 3:02d} 1{i}:20:00'
    ex.get_ifd(0x8825).update({1: 'N', 2: (15.0 + i // 3, 20.0, 0.0), 3: 'E', 4: (74.0, 5.0, 0.0)})
    im.save(f'{OUT}/IMG_{200 + i}.HEIC', exif=ex.tobytes())
print('8 HEIC photos in', OUT)
