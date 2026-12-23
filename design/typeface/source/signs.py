"""Punctuation, currency and accented Latin. name -> (code points, width, parts).

Signs use the fine bar u where a full bar T would close up. A few shapes need the
diagonal mirrored, and only these: the grave accent, the backslash and ^, and one half
of the angles < > and « ».
"""
from .grid import *
from . import latin


def back(x, y0, y1, w):
    """The mirrored diagonal: x is the left end at the top."""
    d = run(y1 - y0)
    return [[(x + d, y0), (x + d + w, y0), (x + w, y1), (x, y1)]]


def flip(parts, w):
    return [[[(w - x, y) for x, y in c] for c in p] for p in parts]


def turn(parts, w, hh):
    return [[[(w - x, hh - y) for x, y in c] for c in p] for p in parts]


def chevron(x, y0, half, w=u):
    """A left-pointing angle; half is its height above and below the tip."""
    d = run(half)
    return [poly((x, y0 + half), (x + d, y0), (x + d + w, y0), (x + w, y0 + half), (x + d + w, y0 + 2 * half), (x + d, y0 + 2 * half))]


K = T
top = AL - K
COMMA = [poly((0, -u), (K - g, -u), (K, 0), (K, K), (0, K), (0, 0), (g, 0))]
COMMA_AR = turn(COMMA, K, K)
PT = lambda x=0, y=0: bar(x, y, x + K, y + K)
QW = 2 * K + u
SW = QW - K - run(AL - K - F)                            # foot of the question mark's neck
QUEST = [bar(0, top, QW, AL), cut(SW, F - h, top), PT(SW)]
QUEST_AR = [bar(0, top, QW, AL), bar(0, F + g, K, AL), bar(0, F + g, 2 * K, F + g + K), bar(K, F - h, 2 * K, F + g + K), PT(K)]


