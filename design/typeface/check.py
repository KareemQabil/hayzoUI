#!/usr/bin/env python3
"""Checks both cuts and stops with exit code 1 on any failure. Usage: python check.py  (after build.py)"""
import os, re, subprocess, sys, unicodedata
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True

if 'HZ_CUT' not in os.environ:
    bad = [c for c in ('Bold', 'Black') if subprocess.run([sys.executable, '-B', __file__], env={**os.environ, 'HZ_CUT': c}).returncode]
    print('\nRESULT:', 'FAILED in ' + ', '.join(bad) if bad else 'all checks passed in both cuts')
    sys.exit(1 if bad else 0)

import pathops
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from source import grid, letters, marks, arabic
from source.grid import *

PATH = HERE / 'dist' / f'HayzoDisplay-{grid.CUT}.ttf'
tt = TTFont(PATH)
cmap, order, gs, hmtx = tt.getBestCmap(), tt.getGlyphOrder(), tt.getGlyphSet(), tt['hmtx']
font = hb.Font(hb.Face(hb.Blob.from_file_path(str(PATH))))
fails = 0
print(f'\n== {PATH.name}')


def report(name, problems, n):
    global fails
    problems = list(problems)
    print(f"{'PASS' if not problems else 'FAIL'}  {name} ({n})" + (f' — {len(problems)} problems' if problems else ''), flush=True)
    for p in problems[:14]:
        print('      ', p)
    fails += bool(problems)


def shape(text, features=None):
    b = hb.Buffer(); b.add_str(text); b.guess_segment_properties()
    hb.shape(font, b, features or {})
    return [(order[i.codepoint], p.x_advance, p.x_offset, p.y_offset, i.cluster) for i, p in zip(b.glyph_infos, b.glyph_positions)]


def placed(text):
    x, out = 0, []
    for nm, adv, dx, dy, cl in shape(text):
        if OUT[nm]: out.append((nm, x + dx, dy, cl))
        x += adv
    return out


def contours(name):
    pen = DecomposingRecordingPen(gs); gs[name].draw(pen)
    out = []
    for op, a in pen.value:
        if op == 'moveTo': out.append([a[0]])
        elif op == 'lineTo': out[-1].append(a[0])
        elif op != 'closePath': raise SystemExit(f'{name}: unexpected {op}')
    return out


OUT = {n: contours(n) for n in order}


def path(cs, dx=0, dy=0):
    p = pathops.Path()
    for c in cs:
        p.moveTo(c[0][0] + dx, c[0][1] + dy)
        for x, y in c[1:]: p.lineTo(x + dx, y + dy)
        p.close()
    return p


def area(p): return abs(pathops.simplify(p, fix_winding=True).area) if len(list(p.segments)) else 0
def common(a, b): return area(pathops.op(a, b, pathops.PathOp.INTERSECTION))


SEG = {n: [(*p, *q) for c in cs for p, q in zip(c, c[1:] + c[:1])] for n, cs in OUT.items()}


def gap(a, b):
    """Real distance between two placed outlines (0 when they touch or overlap)."""
    (na, ax, ay, _), (nb, bx, by, _) = a, b
    d = gap_seg(na, nb, bx - ax, by - ay)
    return 0 if d < 60 and common(path(OUT[na], ax, ay), path(OUT[nb], bx, by)) > 1 else d


def gap_seg(na, nb, ox, oy):
    best = 1e9
    def pt(px, py, x0, y0, x1, y1):
        dx, dy = x1 - x0, y1 - y0
        t = max(0, min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy)))
        return (px - x0 - t * dx) ** 2 + (py - y0 - t * dy) ** 2
    for s in SEG[na]:
        sx0, sx1 = min(s[0], s[2]), max(s[0], s[2]); sy0, sy1 = min(s[1], s[3]), max(s[1], s[3])
        for r in SEG[nb]:
            r0, r1, r2, r3 = r[0] + ox, r[1] + oy, r[2] + ox, r[3] + oy
            fx = max(min(r0, r2) - sx1, sx0 - max(r0, r2), 0); fy = max(min(r1, r3) - sy1, sy0 - max(r1, r3), 0)
            if fx * fx + fy * fy >= best: continue
            best = min(best, pt(s[0], s[1], r0, r1, r2, r3), pt(s[2], s[3], r0, r1, r2, r3), pt(r0, r1, *s), pt(r2, r3, *s))
    return best ** .5


