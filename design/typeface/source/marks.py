"""Combining marks. Each stands on y = 0 (marks above) or hangs from y = 0 (marks below),
centred on x = 0. Where they sit on each letter is measured in anchors.py.

Their strokes are about 0.4 of the bar of the cut: lighter than a dot, and they grow with the weight. Fatha, kasra
and the tanwins rise 1 for every phi: the logo's diagonal laid on its side (31.7 degrees),
which is close to the angle of the Naskh fatha. The shadda is the logo's own.
"""
from .grid import *

R = round(0.28 * T)                        # stroke of the small rings
V = round(0.48 * T)                        # vertical thickness of a sloping stroke
V2 = round(0.43 * T)                       # the same, doubled in a tanwin
VW = 355                                   # width of fatha and kasra
IN = 110                                   # clear height between the two strokes of a tanwin
c0 = -F // 2                               # left end of the shadda


def centred(parts):
    xs = [x for p in parts for c_ in p for x, _ in c_]
    return moved(parts, -(min(xs) + max(xs)) // 2)


def rise(x, y, w, t):
    """A stroke that rises 1 for every phi, with upright ends."""
    d = round(w / PHI)
    return poly((x, y), (x + w, y + d), (x + w, y + d + t), (x, y + t))


def fatha():
    return centred([rise(0, 0, VW, V)])


def fathatan():
    return centred([rise(0, 0, VW, V2), rise(0, V2 + IN, VW, V2)])


def shadda():
    if T == 377:                                         # the logo's
        base, wide, high = g, g, u
    else:                                                # finer teeth, so that it never closes into a block
        base, wide, high = 110, 100, 288
    step = (F - wide) // 2
    return [bar(c0, 0, c0 + F, base)] + [bar(c0 + i * step, 0, c0 + i * step + wide, high) for i in range(3)]


RI = 2 * R + 96                            # the small ring of the damma
TW = 430                                   # run of its tail


def small_waw(tail=TW):
    """A small ring at the right and a long tail under it, on the flat diagonal."""
    d = round(tail / PHI)
    y = d + V2 - R                                       # the tail leaves the foot of the ring
    return [ring(tail - RI, y, tail, y + RI, tail - RI + R, y + R, tail - R, y + RI - R), rise(0, 0, tail, V2)]


def damma():
    return centred(small_waw())


def dammatan():
    """Two dammas; the second stands over the tail of the first without touching it."""
    return centred(small_waw() + moved(small_waw(), -(RI + 90)))


def sukun():
    """A wide open ring: twice as wide as a dot, and mostly counter."""
    w, k = 2 * u + 44, M
    return centred([ring(0, 0, w, k - 22, R, R, w - R, k - 22 - R)])


M = 377
HB = round(0.4 * T)                        # bars of the small hamza
HH = 2 * HB + 144                          # its height: counter g, like a letter's
HW = 466


def hamza(x=0, y=0):
    """The full hamza again, with its own weight."""
    d = run(HH - HB)
    p = [bar(0, 0, HW - 44, HB), cut(h - 34, 0, HH - HB, V - 20), bar(h - 34 + d, HH - HB, HW, HH)]
    return moved(centred(p), x, y)


def madda():
    t = round(0.42 * T)
    return [bar(-322, h, 322, h + t), bar(-322, 0, -322 + t, h + t), bar(322 - t, h, 322, 2 * h + t)]


def dagger():
    w = round(0.5 * T)
    return [bar(-(w // 2), 0, w - w // 2, 377)]


def below(parts):
    top = max(y for p in parts for c_ in p for _, y in c_)
    return moved(parts, 0, -top)


# name -> (codepoint, position, parts)
MARKS = {
    'fathatan': (0x064B, 'top', fathatan()),
    'dammatan': (0x064C, 'top', dammatan()),
    'kasratan': (0x064D, 'bot', below(fathatan())),
    'fatha': (0x064E, 'top', fatha()),
    'damma': (0x064F, 'top', damma()),
    'kasra': (0x0650, 'bot', below(fatha())),
    'shadda': (0x0651, 'top', shadda()),
    'sukun': (0x0652, 'top', sukun()),
    'maddah': (0x0653, 'top', madda()),
    'hamzaabove': (0x0654, 'top', hamza()),
    'hamzabelow': (0x0655, 'bot', below(hamza())),
    'daggeralef': (0x0670, 'top', dagger()),
}
