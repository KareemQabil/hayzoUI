"""Latin letters and both sets of figures. Each entry: name -> (width, parts); build.py adds the bearings.

Lower case follows the logo: bars T, counters c high. Letters that need three storeys in
the body (e, s) use its fine partition 3u + 2g = B. Capitals and figures are AL high:
three bars and two counters (cc). V and W stand one stem upright, so the logo's
diagonal is enough; x, X, N and the cut corners of the round capitals also use it mirrored.
"""
from .grid import *

E1, E2, E3 = T, T + cc, 2 * T + cc                     # bar edges of a capital, from the baseline
E4 = 2 * T + 2 * cc
DW = 2 * T + u                                         # width of an Eastern figure


def rows(w, *ys, x=0):
    return [bar(x, a, w, b) for a, b in ys]


def mirror(x, y0, y1):
    """The mirrored diagonal. Only x, X and a few signs use it: with one direction alone they are not readable."""
    d = run(y1 - y0)
    return poly((x + d, y0), (x + d + T, y0), (x + T, y1), (x, y1))


def rounded(w, y0, y1, tl=0, tr=0, bl=0, br=0):
    """A rectangle with corners cut on the diagonal; each value is the height of the cut."""
    q = []
    q += [(run(bl), y0), (0, y0 + bl)][::-1] if bl else [(0, y0)]
    q += [(w - run(br), y0), (w, y0 + br)] if br else [(w, y0)]
    q += [(w, y1 - tr), (w - run(tr), y1)] if tr else [(w, y1)]
    q += [(run(tl), y1), (0, y1 - tl)] if tl else [(0, y1)]
    return q


def minus(q, *holes):
    return [q, *[bar(*h_)[0] for h_ in holes]]


