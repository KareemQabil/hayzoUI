# @hayzo/styles/typography — English

This is the English rendering of `README.md` (Arabic), which is the primary document and opens with the smallest
usage. ADR 0010 makes module READMEs Arabic; the brief for this module asked for English as well, so it lives in
this separate file. If the two disagree, the Arabic file wins.

```ts
import { safeLineHeight } from '@hayzo/styles/typography'

safeLineHeight('Cairo') // 1.7
safeLineHeight('Cairo', { tashkeel: true }) // 2.34
```

One import, one call: the smallest `line-height` at which the font's ink is not cut in one clipping line box.

**Evidence level: unit-verified only** (Vitest on Node). Every number is **derived from font files, not from
rendered pixels**: nothing was shown in a browser or run through a shaping engine. The bounds say what the font's
measurements allow; they do not prove what a given browser draws. This module is measurement, not taste: it does
not say which font looks better or which line height reads more comfortably.

## Purpose

Arabic type is taller and deeper than Latin: marks above the letters, tails and dots below. A line height that
suits Latin (1.2–1.5) clips Arabic or makes its lines touch. No single "safe" number exists, because fonts differ
widely: the single-line bound without tashkeel runs from 1.29 to 1.96 across the measured interface families, and
the paragraph bound for fully vocalised text from 1.75 to 3.19.

Per font, from its own metrics, the module computes: safe line heights; the minimum height of a control; the
`@font-face` values that make a Latin face share the Arabic face's line box and optical size; a proposal of
script-aware typography tokens; and checks over CSS declarations that damage Arabic text.

## Measured basis

Source: the research corpus at commit `b833d48`, `data/fonts`: 64 open Arabic families measured from the font
files (`head`, `hhea`, `OS/2`, `glyf` bounding boxes, `GPOS` anchors). `knowledge/compile/fonts.mjs` compiles them
into `packages/styles/src/generated/font-metrics.ts`.

- **63 families** in the table, 37 of them labelled by the corpus as candidates for interface text. All OFL-1.1,
  file confidence `verified`.
- **Excluded: Vazir Code.** Nonstandard licence (`Bitstream-Vera AND LicenseRef-public-domain`), confidence
  `needs-review`. The generator stops on any other licence outside its allowlist.
- **Six Latin reference faces** (Inter, Roboto, IBM Plex Sans, Noto Sans, Lexend, Open Sans) from a corpus report
  file with no provenance record: confidence `unrated`.

Each row carries `unitsPerEm`; the `hhea` set; the alternate set a browser may read instead (`OS/2 typo` when
USE_TYPO_METRICS is set, otherwise `OS/2 win`) when it differs; x-height and cap height **as declared** in `OS/2`;
weights; italic; tabular-digit facts; and ink extents `[top, depth]` (font units, depth positive) for
`unvocalised`, `singleMark`, `fullStack` and `latinBasic`. An extent is the **envelope over the measured weights**.

**Not in the corpus:** Arabic tooth height and loop height. Neither was measured, so neither is in the table.

Per-family limits (`limits`): `heaviest-weight-not-measured` (6), `cursive-attachment-not-modelled` (12),
`file-excluded-from-bounds` (1, Tajawal ExtraBold), `instance-metrics-differ` (3).

## Formulas

`S` font size in px, `L` unitless line-height, `A`, `D` ascent and descent of the metric set in use (em), `T`, `B`
highest and deepest ink of the scenario (em, `B` positive), `k = A − D`.

Line box (CSS 2.1 §10.8): the content area is `A + D`; the rest of the line-height is split in two equal halves.
The baseline sits `(L + k) / 2` below the top of the line box and `(L − k) / 2` above its bottom.

```
containment (one clipping line)     L ≥ max(2T − k, 2B + k)
stacking (between lines)            L ≥ T + B
sparse marks, between lines         L ≥ max(T₁ + B₀, T₀ + B₁)      0 = bare, 1 = single mark
pixels                              px = bound × S + 2 × pixelSlackPx, up to a whole px, ÷ S, up to 0.001
control height                      H ≥ max(2T − k, 2B + k) × S + 2 × pixelSlackPx + 2 × paddingBlockPx
block edge overflow                 start = T − (L + k) / 2,   end = B − (L − k) / 2   (when positive)
```

