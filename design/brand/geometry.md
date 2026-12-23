# hayzo · geometry

φ = 1.6180339887. One unit **u** per concept; in the master SVG files u = 10 px. Every primary length is u·φⁿ with integer n.
This file is written by `gen.js`; the tables are computed from the same numbers that are written into the SVG paths, and the checks are evaluated at generation time.

Shared rules: clear space around marks and lockups = uφ · gap mark ↔ wordmark = uφ³ · wordmark stroke = u · wordmark baseline = base of the mark.

## 1 · Spiral Haa

**Primary lengths**

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| stroke s | 1.000000 | 0 | u |
| outer radius R₁ (arc 1) | 6.854102 | 4 | uφ⁴ |
| outer radius R₂ (arc 2) | 4.236068 | 3 | uφ³ |
| outer radius R₃ (arc 3) | 2.618034 | 2 | uφ² |
| inner radius of arc 3 (R₃ − s) | 1.618034 | 1 | uφ |
| width = head stroke length | 6.854102 | 4 | uφ⁴ |
| height | 11.090170 | 5 | uφ⁵ |
| terminal above the base (= R₃) | 2.618034 | 2 | uφ² |
| right edge between c₁ and the terminal | 1.618034 | 1 | uφ |

Derived (sums or differences of the lengths above; all on the lattice a + bφ):

| length | value ÷ u | as powers | a + bφ |
|---|---:|---|---|
| inner radius of arc 1 (R₁ − s) | 5.854102 | φ⁴ − 1 | 1 + 3φ |
| inner radius of arc 2 (R₂ − s) | 3.236068 | φ³ − 1 | 2φ |

| check | result | detail |
|---|---|---|
| bounding box is a golden rectangle | pass | h/w = 1.6180339887 |
| arc 1 → arc 2 meet, outer edge | pass |  |
| arc 1 → arc 2 meet, inner edge | pass |  |
| arc 2 → arc 3 meet, outer edge | pass |  |
| arc 2 → arc 3 meet, inner edge | pass |  |
| c₁, c₂ and joint 1 collinear (tangent-continuous) | pass |  |
| c₂, c₃ and joint 2 collinear (tangent-continuous) | pass |  |
| head stroke tangent to arc 1 at the tip | pass | arc 1 starts on the top edge, directly above c₁ |
| terminal ends on the right edge | pass |  |
| radii ratio R₁:R₂:R₃ = φ² : φ : 1 | pass |  |

Audit of emitted primitives — mark 1: 4 primitives, 7 distinct sizes.

| size ÷ u | exponent | a + bφ | used by |
|---:|---:|---|---|
| 6.854102 | 4 | 2 + 3φ | head w, arc 1 R |
| 5.854102 | — | 1 + 3φ | arc 1 r |
| 4.236068 | 3 | 1 + 2φ | arc 2 R |
| 3.236068 | — | 2φ | arc 2 r |
| 2.618034 | 2 | 1 + φ | arc 3 R |
| 1.618034 | 1 | φ | arc 3 r |
| 1.000000 | 0 | 1 | head h |

5 of 7 sizes are pure powers of φ; the rest are sums of powers (lattice a + bφ). Coordinates: 8 of 8 on the lattice.

## 2 · Open Frame

**Primary lengths**

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| bar thickness s | 1.000000 | 0 | u |
| head slot | 0.618034 | -1 | uφ⁻¹ |
| counter width | 6.854102 | 4 | uφ⁴ |
| counter height | 4.236068 | 3 | uφ³ |
| head block (bar + slot + bar) | 2.618034 | 2 | uφ² |

Derived (sums or differences of the lengths above; all on the lattice a + bφ):

| length | value ÷ u | as powers | a + bφ |
|---|---:|---|---|
| width (s + counter width) | 7.854102 | φ⁰ + φ⁴ | 3 + 3φ |
| height (3s + slot + counter height) | 7.854102 | 3φ⁰ + φ⁻¹ + φ³ | 3 + 3φ |

| check | result | detail |
|---|---|---|
| counter is a golden rectangle | pass | w/h = 1.6180339887 |
| outline is a square | pass | w − h = 8.88e-16 |
| side = 3φ²·u | pass |  |
| head block = uφ² (2 + φ⁻¹ = φ²) | pass |  |
| counter share of the square | pass | 47.1 % of the area |

