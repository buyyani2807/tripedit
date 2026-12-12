# Writes a blurry "before" photo with a face and a sharp 2x "after" for test/e2e-ai-magic.cjs (stands in for the cloud AI result).
import sys
from PIL import Image, ImageDraw, ImageFilter
import random
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/aim'
W, H = 1200, 900
im = Image.new('RGB', (W, H), (90, 120, 160)); d = ImageDraw.Draw(im)
for y in range(H // 2, H): d.line([(0, y), (W, y)], fill=(80 + y // 20, 140, 60))
random.seed(1)
for i in range(400): x, y = random.randrange(W), random.randrange(H // 2, H); d.line([(x, y), (x + random.randint(-3, 3), y - 12)], fill=(40, 100, 30), width=2)
d.ellipse((480, 220, 720, 500), fill=(215, 160, 125)); d.ellipse((540, 320, 580, 350), fill=(40, 30, 30)); d.ellipse((620, 320, 660, 350), fill=(40, 30, 30)); d.arc((550, 380, 650, 450), 10, 170, fill=(150, 60, 60), width=6)
im.filter(ImageFilter.GaussianBlur(4)).resize((600, 450)).resize((W, H)).save(out + '/before.jpg', quality=70)
im.resize((W * 2, H * 2), Image.LANCZOS).save(out + '/after.png')