Containment is never below stacking. Containment is the maximum over the metric sets in the table; stacking does
not depend on them. `'sparse'` is a risk tier, not a guarantee. `pixelSlackPx` (default 1 per ink edge) is an
allowance for integer rounding and anti-aliasing, not a measurement. In a control the line box is centred, so the
half-leading cancels and the result does not depend on `line-height`. Where the corpus's own per-file bound is
higher than this computation rounded up (Estedad, Tajawal), the corpus bound is used.

## Ten families

**A selection, not a ranking**: the corpus has no usage statistics. Columns: one clipping line without tashkeel;
between heading lines; paragraph with sparse marks; fully vocalised paragraph; one clipping line with full
tashkeel; minimum control height at 15px in a 1px border; `size-adjust` of Inter. Test `TYP-09` checks every row.

| Family | control | heading | body | vocalised | one line, full tashkeel | control px @15 | Inter size-adjust |
|---|---|---|---|---|---|---|---|
| Cairo | 1.7 | 1.55 | 1.8 | 2.27 | 2.34 | 30 | 91.59% |
| Tajawal | 1.93 | 1.53 | 1.94 | 2.41 | 2.87 | 33 | 83.17% |
| IBM Plex Sans Arabic | 1.72 | 1.46 | 1.86 | 2.44 | 2.52 | 30 | 94.52% |
| Noto Sans Arabic | 1.57 | 1.48 | 1.82 | 2.18 | 2.23 | 28 | 98.19% |
| Noto Kufi Arabic | 1.64 | 1.49 | 1.83 | 2.2 | 2.31 | 29 | 98.19% |
| Almarai | 1.6 | 1.57 | 1.85 | 2.34 | 2.55 | 28 | 94.16% |
| Readex Pro | 1.75 | 1.52 | 1.91 | 2.42 | 2.44 | 31 | 96.17% |
| Vazirmatn | 1.45 | 1.43 | 1.71 | 2.14 | 2.27 | 26 | 96.78% |
| Noto Naskh Arabic | 1.48 | 1.39 | 1.67 | 1.87 | 2.04 | 27 | 100% |
| Amiri | 1.82 | 1.78 | 2.2 | 2.67 | 2.83 | 32 | 79.32% |

Notes: Cairo's heaviest weight (1000) is not measured. Tajawal's hhea (0.643 / 0.357) is far from its OS/2 win set
(1.016 / 0.375). Noto Naskh Arabic declares an x-height of 0, so no optical match is made. Amiri uses cursive
attachment. Arabic-Indic digits are equal-width by default in Noto Sans Arabic, Noto Kufi Arabic, Noto Naskh Arabic
and Amiri, through `tnum` in Vazirmatn, and not at all in Cairo, Tajawal, IBM Plex Sans Arabic, Almarai and Readex
Pro.

Across the 37 interface families: `control` 1.29–1.96 (median 1.53), `body` 1.39–2.45 (median 1.79), `vocalised`
1.75–3.19 (median 2.18, above 2.0 in 28). No single tashkeel-safe token fits all fonts.

## Control height tokens against fonts

Read from `packages/styles/src/tokens.ts`: ERP (13px; 26 / 32 / 38), SaaS (15px; 32 / 40 / 48), POS (17px;
44 / 52 / 60), 1px border; against the 37 interface families (333 cells). `fits`: covers the metric bound and the
pixel allowance. `tight`: covers the metric bound only. `clips`: below the metric bound.

| Text | fits | tight | clips |
|---|---|---|---|
| no tashkeel | 319 | 11 | 3 |
| single marks | 230 | 23 | 80 |
| full tashkeel | 180 | 28 | 125 |

Without tashkeel, **clips** in ERP `sm`: Alexandria, Kawkab Mono, Tajawal. **Tight** in ERP `sm`: Amiri, Cairo,
Changa, IBM Plex Sans Arabic, Kufam, Mirza, Readex Pro, Scheherazade New; in SaaS `sm`: Alexandria, Kawkab Mono,
Tajawal.

| Shipped family | no tashkeel | full tashkeel |
|---|---|---|
| IBM Plex Sans Arabic (`font.sans`, default) | tight in ERP `sm` (needs 24.26px of 26px; 0.87px spare per edge), fits elsewhere | clips in ERP `sm`, `md`, SaaS `sm`, POS `sm`; tight in SaaS `md` |
| Noto Naskh Arabic (`font.naskh`) | fits everywhere | clips in ERP `sm`, SaaS `sm` |
| Readex Pro (`font.geometric`) | tight in ERP `sm`, fits elsewhere | clips in ERP `sm`, `md`, SaaS `sm`; tight in SaaS `md`, POS `sm` |