Audit of emitted primitives — mark 2: 5 primitives, 4 distinct sizes.

| size ÷ u | exponent | a + bφ | used by |
|---:|---:|---|---|
| 7.854102 | — | 3 + 3φ | head bar w, middle bar w, floor bar w |
| 6.236068 | — | 3 + 2φ | back wall h |
| 2.618034 | 2 | 1 + φ | drop h |
| 1.000000 | 0 | 1 | head bar h, drop w, middle bar h, back wall w … |

2 of 4 sizes are pure powers of φ; the rest are sums of powers (lattice a + bφ). Coordinates: 10 of 10 on the lattice.

## 3 · Layers

**Primary lengths**

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| square 0 (visible part of R₀) | 6.854102 | 4 | uφ⁴ |
| square 1 (visible part of R₁) | 4.236068 | 3 | uφ³ |
| square 2 (R₂ minus the void) | 2.618034 | 2 | uφ² |
| void width | 2.618034 | 2 | uφ² |
| void height | 1.618034 | 1 | uφ |
| width | 6.854102 | 4 | uφ⁴ |
| height | 11.090170 | 5 | uφ⁵ |
| tone of R₀ (ink fraction) | 0.381966 | -2 | uφ⁻² |
| tone of R₁ | 0.618034 | -1 | uφ⁻¹ |
| tone of R₂ | 1.000000 | 0 | u |

| check | result | detail |
|---|---|---|
| R0 is a golden rectangle | pass | 6.8541 × 11.0902 |
| R1 is a golden rectangle | pass | 6.8541 × 4.2361 |
| R2 is a golden rectangle | pass | 2.6180 × 4.2361 |
| R3 is a golden rectangle | pass | 2.6180 × 1.6180 |
| each rectangle is the previous × 1/φ | pass |  |
| orientation alternates (quarter turn) | pass |  |
| two sheets of φ⁻² ink stack to φ⁻¹ | pass | 1 − (1 − φ⁻²)² = φ⁻¹ |
| pole of the spiral = (φ⁵/√5, φ⁶/√5)·u: inside every remainder of the subdivision, on a diagonal of R0 and of R1, inside the void | pass | (4.959675, 8.024922) |
| void share of the rectangle | pass | 5.6 % of the area (= φ⁻⁶) |

Audit of emitted primitives — mark 3: 3 primitives, 3 distinct sizes.

| size ÷ u | exponent | a + bφ | used by |
|---:|---:|---|---|
| 6.854102 | 4 | 2 + 3φ | layer 0 w, layer 0 h |
| 4.236068 | 3 | 1 + 2φ | layer 0 w, layer 0 h |
| 2.618034 | 2 | 1 + φ | layer 0 w, layer 0 h |

3 of 3 sizes are pure powers of φ; the rest are sums of powers (lattice a + bφ). Coordinates: 6 of 6 on the lattice.

## 4 · Two Directions, One Space

**Primary lengths**

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| stroke s | 1.000000 | 0 | u |
| void width | 11.090170 | 5 | uφ⁵ |
| void height | 6.854102 | 4 | uφ⁴ |
| wall (inner length) | 4.236068 | 3 | uφ³ |
| side opening | 2.618034 | 2 | uφ² |

Derived (sums or differences of the lengths above; all on the lattice a + bφ):

| length | value ÷ u | as powers | a + bφ |
|---|---:|---|---|
| width (void + 2s) | 13.090170 | φ⁵ + 2φ⁰ | 5 + 5φ |
| height (void + 2s) | 8.854102 | φ⁴ + 2φ⁰ | 4 + 3φ |

| check | result | detail |
|---|---|---|
| void is a golden rectangle | pass |  |
| piece B = piece A turned 180° about the centre | pass |  |
| wall : opening = φ | pass |  |
| void share of the bounding box | pass | 65.6 % of the area |

Audit of emitted primitives — mark 4: 4 primitives, 3 distinct sizes.

| size ÷ u | exponent | a + bφ | used by |
|---:|---:|---|---|
| 13.090170 | — | 5 + 5φ | A bar w, B bar w |
| 4.236068 | 3 | 1 + 2φ | A wall h, B wall h |
| 1.000000 | 0 | 1 | A bar h, A wall w, B bar h, B wall w |

