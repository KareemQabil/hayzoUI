"""Where every mark sits on every letter, measured from the drawn outlines.

The mark is lowered onto the letter until its mean distance from the ink under it is MG, but no
point of the two comes closer than MF, measured in every direction. It may slide sideways when that brings it closer (a mark leaves the stem
of a final lam and stands over its bowl), at a price of one unit of height per unit slid.
"""
from .grid import *

STEP = 8
SLIDE = [0] + [s * k * STEP for k in range(1, 96) for s in (1, -1)]


def profile(contours, side):
    """{column: highest (side 1) or lowest (side -1) ink}"""
    out = {}
    for c_ in contours:
        for (x0, y0), (x1, y1) in zip(c_, c_[1:] + c_[:1]):
            a, b = sorted((x0, x1))
            for k in range(-(-a // STEP), b // STEP + 1):
                ys = (y0, y1) if x0 == x1 else (y0 + (y1 - y0) * (k * STEP - x0) / (x1 - x0),)
                for y in ys:
                    if k not in out or y * side > out[k] * side:
                        out[k] = y
            if a // STEP == b // STEP and x0 == x1:
                k = round(x0 / STEP)
                y = max(y0 * side, y1 * side) * side
                if k not in out or y * side > out[k] * side:
                    out[k] = y
    return out


def grow(prof, side, gap):
    """The profile pushed out by gap in every direction."""
    n = gap // STEP + 1
    disc = [(d, max(0, gap ** 2 - max(0, abs(d) * STEP - STEP) ** 2) ** .5) for d in range(-n, n + 1)]
    out = {}
    for k, y in prof.items():
        for d, r in disc:
            v = y + side * r
            if k + d not in out or v * side > out[k + d] * side:
                out[k + d] = v
    return out


def rest(grown, plain, mark, own, x, side):
    """Height at which a mark (its facing profile) rests when centred on column x."""
    v = [grown[k + x] * side - y * side for k, y in mark.items() if k + x in grown]
    if not v:
        return None
    hard = max(v)
    # optical: a tail or a slope touches the minimum with one point only, so look at the mean as well
    under = max(plain[k + x] * side for k in own if k + x in plain) if any(k + x in plain for k in own) else None
    if under is None:
        return hard * side
    lift = sum(y * side for y in own.values()) / len(own)
    return max(hard, under + MG - abs(lift)) * side


def settle(grown, plain, mark, own, x0, side, lo, hi, floor=None, reach=192, price=1):
    """Best (x, y): lowest resting place. Sliding costs price a unit; ink of the mark itself (own)
    hanging out of lo..hi costs three times that, because a neighbouring letter may stand there. lo None: x0 is fixed."""
    a, b = min(own) * STEP, max(own) * STEP
    best = None
    for d in SLIDE if lo is not None else (0,):
        if abs(d) > reach:
            break
        k = round((x0 + d) / STEP)
        y = rest(grown, plain, mark, own, k, side)
        if y is None:
            continue
        if floor is not None:
            y = max(y * side, floor * side) * side
        out = 0 if lo is None else max(0, lo - k * STEP - a) + max(0, k * STEP + b - hi)
        cost = y * side + abs(d) * price + 3 * price * out
        if best is None or cost < best[0] - 1:
            best = (cost, x0 + d, y)
    return best[1], round(best[2])
