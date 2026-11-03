"""
Zet een gedownloade receptfoto om naar public/recepten/<id>.webp (vierkant uitgesneden, 640x640).

  python3 -I scripts/import-recipe-image.py <bronbestand.png> <recept-id>

Daarna het id toevoegen aan src/lib/recipe-images.ts en `npx tsx scripts/missing-images.ts` draaien.
Het bronbestand blijft staan; de foto's zijn door AI gemaakt en worden altijd met "AI-afbeelding" getoond.
"""
import re
import sys
from pathlib import Path

from PIL import Image

if len(sys.argv) != 3:
    sys.exit(__doc__)
src, recipe_id = Path(sys.argv[1]), sys.argv[2]
if not re.fullmatch(r"[a-z0-9-]+", recipe_id):
    sys.exit("ongeldig recept-id")

image = Image.open(src).convert("RGB")
width, height = image.size
side = min(width, height)
left, top = (width - side) // 2, (height - side) // 2
image = image.crop((left, top, left + side, top + side)).resize((640, 640), Image.LANCZOS)

out = Path(__file__).resolve().parent.parent / "public" / "recepten" / f"{recipe_id}.webp"
image.save(out, "WEBP", quality=82, method=6)
print(f"{recipe_id}: {width}x{height} -> {out.stat().st_size // 1024} KB")