def lower():
    s = lambda x=0, y0=0, y1=B: bar(x, y0, x + T, y1)
    r = W - T
    top, foot = bar(0, S, W, B), bar(0, 0, W, T)
    N = B - h if T > 350 else B - h - g + e            # narrow letters
    G = {}
    a0 = run(B)
    aw = a0 + 377 + T
    G['a'] = (aw, [[[(0, 0), (aw, 0), (aw, B), (a0, B)], bar(max(a0, T + run(S) + e // 2) if T < 350 else a0, T, aw - T, S)[0]]])
    G['b'] = (W, [s(y1=AL), top, foot, s(r)])
    G['c'] = (W - g, [flag(0, S, W - g, B, right=True), s(), bar(0, 0, W - g, T)])
    G['d'] = (W, [s(r, y1=AL), top, foot, s()])
    G['e'] = (W, [s(), *rows(W, (0, u), (377, 610), (B - u, B)), bar(r, 377, W, B)])
    G['f'] = (N, [s(g, 0, AL), flag(g, AL - T, N, AL, right=True), bar(0, S, N - e, B)])
    G['g'] = (W, [s(), top, foot, s(r, -F), bar(0, -F, W, T - F)])
    G['h'] = (W, [s(y1=AL), top, s(r)])
    G['i'] = (T, [s(), bar(0, B + g, T, B + g + T)])
    G['j'] = (T + u, [s(u, -F), bar(0, -F, T + u, T - F), bar(u, B + g, T + u, B + g + T)])
    kx = max(T + run(B - 377), W - T)
    G['k'] = (kx + T, [s(y1=AL), cut(T, 377, B), bar(0, 377, kx + T, 610), bar(kx, 0, kx + T, 610)])
    G['l'] = (T + g + u, [s(g, 0, AL), bar(0, AL - u, T + g, AL), bar(g, 0, T + g + u, T)])
    P = T + u
    G['m'] = (3 * T + 2 * u, [s(), s(P), s(2 * P), bar(0, S, 3 * T + 2 * u, B)])
    G['n'] = (W, [s(), top, s(r)])
    G['o'] = (W, [box(0, 0, W)])
    G['p'] = (W, [s(y0=-F), top, foot, s(r)])
    G['q'] = (W, [s(r, -F), top, foot, s()])
    G['r'] = (T + 466, [s(), flag(0, S, T + 466, B, right=True)])
    G['s'] = (W - h, [*rows(W - h, (0, u), (377, 610), (B - u, B)), bar(0, 377, T, B), bar(r - h, 0, W - h, 610)])
    G['t'] = (N, [s(g, 0, B + u + g), bar(0, S, N, B), bar(g, 0, N, T)])
    G['u'] = (W, [s(), foot, s(r)])
    G['v'] = (u + run(B) + T, [s(), cut(u, 0, B)])
    G['w'] = (3 * T + 2 * u, [s(), s(P), s(2 * P), bar(0, 0, 3 * T + 2 * u, T)])
    x = run(B)
    G['x'] = (x + T, [cut(0, 0, B), mirror(0, 0, B)])
    G['y'] = (W, [s(), foot, s(r, -F)])
    G['z'] = (x + T, [bar(0, S, x, B), cut(0, 0, B), poly((run(T) - 0, T), (0, 0), (x + T, 0), (x + T, T))])
    return G


def rounded_s(w):
    r, k = w - T, 377
    d = run(k)
    return [(0, 0), (w - d, 0), (w, k), (w, E3 - u), (w - run(u), E3), (T, E3), (T, E4), (w, E4), (w, AL),
            (d, AL), (0, AL - k), (0, E2 + u), (run(u), E2), (r, E2), (r, T), (0, T)]


def upper():
    s = lambda x=0, y0=0, y1=AL: bar(x, y0, x + T, y1)
    r = W - T
    top, mid, foot = bar(0, E4, W, AL), bar(0, E2, W, E3), bar(0, 0, W, T)
    P = T + u
    k = 377                                             # corner cut of the round capitals
    G = {}
    a = run(AL)
    aw = a + T + u if T > 350 else a + T + 144
    G['A'] = (aw, [cut(0, 0, AL), s(aw - T), bar(g, u, aw, T + u), bar(a, E4, aw, AL)])
    G['B'] = (W, [minus(rounded(W - e, E2, AL, tr=u), (T, E3, r - e, E4)), minus(rounded(W, 0, E3, tr=u, br=u), (T, T, r, E2))])
    G['C'] = (W, [minus(rounded(W, 0, AL, tl=k, bl=k), (T, T, W, E4))])
    G['D'] = (W, [minus(rounded(W, 0, AL, tr=k, br=k), (T, T, r, E4))])
    G['E'] = (W - g, [s(), bar(0, 0, W - g, T), bar(0, E2, W - u, E3), flag(0, E4, W - g, AL, right=True)])
    G['F'] = (W - g, [s(), bar(0, E2, W - u, E3), flag(0, E4, W - g, AL, right=True)])
    G['G'] = (W, [minus(rounded(W, 0, AL, tl=k, bl=k), (T, T, W, E4)), s(r, 0, E3 - g), bar(T + u, E2 - g, W, E3 - g)])
    G['H'] = (W, [s(), mid, s(r)])
    G['I'] = (T + 2 * g, [s(g), bar(0, 0, T + 2 * g, u), bar(0, AL - u, T + 2 * g, AL)])
    G['J'] = (W - g, [s(r - g), bar(0, 0, W - g, T), bar(0, 0, T, F)])
    kx = max(r, T - g + run(AL - E2 + g))
    G['K'] = (kx + T, [s(), cut(T - g, E2 - g, AL), bar(T - g, E2 - g, kx + T, E2 + g), bar(kx, 0, kx + T, E2 + g)])
    G['L'] = (W - u, [s(), bar(0, 0, W - u, T)])
    G['M'] = (3 * T + 2 * u, [s(), s(P, F, AL), s(2 * P), bar(0, E4, 3 * T + 2 * u, AL)])
    dn = round(0.8 * T)                                 # N needs its own diagonal: two stems alone read as a lower-case n
    yn = AL - round((W - dn) * PHI)
    G['N'] = (W, [s(), s(r), poly((0, AL), (W - dn, yn), (W, yn), (dn, AL))])
    G['O'] = (W + g, [minus(rounded(W + g, 0, AL, k, k, k, k), (T, T, r + g, E4))])
    G['P'] = (W, [s(), minus(rounded(W, E2, AL, tr=u, br=u), (T, E3, r, E4))])
    G['Q'] = (W + g, [minus(rounded(W + g, 0, AL, k, k, k), (T, T, r + g, E4)), cut(r + g - run(2 * u), -u, u)])
    G['R'] = (W, [minus(rounded(W, E2, AL, tr=u, br=u), (T, E3, r, E4)), s(), bar(r - h, 0, W - h, E2 + h)])
    # S: every turn of the spine is cut, where 5 is all right angles
    G['S'] = (W, [[rounded_s(W)]])
    G['T'] = (W, [top, s((W - T) // 2)])
    G['U'] = (W, [s(), foot, s(r)])
    v = u + run(B)
    G['V'] = (v + T, [s(), poly((u, 0), (u + T, 0), (v + T, B), (v + T, AL), (v, AL), (v, B))])
    G['W'] = (3 * T + 2 * u, [s(), s(P, 0, B), s(2 * P), bar(0, 0, 3 * T + 2 * u, T)])
    a = run(AL)
    G['X'] = (a + T, [cut(0, 0, AL), mirror(0, 0, AL)])
    G['Y'] = (W, [s(0, F), s(r, F), bar(0, F, W, F + T), s((W - T) // 2, 0, B)])
    q = AL - round(r * PHI)                             # Z: the diagonal starts on the foot
    G['Z'] = (W, [top, foot, poly((0, 0), (T, 0), (T, q), (W, AL), (r, AL), (0, q))])
    return G


def figures():
    s = lambda x=0, y0=0, y1=AL: bar(x, y0, x + T, y1)
    r = W - T
    top, mid, foot = bar(0, E4, W, AL), bar(0, E2, W, E3), bar(0, 0, W, T)
    m = (W - T) // 2
    G = {}
    G['zero'] = (W, [minus([(0, 0), (W - u, 0), (W, 377), (W, AL), (u, AL), (0, AL - 377)], (T, T, r, E4))])
    G['one'] = (W, [s(m + h), poly((0, E4 - h), (m + h, E4 - h), (m + h, AL), (run(T + h), AL)), bar(h, 0, W, u + h)])
    d = run(E2 + T // 2)
    G['two'] = (W, [flag(0, E4, r, AL, left=True), poly((r, E2), (W, E2), (W, AL - u), (W - run(u), AL), (r - 1, AL), (r - 1, E4), (r, E4)),
                    bar(d, E2, W, E3), cut(0, 0, E2 + T // 2), foot])
    G['three'] = (W, [top, foot, bar(u, E2, W, E3), s(r, 0, E2 + h), s(r, E3 - h, AL)])
    G['four'] = (W, [cut(0, F, AL), bar(0, F - 377, W, F), s(r - e, 0, B + h)])
    G['five'] = (W, [bar(0, E4, W, AL), s(0, E2), mid, s(r, 0, E3), foot])
    G['six'] = (W, [flag(0, E4, W, AL, right=True), s(), mid, s(r, 0, E3), foot])
    k = AL - round(r * PHI)
    G['seven'] = (W, [top, poly((0, 0), (T, 0), (W, AL - k), (W, AL), (r, AL), (r, AL - k))])
    G['eight'] = (W, [minus(rounded(W, E2, AL, u, u, u, u), (T, E3, r, E4)), minus(rounded(W, 0, E3, u, u, u, u), (T, T, r, E2))])
    G['nine'] = (W, [top, mid, s(r), s(0, E2), flag(0, 0, W, T, left=True)])
    return G


def arabic_figures():
    s = lambda x=0, y0=0, y1=AL: bar(x, y0, x + T, y1)
    w, r = DW, DW - T
    m = r // 2
    tear = [(0, 0), (w, 0), (w, AL), (377, AL), (0, B)]
    tooth, floor = AL - 377, AL - 377 - T                 # the teeth of two and three
    three = 5 * 188
    k = round(r * PHI)
    G = {}
    G['zero_ar'] = (w, [bar(m, F, m + T, F + T)])
    G['one_ar'] = (w, [s(m)])
    G['two_ar'] = (w, [s(), bar(0, floor, w, tooth), bar(r, floor, w, AL)])
    G['three_ar'] = (three, [s(0, 0, tooth), bar(0, floor, three, tooth)] + [bar(i * 376, floor, i * 376 + 188, AL) for i in range(3)])
    G['four_ar'] = (w, [[[(0, 0), (w, 0), (w, T), (T, T), (T, E2), (w - h, E2), (w - h, E3), (T, E3), (T, E4), (w, E4), (w, AL), (0, AL), (0, E3), (run(E3 - E2), E3), (0, E2)]]])
    G['five_ar'] = (w, [[tear, bar(T, T, r, E4 - (T < 350) * g)[0]]])
    G['six_ar'] = (w, [flag(0, E4, w, AL, left=True), s(r)])
    G['seven_ar'] = (w, [poly((0, 0), (T, 0), (w, k), (w, AL), (r, AL), (r, k), (T, k - round((r - T) * PHI)), (T, AL), (0, AL))])
    G['eight_ar'] = (w, [[[(w - x, AL - y) for x, y in G['seven_ar'][1][0][0]]]])
    G['nine_ar'] = (w, [top_ring(w), s(r)])
    G['four_fa'] = (w, [s(), flag(0, E4, w, AL, right=True), bar(0, E2, w, E3)])
    G['five_fa'] = (w, [[tear, bar(T, T + g, r, E4 - (T < 350) * g)[0], [(T - e, 0), (r + e, 0), (r + e, u), (T - e, u)]]])
    G['six_fa'] = (w, [flag(0, E4, w, AL, right=True), s(0, E2), bar(0, E2, w, E3), cut(max(0, r - run(E2)), 0, E2)])
    return G


def top_ring(w):
    return ring(0, E2, w, AL, T, E3, w - T, E4)
