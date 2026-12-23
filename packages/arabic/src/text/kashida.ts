// Tatweel (kashida, U+0640): removing it, and where a typesetter may add it. Pure.
//
// Typographic assistance only, and off by default everywhere: nothing in @hayzo/arabic inserts a tatweel unless
// `insertKashida` is called. Interface text is start-aligned; where long text must be justified, CSS
// (`text-align: justify` with `text-justify: inter-word`, or the font's own kashida) is the first choice, and a
// tatweel must never be written into stored data (corpus rule R-TYPE-006, needs-review).
import { JT_C, JT_D, JT_L, JT_R, JT_T, joiningType } from '../shaping/data'
import { invalidCount } from './errors'

export const TATWEEL = '\u0640'

export interface StripTatweelOptions {
  /**
   * Keep a tatweel that stands at the edge of a word, where it is spelling rather than stretching: «هـ» (the
   * Hijri year mark — without the tatweel the heh reads like the digit ٥), «الـ», «ـة» in grammar notes.
   * Default false: every tatweel is removed.
   */
  keepEdges?: boolean
}

function isArabicLetterAt(text: string, i: number): boolean {
  if (i < 0 || i >= text.length) return false
  const t = joiningType(text.charCodeAt(i))
  return t === JT_D || t === JT_R || t === JT_L
}

/** A view of the text without tatweel. The stored text keeps what the person typed. */
export function stripTatweel(text: string, options: StripTatweelOptions = {}): string {
  if (text.indexOf(TATWEEL) < 0) return text
  if (!options.keepEdges) return text.split(TATWEEL).join('')
  let out = ''
  const n = text.length
  let i = 0
  while (i < n) {
    if (text.charAt(i) !== TATWEEL) {
      out += text.charAt(i++)
      continue
    }
    let end = i
    while (end < n && text.charAt(end) === TATWEEL) end++
    // Marks may sit on the tatweel or on the letter before it; look past them for the neighbours.
    let before = i - 1
    while (before >= 0 && joiningType(text.charCodeAt(before)) === JT_T) before--
    let after = end
    while (after < n && joiningType(text.charCodeAt(after)) === JT_T) after++
    const inside = isArabicLetterAt(text, before) && isArabicLetterAt(text, after)
    if (!inside && (isArabicLetterAt(text, before) || isArabicLetterAt(text, after))) out += TATWEEL
    i = end
  }
  return out
}

export interface KashidaPoint {
  /** UTF-16 offset at which a tatweel may be inserted (it goes before the character at this offset). */
  index: number
  /**
   * 4 after an existing tatweel; 3 after seen or sad (س ش ص ض); 2 before a word-final taa marbuta, haa, dal,
   * alef, lam or kaf; 1 any other joined pair. Higher is the better place.
   */
  priority: 1 | 2 | 3 | 4
}

function isAlef(cp: number): boolean {
  return cp === 0x0627 || cp === 0x0622 || cp === 0x0623 || cp === 0x0625 || cp === 0x0671
}

function isSeenSad(cp: number): boolean {
  return cp >= 0x0633 && cp <= 0x0636
}

function isGoodFinal(cp: number): boolean {
  return cp === 0x0629 || cp === 0x0647 || cp === 0x062f || cp === 0x0630 || isAlef(cp) || cp === 0x0644 || cp === 0x0643 || cp === 0x06a9
}

/**
 * Places where a tatweel can be inserted without breaking the word: only between two letters that join, after
 * the first letter's marks, never inside lam-alef, never inside the word «الله» (fonts draw it as one ligature),
 * and never in a word of two letters. The order of the result is the order of the text.
 */
export function kashidaPoints(text: string): KashidaPoint[] {
  const out: KashidaPoint[] = []
  const n = text.length
  let i = 0
  while (i < n) {
    // One word: a run of joining letters, tatweels and marks.
    if (!isWordUnit(text.charCodeAt(i))) {
      i++
      continue
    }
    let end = i
    while (end < n && isWordUnit(text.charCodeAt(end))) end++
    collectWord(text, i, end, out)
    i = end
  }
  return out
}

function isWordUnit(code: number): boolean {
  if (code < 0x0600) return false
  const t = joiningType(code)
  return t === JT_D || t === JT_R || t === JT_L || t === JT_T || code === 0x0640
}

