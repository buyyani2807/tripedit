# Writes a trip photo with a flat grey sky ("before") and the same photo with a sunset sky ("after"), for test/e2e-ai-styles.cjs.
# The "after" stands in for the cloud AI result; it is not what the real model draws.
import sys, random
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ais'
W, H = 1200, 900; HZ = 430
def scene(sky):
    im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
    for y in range(HZ): d.line([(0, y), (W, y)], fill=sky(y / HZ))
    d.polygon([(0, HZ), (220, 250), (420, HZ)], fill=(70, 90, 80)); d.polygon([(300, HZ), (620, 200), (900, HZ)], fill=(60, 80, 75)); d.polygon([(760, HZ), (1000, 280), (1200, HZ)], fill=(75, 95, 85))
    for y in range(HZ, H): d.line([(0, y), (W, y)], fill=(40 + (y - HZ) // 8, 120, 160 - (y - HZ) // 6))
    random.seed(2)
    for i in range(300): x, y = random.randrange(W), random.randrange(HZ, H); d.line([(x, y), (x + 14, y)], fill=(200, 220, 230), width=1)
    d.ellipse((540, 520, 600, 580), fill=(215, 160, 125)); d.rectangle((545, 580, 595, 700), fill=(200, 60, 60))
    return im
scene(lambda t: (int(175 + 10 * t), int(178 + 10 * t), int(182 + 8 * t))).save(out + '/before.jpg', quality=90)
scene(lambda t: (int(250 - 20 * t), int(120 + 80 * t), int(90 + 60 * t))).save(out + '/after.png')
