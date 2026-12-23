"""Names, metrics and OpenType behaviour, written as feature code from the glyph list."""
from .grid import *
from . import letters

METRICS = (3200, 2360)                     # the tallest and the deepest stack of marks (check.py measures them)


def names(cut):
    n = dict(
        copyright='Copyright 2026 The Hayzo Project Authors',
        familyName='Hayzo Display', styleName='Bold', uniqueFontIdentifier=f'0.100;HAYZ;HayzoDisplay-{cut}',
        fullName=f'Hayzo Display {cut}', version='Version 0.100', psName=f'HayzoDisplay-{cut}',
        licenseDescription='This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org',
        licenseInfoURL='https://openfontlicense.org',
    )
    if cut == 'Black':                                   # a third weight needs the typographic family names
        n.update(familyName='Hayzo Display Black', styleName='Regular', typographicFamily='Hayzo Display', typographicSubfamily='Black')
    return n


ALEFS = ('alef', 'alefhamza', 'alefhamzab', 'alefmadda', 'alefwasla')


def text(glyphs):
    names = {x.name for x in glyphs}
    L = ['languagesystem DFLT dflt;', 'languagesystem arab dflt;', 'languagesystem arab ARA;', 'languagesystem arab FAR;', 'languagesystem arab URD;', 'languagesystem latn dflt;']
    a = L.append
    marks = [x for x in glyphs if x.kind == 'mark']
    a('@MARKS = [' + ' '.join(x.name for x in marks) + '];')
    a('feature ccmp { lookup compose { lookupflag 0;')
    for base, mk, res in (('alef', 'hamzaabove', 'alefhamza'), ('alef', 'hamzabelow', 'alefhamzab'), ('alef', 'maddah', 'alefmadda'), ('waw', 'hamzaabove', 'wawhamza'), ('yeh', 'hamzaabove', 'yehhamza'), ('alefmaksura', 'hamzaabove', 'yehhamza'), ('farsiyeh', 'hamzaabove', 'yehhamza')):
        a(f'  sub {base} {mk} by {res};')
    a('} compose; } ccmp;')
    for f in ('init', 'medi', 'fina'):
        a(f'feature {f} {{ lookupflag IgnoreMarks;')
        for n, (_, _, j, *_r) in letters.LETTERS.items():
            if f in letters.FORMS[j]:
                a(f'  sub {n} by {n}.{f};')
        a(f'}} {f};')
    a('feature rlig { lookupflag RightToLeft IgnoreMarks;')
    for al in ALEFS:
        a(f'  sub lam.init {al}.fina by lam_{al};')
        a(f'  sub lam.medi {al}.fina by lam_{al}.fina;')
    a('} rlig;')
    # every mark is its own class, so each letter can hold each mark at its own measured place
    def held(on):
        return ' '.join(f'<anchor {x} {y}> mark @M_{m}' for m, (x, y) in on.items())
    for m in marks:
        a(f'markClass {m.name} <anchor 0 0> @M_{m.name};')
    a('feature mark { lookup m2b { lookupflag RightToLeft;')
    for x in glyphs:
        if x.kind == 'base' and hasattr(x, 'on'):
            a(f'  pos base {x.name} {held(x.on)};')
    a('} m2b; lookup m2l { lookupflag RightToLeft;')
    for x in glyphs:
        if x.kind == 'liga':
            a(f'  pos ligature {x.name} {held(x.on[0])} ligComponent {held(x.on[1])};')
    a('} m2l; } mark;')
    for side, name in ((1, 'mmt'), (-1, 'mmb')):
        a(('feature mkmk { ' if side == 1 else '') + f'lookup {name} {{ lookupflag RightToLeft;')
        for x in marks:
            if x.anchors['side'] == side:
                a(f'  pos mark {x.name} {held(x.on)};')
        a(f'}} {name};' + (' } mkmk;' if side == -1 else ''))
    a('feature pnum { sub one_ar by one_ar.pnum; sub zero_ar by zero_ar.pnum; } pnum;')
    a('feature zero { sub zero by zero.slash; } zero;')
    a('table GDEF { GlyphClassDef [' + ' '.join(x.name for x in glyphs if x.kind in ('base', 'latin', 'sign') and x.name != '.notdef') + '], [' + ' '.join(x.name for x in glyphs if x.kind == 'liga') + '], @MARKS, ; } GDEF;')
    return '\n'.join(L)
