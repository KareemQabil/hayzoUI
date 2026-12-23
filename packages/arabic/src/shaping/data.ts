// Shaping data: Joining_Type, contextual presentation forms and lam-alef ligatures, decoded lazily from the
// generated table. Pure.
import { HAMZA_COMPOSITIONS, JOINING_TYPE_NAMES, JOINING_TYPE_RUNS, LAM_ALEF_LIGATURES, PRESENTATION_FORMS } from '../generated/shaping-data'

export { UNICODE_VERSION } from '../generated/shaping-data'

// Joining_Type ids, in the order of JOINING_TYPE_NAMES (checked when the table is decoded).
export const JT_U = 0 // Non_Joining
export const JT_R = 1 // Right_Joining: joins the letter before it only (ا د ر و …)
export const JT_D = 2 // Dual_Joining
export const JT_C = 3 // Join_Causing (tatweel, ZWJ)
export const JT_T = 4 // Transparent (tashkeel and other marks)
export const JT_L = 5 // Left_Joining

interface JoiningTable {
  starts: Uint32Array
  types: Uint8Array
}

let joiningTable: JoiningTable | null = null

function decodeJoining(): JoiningTable {
  if (JOINING_TYPE_NAMES.join(',') !== 'U,R,D,C,T,L') throw new Error('generated shaping-data.ts does not match the shaping engine: regenerate it')
  const starts: number[] = []
  const types: number[] = []
  let cp = 0
  const runs = JOINING_TYPE_RUNS
  for (let i = 0; i < runs.length; ) {
    let j = i + 1
    while (j < runs.length) {
      const c = runs.charCodeAt(j)
      if (c >= 65 && c <= 90) break
      j++
    }
    starts.push(cp)
    types.push(runs.charCodeAt(i) - 65)
    cp += parseInt(runs.slice(i + 1, j), 36)
    i = j
  }
  if (cp !== 0x110000) throw new Error('generated shaping-data.ts is corrupt: runs do not cover U+0000..U+10FFFF')
  return { starts: Uint32Array.from(starts), types: Uint8Array.from(types) }
}

/** Joining_Type id of a code point. */
export function joiningType(cp: number): number {
  const table = (joiningTable ??= decodeJoining())
  const starts = table.starts
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1
    if (starts[mid]! <= cp) lo = mid
    else hi = mid - 1
  }
  return table.types[lo]!
}

/** [isolated, final, initial, medial]; 0 where Unicode encodes no such form. */
export type FormRow = readonly [number, number, number, number]

let formTable: Map<number, FormRow> | null = null
let lamAlefTable: Map<number, readonly [number, number]> | null = null

/** Contextual forms of a base letter, or undefined when it has none. */
export function formsOf(cp: number): FormRow | undefined {
  if (!formTable) {
    formTable = new Map()
    for (const row of PRESENTATION_FORMS.split(';')) {
      const [base, forms] = row.split(':')
      const cells = (forms ?? '').split(',').map((h) => (h === '' ? 0 : parseInt(h, 16)))
      formTable.set(parseInt(base ?? '', 16), [cells[0] ?? 0, cells[1] ?? 0, cells[2] ?? 0, cells[3] ?? 0])
    }
  }
  return formTable.get(cp)
}

/** [isolated, final] ligature of lam followed by this alef, or undefined. */
export function lamAlefOf(alef: number): readonly [number, number] | undefined {
  if (!lamAlefTable) {
    lamAlefTable = new Map()
    for (const row of LAM_ALEF_LIGATURES.split(';')) {
      const [alefHex, forms] = row.split(':')
      const [isolated, final] = (forms ?? '').split(',')
      lamAlefTable.set(parseInt(alefHex ?? '', 16), [parseInt(isolated ?? '', 16), parseInt(final ?? '', 16)])
    }
  }
  return lamAlefTable.get(alef)
}

let hamzaTable: Map<number, number> | null = null

/**
 * The letter that `base` followed by the combining `mark` (U+0653 maddah above, U+0654 hamza above, U+0655
 * hamza below) is canonically equivalent to — ا + ٔ = أ — or undefined when Unicode has no such composition.
 */
export function composeHamza(base: number, mark: number): number | undefined {
  if (!hamzaTable) {
    hamzaTable = new Map()
    for (const row of HAMZA_COMPOSITIONS.split(';')) {
      const [b, m, composed] = row.split(':')
      hamzaTable.set(parseInt(b ?? '', 16) * 0x10 + (parseInt(m ?? '', 16) - 0x0650), parseInt(composed ?? '', 16))
    }
  }
  return mark >= 0x0653 && mark <= 0x0655 ? hamzaTable.get(base * 0x10 + (mark - 0x0650)) : undefined
}
