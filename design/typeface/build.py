#!/usr/bin/env python3
"""Builds both cuts of Hayzo Display from source/. Usage: python build.py  (writes dist/ and specimen.html)."""
import os, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
import pathops
from source import grid, arabic, latin, marks, letters, signs, anchors, kerning, features
from source.grid import *

DIST = HERE / 'dist'


def outline(parts):
    """Union of all parts → clean integer contours, no overlaps, no needless points."""
    acc = pathops.Path()
    for part in parts:
        p = pathops.Path(fillType=pathops.FillType.EVEN_ODD)
        for c in part:
            p.moveTo(*c[0])
            for pt in c[1:]:
                p.lineTo(*pt)
            p.close()
        acc = pathops.op(acc, p, pathops.PathOp.UNION) if len(list(acc.segments)) else pathops.op(p, p, pathops.PathOp.UNION)
    out = []
    for c in acc.contours:
        pts = [(round(p[0][0]), round(p[0][1])) for v, p in c.segments if p]
        out.append(tidy(pts))
    return [c for c in out if len(c) > 2]


def tidy(pts):
    pts = [p for i, p in enumerate(pts) if p != pts[i - 1]]
    again = True
    while again and len(pts) > 2:
        again = False
        for i in range(len(pts)):
            (ax, ay), (bx, by), (cx, cy) = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
            area = abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay))
            base = max(abs(cx - ax), abs(cy - ay), 1)
            if area / base < 1.5:                       # within a rounding step of the line
                del pts[i]
                again = True
                break
    return pts


class Glyph:
    def __init__(s, name, w, parts, uni=(), anchors=None, kind='base'):
        s.name, s.w, s.parts, s.uni, s.anchors, s.kind = name, w, parts, list(uni), anchors or {}, kind


def place(form, jl, jr, extra_parts=()):
    """Side bearings on the free sides, the hidden overrun under a joining left side."""
    dx = 0 if jl else LSB
    parts = moved(list(form.parts) + list(extra_parts), dx)
    if jl:
        parts.append(bar(-OVER, 0, 0, T))
    return dx, form.w + dx + (0 if jr else RSB), parts


ALEF_SHORT = A - marks.HH - MG                          # a carrying alef + gap + hamza = A


def small_tah(cx, y):
    return moved([ring(0, 0, 466, 377, g, g, 466 - g, u), bar(0, 0, g, 466)], cx - u, y)


