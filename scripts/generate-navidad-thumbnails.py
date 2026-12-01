"""Build reproducible album thumbnails without altering the original artwork."""
from pathlib import Path
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parents[1]
event = ROOT / "cartas/colecciones/navidad-gamer"
legend = ROOT / "qa/design-system/legendary"
sources = [(p,event/"thumb"/p.name) for p in sorted((event/"arte").glob("*.webp"))]
assert len(sources)==20, len(sources)
sources += [(legend/n,legend/"thumb"/n) for n in ("navidadgamer.webp","frame.webp")]
before=after=0
for src,dst in sources:
    dst.parent.mkdir(parents=True,exist_ok=True)
    with Image.open(src) as im:
        image=ImageOps.exif_transpose(im)
        image.thumbnail((480,720),Image.Resampling.LANCZOS)
        image.save(dst,"WEBP",quality=82,method=6)
    with Image.open(dst) as check:
        assert check.width<=480 and check.height<=720
    before+=src.stat().st_size
    after+=dst.stat().st_size
    print(f"{src.name}: {src.stat().st_size} -> {dst.stat().st_size} bytes")
assert after<before, (before,after)
print(f"TOTAL {before} -> {after} bytes ({100*(1-after/before):.1f}% reduction)")