# 1 ---- coverage
need = set(range(0x20, 0x7F)) | set(range(0x621, 0x63B)) | set(range(0x640, 0x656)) | set(range(0x660, 0x66E)) | set(range(0x6F0, 0x6FA))
need |= {0x60C, 0x61B, 0x61F, 0x670, 0x671, 0x67E, 0x686, 0x698, 0x6A4, 0x6A9, 0x6AF, 0x6CC, 0x679, 0x688, 0x691, 0x6BA, 0x6BE, 0x6C1, 0x6D2, 0x6D4, 0x6D5}
need |= {ord(c) for c in 'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝßàáâãäåæçèéêëìíîïñòóôõöøùúûüýÿŒœŠšŽžŸıČč«»‹›“”‘’‚„–—…•·×÷±−°©®™€£¥¢¡¿\u00a0\u202f\u200c\u200d\u200e\u200f\u2066\u2067\u2068\u2069'}
report('every required code point is mapped', [f'U+{c:04X} {unicodedata.name(chr(c), "")}' for c in sorted(need) if c not in cmap], len(need))
report('no mapped glyph is empty', [n for n in order if not OUT[n] and n not in {'space', 'thinspace', 'zerowidth'}], len(order))

# 2 ---- shaping
Z = '\u200d'
bad, n = [], 0
for name, (cp, _, joining, *_r) in letters.LETTERS.items():
    for f in letters.FORMS[joining]:
        jl, jr = letters.JOIN[f]
        got = [g_[0] for g_ in shape((Z if jr else '') + chr(cp) + (Z if jl else '')) if g_[0] not in ('zerowidth', 'space')]
        n += 1
        if got != [name if f == 'isol' else f'{name}.{f}']: bad.append(f'{chr(cp)} {f}: {got}')
report('every letter takes the right form in every position', bad, n)
bad, n = [], 0
for a, name in zip('اأإآٱ', ('alef', 'alefhamza', 'alefhamzab', 'alefmadda', 'alefwasla')):
    for t, w in ((f'ل{a}', f'lam_{name}'), (f'بل{a}', f'lam_{name}.fina'), (f'لَ{a}', f'lam_{name}'), (f'لّ{a}ً', f'lam_{name}')):
        n += 1
        if w not in [x[0] for x in shape(t)]: bad.append(f'{t} → {[x[0] for x in shape(t)]}')
for dec, com in (('ا\u0654', 'أ'), ('ا\u0655', 'إ'), ('ا\u0653', 'آ'), ('و\u0654', 'ؤ'), ('ي\u0654', 'ئ'), ('ى\u0654', 'ئ'), ('ی\u0654', 'ئ')):
    for pre, post in (('', ''), ('ب', ''), ('ب', 'ب')):
        n += 1
        if [x[0] for x in shape(pre + dec + post)] != [x[0] for x in shape(pre + com + post)]: bad.append(f'U+{ord(dec[0]):04X}+hamza in {pre}_{post}')
report('lam-alef ligatures and decomposed hamza', bad, n)

# 3 ---- joins
bad, n = [], 0
def edge(cs, x, y0, y1):
    return any({p, q} == {(x, y0), (x, y1)} for c in cs for p, q in zip(c, c[1:] + c[:1]))
joined = [(nm if f == 'isol' else f'{nm}.{f}', *letters.JOIN[f]) for nm, v in letters.LETTERS.items() for f in letters.FORMS[v[2]]]
joined += [('tatweel', True, True)] + [(f'lam_{a}.fina', False, True) for a in ('alef', 'alefhamza', 'alefhamzab', 'alefmadda', 'alefwasla')]
for nm, jl, jr in joined:
    cs, w = OUT[nm], hmtx[nm][0]
    if jl:
        n += 1
        if not edge(cs, -OVER, 0, T): bad.append(f'{nm}: left edge is not x={-OVER}, y 0..{T}')
    if jr:
        n += 1
        if not edge(cs, w, 0, T): bad.append(f'{nm}: right edge is not x={w}, y 0..{T}')
        if common(path(cs), path([[(w - OVER, 0), (w, 0), (w, T), (w - OVER, T)]])) < OVER * T - 1: bad.append(f'{nm}: band does not cover the overrun')
report('joining edges coincide: band 0..T, same height, overrun hidden', bad, n)

# 4 ---- outlines
bad = []
def crosses(a, b, c, d):
    o = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return o(a, b, c) * o(a, b, d) < 0 and o(c, d, a) * o(c, d, b) < 0