2 of 3 sizes are pure powers of φ; the rest are sums of powers (lattice a + bφ). Coordinates: 8 of 8 on the lattice.

## Latin wordmark · hayzo / hayzoUI

**Primary lengths**

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| stroke | 1.000000 | 0 | u |
| bowl outer radius | 2.618034 | 2 | uφ² |
| bowl inner radius | 1.618034 | 1 | uφ |
| ascender = descender | 2.618034 | 2 | uφ² |
| letter gap | 1.618034 | 1 | uφ |
| width of z | 4.236068 | 3 | uφ³ |
| UI stroke (light) | 0.618034 | -1 | uφ⁻¹ |
| U bowl outer radius | 1.618034 | 1 | uφ |
| U bowl inner radius | 1.000000 | 0 | u |
| gap U–I | 1.000000 | 0 | u |

Derived (sums or differences of the lengths above; all on the lattice a + bφ):

| length | value ÷ u | as powers | a + bφ |
|---|---:|---|---|
| x-height = bowl diameter (2 radii) | 5.236068 | 2φ² | 2 + 2φ |
| h height (x-height + ascender) | 7.854102 | 3φ² | 3 + 3φ |

Audit of emitted primitives — hayzoUI: 18 primitives, 8 distinct sizes.

| size ÷ u | exponent | a + bφ | used by |
|---:|---:|---|---|
| 7.854102 | — | 3 + 3φ | h stem h, y stem h |
| 5.236068 | — | 2 + 2φ | a stem h, I h |
| 4.236068 | 3 | 1 + 2φ | z top w, z foot w |
| 3.618034 | — | 2 + φ | U stem h |
| 2.618034 | 2 | 1 + φ | h arch R, h leg h, a bowl R, y bowl R … |
| 1.618034 | 1 | φ | h arch r, a bowl r, y bowl r, o r … |
| 1.000000 | 0 | 1 | h stem w, h leg w, a stem w, y stem w … |
| 0.618034 | -1 | -1 + φ | U stem w, I w |

5 of 8 sizes are pure powers of φ; the rest are sums of powers (lattice a + bφ). Coordinates: 40 of 42 on the lattice, 2 off-lattice: z diagonal 21.9039; z diagonal 23.4567.

Exception, stated: the diagonal of **z** joins the two bars inside a box uφ³ × 2uφ²; its horizontal width (1.341641u) is solved so that its perpendicular thickness is exactly u. That one number and its angle are not powers of φ.
y is h turned 180° about the centre of its bowl.

| check | result | detail |
|---|---|---|
| bowl ring: φ² − 1 = φ | pass |  |
| U ring: φ − φ⁻¹ = 1 | pass |  |
| h height = side of mark 2 | pass | ascender line = top of the square |
| x-height line = ceiling of the counter of mark 2 | pass |  |
| letter bowls = arc 3 of mark 1 (same radii, same centre line) | pass |  |
| ascender line = top edge of the void of mark 4 | pass |  |
| only the z diagonal is off the lattice | pass | 2 coordinates |

## Arabic wordmark · «حيّز» (square Kufic)

**Primary lengths**

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| stroke | 1.000000 | 0 | u |
| ح slot height | 1.618034 | 1 | uφ |
| ح slot depth | 2.618034 | 2 | uφ² |
| baseline ح → tooth of ي | 1.618034 | 1 | uφ |
| tooth rise above the baseline bar | 1.618034 | 1 | uφ |
| baseline tooth → ز | 2.618034 | 2 | uφ² |
| ز descent below the baseline | 2.618034 | 2 | uφ² |
| ز foot beyond the drop | 1.618034 | 1 | uφ |
| dot (ي and ز), side | 1.000000 | 0 | u |
| gap between the two dots of ي (= tooth width) | 1.000000 | 0 | u |
| gap baseline ↔ dots, tooth ↔ shadda | 0.618034 | -1 | uφ⁻¹ |
| shadda stroke | 0.618034 | -1 | uφ⁻¹ |
| shadda inner gap | 0.381966 | -2 | uφ⁻² |
| shadda width | 2.618034 | 2 | uφ² |
| shadda height | 1.618034 | 1 | uφ |
| ز arc tail, outer radius (variant used with mark 1) | 2.618034 | 2 | uφ² |
| ز arc tail, inner radius | 1.618034 | 1 | uφ |

Derived (sums or differences of the lengths above; all on the lattice a + bφ):

