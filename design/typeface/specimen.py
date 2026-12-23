#!/usr/bin/env python3
"""Writes specimen.html from specimen/page.html, with the drawings and the glyph table read from the built font.
Usage: python specimen.py   (after build.py)"""
import base64, sys, unicodedata
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from source import letters
from source.grid import h, u, F, B
T = 377                                                  # the drawings use the Black cut, whose bar is the logo's

tt = TTFont(HERE / 'dist/HayzoDisplay-Black.ttf')
gs, cmap = tt.getGlyphSet(), tt.getBestCmap()


def drawing(glyph, title, lines, note, cut):
    """One glyph on the grid. cut = (x, y0, y1): where the diagonal and its golden rectangle stand."""
    pen = SVGPathPen(gs); gs[glyph].draw(pen)
    w, top, low, pad = gs[glyph].width, 1250, -780, 330
    left = (2150 - w) // 2
    o = [f'<svg viewBox="{-left} {-top} 2150 {top - low}" role="img" aria-label="{title}"><path class="ink" transform="scale(1 -1)" d="{pen.getCommands()}"/>']
    ys = [y for y, _ in lines]
    for i, (y, name) in enumerate(lines):
        o.append(f'<line class="g" x1="{-left}" x2="{w + left}" y1="{-y}" y2="{-y}"/>')
        if name:                                         # the name of the step below this line
            o.append(f'<text x="{w + left - 40}" y="{-(y + ys[i - 1]) / 2 + 34}" text-anchor="end">{name}</text>')
    x, y0, y1 = cut
    r = round((y1 - y0) / 1.618034)
    o.append(f'<path class="a" d="M{x} {-y0}H{x + r}V{-y1}H{x}Z M{x} {-y0}L{x + r} {-y1}"/></svg>')
    return f'<figure class="cons">{"".join(o)}<figcaption><b>{title}</b> {note}</figcaption></figure>'


CONS = ''.join([
    drawing('hah.init', 'حـ', [(0, ''), (T, 'uφ'), (F, 'u'), (B, 'uφ')], 'رأس وشريط وبينهما فراغ واحد. الضلع الراجع هو قطر المستطيل الذهبي.', (2 * u, 0, F)),
    drawing('zain.fina', 'ـز', [(-F, ''), (0, 'uφ²'), (T, 'uφ')], 'ينزل الذيل على القطر نفسه بطول uφ².', (116, -F, T)),
    drawing('a', 'a', [(0, ''), (T, 'uφ'), (F, 'u'), (B, 'uφ')], 'حرف الشعار اللاتيني، وجانبه الأيسر كله على القطر.', (116, 0, B)),
])

Z = '\u200d'
rows = []
for n, (cp, _, j, *_r) in letters.LETTERS.items():
    c = chr(cp)
    f = {'D': (c, c + Z, Z + c + Z, Z + c), 'R': (c, '', '', Z + c), 'U': (c, '', '', '')}[j]
    rows.append(f'<tr><th scope="row">{cp:04X}</th>' + ''.join(f'<td>{x}</td>' for x in f) + '</tr>')
half = (len(rows) + 1) // 2
head = '<thead><tr><th scope="col">الرمز</th><th scope="col">مفرد</th><th scope="col">أول</th><th scope="col">وسط</th><th scope="col">آخر</th></tr></thead>'
FORMS = ''.join(f'<table>{head}<tbody>{"".join(r)}</tbody></table>' for r in (rows[:half], rows[half:]))
cat = lambda c: unicodedata.category(chr(c))
groups = [
    ('التشكيل', [c for c in cmap if cat(c) == 'Mn']),
    ('الأرقام', [*range(0x660, 0x66A), *range(0x6F4, 0x6F7), *range(0x30, 0x3A)]),
    ('ترقيم وعملات', [c for c in cmap if cat(c)[0] in 'PS' and c < 0xFB50]),
    ('لاتيني', [c for c in cmap if cat(c) in ('Lu', 'Ll')]),
]
TABLE = ''
for name, cps in groups:
    TABLE += f'<h3>{name}</h3><ul class="glyphs" dir="ltr">' + ''.join(
        f'<li><b>{("ـ" if cat(c) == "Mn" else "") + chr(c).replace("&", "&amp;").replace("<", "&lt;")}</b><i>{c:04X}</i></li>' for c in sorted(cps)) + '</ul>'

page = (HERE / 'specimen/page.html').read_text()
body = base64.b64encode((HERE / 'specimen/plex-subset.woff2').read_bytes()).decode()
for k, v in {'PLEX': body, 'CONS': CONS, 'FORMS': FORMS, 'TABLE': TABLE, 'COUNT': str(len(tt.getGlyphOrder())), 'CPS': str(len(cmap))}.items():
    page = page.replace('{{' + k + '}}', v)
(HERE / 'specimen.html').write_text(page)
print('specimen.html', len(page), 'characters')
