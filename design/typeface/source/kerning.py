"""Kerning found by measurement: no pair may come closer than u, and holes left by the
diagonals are closed until some point of the pair is u apart (or the limit is reached)."""
from .grid import *
from . import letters

STEP = e
STEPS = (-377, -288, -233, -188, -144, -89, 0, 89, 144)


def edges(contours):
    """{sample row: (leftmost, rightmost)} of an outline."""
    out = {}
    for c in contours:
        for (x0, y0), (x1, y1) in zip(c, c[1:] + c[:1]):
            lo, hi = sorted((y0, y1))
            for r in range(-(-(lo + 1) // STEP), (hi - 1) // STEP + 1):
                y = r * STEP
                x = x0 + (x1 - x0) * (y - y0) / (y1 - y0)
                a, b = out.get(r, (x, x))
                out[r] = (min(a, x), max(b, x))
    return out


def need(left, wl, right, target=u):
    """Smallest kern that keeps `right` (drawn after `left`, whose advance is wl) target away."""
    k = -9999
    reach = target // STEP
    for r, (_, xr) in left.items():
        for d in range(-reach, reach + 1):
            if r + d in right:
                room = (target ** 2 - (d * STEP) ** 2) ** .5
                k = max(k, room - (wl - xr + right[r + d][0]))
    return next(s for s in STEPS if s >= min(k - 3, STEPS[-1]))


def classes(rows, rights):
    """Group equal rows, then equal columns → [(left names, right names, kern)]."""
    groups = {}
    for a, row in rows.items():
        groups.setdefault(row, []).append(a)
    cols = {}
    for i, b in enumerate(rights):
        cols.setdefault(tuple(row[i] for row in groups), []).append(b)
    out = []
    for i, (row, names) in enumerate(groups.items()):
        for col, bs in cols.items():
            if col[i]:
                out.append((names, bs, col[i]))
    return out


def text(glyphs, outlines):
    prof = {n: edges(c) for n, c in outlines.items() if c}
    width = {x.name: x.w for x in glyphs}
    L = ['feature kern {']
    # Arabic: the letter read first stands on the right.
    first, second = [], []
    for n, (_, _, j, *_r) in letters.LETTERS.items():
        first += [n + ('' if f == 'isol' else '.' + f) for f in letters.FORMS[j] if not letters.JOIN[f][0]]
        second += [n + ('' if f == 'isol' else '.' + f) for f in letters.FORMS[j] if not letters.JOIN[f][1]]
    lig = [x.name for x in glyphs if x.kind == 'liga']
    first += lig
    second += [n for n in lig if not n.endswith('.fina')]
    tails = ('reh', 'zain', 'jeh', 'rreh', 'waw', 'wawhamza')
    # only the letters with a tail let their neighbour stand over them
    rows = {a: tuple(max(-188, need(prof[b], width[b], prof[a], u + 44)) if a.split('.')[0] in tails else max(0, need(prof[b], width[b], prof[a])) for b in second) for a in first}
    L.append('  lookup arab { lookupflag IgnoreMarks;')
    for names, bs, k in classes(rows, second):
        L.append(f"    pos [{' '.join(names)}] <{k} 0 {k} 0> [{' '.join(bs)}] <0 0 0 0>;")
    L.append('  } arab;')
    lat = [x for x in glyphs if x.kind == 'latin' and x.uni and (0x41 <= x.uni[0] <= 0x7A or hasattr(x, 'like'))]
    base = [x.name for x in lat if not hasattr(x, 'like')]
    like = {}
    for x in lat:
        like.setdefault(getattr(x, 'like', x.name), []).append(x.name)
    rows = {a: tuple(max(-u, need(prof[a], width[a], prof[b])) for b in base) for a in base}
    L.append('  lookup latn { lookupflag IgnoreMarks;')
    for names, bs, k in classes(rows, base):
        ex = lambda ns: ' '.join(m for n in ns for m in like[n] if m == n or m not in ('uni00E6', 'uni0153', 'uni00C6', 'uni0152', 'uni00DF'))
        L.append(f"    pos [{ex(names)}] [{ex(bs)}] {k};")
    L.append('  } latn;')
    L.append('} kern;')
    return '\n'.join(L)
