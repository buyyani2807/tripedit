# Test photos for e2e-tabs.cjs: the gallery's sample pictures as JPEGs taken over one day (EXIF dates, no location). Usage: python3 test/make_samples.py [folder]
import os, sys
from PIL import Image
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/samples'
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tpl')
os.makedirs(OUT, exist_ok=True)
for i, n in enumerate('breakfast latte campus class library books lab burger selfie beach sunset coolers bulbs fireworks cake cat'.split()):
    im = Image.open(os.path.join(SRC, n + '.webp')).convert('RGB').resize((1360, 1000)); ex = Image.Exif(); ex[0x0132] = '2026:11:21 %02d:%02d:00' % (8 + i * 50 // 60, i * 50 % 60); ex.get_ifd(0x8769)[0x9003] = ex[0x0132]
    im.save(os.path.join(OUT, 'IMG_%04d.jpg' % (1001 + i)), quality=88, exif=ex)
