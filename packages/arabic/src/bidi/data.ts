// Bidi character data: Bidi_Class, paired brackets and mirroring, decoded lazily from the generated tables.
// Pure. Nothing is decoded until the first lookup.
import { BIDI_BRACKET_CANONICAL, BIDI_BRACKET_PAIRS, BIDI_CLASS_NAMES, BIDI_CLASS_RUNS, BIDI_MIRROR_PAIRS } from '../generated/bidi-data'

export { UNICODE_VERSION } from '../generated/bidi-data'

/** Bidi_Class short name (UAX #9, table 4). */
export type BidiClass = (typeof BIDI_CLASS_NAMES)[number]

// Class ids. The order is the order of BIDI_CLASS_NAMES; checked once when the table is decoded.
export const L = 0
export const R = 1
export const AL = 2
export const EN = 3
export const ES = 4
export const ET = 5
export const AN = 6
export const CS = 7
export const NSM = 8
export const BN = 9
export const B = 10
export const S = 11
export const WS = 12
export const ON = 13
export const LRE = 14
export const LRO = 15
export const RLE = 16
export const RLO = 17
export const PDF = 18
export const LRI = 19
export const RLI = 20
export const FSI = 21
export const PDI = 22

const EXPECTED_ORDER = 'L,R,AL,EN,ES,ET,AN,CS,NSM,BN,B,S,WS,ON,LRE,LRO,RLE,RLO,PDF,LRI,RLI,FSI,PDI'

/** Code points below this are looked up directly; the rest by binary search over the runs. */
const DIRECT = 0x0700

interface ClassTable {
  direct: Uint8Array
  starts: Uint32Array
  classes: Uint8Array
}

let classTable: ClassTable | null = null

function decodeClassTable(): ClassTable {
  if (BIDI_CLASS_NAMES.join(',') !== EXPECTED_ORDER) throw new Error('generated bidi-data.ts does not match the bidi engine: regenerate it')
  const starts: number[] = []
  const classes: number[] = []
  let cp = 0
  const runs = BIDI_CLASS_RUNS
  let i = 0
  while (i < runs.length) {
    const id = runs.charCodeAt(i) - 65
    // Run length: base-36 digits (0-9 are below 'A', a-z above 'Z'), up to the next upper-case letter.
    let j = i + 1
    while (j < runs.length) {
      const c = runs.charCodeAt(j)
      if (c >= 65 && c <= 90) break
      j++
    }
    starts.push(cp)
    classes.push(id)
    cp += parseInt(runs.slice(i + 1, j), 36)
    i = j
  }
  if (cp !== 0x110000) throw new Error('generated bidi-data.ts is corrupt: runs do not cover U+0000..U+10FFFF')
  const table: ClassTable = { direct: new Uint8Array(DIRECT), starts: Uint32Array.from(starts), classes: Uint8Array.from(classes) }
  let run = 0
  for (let c = 0; c < DIRECT; c++) {
    while (run + 1 < starts.length && starts[run + 1]! <= c) run++
    table.direct[c] = classes[run]!
  }
  return table
}

/** Bidi_Class id of a code point (see the exported class constants). */
export function bidiClassId(cp: number): number {
  const table = (classTable ??= decodeClassTable())
  if (cp < DIRECT) return cp >= 0 ? table.direct[cp]! : L
  const starts = table.starts
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1
    if (starts[mid]! <= cp) lo = mid
    else hi = mid - 1
  }
  return table.classes[lo]!
}

/** Bidi_Class of the first code point of `char`, e.g. `bidiClass('ا') === 'AL'`. An empty string is `'L'`. */
export function bidiClass(char: string): BidiClass {
  const cp = char.codePointAt(0)
  return BIDI_CLASS_NAMES[cp === undefined ? L : bidiClassId(cp)]!
}

interface BracketTable {
  /** Opening bracket → canonical form of its closing bracket. */
  open: Map<number, number>
  /** Closing bracket → canonical form of itself. */
  close: Map<number, number>
}

let bracketTable: BracketTable | null = null
let mirrorTable: Map<number, number> | null = null

function parsePairs(text: string): Array<[number, number]> {
  if (text === '') return []
  return text.split(',').map((pair) => {
    const [a, b] = pair.split(':')
    return [parseInt(a ?? '', 16), parseInt(b ?? '', 16)]
  })
}

export function brackets(): BracketTable {
  if (bracketTable) return bracketTable
  const canonical = new Map(parsePairs(BIDI_BRACKET_CANONICAL))
  const canon = (cp: number) => canonical.get(cp) ?? cp
  const open = new Map<number, number>()
  const close = new Map<number, number>()
  for (const [o, c] of parsePairs(BIDI_BRACKET_PAIRS)) {
    open.set(o, canon(c))
    close.set(c, canon(c))
  }
  bracketTable = { open, close }
  return bracketTable
}

/** Bidi_Mirroring_Glyph of a code point, or the code point itself when it has none. */
export function mirrorOf(cp: number): number {
  if (!mirrorTable) {
    mirrorTable = new Map()
    for (const [a, b] of parsePairs(BIDI_MIRROR_PAIRS)) {
      mirrorTable.set(a, b)
      mirrorTable.set(b, a)
    }
  }
  return mirrorTable.get(cp) ?? cp
}