`TYP-30` asserts the default family is never clipped without tashkeel; `TYP-31` asserts the same for the other two.
The counts are data computed when this was written; `controlClipReport` recomputes them.

## Pairing an Arabic and a Latin face

```ts
fontFaceFallbackCss('IBM Plex Sans Arabic', 'Inter')
```

```css
@font-face {
  font-family: "Inter for IBM Plex Sans Arabic";
  src: local("Inter");
  unicode-range: U+0041-005A, U+0061-007A, U+00AA, U+00B5, U+00BA, U+00C0-00D6, U+00D8-00F6, U+00F8-024F;
  size-adjust: 94.52%;
  ascent-override: 114.79%;
  descent-override: 43.9%;
  line-gap-override: 0%;
}
```

Put the emitted family **first** in the stack. The default range holds Latin **letters** only: digits, the space
and punctuation stay in the Arabic face, and because CSS defines the "first available font" as the first whose
unicode-range does not exclude U+0020, the Arabic face keeps defining the strut.

Descriptors (CSS Fonts 5): `size-adjust` multiplies outlines and every metric, the overrides included; the three
overrides replace the face's metrics as fractions of the font size. With `R` the reference face and `s` the
size-adjust: `ascent-override = A_R / s`, `descent-override = D_R / s`, `line-gap-override = G_R / s`, and
`s = target x-height ÷ x-height of the adjusted face`.

**Heuristic and limits.** The goal is to match the Latin x-height to the Arabic tooth or loop height, which the
corpus did not measure. The default target is the x-height of the Arabic family's **own Latin glyphs**: the
designer drew or scaled that Latin to sit with the Arabic. It is an indirect proxy; x-height and cap height are
declared OS/2 values, and a declared pair that cannot be a Latin x-height (missing, not below the cap height, or
under half of it) is rejected with `size-adjust: 100%` and a stated reason (four interface families: Kawkab Mono,
Noto Naskh Arabic, Noto Naskh Arabic UI, Thabit); one x-height per family is assumed across weights; `size-adjust`
also changes advance widths. `matchXHeightTo` replaces the proxy with the caller's own measurement.
`pairing.reference` pins the reference face to its hhea metrics (option `referenceSrc`).

## Public API

| Area | Exports |
|---|---|
| Table | `FONT_METRICS`, `LATIN_REFERENCE_FACES`, `FONT_METRICS_CORPUS_COMMIT`, types `FontMetrics`, `LatinFaceMetrics`, `InkExtent`, `VerticalMetricSet`, `FontLimit`, `DigitWidth` |
| Lookup | `findFont`, `findLatinFace`, `listFonts`, `fontFromStack`, `requireFont`, `fontKey` |
| Line height | `safeLineHeight`, `lineHeightBounds`, `leadingFor`, `latinLeadingFor`, `blockEdgeOverflow` |
| Controls | `controlHeightFor`, `controlClipping`, `controlClipReport` |
| Pairing | `pairFonts`, `fontFaceFallbackCss`, `usableXHeightEm`, `cssPercent`, `LATIN_LETTERS_RANGE`, `LATIN_FULL_RANGE` |
| Token proposal | `typographyProposalLayer`, `typographyTokenLayer`, `typographyVisualSystemOverrides`, `typographyContextOverrides`, `headingScale`, `TYPOGRAPHY_TOKEN_BASIS`, `DEFAULT_TYPOGRAPHY_FAMILY` |
| Guidance | `TYPOGRAPHY_GUIDANCE`, `numeralsFor` |
| Checks | `typographyChecks`, `detectScript`, `detectTashkeel` |
| Errors | `TypographyError` (`code`, `problem`, `fix`, both `{ ar, en }`) |

A font is a family name or id from the table, a table row, or a `LineMetrics` object measured by the caller.
Errors: `TYP_UNKNOWN_FONT`, `TYP_INVALID_METRICS`, `TYP_EXTENT_NOT_MEASURED`, `TYP_INVALID_OPTION`,
`TYP_UNSAFE_CSS_TEXT`.

## Checks

