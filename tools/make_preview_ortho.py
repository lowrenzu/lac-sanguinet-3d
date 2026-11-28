"""Génère public/data/ortho_wide_preview.webp (1024 px, ~250 Ko) pour le démarrage Express sur Internet,
sans modifier public/data/ortho_wide.webp (6,1 Mo).
"""
import pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'data'
SRC = ROOT / 'ortho_wide.webp'
DST = ROOT / 'ortho_wide_preview.webp'

im = Image.open(SRC).convert('RGB')
w, h = im.size
scale = 1024 / max(w, h)
nw, nh = round(w * scale), round(h * scale)
preview = im.resize((nw, nh), Image.Resampling.LANCZOS)
preview.save(DST, format='WEBP', quality=76, method=6)
print(f'{SRC.name}: {w}x{h} ({SRC.stat().st_size / 1024:.0f} Ko) -> {DST.name}: {nw}x{nh} ({DST.stat().st_size / 1024:.0f} Ko)')