| length | value ÷ u | as powers | a + bφ |
|---|---:|---|---|
| ح width (slot depth + stroke) | 3.618034 | φ² + φ⁰ | 2 + φ |
| ح height (2 strokes + slot) | 3.618034 | 2φ⁰ + φ | 2 + φ |
| word width | 11.472136 | 4φ + 5 | 5 + 4φ |

Audit of emitted primitives — حيّز (square tail): 13 primitives, 6 distinct sizes.

| size ÷ u | exponent | a + bφ | used by |
|---:|---:|---|---|
| 9.854102 | — | 5 + 3φ | baseline w |
| 3.618034 | — | 2 + φ | haa head w, haa drop h |
| 2.618034 | 2 | 1 + φ | zay foot w, zay drop h, ya tooth h, shadda base w |
| 1.618034 | 1 | φ | shadda prong h |
| 1.000000 | 0 | 1 | zay foot h, zay drop w, zay dot w, zay dot h … |
| 0.618034 | -1 | -1 + φ | shadda base h, shadda prong w |

4 of 6 sizes are pure powers of φ; the rest are sums of powers (lattice a + bφ). Coordinates: 22 of 26 on the lattice, 4 on the half-lattice (centred elements).

Audit of emitted primitives — حيّز (arc tail): 12 primitives, 6 distinct sizes.

| size ÷ u | exponent | a + bφ | used by |
|---:|---:|---|---|
| 9.854102 | — | 5 + 3φ | baseline w |
| 3.618034 | — | 2 + φ | haa head w, haa drop h |
| 2.618034 | 2 | 1 + φ | zay tail R, ya tooth h, shadda base w |
| 1.618034 | 1 | φ | zay tail r, shadda prong h |
| 1.000000 | 0 | 1 | zay dot w, zay dot h, baseline h, ya tooth w … |
| 0.618034 | -1 | -1 + φ | shadda base h, shadda prong w |

4 of 6 sizes are pure powers of φ; the rest are sums of powers (lattice a + bφ). Coordinates: 20 of 24 on the lattice, 4 on the half-lattice (centred elements).

| check | result | detail |
|---|---|---|
| ح is a square | pass |  |
| ح slot is a golden rectangle | pass |  |
| shadda box is a golden rectangle | pass |  |
| shadda width = 3 strokes + 2 gaps | pass | 3φ⁻¹ + 2φ⁻² = φ² |
| two dots + their gap + flanks = 3u, on the grid | pass | dots sit in the columns either side of the tooth |
| letterforms | pass | ح initial, no dot · ي medial: tooth, two dots below, shadda above · ز final: joined from the right, not to the left, one dot above |

The shadda is centred on the tooth, which puts its coordinates on the half-lattice; every one of its sizes is still a power of φ.

## Pixel-snapped favicons

At 16 and 32 px the irrational lengths are replaced by integers. Fibonacci numbers (1, 2, 3, 5, 8, 13, 21) or their doubles are used wherever they fit, since consecutive Fibonacci numbers are the integer approximation of φ.

| concept | size | integers | ratio achieved (target 1.618) |
|---|---|---|---|
| 1 Spiral Haa | 16 | s 2 · R 8, 5, 3 · 8×13 · offset 4,1 | 1.600 |
| 1 Spiral Haa | 32 | s 4 · R 16, 10, 6 · 16×26 · offset 8,3 | 1.600 |
| 2 Open Frame | 16 | s 2 · slot 1 · counter 13×8 · 15×15 · offset 1,1 | 1.625 |
| 2 Open Frame | 32 | s 4 · slot 2 · counter 26×16 · 30×30 · offset 1,1 | 1.625 |
| 3 Layers | 16 | squares 8, 5, 3 · void 3×2 · offset 4,1 | 1.600 |
| 3 Layers | 32 | squares 16, 10, 6 · void 6×4 · offset 8,3 | 1.600 |
| 4 Two Directions, One Space | 16 | s 2 · void 10×6 · wall 4 · opening 2 · offset 1,3 | 1.667 |
| 4 Two Directions, One Space | 32 | s 3 · void 21×13 · wall 8 · opening 5 · offset 2,6 | 1.615 |

## Result

All checks pass. Every primary length is u·φⁿ; every other size is a sum of such lengths; the only number outside the system is the diagonal of the letter z.

