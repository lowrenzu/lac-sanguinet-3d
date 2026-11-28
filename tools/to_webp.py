"""Convertit les orthophotos public/data/*.jpg en WebP (mêmes dimensions). Usage : python tools/to_webp.py [qualité]"""
import sys, pathlib
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
Q = int(sys.argv[1]) if len(sys.argv) > 1 else 80
tot_in = tot_out = 0
for jpg in sorted(pathlib.Path('public/data').glob('ortho*.jpg')):
    out = jpg.with_suffix('.webp')
    im = Image.open(jpg).convert('RGB')
    im.save(out, 'WEBP', quality=Q, method=6)
    a, b = jpg.stat().st_size, out.stat().st_size
    tot_in += a; tot_out += b
    print(f'{jpg.name:22s} {im.size[0]}x{im.size[1]}  {a/1e6:5.1f} Mo -> {b/1e6:5.1f} Mo')
print(f'TOTAL {tot_in/1e6:.1f} Mo -> {tot_out/1e6:.1f} Mo')