for nm, cs in OUT.items():
    segs = [(p, q) for c in cs for p, q in zip(c, c[1:] + c[:1])]
    if any(len(c) < 3 or len(set(c)) != len(c) for c in cs): bad.append(f'{nm}: degenerate contour')
    if any(crosses(*segs[i], *segs[j]) for i in range(len(segs)) for j in range(i + 1, len(segs))): bad.append(f'{nm}: contours intersect')
    signed = sum((p[0] * q[1] - q[0] * p[1]) / 2 for p, q in segs)
    if cs and abs(area(pathops.simplify(path(cs), fix_winding=False)) - abs(signed)) > 60: bad.append(f'{nm}: overlapping contours')
report('contours are closed, simple and do not overlap', bad, len(OUT))

# 5 ---- grid
MIRROR = {'x', 'X', 'N', 'B', 'C', 'D', 'G', 'O', 'P', 'Q', 'R', 'S', 'two', 'eight', 'dollar', 'euro', 'copyright', 'registered', 'multiply', 'backslash', 'asciicircum', 'guilsinglleft', 'guilsinglright', 'guillemotleft', 'guillemotright', 'parenleft', 'parenright', 'grave', 'less', 'greater'}
MIRROR |= {f'uni{ord(c):04X}' for c in 'ÀÈÌÒÙàèìòùŒØÇÓÔÖÕŠČÑ'}
bad = []
for nm, cs in OUT.items():
    for c in cs:
        for (x0, y0), (x1, y1) in zip(c, c[1:] + c[:1]):
            dx, dy = x1 - x0, y1 - y0
            if dx and dy:
                if nm in marks.MARKS and abs(abs(dy) - abs(dx) / PHI) <= 2 and dx * dy > 0: continue      # the diagonal on its side
                if abs(abs(dx) - abs(dy) / PHI) > 2: bad.append(f'{nm}: slope {dy}/{dx}')
                elif dx * dy < 0 and nm not in MIRROR: bad.append(f'{nm}: mirrored diagonal')
report('every edge is horizontal, vertical or the φ diagonal', bad, len(OUT))
levels = {0, T, S, B, A, AL, -T, F, arabic.H2, -D, T - D, -DB, T - DB, T - DB + u, -D - g, grid.c, grid.c - T, T - D + grid.c}
bad = []
for nm, v in letters.LETTERS.items():
    if v[3] or v[4] or v[5] or nm == 'kaf': continue
    for f in letters.FORMS[v[2]]:
        k = nm if f == 'isol' else f'{nm}.{f}'
        for q_ in OUT[k]:
            for p, q in zip(q_, q_[1:] + q_[:1]):
                if p[1] == q[1] and abs(p[0] - q[0]) > g and min(abs(p[1] - l) for l in levels) > 1: bad.append(f'{k}: y={p[1]}')
report('bars of the Arabic letters lie on the levels of the grid', sorted(set(bad)), 'undotted letters')

# 6 ---- marks: real distances over shaped text
MK = {n_: chr(v[0]) for n_, v in marks.MARKS.items() if n_ not in ('hamzaabove', 'hamzabelow', 'maddah')}
stacks = {**{k: (k,) for k in MK}, **{f'shadda+{k}': ('shadda', k) for k in MK if k not in ('shadda', 'sukun')}}
top_seen, low_seen = (0, ''), (0, '')
bases = [(f'{chr(v[0])} {f}', (Z if letters.JOIN[f][1] else '') + chr(v[0]), Z if letters.JOIN[f][0] else '') for nm, v in letters.LETTERS.items() for f in letters.FORMS[v[2]]]
bases += [(f'lam of {p}ل{a}', p + 'ل', a) for a in 'اأإآ' for p in ('', 'ب')] + [(f'alef of {p}ل{a}', p + 'ل' + a, '') for a in 'اأإآ' for p in ('', 'ب')]
bad, gaps, own = [], [], []
def dots_of(nm):
    """The contours of a glyph that are its dots."""
    return [i for i, c_ in enumerate(OUT[nm]) if len(c_) == 4 and max(p[0] for p in c_) - min(p[0] for p in c_) == DOT == max(p[1] for p in c_) - min(p[1] for p in c_)]