`typographyChecks(declarations, context)` returns findings in a fixed order, each with a bilingual `message` and
`fix`: `TYP_LETTER_SPACING_ARABIC` (error), `TYP_WORD_SPACING_NEGATIVE` (warning), `TYP_LINE_HEIGHT_BELOW_SAFE`
(error in one clipping line, warning in a paragraph, info inside the pixel allowance), `TYP_LINE_HEIGHT_NORMAL`
(warning), `TYP_CLAMP_EDGE_CLIPPED` (error), `TYP_JUSTIFY_ARABIC` (warning), `TYP_JUSTIFY_INTER_CHARACTER` (error),
`TYP_TEXT_TRANSFORM` (info on Arabic, warning on mixed text), `TYP_ELLIPSIS_CONNECTED` (info),
`TYP_ELLIPSIS_DIRECTION` (warning), `TYP_SYNTHETIC_ITALIC`, `TYP_SYNTHETIC_BOLD`, `TYP_WORD_BREAK_ARABIC`
(warnings), `TYP_VALUE_NOT_EVALUATED` (info). With no context the text is taken to be Arabic without tashkeel;
Latin-only text is not checked.

Details the tests pin (`TYP-96` … `TYP-101`):

- Property names are read as CSS reads them: any letter case, camelCase, and vendor prefixes in both camelCase
  spellings (`WebkitLineClamp`, `webkitLineClamp`). Values are ASCII CSS numbers; anything else (Arabic-Indic
  digits, exponents) is `TYP_VALUE_NOT_EVALUATED`.
- `overflow` is read per axis: the second value is the block axis; `hidden` on the inline axis clips the block
  axis too, `clip` on the inline axis does not.
- A paragraph whose sample carries single marks is a **warning** below the `'sparse'` bound and an **info**
  from that bound up to the `'single'` bound, because a sample cannot tell occasional marks from dense ones and
  `leadingFor(family).body` is the sparse bound. A caller who states `tashkeel: 'single'` keeps the warning.
- `detectTashkeel` normalises to NFC first (a decomposed hamza is not a second mark) and counts every combining
  mark of the Arabic blocks, Quranic annotation marks and honorifics included, so such text is never taken for
  unvocalised. Their reach is not measured: the bound applied to them is the tashkeel bound.
- A `fontSizePx` in the context that is not a positive number throws `TYP_INVALID_OPTION`.
- `fontFaceFallbackCss` refuses (`TYP_UNSAFE_CSS_TEXT`) control characters, `{`, `}`, `;`, `<` and backslashes in
  any value, `"` in a family, a `src` with an unclosed quote or parenthesis or a comment opener, and a
  `unicode-range` that is not a list of `U+` ranges.

## Requests for the styles foundation

This module does not edit `packages/styles/src/tokens.ts`. The proposal is data (`typographyProposalLayer`),
validated against the foundation's real layers by `TYP-80` … `TYP-87`.

