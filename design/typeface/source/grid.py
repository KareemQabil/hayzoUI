"""The grid of Hayzo Display, and the four things a glyph may be made of.

Lengths are powers of the golden ratio written with Fibonacci numbers, so the sums that
hold for the logo (T + c + T = B) also hold in whole font units:

    e 55   h 89   g 144   u 233   T 377   F 610   B 987   AL 1597

y points up, the baseline is y = 0, and x = 0 is the left edge of the drawing.
A diagonal always rises phi for every 1 it runs to the right.
"""
import os
PHI = (1 + 5 ** 0.5) / 2
UPM = 2048
e, h, g, u, F, B = 55, 89, 144, 233, 610, 987
LSB, RSB = 116, 117            # the two halves of the gap u
OVER = 34                      # how far a joining band runs under its left neighbour

# Two cuts, drawn by the same code. c = B - 2T in both, so a letter never changes height.
#   T bar · c counter height · cw counter width of the round heads · tl, tr band left and right of a tooth
#   tg gap between the teeth of seen · lw counter of sad and tah · side band beside the other letters
#   MG mean distance of a mark from what it stands on · MF its smallest distance anywhere
#   DOT side of a dot · DG from letter to dot · DI between two dots · DV under the third. A dot always stands nearer to its letter than any mark to the dot
CUTS = {
    # the logo itself: for the hero line, large numbers, posters
    'Black': dict(T=377, c=233, cw=233, tl=233, tr=377, tg=233, lw=610, side=233, MG=233, MF=233, DOT=233, DG=144, DI=144, DV=178),
    # for headings: a lighter bar opens the counters and narrows the words
    'Bold': dict(T=341, c=305, cw=270, tl=188, tr=322, tg=233, lw=610, side=188, MG=178, MF=140, DOT=266, DG=110, DI=144, DV=178),
}
CUT = os.environ.get('HZ_CUT', 'Bold')
globals().update(CUTS[CUT])
A = 1830                       # alef and lam: AL + u, so that الـ stands clear of the teeth
D = F                          # descender
AL = 1597                      # Latin ascender, capitals and figures
DM = 210                       # least distance between a dot and a mark
DB = max(D, T + 610)           # depth of the open bowls of hah and ain: a dot fits inside
S = T + c                      # underside of a head bar
RW = 2 * T + cw                # width of a round head
W = 2 * T + 377                # width of a square Latin letter
cc = (AL - 3 * T) // 2         # counter of a capital


def run(dy):
    """Horizontal run of the diagonal over a height dy (exact for grid heights)."""
    return round(dy / PHI)


# ---- parts. A part is a list of closed contours; the second contour of a ring is its hole.
def poly(*pts):
    return [list(pts)]


def bar(x0, y0, x1, y1):
    return [[(x0, y0), (x1, y0), (x1, y1), (x0, y1)]]


def cut(x, y0, y1, w=None):
    """A diagonal bar: x is its left end at the bottom, w its horizontal width."""
    w = T if w is None else w
    d = run(y1 - y0)
    return [[(x, y0), (x + w, y0), (x + w + d, y1), (x + d, y1)]]


def flag(x0, y0, x1, y1, left=False, right=False):
    """A horizontal bar whose ends may be cut along the diagonal (inside x0..x1)."""
    d = run(y1 - y0)
    return [[(x0, y0), (x1 - (d if right else 0), y0), (x1, y1), (x0 + (d if left else 0), y1)]]


def ring(x0, y0, x1, y1, hx0, hy0, hx1, hy1):
    return [bar(x0, y0, x1, y1)[0], bar(hx0, hy0, hx1, hy1)[0]]


def box(x, y=0, w=None):
    """The closed block: bars T, counter c high."""
    w = RW if w is None else w
    return ring(x, y, x + w, y + B, x + T, y + T, x + w - T, y + S)


def stem(x, y0, y1):
    return bar(x, y0, x + T, y1)


def dot(cx, y, s=None):
    s = s or DOT
    x = cx - s // 2
    return bar(x, y, x + s, y + s)


def dots_height(n):
    return 2 * DOT + DV if n == 3 else DOT


def dots(n, cx, y, below=False):
    """A group of n square dots. y is its bottom (its top when below=True)."""
    w = 2 * DOT + DI
    x = cx - w // 2
    pair = lambda yy: [bar(x, yy, x + DOT, yy + DOT), bar(x + DOT + DI, yy, x + w, yy + DOT)]
    if below:
        y -= dots_height(n)
    if n == 1:
        return [dot(cx, y)]
    if n == 2:
        return pair(y)
    if below:
        return pair(y + DOT + DV) + [dot(cx, y)]
    return pair(y) + [dot(cx, y + DOT + DV)]


def scaled(parts, dx, dy, shrink=2):
    """The same drawing smaller by phi^shrink: Fibonacci numbers step down exactly."""
    k = PHI ** -shrink
    return [[[(round(x * k) + dx, round(y * k) + dy) for x, y in c] for c in p] for p in parts]


def moved(parts, dx, dy=0):
    return [[[(x + dx, y + dy) for x, y in c] for c in p] for p in parts]