for nm in OUT:
    for part in ('dots', 'letter'): SEG[nm + '#' + part] = []
    sq = dots_of(nm) if nm.split('.')[0] in letters.LETTERS and (letters.LETTERS[nm.split('.')[0]][3] or letters.LETTERS[nm.split('.')[0]][4]) else []
    for i, c_ in enumerate(OUT[nm]):
        k = nm + ('#dots' if i in sq else '#letter')
        SEG[k] += [(*p, *q) for p, q in zip(c_, c_[1:] + c_[:1])]
for label, pre, post in bases:
    for sn, st in stacks.items():
        ink = placed(pre + ''.join(MK[s] for s in st) + post)
        body, ms = [q for q in ink if q[0] not in marks.MARKS], [q for q in ink if q[0] in marks.MARKS]
        if len(ms) != len(st): bad.append(f'{label} {sn}: {len(ms)} marks'); continue
        for i, m in enumerate(ms):
            ys = [p[1] + m[2] for c_ in OUT[m[0]] for p in c_]
            top_seen, low_seen = max(top_seen, (max(ys), f'{label} {sn}')), min(low_seen, (min(ys), f'{label} {sn}'))
            for o in body + ms[i + 1:]:
                d = gap(m, o)
                logo = m[0] == 'shadda' and o[0] == 'yeh.medi'          # the logo's own distance, g
                gaps.append((d, f'{label} + {sn}: {m[0]} – {o[0]}' + (' (as in the logo)' if logo and MF > g else '')))
                if o[0] not in marks.MARKS and SEG[o[0] + '#dots']:
                    inner = [gap_seg(o[0] + '#dots', o[0] + '#letter', 0, 0)]
                    dm = gap_seg(m[0], o[0] + '#dots', o[1] - m[1], o[2] - m[2])
                    own.append((dm - inner[0], f'{label} + {sn}: letter–dot {inner[0]:.0f}, dot–{m[0]} {dm:.0f}'))
                if d < (g if logo and MF > g else MF) - 4: bad.append(f'{label} {sn}: {m[0]} is {d:.0f} from {o[0]}')
report(f'marks: at least {MF} ({MF / u:.2f} u) clear of letter, dots and other marks', bad, len(gaps))
print('       ten smallest gaps:'); [print(f'         {d:4.0f} = {d / u:.2f} u  {t}') for d, t in sorted(gaps)[:10]]
report('a dot is nearer to its letter than to any mark', [t for d, t in sorted(own) if d <= 0], len(own))
print('       smallest margin:', min(own)[1])

# marks against the neighbouring letters and their marks
reps = 'بتحخدذرزسشصطعغفقكلمنهويا'
near, SH = [], '\u0651'
for x in reps:
    for y in reps:
        for mx, my in (('َ', 'ٌ'), ('', 'ٌّ'), ('ِ', 'ٍ'), ('ُ', 'ُ'), ('َّ', 'َ'), ('َ', 'َّ'), ('ِ', 'ِ'), ('ُّ', '')):
            if x == y == 'ا' or (x == 'ا' and SH in mx) or (y == 'ا' and (SH in my or my in ('ٌ', 'ٍ'))): continue      # not Arabic: alef after alef; a bare alef with shadda, dammatan or kasratan
            t = x + mx + y + my
            ink = placed('م' + t)
            for i, a in enumerate(ink):
                if a[0] not in marks.MARKS: continue
                for b_ in ink:
                    if b_[3] != a[3] and (b_[0] not in marks.MARKS or b_[3] > a[3]) and not b_[0].startswith('lam_'):
                        near.append((gap(a, b_), f'م{t}: {a[0]} – {b_[0]}'))
floor = 0.6 * u
report(f'marks: at least {floor:.0f} (0.6 u) clear of the neighbouring letters and their marks', [f'{d:.0f} {t}' for d, t in sorted(near) if d < floor - 2], len(near))
print('       ten smallest gaps:'); [print(f'         {d:4.0f} = {d / u:.2f} u  {t}') for d, t in sorted(near)[:10]]

# 7 ---- metrics
h_, o = tt['hhea'], tt['OS/2']
ys = [p[1] for cs in OUT.values() for q_ in cs for p in q_]
hi, lo = max(max(ys), top_seen[0]), min(min(ys), low_seen[0])
bad = [] if h_.ascent >= hi and -h_.descent >= -lo else [f'ink {lo:.0f}..{hi:.0f} against {h_.descent}..{h_.ascent}']
bad += [] if (h_.ascent, h_.descent) == (o.sTypoAscender, o.sTypoDescender) == (o.usWinAscent, -o.usWinDescent) else ['hhea, typo and win metrics differ']
report('nothing is clipped by the vertical metrics', bad, f'highest {hi:.0f}: {top_seen[1]}; lowest {lo:.0f}: {low_seen[1]}; line {(h_.ascent - h_.descent) / UPM:.2f} em')