1. **Semantic typography tokens a visual system may change**: `typography.leading.control` 1.72,
   `.heading` 1.46, `.body` 1.86, `.vocalised` 2.44, `.latin-control` 1.1 (all derived for the default family),
   `.latin-body` 1.5 (convention); `typography.letter-spacing.arabic` 0em with `overridableBy: []`;
   `typography.letter-spacing.latin`, `typography.word-spacing.arabic`, `typography.weight.body` 400,
   `typography.weight.heading` 700; `typography.heading.{sm,md,lg,xl}-size` by context (conventions that need the
   owner's sign-off). They are named `leading` because `AT-ST-03` forbids `height` in a token a visual system
   changes; the alternative is to exempt `line-height` there.
2. **Editorial and soft change the family but not the line height.** Each must add
   `typographyVisualSystemOverrides(family)`.
3. **Recipes hard-code `line-height`** (button 1.2; field 1.4, 1.5; choice 1.4, 1.5; overlay 1.4; separator 1.7).
   They should read component tokens that alias `typography.leading.*`. The field's 1.4 is below the default
   family's single-line bound of 1.72; whether an `<input>` really clips there needs a browser.
4. **ERP `sm` (26px at 13px)** is tight for the default family and clips with any tashkeel.
5. **Numerals.** The default family's Arabic-Indic digits are proportional with no `tnum`, so numeric columns in
   the `arab` numbering system will not align; `tabular-nums` cannot fix that.
6. **No keyword token type** in the engine, so numerals, alignment and truncation are guidance data, not tokens.

## Invariants

No hand-typed number in the computation path. An unmeasured family is `TYP_UNKNOWN_FONT`, never an estimate. Line
height never decreases as marks stack (`TYP-22`). The closed form equals a naive line-box search on 1000 random
fonts (`TYP-23`). Results do not depend on `unitsPerEm` (`TYP-24`, `TYP-47`). After pairing, the adjusted face has
exactly the reference box and a mixed line is exactly one line-height tall (`TYP-46`, `TYP-47`). The control bound
of all 63 families equals the corpus `ui` bound (`TYP-15`). No layer can override `typography.letter-spacing.arabic`
(`TYP-83`). What the guidance recommends raises no check (`TYP-89`).

## Known limits

Nothing is rendered. Only the 63 measured families; proprietary faces need caller-measured `LineMetrics`. Extents
are envelopes over measured weights. Variable fonts were measured at the default master plus static instances at
the extreme weights; other axes are not varied. Marks measured: letter + mark and letter + shadda + vowel; Quranic
annotation and stacks of three or more are not. Four families (`coversTashkeel: false`: Blaka, Blaka Hollow, Blaka
Ink, Thabit) lack the superscript alef U+0670: their marked bounds come from the eight marks they have, that one
mark falls back to a font the table knows nothing about, and no function reads the flag today. Twelve families use
cursive attachment, which is not modelled.
Which metric set a browser reads is general knowledge, not a test. `pixelSlackPx` is an assumed allowance. Pairing
uses the declared x-height as a proxy. `typographyChecks` sees one element's declarations: no cascade, no
inheritance, no `var()`, `calc()` or `font` shorthand. `fontFromStack` (and so the checks, when no font is passed)
takes the first family of the stack that the table knows and skips the others as if they had no Arabic glyphs:
with an unmeasured face that does cover Arabic in front (Arial, Tahoma, Segoe UI, a proprietary Arabic family) the
browser renders Arabic with that face, and the finding names the wrong font. `controlClipping` can answer `clips`
with both edge amounts at 0 where the bound is the corpus floor (Estedad): the table does not carry the metrics of
the static instance that loses ink. The synthetic-bold threshold (600) is general knowledge. The
table is about 60 kB of source and loads whole. Regenerate with `node knowledge/compile/fonts.mjs` (`--check` to
verify); it reads `knowledge/data/fonts` and `knowledge/reference/fonts/latin-reference.json`, or a full corpus
checkout when `HAYZO_KB` points at its `data` folder. The output is the same either way.

## What still needs a real-browser check

1. Render each font's extreme sequences at these bounds and verify by pixel that nothing is cut or touches, in
   Chromium, Firefox and WebKit on Windows, macOS, Linux, Android and iOS.
2. Which metric set (hhea, typo, win) each engine reads on each platform for each font.
3. Pixel rounding: is one pixel per edge enough, or too much?
4. The "tight" cells, first of all the default family in ERP `sm`.
5. `<input>`: does the inner line box clip when `line-height` is below containment?
6. Support for `size-adjust` and the three overrides in the target browsers, and whether the overrides are
   multiplied by `size-adjust` as the specification says.
7. Pairing by eye: do Latin and Arabic look the same size at the computed scale?
8. `letter-spacing` on Arabic: which engines break joins and which ignore the value.
9. Ellipsis: the form of the last visible letter, which end is removed in an `ltr` element, mixed-direction text.
10. Justification behaviour per engine.
11. When italic and bold are actually synthesised, and with `font-synthesis`.
12. Real extents of fonts with cursive attachment.
13. Unmeasured weights (Cairo 1000, and the four families measured at the default master only).

## Out of scope

Topics of the W3C *Arabic & Persian Layout Requirements* this module does not address: joining and its control
characters, optional ligatures; kashida justification and elongation priorities; line and word breaking;
bidirectional text (in `@hayzo/arabic/bidi`); numbers, dates, counters and list styles; Quranic annotation marks
and stacks above two marks; colouring marks or part of a joined word; underline and strike-through placement
against dots and marks; initial letters, emphasis marks, notes and page layout; vertical text and Nastaliq's
sloping baseline; selection, cursor movement and grapheme boundaries; languages other than Arabic written in the
Arabic script (only the default language system of script `arab` was measured). Nothing here is regional: font
metrics do not change between EG and SA.
