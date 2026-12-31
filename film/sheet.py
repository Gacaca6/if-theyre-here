import glob
from PIL import Image
f = sorted(glob.glob('film/stills/*.jpg')); c = 3; W = Image.new('RGB', (c * 640, 360 * -(-len(f) // c)))
for i, p in enumerate(f): W.paste(Image.open(p).resize((640, 360), Image.LANCZOS), (i % c * 640, i // c * 360))
W.save('film/sheet.jpg', quality=86)