function collectWord(text: string, start: number, end: number, out: KashidaPoint[]): void {
  /** Letters and tatweels of the word (marks skipped), with their offsets. */
  const at: number[] = []
  const cps: number[] = []
  for (let i = start; i < end; i++) {
    const code = text.charCodeAt(i)
    if (joiningType(code) === JT_T) continue
    at.push(i)
    cps.push(code)
  }
  let letters = 0
  let bare = ''
  for (const cp of cps) {
    if (cp !== 0x0640) {
      letters++
      bare += String.fromCharCode(cp)
    }
  }
  if (letters < 3) return
  // «الله» with or without a prefix (لله، بالله، والله): left alone.
  if (/(?:^|[\u0627\u0628\u0641\u0648\u0643\u062a])?\u0644\u0644\u0647$/.test(bare) && bare.length <= 6) return
  // «الله» inside a longer word (عبدالله، اللهم، وبعبدالله): the two joins of its «لله» stay closed, the rest of
  // the word may stretch. `closed` holds the ordinal of the letter each protected join follows.
  let closed: Set<number> | null = null
  for (let from = bare.indexOf('\u0627\u0644\u0644\u0647'); from >= 0; from = bare.indexOf('\u0627\u0644\u0644\u0647', from + 1)) {
    closed ??= new Set()
    closed.add(from + 1)
    closed.add(from + 2)
  }
  /** Letters (tatweels not counted) up to and including cps[k]. */
  let ordinal = 0
  for (let k = 0; k + 1 < cps.length; k++) {
    const a = cps[k] as number
    const b = cps[k + 1] as number
    if (a !== 0x0640) ordinal++
    if (closed && closed.has(ordinal - 1)) continue
    const ta = a === 0x0640 ? JT_C : joiningType(a)
    const tb = b === 0x0640 ? JT_C : joiningType(b)
    const joins = (ta === JT_D || ta === JT_L || ta === JT_C) && (tb === JT_D || tb === JT_R || tb === JT_C)
    if (!joins) continue
    if (a === 0x0644 && isAlef(b)) continue
    let priority: 1 | 2 | 3 | 4 = 1
    if (a === 0x0640 || b === 0x0640) priority = 4
    else if (isSeenSad(a)) priority = 3
    else if (k + 2 === cps.length && isGoodFinal(b)) priority = 2
    // After the first letter's marks: the offset of the next letter.
    out.push({ index: at[k + 1] as number, priority })
  }
}

/**
 * A display copy of the text with `count` tatweels added at the best `kashidaPoints`: best priority first, one per
 * word per round, later words first (a line is stretched from its end). Text with no place for a tatweel comes
 * back unchanged, so the result may hold fewer than `count`.
 *
 * Never store the result, never search in it, and prefer CSS justification where a browser is drawing the text.
 */
export function insertKashida(text: string, count: number): string {
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) throw invalidCount('insertKashida', count)
  if (count === 0) return text
  const points = kashidaPoints(text)
  if (points.length === 0) return text
  // Group by word: points of one word are contiguous in offset order and separated by a non-word character.
  const words: KashidaPoint[][] = []
  let lastIndex = -1
  for (const p of points) {
    const current = words[words.length - 1]
    let sameWord = current !== undefined && lastIndex >= 0
    if (sameWord) for (let i = lastIndex; i < p.index; i++) if (!isWordUnit(text.charCodeAt(i))) sameWord = false
    if (sameWord && current) current.push(p)
    else words.push([p])
    lastIndex = p.index
  }
  const best = words.map((w) => w.reduce((a, b) => (b.priority > a.priority ? b : a)))
  const order = best.map((p, k) => ({ p, k })).sort((x, y) => y.p.priority - x.p.priority || y.k - x.k)
  const add = new Map<number, number>()
  let left = count
  while (left > 0) {
    for (const { p } of order) {
      if (left === 0) break
      add.set(p.index, (add.get(p.index) ?? 0) + 1)
      left--
    }
  }
  let out = ''
  let from = 0
  for (const index of [...add.keys()].sort((a, b) => a - b)) {
    out += text.slice(from, index) + TATWEEL.repeat(add.get(index) as number)
    from = index
  }
  return out + text.slice(from)
}
