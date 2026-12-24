"""Packs the font for download: python3 package.py  ->  public/downloads/hayzo-display.zip

Standard library only. The same input gives the same bytes, and nothing is compressed (woff2 already is), so the
site's tests can compare the archive with `dist/`.
"""
import zipfile
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE.parents[1] / 'public/downloads/hayzo-display.zip'
FILES = {
    'OFL.txt': HERE / 'OFL.txt',
    'README.md': HERE / 'README.md',
    'desktop/HayzoDisplay-Black.ttf': HERE / 'dist/HayzoDisplay-Black.ttf',
    'desktop/HayzoDisplay-Bold.ttf': HERE / 'dist/HayzoDisplay-Bold.ttf',
    'dist/hayzo-display.css': HERE / 'dist/hayzo-display.css',
    **{f'dist/{p.name}': p for p in sorted((HERE / 'dist').glob('*-*-*.woff2'))},
}

OUT.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_STORED) as z:
    for name, path in FILES.items():
        info = zipfile.ZipInfo(f'hayzo-display/{name}', (2026, 1, 1, 0, 0, 0))
        info.external_attr = 0o644 << 16
        z.writestr(info, path.read_bytes())
print(OUT, OUT.stat().st_size)