# 8 ---- figures
for label, s_ in (('Latin', '0123456789'), ('Arabic-Indic', '٠١٢٣٤٥٦٧٨٩'), ('Extended', '۰۱۲۳۴۵۶۷۸۹')):
    adv = {hmtx[cmap[ord(q_)]][0] for q_ in s_}
    report(f'{label} figures are tabular', [] if len(adv) == 1 else [adv], 10)
report('extended 4 5 6 have their own shapes', [a_ for a_, b_ in zip('٤٥٦', '۴۵۶') if cmap[ord(a_)] == cmap[ord(b_)]], 3)

# 9 ---- the logo
if grid.CUT == 'Black':
    svg = (HERE.parent / 'brand' / 'lockup-horizontal-bilingual-ink.svg').read_text()
    subs = []
    for d_ in re.findall(r' d="([^"]+)"', svg):
        for sub in re.findall(r'M[^Z]+Z', d_):
            pts, x, y = [], 0, 0
            for op, a in re.findall(r'([MLHV])([^MLHVZ]+)', sub):
                v = [float(t) for t in a.replace(',', ' ').split()]
                if op == 'H': x = v[0]
                elif op == 'V': y = v[0]
                else: x, y = v[:2]
                pts.append((x, y))
                for i in range(2, len(v), 2): x, y = v[i], v[i + 1]; pts.append((x, y))
            subs.append(pts)
    def union(ps):
        acc = None
        for q in ps:
            acc = q if acc is None else pathops.op(acc, q, pathops.PathOp.UNION)
        return acc
    k = u / 10
    for word, x0, x1 in (('حيّز', -1, 144), ('hayzo', 296, 584)):
        logo = union([path([[(x * k, (110.9017 - y) * k) for x, y in q]]) for q in subs if min(p[0] for p in q) > x0 and max(p[0] for p in q) < x1])
        mine = union([path(OUT[nm], dx, dy) for nm, dx, dy, _ in placed(word)])
        def corners(p, dx=0):
            """Corners of an outline, without points that lie on a straight edge."""
            out = []
            for q in p.contours:
                c_ = [(v[0][0] + dx, v[0][1]) for _, v in q.segments if v]
                c_ = [v for i, v in enumerate(c_) if abs(v[0] - c_[i - 1][0]) + abs(v[1] - c_[i - 1][1]) > 1]
                for i, v in enumerate(c_):
                    a_, b_ = c_[i - 1], c_[(i + 1) % len(c_)]
                    if abs((v[0] - a_[0]) * (b_[1] - a_[1]) - (v[1] - a_[1]) * (b_[0] - a_[0])) > 3 * (abs(b_[0] - a_[0]) + abs(b_[1] - a_[1])): out.append(v)
            return out
        A1, A2 = corners(logo), corners(mine, logo.bounds[0] - mine.bounds[0])
        off = lambda p, qs: min(max(abs(p[0] - q[0]), abs(p[1] - q[1])) for q in qs)
        worst = max([off(p, A2) for p in A1] + [off(p, A1) for p in A2])
        report(f'«{word}» equals the logo word, corner by corner', [] if worst <= 2 and len(A1) == len(A2) else [f'{len(A1)} and {len(A2)} corners, {worst:.1f} apart'], f'{len(A1)} corners, largest difference {worst:.2f} of 2048')

# 10 ---- files
bad = [f'missing {p}' for p in ('', '-arabic', '-latin') if not PATH.with_name(f'HayzoDisplay-{grid.CUT}{p}.woff2').exists()]
sub = set().union(*(TTFont(PATH.with_name(f'HayzoDisplay-{grid.CUT}-{p}.woff2')).getBestCmap() for p in ('arabic', 'latin')))
report('the two subsets together hold the whole character set', bad + [f'in no subset: U+{q_:04X}' for q_ in set(cmap) - sub], len(cmap))
names = ' '.join(str(r) for r in tt['name'].names)
report('no e-mail in the metadata, no Reserved Font Name', [x for x in ('@', 'Reserved') if x in names], len(tt['name'].names))
sys.exit(1 if fails else 0)
