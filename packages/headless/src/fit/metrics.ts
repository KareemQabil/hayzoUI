/**
 * Advance widths for estimating text without a DOM, in thousandths of the font size.
 *
 * Measured, not designed: IBM Plex Sans Arabic Regular (the product's default family; SIL OFL 1.1), Arabic and Latin
 * subsets of @fontsource/ibm-plex-sans-arabic 5.3.1, shaped with HarfBuzz (uharfbuzz) on 2026-12-23. Each joined form
 * was shaped next to a tatweel and the tatweel's own advance was taken off. File measured (arabic subset, 400):
 * sha256 6010e7fd0dce5d527583951750728cbe3c895efbd16aa0f809ab8c824878c9d8.
 */

/** U+FE80 … U+FEFC, in order: every contextual form of the Arabic alphabet and the lam-alef ligatures. */
export const FORMS_B: readonly number[] = [
  388, 224, 270, 224, 270, 455, 450, 224, 270, 726, 684, 253, 310, 224, 270, 839, 919, 253, 310, 448, 476, 839, 919, 253, 310, 839, 919, 253, 310, 591, 642, 634, 663, 591, 642, 634, 663, 591, 642, 634, 663, 468, 531, 468, 531, 265, 319, 265, 319,
  1133, 1211, 749, 827, 1133, 1211, 749, 827, 1248, 1255, 855, 862, 1248, 1255, 855, 862, 780, 787, 682, 689, 780, 787, 682, 689, 596, 572, 479, 478, 596, 572, 479, 478, 901, 965, 451, 442, 716, 712, 451, 442, 751, 919, 332, 452, 655, 702, 269, 314,
  555, 646, 483, 524, 657, 714, 253, 310, 448, 476, 626, 468, 455, 450, 726, 684, 726, 684, 253, 310, 518, 564, 518, 564, 518, 564, 518, 564,
]

/** The other letters an Arabic interface meets in names: پ چ ڤ ک گ ں ہ ھ ی … Blocks of consecutive code points. */
export const FORMS_A: readonly (readonly [first: number, widths: readonly number[]])[] = [
  [0xfb56, [839, 919, 253, 310]],
  [0xfb66, [839, 919, 253, 310, 901, 965, 451, 442]],
  [0xfb7a, [591, 642, 634, 663]],
  [0xfb8a, [265, 319, 265, 319, 851, 970, 332, 452, 851, 970, 332, 452]],
  [0xfb9e, [657, 714]],
  [0xfba4, [448, 476, 448, 589, 480, 575, 702, 568, 626, 468, 711, 293, 711, 293]],
  [0xfbfc, [726, 684, 253, 310]],
]

/** U+0020 … U+007E. */
export const ASCII: readonly number[] = [
  236, 284, 419, 713, 598, 927, 694, 242, 335, 335, 450, 600, 272, 399, 272, 383, 600, 600, 600, 600, 600, 600, 600, 600, 600, 600, 292, 292, 600, 600, 600, 477, 891, 641, 653, 621, 671, 583, 559, 695, 707, 400, 510, 634, 501, 812, 707, 708, 606, 708,
  640, 581, 572, 678, 609, 891, 613, 593, 580, 317, 383, 317, 600, 565, 600, 534, 580, 503, 580, 549, 324, 528, 568, 250, 250, 527, 272, 873, 568, 560, 580, 580, 367, 487, 351, 568, 492, 768, 507, 499, 464, 343, 314, 343, 600,
]

/** ٠ … ٩ */
export const ARABIC_DIGITS: readonly number[] = [282, 263, 485, 630, 486, 526, 503, 531, 531, 508]
/** ۰ … ۹ */
export const EXTENDED_DIGITS: readonly number[] = [282, 263, 485, 630, 541, 584, 520, 531, 531, 508]

export const OTHER: Readonly<Record<number, number>> = {
  0x60c: 272, 0x61b: 272, 0x61f: 477, 0x640: 107, 0x66a: 566, 0x66b: 272, 0x66c: 282, 0x66d: 450,
  0xa0: 236, 0x202f: 236, 0x2026: 803, 0xab: 513, 0xbb: 513, 0x2013: 588, 0x2014: 780, 0xd7: 600, 0xf7: 600, 0xb7: 326, 0x2022: 396, 0x20ac: 625, 0xa3: 595,
}