<!-- refinement -->
## Concept 3 · refinement (colour, Arabic word, the o)

Written by `final.js`. The mark itself is unchanged.

### Colour

Three colours are defined in OKLCH; the other three are RGB negatives (255 − channel).

| colour | L | C | h | hex | in sRGB gamut |
|---|---|---|---|---|---|
| Paper | 1 − φ⁻⁶ = 0.944272 | φ⁻⁸ = 0.021286 | 360°/φ³ = 84.9845° | #F3ECDD | yes |
| Gold | 1 − φ⁻⁴ = 0.854102 | φ⁻⁴ = 0.145898 | 360°/φ³ = 84.9845° | #FBC74F | yes |
| Vermilion | 1 − φ⁻² = 0.618034 | φ⁻⁴ = 0.145898 | 360°/φ⁵ = 32.4612° | #CE5F4A | yes |

| colour | = | hex |
|---|---|---|
| Ink | 255 − Paper | #0C1322 |
| Lapis | 255 − Gold | #0438B0 |
| Turquoise | 255 − Vermilion | #31A0B5 |

| contrast (WCAG ratio) | value |
|---|---:|
| ink on paper | 15.77 |
| vermilion on paper | 3.33 |
| gold on paper | 1.33 |
| paper on ink | 15.77 |
| turquoise on ink | 6.03 |
| lapis on ink | 1.94 |

### Arabic word — sizing rule

Top of ح = 2uφ² = 5.236068u (the Latin x-height). The joining stroke is measured on the outline as the modal vertical run that crosses the baseline.

| option | typeface, weight | em in u | join stroke in u | deviation from u | top of ح in u | max diff vs Chromium |
|---|---|---:|---:|---:|---:|---:|
| A1 (recommended) | Tajawal 500 | 11.7138 | 0.9722 | -2.8 % | 5.236068 | 0.04 % |
| A2 | Readex Pro 300 | 12.3492 | 0.9262 | -7.4 % | 5.236068 | 0.00 % |
| A3 | Noto Kufi Arabic 500 | 10.5142 | 0.9673 | -3.3 % | 5.236068 | 0.05 % |
| A4 | Almarai 700 | 11.0934 | 1.1426 | 14.3 % | 5.236068 | 0.02 % |
| A5 | Vazirmatn 300 | 13.7834 | 1.0364 | 3.6 % | 5.236068 | 0.11 % |
| A6 | Alexandria 400 | 9.8608 | 1.1537 | 15.4 % | 5.236068 | 0.03 % |
| A7 | IBM Plex Sans Arabic 400 | 13.9628 | 1.1868 | 18.7 % | 5.236068 | 0.02 % |

Licences: every typeface above is OFL-1.1; the licence text of each is in `work/fonts/<name>/package/LICENSE`. Shaping: harfbuzzjs (HarfBuzz, MIT). 108 renders (all candidate weights, the word and the tagline) were compared with Chromium; the largest difference is 0.19 % of ink pixels.

### Arabic word — drawn option B1 (two quarters of the ring)

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| stroke | 1.000000 | 0 | u |
| ح arcs: outer radius (both quarters) | 2.618034 | 2 | uφ² |
| ح arcs: inner radius | 1.618034 | 1 | uφ |
| ح head bar | 4.236068 | 3 | uφ³ |
| clear distance tooth → ح | 2.618034 | 2 | uφ² |
| tooth rise above the baseline bar | 2.618034 | 2 | uφ² |
| baseline ز → tooth | 1.618034 | 1 | uφ |
| ز tail: outer radius = descent | 2.618034 | 2 | uφ² |
| ز tail: inner radius | 1.618034 | 1 | uφ |
| dot radius | 0.618034 | -1 | uφ⁻¹ |
| gap baseline ↔ dots, tooth ↔ shadda, baseline ↔ dot of ز | 0.618034 | -1 | uφ⁻¹ |
| distance between the centres of the two dots of ي | 1.618034 | 1 | uφ |
| shadda stroke | 0.618034 | -1 | uφ⁻¹ |
| shadda bowl: outer radius | 1.000000 | 0 | u |
| shadda bowl: inner radius | 0.381966 | -2 | uφ⁻² |
| shadda prong rise | 0.618034 | -1 | uφ⁻¹ |

