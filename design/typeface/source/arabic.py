"""Arabic skeletons. One function per shape; each draws its four forms.

jl / jr say whether the form joins on its left / right. A function returns a Form:
parts, width, where the mark above sits (top), where the mark below sits (bot), and
where the dots go (da above, db below). The joining band is always y = 0..T.
"""
from dataclasses import dataclass, field
from .grid import *

H2 = T + 377                                # height of a tooth


@dataclass
class Form:
    w: int
    parts: list
    top: tuple                      # (x, y) highest ink under a mark above
    bot: tuple                      # (x, y) lowest ink over a mark below
    da: tuple = None
    db: tuple = None
    extra: dict = field(default_factory=dict)


def alef(jl, jr, top=None):
    top = top or A
    w = T + (side if jr else 0)
    return Form(w, [stem(0, 0, top)] + ([bar(0, 0, w, T)] if jr else []), (T // 2, top), (T // 2, 0))


def tooth(jl, jr):
    w = tl + T + (tr if jr else 0)
    x = tl + T // 2
    return Form(w, [bar(0, 0, w, T), bar(tl, 0, tl + T, H2)], (x, H2), (x, 0))


def beh(jl, jr):
    if jl:
        return tooth(jl, jr)
    w = 2 * T + 843
    p = [bar(0, 0, w, T), stem(0, 0, H2)]
    if not jr:
        p.append(bar(w - T, 0, w, H2))
    return Form(w, p, (w // 2 + (T // 2 if jr else 0), T if jr else H2), (w // 2, 0), extra={'floor': H2})


def cup(w, up, right_top):
    """The hanging bowl: floor -T..0, a free left wall and a right wall."""
    return [bar(0, -T, w, 0), stem(0, -T, up), bar(w - T, -T, w, right_top)]


def noon(jl, jr):
    if jl:
        return tooth(jl, jr)
    w = 2 * T + F
    p = cup(w, S, H2 if jr else S)
    x = w // 2
    if jr:
        p.append(bar(w - T, 0, w + g, T))
    return Form(w + (g if jr else 0), p, (x, S), (x, -T), da=(x, c), extra={'floor': H2})


def hah(jl, jr, DB=DB):
    if jl:
        w = u + B + (g if jr else 0)
        x = u + B - T - run(S)                       # foot of the return stroke
        return Form(w, [bar(u, S, u + B, B), cut(x, 0, S), bar(0, 0, w if jr else x + T, T)], (u + B // 2, B), (u + B // 2, 0))
    # the open bowl: the return stroke lands on an upright belly, the floor runs right and turns up
    x = g                                            # left side of the belly
    r = x + run(S) + T                               # right end of the head
    p = [bar(0, S, r, B), cut(x, 0, S), bar(x, -DB, x + T, 0), poly((x, 0), (x + T, 0), (x + T + run(T), T), (x + run(T), T))]
    mid = T - DB + (DB - T - DOT) // 2                 # the dot floats between floor and band
    if jr:
        w = max(r + g, x + T + F)
        p += [bar(x, -DB, w - h, T - DB), bar(x + run(T), 0, w, T)]
        return Form(w, p, (r - F, B), (F, -DB), extra={'inside': (x + T + g + DOT // 2 + h, mid)})
    w = max(r + g, x + 2 * T + 2 * g + u)
    p += [bar(x, -DB, w, T - DB), stem(w - T, -DB, T - DB + u)]
    return Form(w, p, (r - F, B), (F, -DB), extra={'inside': ((x + w) // 2, T - DB + DG + e)})


def dal(jl, jr):
    w = B + (g if jr else 0)
    return Form(w, [flag(u, S, B, B, left=True), bar(B - T, 0, B, B), bar(0, 0, w, T)], (F, B), (F, 0))


def reh(jl, jr):
    d = run(D)
    if jr:
        x = run(D + T)                               # left end of the head
        w = x + T + 377 - tl                         # in the logo the head of zain stands 377 from the tooth of yeh
        return Form(w, [cut(0, -D, T), bar(x, 0, w, T)], (x + DOT // 2, T), (x, -g), da=(x + DOT // 2, T))
    x = run(D + T)
    return Form(x + T, [poly((0, -D), (T, -D), (x + T, T), (x + T, S), (x, S), (x, T))], (x + T // 2, S), (d, -g))


def seen(jl, jr):
    P = T + tg
    teeth = lambda x: [bar(x + i * P, 0, x + i * P + T, H2) for i in range(3)]
    if jl:
        w = tl + 2 * P + T + (tg if jr else 0)
        x = tl + P + T // 2
        return Form(w, [bar(0, 0, w, T)] + teeth(tl), (x, H2), (x, 0))
    x0 = T + F
    w = x0 + 2 * P + T
    p = cup(x0 + T, T, T) + teeth(x0)
    if jr:
        w += tg
    p.append(bar(x0, 0, w, T))
    return Form(w, p, (x0 + P + T // 2, H2), (x0, -T))


def loop(x):
    """The long closed loop of sad: its left side is the diagonal."""
    w = 2 * T + lw
    return [[(x, 0), (x + w, 0), (x + w, B), (x + run(B), B)],
            [(x + run(T) + T, T), (x + w - T, T), (x + w - T, S), (x + run(S) + T, S)]]


def sad(jl, jr):
    L = 2 * T + lw
    if jl:
        x = tl + T
        w = x + L + (side if jr else 0)
        return Form(w, [bar(0, 0, w, T), bar(tl, 0, tl + T, H2), loop(x)], (x + L - F // 2 - e, B), (x + F, 0))
    x = 2 * T + F
    w = x + L + (side if jr else 0)
    p = cup(x, T, H2) + [loop(x), bar(x - T, 0, w, T)]
    return Form(w, p, (x + L - F // 2 - e, B), (B, -T))


def tah(jl, jr):
    """The stem is the left wall of the loop; a foot runs on to the left of it."""
    L = 2 * T + lw
    a = u if jl else g
    w = a + L + (side if jr else 0)
    p = [bar(0, 0, w, T), stem(a, 0, A), box(a, 0, L)]
    return Form(w, p, (a + L - F // 2 - e, B), (a + L // 2, 0))


def ain_head(x):
    """The closed head of medial ain: a flat top, narrowing down the diagonal to the band."""
    q = x + u + T - (T - 144 if T > 350 else 38)     # foot of the diagonal side
    r = q + run(S) + T
    return r - x, [bar(x, S, r, B), bar(x + u, 0, x + u + T, B), cut(q, 0, S)]


def ain(jl, jr):
    if jl and not jr:
        w = u + B + g
        return Form(w, [bar(0, 0, w, T), cut(u, 0, S), bar(u + run(S), S, w - h, B)], (u + F + e, B), (u + F, 0))
    hw, _ = ain_head(0)
    if jl:
        w = g + hw + h
        return Form(w, [bar(0, 0, w, T), *ain_head(g)[1]], (g + hw // 2, B), (g + u + T, 0))
    if not jr:
        x2 = run(S)                                  # the upper c leans on an upright belly
        r = x2 + B - h
        return Form(r, [cut(0, 0, S), bar(0, -DB, T, T), bar(0, -DB, r, T - DB), bar(x2, S, r, B), bar(0, 0, r - g, T)], (x2 + F - e, B), (F, -DB))
    x = 0
    w = hw + h
    return Form(w, [bar(u, -DB, u + T, T), bar(u, -DB, w - h, T - DB), *ain_head(x)[1], bar(u, 0, w, T)], (hw // 2, B), (F, -DB))


def feh(jl, jr):
    if jl:
        w = side + RW + (side if jr else 0)
        return Form(w, [bar(0, 0, w, T), box(side)], (side + RW // 2, B), (side + RW // 2, 0))
    x = T + F
    w = x + RW + (side if jr else 0)
    return Form(w, [bar(0, 0, w, T), stem(0, 0, H2), box(x)], (x + RW // 2, B), (w // 2, 0))


def qaf(jl, jr):
    if jl:
        return feh(jl, jr)
    x = T + u
    w = x + RW
    p = [box(x), bar(w - T, -D, w, T), bar(0, -D, w, T - D), stem(0, -D, T)]
    if jr:
        p.append(bar(w - T, 0, w + side, T))
        w += side
    return Form(w, p, (x + RW // 2, B), (x, -D))


def waw(jl, jr):
    """The tail leaves the middle of the head and passes to the left of it."""
    d = run(D)
    x = max(0, d - u)                                # left side of the head
    p = [box(x), cut(0, -D, 0), bar(x, 0, x + RW, T)]
    w = x + RW + (g if jr else 0)
    if jr:
        p.append(bar(x + RW - T, 0, w, T))
    return Form(w, p, (x + RW // 2, B), (x + T, -D))


def meem(jl, jr):
    if jl:
        w = side + RW + (side if jr else 0)
        return Form(w, [box(side, -T), bar(0, 0, side + g, T)] + ([bar(w - T, 0, w, T)] if jr else []), (side + RW // 2, S), (side + RW // 2, -T))
    x = u                        # the tail stands clear of the head, under the band
    deep = D + g
    w = x + RW + (side if jr else 0)
    tail = poly((0, -deep), (T, -deep), (T, T), (0, T))
    return Form(w, [box(x), tail, bar(0, 0, w, T)], (x + RW // 2, B), (B, 0))


def eye(x=0):
    """The isolated heh: a leaning eye, cut by the diagonal at opposite corners."""
    w = 2 * T + 377
    k = B - T                                        # height of the cut corners
    d = run(k)
    return [[(x, 0), (x + w - d, 0), (x + w, k), (x + w, B), (x + d, B), (x, T)],
            [(x + T, T), (x + w - T - e, T), (x + w - T, T + h), (x + w - T, S), (x + T + e, S), (x + T, S - h)]]


def heh(jl, jr):
    if jl:
        w = side + RW + (side if jr else 0)
        return Form(w, [bar(0, 0, w, T), box(side), ring(side, -D, side + RW, T, side + T, T - D, side + RW - T, 0)], (side + RW // 2, B), (side + RW // 2, -D))
    w = 2 * T + 377
    p = [eye()]
    if jr:
        p.append(bar(w - run(B - T) - T // 2, 0, w + g, T))
    return Form(w + (g if jr else 0), p, (w // 2 + g // 2, B), (w // 2 - h, 0))


def yeh(jl, jr):
    if jl:
        return tooth(jl, jr)
    w = 2 * T + 843
    p = [bar(0, -D, w, T - D), stem(0, -D, T if jr else T - D + c), bar(w - T, -D, w, T)]
    if jr:
        p.append(bar(w - T, 0, w + g, T))
        return Form(w + g, p, (w // 2, T), (w // 2, -D))
    a = w - B
    p += [bar(a, 0, w, T), cut(a, 0, S), bar(a + run(S), S, w, B)]
    return Form(w, p, (a + F, B), (w // 2, -D))


def kaf_open(jl, jr, second=False):
    """The open kaf (keheh): body, and a flag that is the diagonal itself."""
    a = side if jl else T + g
    bw = RW
    w = a + bw + (side if jr else 0)
    p = [bar(0, 0, w, T), bar(a + bw - T, 0, a + bw, B), bar(a, S, a + bw, B), cut(a, S, AL)]
    if not jl:
        p.append(stem(0, 0, H2))
    if second:
        p.append(cut(a - g - u, B, AL, u))
    return Form(w, p, (a + bw - u, B), (a + bw // 2, 0))


def kaf(jl, jr):
    if jl:
        return kaf_open(jl, jr)
    small = scaled(hamza_iso(False, False).parts, 0, 0, 1)
    sw = max(x for p in small for c_ in p for x, _ in c_)
    w = 2 * T + 2 * g + sw
    p = [bar(0, 0, w, T), stem(0, 0, H2), stem(w - T, 0, A)] + moved(small, T + g, T + g)
    if jr:
        p.append(bar(0, 0, w + side, T))
    return Form(w + (side if jr else 0), p, (T + g + sw // 2, T + g + F), (w // 2, 0))


def lam(jl, jr):
    if jl:
        w = side + T + (side if jr else 0)
        return Form(w, [bar(0, 0, w, T), stem(side, 0, A)], (side + T // 2, A), (side + T // 2, 0))
    w = 2 * T + 2 * u
    p = [bar(0, -T, w, 0), stem(0, -T, S), stem(w - T, -T, A)]
    if jr:
        p.append(bar(w - T, 0, w + side, T))
    return Form(w + (side if jr else 0), p, (w - T // 2, A), (w // 2, -T), extra={'floor': B + g})


def lam_alef(jl, jr, top=None):
    """Lam upright; the foot of alef runs out to the left along the diagonal."""
    x = run(S)                                       # alef
    y = x + T + max(u, MG + round(0.62 * T) + 188 - T)      # lam; room for a mark on each stem
    w = y + T
    p = [stem(x, 0, top or A), bar(x, 0, w, T), poly((0, 0), (x, 0), (x, S)), stem(y, 0, A)]
    if jr:
        p.append(bar(y, 0, w + side, T))
    return Form(w + (side if jr else 0), p, (x + T // 2, top or A), (F, 0), extra={'lam': (y + T // 2, A)})


def hamza_iso(jl, jr):
    d = run(S)
    return Form(B + h, [bar(0, 0, B, T), cut(g, 0, S), bar(g + d, S, B + h, B)], (F, B), (F, 0))


def yeh_barree(jl, jr):
    p = [bar(0, 0, 1597, T), bar(0, -D, T, T), bar(0, -D, 1597, T - D)]
    if not jr:
        p.append(bar(1597 - T, 0, 1597, H2))
    return Form(1597, p, (1597 - T // 2 if not jr else B, H2 if not jr else T), (B, -D))


def heh_two_eyes(jl, jr):
    """Urdu do-chashmi heh: the double loop in every position."""
    a = side if jl else 0
    w = a + RW + (side if jr else 0)
    f = heh(True, True).parts[1:]
    return Form(w, moved(f, a - side) + ([bar(0, 0, a + T, T)] if jl else []) + ([bar(a + RW - T, 0, w, T)] if jr else []), (a + RW // 2, B), (a + RW // 2, -D))