def signs():
    X = {}

    def add(name, codes, w, parts):
        X[name] = ([codes] if isinstance(codes, int) else list(codes), w, parts)
    add('period', 0x2E, K, [PT()])
    add('comma', 0x2C, K, COMMA)
    add('colon', 0x3A, K, [PT(), PT(0, B - K)])
    add('semicolon', 0x3B, K, COMMA + [PT(0, B - K)])
    bang = [PT(), bar(0, F - h, K, AL)]
    add('exclam', 0x21, K, bang)
    add('question', 0x3F, QW, QUEST)
    add('exclamdown', 0xA1, K, turn(bang, K, B))
    add('questiondown', 0xBF, QW, turn(QUEST, QW, B))
    add('comma_ar', 0x60C, K, COMMA_AR)
    add('semicolon_ar', 0x61B, K, COMMA_AR + [PT(0, K + u + g)])
    add('question_ar', 0x61F, QW, QUEST_AR)
    add('stop_ur', 0x6D4, F, [bar(0, 0, F, u)])
    add('decimal_ar', 0x66B, run(754) + u, [cut(0, -377, 377, u)])
    # the thousands mark: a small wedge on the baseline, unlike the comma, the zero and the decimal slash
    add('thousands_ar', 0x66C, run(T + u), [poly((0, 0), (run(T + u), 0), (run(T + u), T + u))])
    add('percent', (0x25, 0x66A), 1597, [cut(run(377), 0, AL, u), PT(0, top), PT(1597 - K, 0)])
    add('asterisk', (0x2A, 0x66D), 699, [bar(0, 1097, 699, 1097 + u), bar(u, 864, 2 * u, 1563)])
    add('quotesingle', 0x27, u, [bar(0, B, u, AL)])
    add('grave', 0x60, run(F) + u, [back(0, B, AL, u)])
    add('quotedbl', 0x22, F, [bar(0, B, u, AL), bar(F - u, B, F, AL)])
    q = [cut(0, B, AL, u)]
    add('quoteright', (0x2019, 0x2018), F, q)
    add('quotedblright', (0x201D, 0x201C), F + 377, q + moved(q, 377))
    add('quotesinglbase', 0x201A, K, COMMA)
    add('quotedblbase', 0x201E, 2 * K + g, COMMA + moved(COMMA, K + g))
    dash = lambda w: [bar(0, 377, w, F)]
    add('hyphen', (0x2D, 0x2010, 0x2011, 0xAD), F, dash(F))
    add('endash', 0x2013, B, dash(B))
    add('emdash', 0x2014, 1597, dash(1597))
    add('underscore', 0x5F, B, [bar(0, -377, B, -g)])
    d = run(AL + u)
    add('slash', 0x2F, d + u, [cut(0, -u, AL, u)])
    add('backslash', 0x5C, d + u, [back(0, -u, AL, u)])
    add('bar', 0x7C, u, [bar(0, -377, u, AL + g)])
    y0, y1 = -u, AL + u                                  # brackets run from y0 to y1
    # ( leans in at the top along the diagonal and turns in square at the foot, as the figure 6 does
    wp = 377 + u
    paren = [poly((0, y0 + u), (g, y0), (wp, y0), (wp, y0 + u), (377, y0 + u), (377, y1 - 377), (wp, y1), (u, y1), (0, y1 - 377))]
    add('parenleft', 0x28, wp, paren)
    add('parenright', 0x29, wp, turn(paren, wp, y0 + y1))
    br = [bar(0, y0, 377, y1), bar(0, y0, F, y0 + u), bar(0, y1 - u, F, y1)]
    add('bracketleft', 0x5B, F, br)
    add('bracketright', 0x5D, F, flip(br, F))
    cu = moved(br, g) + [bar(0, 682 - 116, g, 682 + 117)]
    add('braceleft', 0x7B, g + F, cu)
    add('braceright', 0x7D, g + F, flip(cu, g + F))
    ch = chevron(0, h, 377)
    cw = 2 * u
    add('guilsinglleft', 0x2039, cw, ch)
    add('guilsinglright', 0x203A, cw, flip(ch, cw))
    two, tw = ch + chevron(377, h, 377), cw + 377
    add('guillemotleft', 0xAB, tw, two)
    add('guillemotright', 0xBB, tw, flip(two, tw))
    lt, lw = chevron(0, 0, F, 377), run(F) + 377
    add('less', 0x3C, lw, lt)
    add('greater', 0x3E, lw, flip(lt, lw))
    hb = lambda y: bar(0, y, B, y + u)
    vb = lambda a, b: bar(377, a, F, b)
    add('plus', 0x2B, B, [hb(377), vb(0, B)])
    add('minus', 0x2212, B, [hb(377)])
    add('equal', 0x3D, B, [hb(188), hb(565)])
    x, xp = latin.lower()['x']
    add('multiply', 0xD7, x, xp)
    add('divide', 0xF7, B, [hb(377), vb(0, u), vb(754, B)])
    add('plusminus', 0xB1, B, [hb(0), hb(377 + 188), vb(188 + 144, 188 + 144 + 699)])
    add('numbersign', 0x23, 1453, [bar(u, 0, 555, AL), bar(898, 0, 1220, AL), bar(0, 377, 1453, F), bar(0, B, 1453, B + u)])
    s, low = latin.upper(), latin.lower()
    m = (W - u) // 2
    add('dollar', 0x24, W, s['S'][1] + [bar(m, -u, m + u, 0), bar(m, AL, m + u, AL + u)])
    c = low['c'][0]
    add('cent', 0xA2, c, low['c'][1] + [bar((c - u) // 2, -u, (c - u) // 2 + u, 0), bar((c - u) // 2, B, (c - u) // 2 + u, B + u)])
    add('euro', 0x20AC, W + g, moved(s['C'][1], g) + [bar(0, 527, B, 527 + g), bar(0, 926, B, 926 + g)])
    add('sterling', 0xA3, W, [bar(g, 0, g + T, AL), flag(g, top, W, AL, right=True), bar(0, F, B - h, F + u), bar(0, 0, W, T)])
    add('yen', 0xA5, W, s['Y'][1] + [bar(g - e, g, W - g + e, 377)])
    add('degree', 0xB0, 521, [ring(0, AL - 521, 521, AL, 144, AL - 377, 377, AL - 144)])
    add('asciitilde', 0x7E, B, [bar(0, 377, B, F), bar(0, u, u, F), bar(B - u, 377, B, F + g)])
    add('asciicircum', 0x5E, 2 * run(377) + u + 89, [cut(0, AL - 377 - 144, AL, u), back(run(521) , AL - 521, AL, u)])
    # &: the 6 with its waist running on to the right
    waist = (T + cc, 2 * T + cc)
    add('ampersand', 0x26, W + u, [bar(0, 0, T, AL), bar(0, 0, W, T), bar(0, waist[0], W + u, waist[1]), bar(W - T, 0, W, waist[1]), bar(0, AL - T, W - h, AL), bar(W - T - h, AL - T - g, W - h, AL)])
    add('at', 0x40, 1741, [ring(0, -u, 1741, 1364, u, 0, 1741 - u, 1364 - u), ring(466, 233, 1186, B, 699, 466, 953, B - u), bar(1100, 233, 1600, 466)])
    add('bullet', 0x2022, F, [bar(0, 377, F, B)])
    add('periodcentered', 0xB7, K, [PT(0, 377)])
    add('ellipsis', 0x2026, 3 * K + 2 * u, [PT(i * (K + u)) for i in range(3)])
    rnd = 1597

    def disc(ch):
        wd, ps = s[ch]
        k = 1 / PHI
        return [ring(0, 0, rnd, AL, g, g, rnd - g, AL - g)] + scaled(ps, (rnd - round(wd * k)) // 2, (AL - round(AL * k)) // 2, 1)
    add('copyright', 0xA9, rnd, disc('C'))
    add('registered', 0xAE, rnd, disc('R'))
    tx = round(W / PHI ** 2) + h
    add('trademark', 0x2122, tx + round(s['M'][0] / PHI ** 2), scaled(s['T'][1], 0, B, 2) + scaled(s['M'][1], tx, B, 2))
    return X


# ---- accents, drawn from y = 0 and centred on x = 0
def accents():
    w = F // 2
    peak = bar(-(u // 2), 0, u - u // 2, u + h)
    return {
        'acute': [cut(-u, 0, u + h, u)],
        'grave': [back(-u, 0, u + h, u)],
        'dieresis': [bar(-w, 0, -w + u, u), bar(w - u, 0, w, u)],
        'circumflex': [bar(-w, 0, w, g), peak],
        'caron': [bar(-w, u + h - g, w, u + h), peak],
        'tilde': [bar(-w, h, w, u), bar(-w, 0, -w + g, u), bar(w - g, h, w, u + h)],
        'ring': [ring(-188, 0, 189, 377, -56, 133, 56, 245)],
    }


ACCENTED = dict(acute='ÁÉÍÓÚÝáéíóúý', grave='ÀÈÌÒÙàèìòù', dieresis='ÄËÏÖÜŸäëïöüÿ', circumflex='ÂÊÎÔÛâêîôû', caron='ŠŽČšžč', tilde='ÃÑÕãñõ', ring='Åå')


def accented():
    """Returns (character, base letter, width, parts)."""
    import unicodedata
    base = {**latin.lower(), **latin.upper()}
    base['ı'] = (T, [bar(0, 0, T, B)])
    A_ = accents()
    out = [('ı', 'i', *base['ı'])]
    for kind, chars in ACCENTED.items():
        for ch in chars:
            b = unicodedata.normalize('NFD', ch)[0]
            w, ps = base['ı' if b == 'i' else b]
            cx = w // 2 + (u if b == 'a' else 377 if b == 'A' else 0)
            pad = max(0, F // 2 - cx) if b in 'iI' else 0       # keep a wide accent inside the bearings
            y = (B if b.islower() else AL) + h
            out.append((ch, b, w + 2 * pad, moved(ps, pad) + moved(A_[kind], cx + pad, y)))
    for ch in 'Çç':
        b = 'C' if ch == 'Ç' else 'c'
        w, ps = base[b]
        x = (w - u) // 2
        out.append((ch, b, w, ps + [bar(x, -377, x + u, 0), bar(x - u, -377, x + u, -g)]))
    for lig, l, r in (('æ', 'a', 'e'), ('œ', 'o', 'e'), ('Æ', 'A', 'E'), ('Œ', 'O', 'E')):
        (wl, pl), (wr, pr) = base[l], base[r]
        out.append((lig, l, wl - T + wr, pl + moved(pr, wl - T)))
    r = W - T
    out.append(('ß', 'b', W, [bar(0, 0, T, AL), bar(0, top, W - h, AL), bar(r - h, S, W - h, AL), bar(T + g, S, W, B), bar(r, 0, W, B), bar(T + g, 0, W, T)]))
    for ch, b, hh in (('Ø', 'O', AL), ('ø', 'o', B)):
        w, ps = base[b]
        d = run(hh + 2 * g)
        x = (w - d - 178) // 2
        pad = max(0, -x)
        out.append((ch, b, w + 2 * pad, moved(ps, pad) + [cut(x + pad, -g, hh + g, 178)]))
    return out