Derived: height of ح = φ² + φ + 1 = 2φ² = 5.236068u (check: pass). Option B2 replaces the two arcs by the diagonal of z: inner height 2φ² − 2 and run φ³ are those of the z, so the diagonal is identical (check: pass).

### Block wordmarks (the adopted lettering)

| length | value ÷ u | exponent n | = |
|---|---:|---:|---|
| bar | 1.618034 | 1 | uφ |
| counter (height) | 1.000000 | 0 | u |
| Latin counter width | 1.618034 | 1 | uφ |
| body height (bar + counter + bar) | 4.236068 | 3 | uφ³ |
| ascender = descender | 2.618034 | 2 | uφ² |
| gap between Latin letters | 1.000000 | 0 | u |
| horizontal width of every diagonal block | 1.618034 | 1 | uφ |
| diagonal: fall per unit of run | 1.618034 | 1 | uφ |
| a: reach of the slanted foot beyond the bowl | 1.000000 | 0 | u |
| z: letter width | 4.236068 | 3 | uφ³ |
| z: the two cut-out triangles, width | 1.618034 | 1 | uφ |
| z: the two cut-out triangles, height | 2.618034 | 2 | uφ² |
| ح head bar | 4.236068 | 3 | uφ³ |
| band ز → tooth | 1.618034 | 1 | uφ |
| band tooth → ح | 2.618034 | 2 | uφ² |
| tooth rise above the band | 1.618034 | 1 | uφ |
| ز tail descent | 2.618034 | 2 | uφ² |
| dot side | 1.000000 | 0 | u |
| gap band ↔ dots, tooth ↔ shadda | 0.618034 | -1 | uφ⁻¹ |
| shadda width | 2.618034 | 2 | uφ² |
| shadda height | 1.000000 | 0 | u |
| shadda prong | 0.618034 | -1 | uφ⁻¹ |
| shadda slit | 0.381966 | -2 | uφ⁻² |

Latin a and z (revised after the “hoyzo” review): **a** = arm, stem and foot of the block, with its whole left side replaced by the diagonal from the arm to a foot u beyond the bowl (variant “wedge”); **z** = a square uφ³ whose diagonal runs corner to corner and also cuts the ends of the bars, i.e. the block minus two halves of a golden rectangle uφ × uφ² (variant “cut”). Both use only the one diagonal.

Derived: Latin letter width = uφ + uφ + uφ = 3uφ (a: 3uφ + u, z: uφ³); body = 2uφ + u = uφ³ (check: pass); body = side of the middle square of the mark (check: pass); o counter uφ × u = the void of the mark ÷ φ (check: pass).
Vertices: 138 coordinates, 126 on the lattice a + bφ, 12 on the half-lattice (diacritics centred on the tooth), 0 elsewhere. The perpendicular thickness of a diagonal block is uφ·φ/√(1+φ²) = 1.376382u, a consequence, not a chosen length.

### The o and the lockup lines

| check | result | detail |
|---|---|---|
| ring radii = sides of the empty rectangle | pass | uφ² and uφ |
| centres of the Latin rings lie on the floor of the void | pass | y = uφ⁴ + uφ from the top of the mark |
| top of ح lies on the Latin x-height line | pass | y = uφ⁵ − 2uφ² |
| pole of the spiral (O) | pass | (φ⁵/√5, φ⁶/√5)·u = (4.959675, 8.024922), inside the void |
| pole dot of treatment 2 | pass | radius uφ⁻¹; clearance to the ring uφ − uφ⁻¹ = u |
| shared ring: gaps either side | pass | uφ (the Latin letter gap) |
| tagline size | pass | em = 11.7138u / φ² = 4.4743u; uφ⁻¹ below the lowest point of the word |
| tagline outlines inside the viewBox (tashkeel not clipped) | pass | 1000 outline points tested |
| lockup gaps | pass | mark ↔ word uφ³ · stacked: mark ↔ word uφ², word ↔ word uφ · clear space uφ |

### Final favicons (integers)

| size | squares | void | ratio |
|---|---|---|---:|
| 16 | 8, 5, 3 | 3 × 2 | 1.600 |
| 32 | 16, 10, 6 | 6 × 4 | 1.600 |
| 180 | 68, 42, 26 | 26 × 16 | 1.619 |
| 512 | 204, 126, 78 | 78 × 48 | 1.619 |