def wasla(cx, y):
    return moved([bar(0, 0, F, g), ring(F - 377, 0, F, 377, F - u, g, F - g, u)], cx - F // 2, y)


CROWN = {
    'hamza_on_alef': lambda x, y: marks.hamza(x, y),
    'madda_on_alef': lambda x, y: moved(marks.madda(), x, y),
    'wasla_on_alef': lambda x, y: wasla(x, y),
}


def arabic_glyphs():
    out = []
    for name, (cp, sk, joining, up, down, other) in letters.LETTERS.items():
        for f in letters.FORMS[joining]:
            jl, jr = letters.JOIN[f]
            fm = sk(jl, jr, ALEF_SHORT) if other in CROWN else sk(jl, jr, True) if other == 'second_flag' \
                else sk(jl, jr, T + c + e) if name == 'tcheh' else sk(jl, jr)
            ext = []
            (tx, ty), (bx, by) = fm.top, fm.bot
            n = down
            if down == 'yeh':
                n = 2 if jl else 0
            if other in CROWN:
                ext += CROWN[other](tx, ALEF_SHORT + MG)
            if other == 'hamza_below':
                ext += marks.hamza(bx, by - MG - marks.HH)
            if other == 'hamza':
                ext += marks.hamza(tx, ty + MG)
            if other == 'small_tah':
                ext += small_tah(tx, ty + g)
            if up:
                x, y = fm.da or fm.top
                ext += dots(up, x, y + DG)
                if name in ('zain', 'jeh'):
                    tx = x
            if n:
                if 'inside' in fm.extra and n == 1:
                    ext += [dot(*fm.extra['inside'])]
                else:
                    x, y = fm.db or fm.bot
                    ext += dots(n, x, y - DG, below=True)
            dx, w, ps = place(fm, jl, jr, ext)
            out.append(Glyph(name if f == 'isol' else f'{name}.{f}', w, ps, [cp] if f == 'isol' else [],
                             {'top': tx + dx, 'bot': bx + dx, 'floor': fm.extra.get('floor'), 'dotted': (bool(up), bool(n))}))
    for alef, crown in (('alef', None), ('alefhamza', 'hamza_on_alef'), ('alefhamzab', None), ('alefmadda', 'madda_on_alef'), ('alefwasla', 'wasla_on_alef')):
        for f in ('isol', 'fina'):
            jr = f == 'fina'
            fm = arabic.lam_alef(False, jr, ALEF_SHORT if crown else None)
            tx, bx, lx = fm.top[0], fm.bot[0], fm.extra['lam'][0]
            ext = []
            if crown:                                    # the crown keeps clear of the stem of lam
                room = lx - T // 2 - MG
                half = max(x for p in CROWN[crown](0, 0) for c_ in p for x, _ in c_)
                ext += CROWN[crown](min(tx, room - half), ALEF_SHORT + MG)
            if alef == 'alefhamzab':
                ext += marks.hamza(tx, -MG - marks.HH)
            dx, w, ps = place(fm, False, jr, ext)
            out.append(Glyph(f'lam_{alef}' + ('.fina' if jr else ''), w, ps, [], {'alef': tx + dx, 'lam': lx + dx}, 'liga'))
    out.append(Glyph('tatweel', F, [bar(-OVER, 0, F, T)], [0x0640], {'top': F // 2, 'bot': F // 2}))
    return out


def mark_glyphs():
    return [Glyph(name, 0, parts, [cp], {'side': 1 if pos == 'top' else -1}, 'mark') for name, (cp, pos, parts) in marks.MARKS.items()]


def anchor(glyphs, shapes):
    """Measures one anchor per letter and mark → x.on = {mark: (x, y)} (a pair of these for lam-alef)."""
    ms = [m for m in glyphs if m.kind == 'mark']
    facing = {m.name: anchors.profile(shapes[m.name], -m.anchors['side']) for m in ms}
    alone = dict(facing)
    far = {m.name: max(p[1] * m.anchors['side'] for c_ in shapes[m.name] for p in c_) for m in ms}
    # a shadda is placed with room for the widest vowel that may stand on it
    lift = far['shadda'] + MG
    facing['shadda'] = dict(facing['shadda'])
    for m in ms:
        if m.anchors['side'] == 1 and m.name != 'shadda':
            for k, y in alone[m.name].items():
                facing['shadda'][k] = min(facing['shadda'].get(k, 9999), y + lift)
    for x in glyphs:
        if x.kind == 'mark':
            x.on = {m.name: (0, m.anchors['side'] * (far[x.name] + max(MF, MG - round(sum(abs(y) for y in alone[m.name].values()) / len(alone[m.name]))))) for m in ms if m.anchors['side'] == x.anchors['side']}
        if x.kind not in ('base', 'liga') or not x.anchors:
            continue
        cs = shapes[x.name]
        plain = {s_: anchors.profile(cs, s_) for s_ in (1, -1)}
        # over dots a mark keeps the full distance, so that the dots stay with their letter
        dotted = dict(zip((1, -1), x.anchors.get('dotted', (False, False))))
        grown = {s_: anchors.grow(plain[s_], s_, max(MF, DM) if dotted[s_] else MF) for s_ in (1, -1)}
        close = {s_: anchors.grow(plain[s_], s_, g) for s_ in (1, -1)}
        lo, hi = min(p[0] for c_ in cs for p in c_) - 40, max(p[0] for c_ in cs for p in c_) + 40

        if x.name in ('reh.fina', 'zain.fina', 'jeh.fina', 'rreh.fina'):
            hi -= 194                                    # short letters: leave room for the dots of the letter before
        if x.name in ('lam', 'lam.fina'):
            lo -= 400                                    # a word always ends here, so the mark may stand over the bowl

        def fix(m, x0, lo, hi, floor=None):
            s_ = m.anchors['side']
            # in the logo the shadda of «حيّز» stands g above the tooth, not u: that one pair is kept
            field = close if m.name == 'shadda' and x.name == 'yeh.medi' else grown
            if field is close:
                return x0, round(max(plain[1].values())) + g
            if x.name in ('reh', 'zain', 'jeh', 'rreh') and s_ == 1:
                hi, wide = hi - 130, 320                 # the letter before may be an alef
            else:
                wide = 192
            if s_ == -1 and hi is not None and x.kind == 'base' and not x.name.endswith(('.medi', '.fina')):
                hi -= 185                                # the letter before may have a tail
            return anchors.settle(field[s_], plain[s_], facing[m.name], alone[m.name], x0, s_, lo, hi, floor if s_ == 1 else None, *((999, 0.4) if floor and x.name.startswith('lam') else (wide, 1)))
        if x.kind == 'base':
            x.on = {m.name: fix(m, x.anchors['top' if m.anchors['side'] == 1 else 'bot'], lo, hi, x.anchors.get('floor')) for m in ms}
        else:
            al, lam = x.anchors['alef'], x.anchors['lam']
            half = marks.VW // 2
            x.on = [{}, {}]
            for m in ms:
                ks = sorted(alone[m.name])
                a_, b_ = ks[0] * anchors.STEP, ks[-1] * anchors.STEP
                # each stem keeps its marks on its own side of the gap between the two
                xl = max(lam, al + half + MG - a_)
                xa = min(al, lam - half - MG - b_)
                x.on[0][m.name] = fix(m, xl if m.anchors['side'] == 1 else lam, None, None)
                x.on[1][m.name] = fix(m, xa if m.anchors['side'] == 1 else al - 100, None, None)


def latin_glyphs():
    out = []
    for ch, (w, parts) in {**latin.lower(), **latin.upper()}.items():
        out.append(Glyph(ch, LSB + w + RSB, moved(parts, LSB), [ord(ch)], {}, 'latin'))
    for i, (n, (w, parts)) in enumerate(latin.figures().items()):
        out.append(Glyph(n, LSB + w + RSB, moved(parts, LSB), [0x30 + i], {}, 'latin'))
    # figure zero with a stroke, for codes: font-feature-settings 'zero'
    w, parts = latin.figures()['zero']
    d = round(0.4 * T)
    slash = cut((w - d - run(E := AL - 2 * T)) // 2, T, T + E, d)
    out.append(Glyph('zero.slash', LSB + w + RSB, moved(parts + [slash], LSB), [], {}, 'latin'))
    ar = latin.arabic_figures()
    adv = latin.DW + u                                # all Eastern figures share one advance
    names = list(ar)
    for n in names:
        w, parts = ar[n]
        uni = [0x660 + names.index(n)] if n.endswith('_ar') else []
        d = {'zero': 0, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9}[n[:-3]]
        if n.endswith('_fa') or d not in (4, 5, 6):
            uni.append(0x6F0 + d)
        out.append(Glyph(n, adv, moved(parts, (adv - w) // 2), uni, {}, 'latin'))
    for name, (codes, w, parts) in signs.signs().items():
        out.append(Glyph(name, LSB + w + RSB, moved(parts, LSB), codes, {}, 'sign'))
    for ch, b, w, parts in signs.accented():
        x = Glyph(f'uni{ord(ch):04X}', LSB + w + RSB, moved(parts, LSB), [ord(ch)], {}, 'latin')
        x.like = b
        out.append(x)
    # proportional forms of the two figures that are narrow by nature
    for n in ('one_ar', 'zero_ar'):
        out.append(Glyph(n + '.pnum', LSB + T + RSB, moved(ar[n][1], LSB - (latin.DW - T) // 2), [], {}, 'latin'))
    for name, codes, w in (('space', (0x20, 0xA0), F), ('thinspace', (0x2009, 0x202F), u), ('zerowidth', (0x200B, 0x200C, 0x200D, 0x200E, 0x200F, 0x061C, 0x2060, 0x2066, 0x2067, 0x2068, 0x2069, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0xFEFF), 0)):
        out.append(Glyph(name, w, [], codes, {}, 'sign'))
    return out


def presentation_forms(glyphs):
    """Text pasted from PDFs often holds U+FB50-FEFC. Point them at the same drawings."""
    import unicodedata
    by_cp = {cp: n for n, (cp, *_r) in letters.LETTERS.items()}
    tags = {'<isolated>': '', '<initial>': '.init', '<medial>': '.medi', '<final>': '.fina'}
    index = {x.name: x for x in glyphs}
    for cp in list(range(0xFB50, 0xFDFF)) + list(range(0xFE80, 0xFEFD)):
        d = unicodedata.decomposition(chr(cp)).split()
        if len(d) == 2 and int(d[1], 16) in by_cp:
            n = by_cp[int(d[1], 16)] + tags[d[0]]
        elif len(d) == 3 and d[1] == '0644' and int(d[2], 16) in by_cp:
            n = 'lam_' + by_cp[int(d[2], 16)] + tags[d[0]]
        else:
            continue
        if n in index:
            index[n].uni.append(cp)


def notdef():
    return Glyph('.notdef', LSB + W + RSB, moved([ring(0, 0, W, AL, h, h, W - h, AL - h)], LSB))


def all_glyphs():
    out = [notdef()] + latin_glyphs() + arabic_glyphs() + mark_glyphs()
    presentation_forms(out)
    return out


def compile_font(glyphs, out):
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    fb = FontBuilder(UPM, isTTF=True)
    order = [x.name for x in glyphs]
    assert len(set(order)) == len(order)
    fb.setupGlyphOrder(order)
    cmap = {}
    for x in glyphs:
        for c in x.uni:
            assert c not in cmap, hex(c)
            cmap[c] = x.name
    fb.setupCharacterMap(cmap)
    gl, hm, ys, shapes = {}, {}, [], {}
    for x in glyphs:
        pen = TTGlyphPen(None)
        cs = shapes[x.name] = outline(x.parts)
        for c in cs:
            pen.moveTo(c[0]); [pen.lineTo(p) for p in c[1:]]; pen.closePath()
        gl[x.name] = pen.glyph()
        xs = [p[0] for c in cs for p in c] or [0]
        ys += [p[1] for c in cs for p in c]
        hm[x.name] = (x.w, min(xs))
    anchor(glyphs, shapes)
    fb.setupGlyf(gl)
    fb.setupHorizontalMetrics(hm)
    asc, desc = features.METRICS
    fb.setupHorizontalHeader(ascent=asc, descent=-desc, lineGap=0)
    fb.setupNameTable(features.names(grid.CUT), mac=False)
    fb.setupOS2(version=4, xAvgCharWidth=round(sum(x.w for x in glyphs if x.w) / len([x for x in glyphs if x.w])), sTypoAscender=asc, sTypoDescender=-desc, sTypoLineGap=0, usWinAscent=asc, usWinDescent=desc,
                sxHeight=B, sCapHeight=AL, usWeightClass=900 if grid.CUT == 'Black' else 700, fsType=0, achVendID='HAYZ', fsSelection=(0x40 if grid.CUT == 'Black' else 0x20) | 0x80,
                ulCodePageRange1=(1 << 0) | (1 << 6), yStrikeoutPosition=F, yStrikeoutSize=g)
    fb.setupPost(underlinePosition=-u, underlineThickness=g)
    fb.addOpenTypeFeatures(features.text(glyphs) + '\n' + kerning.text(glyphs, shapes))
    fb.font['OS/2'].recalcUnicodeRanges(fb.font)
    fb.font['head'].macStyle = 0 if grid.CUT == 'Black' else 1
    fb.font['head'].created = fb.font['head'].modified = 3850000000       # fixed: same input, same bytes
    fb.font['head'].fontRevision = 0.1
    fb.font.recalcTimestamp = False
    fb.font['hhea'].caretOffset = 0
    from fontTools.ttLib import newTable
    from fontTools.ttLib.tables.ttProgram import Program
    prep = newTable('prep'); prep.program = Program(); prep.program.fromAssembly(['PUSHW[]', '511', 'SCANCTRL[]', 'PUSHB[]', '4', 'SCANTYPE[]'])
    fb.font['prep'] = prep                               # no hinting, only smart drop-out control
    gasp = newTable('gasp'); gasp.gaspRange = {0xFFFF: 0x000F}; fb.font['gasp'] = gasp
    fb.font.save(out)
    return fb.font


RANGES = {
    'arabic': 'U+0600-06FF, U+200B-200F, U+202A-202E, U+2060-2069, U+FB50-FDFF, U+FE70-FEFF',
    'latin': 'U+0020-017F, U+2009-200A, U+2010-2027, U+202F, U+2039-203A, U+20AC, U+2122, U+2212',
}


def web(ttf):
    """The whole font and its two subsets as woff2."""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    f = TTFont(ttf, recalcTimestamp=False)
    f.flavor = 'woff2'
    f.save(ttf.with_suffix('.woff2'))
    for name, ranges in RANGES.items():
        cps = subset.parse_unicodes(ranges.replace('U+', '').replace(' ', ''))
        o = subset.Options(layout_features=['*'], flavor='woff2', notdef_outline=True, name_IDs=['*'], recalc_timestamp=False)
        f = subset.load_font(str(ttf), o)
        s = subset.Subsetter(o)
        s.populate(unicodes=[c for c in cps if c in f.getBestCmap()])
        s.subset(f)
        subset.save_font(f, str(ttf.with_name(f'{ttf.stem}-{name}.woff2')), o)


def css():
    out = ['/* Generated by build.py. Two cuts; the browser downloads only the scripts a page uses. */']
    for cut, weight in (('Bold', 700), ('Black', 900)):
        for name, ranges in RANGES.items():
            out.append(f"""@font-face {{
  font-family: 'Hayzo Display';
  font-weight: {weight};
  font-style: normal;
  font-display: swap;
  src: url('./HayzoDisplay-{cut}-{name}.woff2') format('woff2');
  unicode-range: {ranges};
}}""")
    (DIST / 'hayzo-display.css').write_text('\n'.join(out) + '\n')


def main():
    if 'HZ_CUT' not in os.environ:                       # one clean process per cut
        import subprocess
        DIST.mkdir(exist_ok=True)
        for cut in ('Bold', 'Black'):
            subprocess.run([sys.executable, '-B', __file__], env={**os.environ, 'HZ_CUT': cut}, check=True)
        css()
        subprocess.run([sys.executable, '-B', str(HERE / 'specimen.py')], check=True)
        return
    ttf = DIST / f'HayzoDisplay-{grid.CUT}.ttf'
    f = compile_font(all_glyphs(), ttf)
    web(ttf)
    print(f'{ttf.name}: {len(f.getGlyphOrder())} glyphs, {len(f.getBestCmap())} code points, {ttf.stat().st_size} bytes')


if __name__ == '__main__':
    main()
