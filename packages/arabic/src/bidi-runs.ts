// Mixed-script text: "dominant script, isolated foreign islands" (CONTRACTS.md §Mixed text).
// Pure: no React, no DOM. A copy of countStrong/wordDir/dominantDir lives in scripts/bidi-scan.mjs (oracle 2,
// measureMixed) — keep them in sync.

import { isNumberRange, numberIslands } from './bidi-numbers'

export type ScriptDir = 'rtl' | 'ltr'
export interface ScriptRun {
  text: string
  /** Direction of the isolate (<bdi dir>) this run is wrapped in, or null for text left in the line's flow. */
  isolate: ScriptDir | null
}
export interface ScriptRuns {
  /**
   * Line direction from the dominant script; null when the text has no strong letters (inherit). A phone number is
   * still an `ltr` run then.
   */
  dir: ScriptDir | null
  runs: ScriptRun[]
}

const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u
const LETTER = /\p{L}/u
const WORD_UNIT = /[\p{L}\p{M}\p{N}]/u
/** Quotes stay outside an island, and so do brackets that enclose it: in the line's flow they mirror into place. */
const QUOTE = /[«»"'“”‘’]/
const CLOSER_OF: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}', '<': '>' }
const CLOSERS = ')]}>'

/**
 * Strong letters per direction. Digits, punctuation, marks and spaces are not counted, and neither is tatweel:
 * Unicode calls it a letter of no script, and it says nothing about the direction of the text.
 */
export function countStrong(text: string): { rtl: number; ltr: number } {
  let rtl = 0
  let ltr = 0
  for (const ch of text) {
    if (ch === '\u0640' || !LETTER.test(ch)) continue
    if (RTL_LETTER.test(ch)) rtl++
    else ltr++
  }
  return { rtl, ltr }
}

/** Script of one word: rtl when its RTL letters ≥ its LTR letters; null without strong letters. */
export function wordDir(word: string): ScriptDir | null {
  const { rtl, ltr } = countStrong(word)
  if (rtl + ltr === 0) return null
  return rtl >= ltr ? 'rtl' : 'ltr'
}

/**
 * Dominant script of a text: each whitespace-separated word votes with its own script (wordDir), and the
 * line is rtl when RTL words ≥ LTR words. Words, not letters, are counted: Arabic spells names in fewer
 * letters, so a letter count would make «أحمد Khaled» (4 vs 6 letters) LTR. Null without strong letters.
 */
export function dominantDir(text: string): ScriptDir | null {
  let rtl = 0
  let ltr = 0
  for (const m of text.matchAll(/\S+/gu)) {
    const d = wordDir(m[0])
    if (d === 'rtl') rtl++
    else if (d === 'ltr') ltr++
  }
  if (rtl + ltr === 0) return null
  return rtl >= ltr ? 'rtl' : 'ltr'
}

interface Word {
  start: number
  end: number
  /** Core = the word without the quotes, enclosing brackets and sentence punctuation at its edges. */
  coreStart: number
  coreEnd: number
  dir: ScriptDir | null
}

// ------------------------------------------------------------------------------------------------------------
// Identifiers: several words that are one left-to-right value
// ------------------------------------------------------------------------------------------------------------

/** Country letters and check digits, alone or followed by the rest of the number without spaces. */
const IBAN_HEAD = /^[A-Za-z]{2}\p{Nd}{2}[A-Za-z\p{Nd}]*$/u
const IBAN_GROUP = /^[A-Za-z\p{Nd}]{4}$/u
const IBAN_LAST_GROUP = /^[A-Za-z\p{Nd}]{1,3}$/u
/** Shortest IBAN in use: a group shorter than four can only be the last one of a number at least this long. */
const IBAN_MIN = 15
/** Digits in groups, as phones are written: an optional «+» or «(» first, one space, dot or hyphen between groups. */
const PHONE = /[+(]{0,2}\p{Nd}+\)?(?:[ \u00a0\u202f.-]?\(?\p{Nd}{2,}\)?|[ \u00a0\u202f-]\(?\p{Nd}\)?(?=[ \u00a0\u202f.-]\(?\p{Nd}{2}))*/gu
const ZERO = /^[+(]*[0\u0660\u06f0]/
/** A digit run glued to a letter, a sign or a separator is part of something else: a code, a price, a time, a path. */
const GLUED_BEFORE = /[\p{L}\p{M}\p{N}+#%٪$€£/\\.,:_@=٫٬-]/u
const GLUED_AFTER = /[\p{L}\p{M}\p{N}+%٪/\\:_@=]/u
const PHONE_MAX = 15
/** Arabic letters written joined to the value after them («و+20 …», «لـEG38 …»): a word of the line, not of the value. */
const ARABIC_PREFIX = /^[\u0620-\u065f]{1,8}(?=[A-Za-z])/
/** The same letters before a word, which may stand in quotes or brackets. */
const ATTACHED = /^[\u0620-\u065f]{1,8}(?=[«"'“‘([]?[A-Za-z])/
const ARABIC_LETTER = /[\u0620-\u065f]/

function isPhone(text: string, match: string, at: number): boolean {
  const before = at > 0 ? text.charAt(at - 1) : ''
  // «هاتف:+20…»: a colon after a word introduces the number, a colon after a digit is a time.
  if (before && GLUED_BEFORE.test(before) && !ARABIC_LETTER.test(before) && !(before === ':' && !/\p{N}/u.test(text.charAt(at - 2)))) return false
  const after = text.slice(at + match.length, at + match.length + 2)
  if (GLUED_AFTER.test(after.charAt(0)) || /^[.,٫٬-]\p{N}/u.test(after)) return false
  const digits = match.replace(/\P{Nd}/gu, '').length
  if (digits > PHONE_MAX) return false
  if (match.includes('+')) return digits >= 7
  // A national number: it starts with zero and is written in groups. Eight digits in groups can be a date.
  return ZERO.test(match) && digits >= 9 && /\p{Nd}\P{Nd}+\p{Nd}/u.test(match) && !/^\p{Nd}+\.\p{Nd}+$/u.test(match)
}

/** [start, end) of every phone number in the text, brackets that enclose the whole number left out. */
function phones(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (const m of text.matchAll(PHONE)) {
    let [start, end] = [m.index, m.index + m[0].length]
    if (m[0].startsWith('(')) {
      const close = m[0].indexOf(')')
      if (close < 0 || close === m[0].length - 1) start++
    }
    const opens = text.slice(start, end).split('(').length
    if (text.charAt(end - 1) === ')' && opens < text.slice(start, end).split(')').length) end--
    if (isPhone(text, text.slice(start, end), start)) out.push([start, end])
  }
  return out
}

// ------------------------------------------------------------------------------------------------------------
// Words
// ------------------------------------------------------------------------------------------------------------

/** The bracket that closes the one at `open`, or -1. */
function closerIndex(text: string, open: number, end: number): number {
  const opener = text.charAt(open)
  const closer = CLOSER_OF[opener]
  let depth = 0
  for (let i = open; i < end; i++) {
    const ch = text.charAt(i)
    if (ch === opener) depth++
    else if (ch === closer && --depth === 0) return i
  }
  return -1
}

/** True when the closing bracket or quote at `at` has no opening one after `start`. */
function closesNothing(text: string, start: number, at: number): boolean {
  const closer = text.charAt(at)
  if (closer === '"' || closer === "'") {
    let open = false
    for (let i = start; i < at; i++) if (text.charAt(i) === closer) open = !open
    return !open
  }
  const opener = ')]}>»”’'.includes(closer) ? '([{<«“‘'.charAt(')]}>»”’'.indexOf(closer)) : ''
  let depth = 0
  for (let i = at; i >= start; i--) {
    const ch = text.charAt(i)
    if (ch === closer) depth++
    else if (ch === opener && --depth === 0) return false
  }
  return true
}

const ARABIC_PUNCTUATION = /[،؛؟]/
/** After an address or a handle a full stop ends the sentence; after «Dr» or «K» it belongs to the word. */
const ADDRESS = /@|:\/\//
const SENTENCE_END = /[.,;:!?…]/

/** A word is scanned for its edges only this far: nothing longer is a word with punctuation around it. */
const EDGE_LIMIT = 64
const PAIR_LIMIT = 256

/**
 * Where the text [start, end) ends without the punctuation around it: the marks after its last letter are cut at the
 * first quote or bracket that was not opened inside («Code".», «Mido)»), and at the first Arabic mark when the text
 * is a left-to-right island of an Arabic line («React،»).
 */
function trimmedEnd(text: string, start: number, end: number, island: ScriptDir): number {
  let from = end
  while (from > start && end - from < EDGE_LIMIT && !WORD_UNIT.test(text.charAt(from - 1)) && !isLowSurrogate(text, from - 1)) from--
  for (let cut = from; cut < end; cut++) {
    const ch = text.charAt(cut)
    if (island === 'ltr' && ARABIC_PUNCTUATION.test(ch)) return cut
    if (CLOSER_OF[ch] !== undefined) {
      // «trim()» keeps its empty pair.
      const close = closerIndex(text, cut, end)
      if (close < 0) return cut
      cut = close
      continue
    }
    if ((QUOTE.test(ch) || CLOSERS.includes(ch)) && closesNothing(text, Math.max(start, cut - PAIR_LIMIT), cut)) return cut
  }
  return end
}

function core(text: string, start: number, end: number, island: ScriptDir): [number, number] {
  let s = start
  let e = end
  for (let turn = 0; s < e && turn < EDGE_LIMIT; turn++) {
    const first = text.charAt(s)
    if (CLOSER_OF[first] === undefined) {
      if (!QUOTE.test(first) && !CLOSERS.includes(first)) break
      s++
      continue
    }
    // «(Mido).»: the pair encloses the word. «(1).pdf»: it is inside the word and stays.
    const close = closerIndex(text, s, Math.min(e, s + PAIR_LIMIT))
    if (close >= 0 && WORD_UNIT.test(text.slice(close + 1, e))) break
    s++
    if (close >= 0) e = close
  }
  e = trimmedEnd(text, s, e, island)
  if (ADDRESS.test(text.slice(s, e))) while (e > s && SENTENCE_END.test(text.charAt(e - 1))) e--
  return [s, e]
}

function isLowSurrogate(text: string, at: number): boolean {
  const code = text.charCodeAt(at)
  return code >= 0xdc00 && code <= 0xdfff
}

function words(text: string, island: ScriptDir): Word[] {
  const out: Word[] = []
  const add = (from: number, to: number): void => {
    for (const m of text.slice(from, to).matchAll(/\S+/gu)) {
      const start = from + m.index
      const end = start + m[0].length
      const dir = wordDir(m[0])
      let [coreStart, coreEnd] = core(text, start, end, island)
      // «وTab», «بـ«Tab»»: the attached letters are read before the name, so they stay in the Arabic line.
      const attached = island === 'ltr' && dir === 'ltr' ? ATTACHED.exec(text.slice(coreStart, coreStart + 10))?.[0].length : undefined
      if (attached) [coreStart, coreEnd] = core(text, coreStart + attached, end, island)
      out.push({ start, end, coreStart, coreEnd, dir })
    }
  }
  /** One value of several words. Its start and end say whether it touches its neighbours, as for a word. */
  const SPACE = /\s/u
  const value = (start: number, end: number): Word => ({
    start: start > 0 && !SPACE.test(text.charAt(start - 1)) ? start - 1 : start,
    end: end < text.length && !SPACE.test(text.charAt(end)) ? end + 1 : end,
    coreStart: start,
    coreEnd: end,
    dir: 'ltr',
  })
  let cursor = 0
  for (const [start, end] of phones(text)) {
    add(cursor, start)
    out.push(value(start, end))
    cursor = end
  }
  add(cursor, text.length)
  return joinIbans(text, out, value)
}

/** «EG38 0019 0005 …» is one value: isolated by its first group alone, the groups after it are drawn in reverse. */
function joinIbans(text: string, ws: Word[], value: (start: number, end: number) => Word): Word[] {
  const coreOf = (w: Word): string => (w.coreEnd - w.coreStart > 40 ? '' : text.slice(w.coreStart, w.coreEnd))
  /** The characters of a group, without the punctuation a neutral word keeps. */
  const group = (w: Word): string => coreOf(w).replace(/[^\p{L}\p{N}]+$/u, '')
  const out: Word[] = []
  for (let i = 0; i < ws.length; i++) {
    const head = ws[i] as Word
    out.push(head)
    const headText = coreOf(head)
    const prefix = ARABIC_PREFIX.exec(headText)?.[0].length ?? 0
    if (head.coreEnd !== head.end || !IBAN_HEAD.test(headText.slice(prefix))) continue
    const headStart = head.coreStart + prefix
    let length = head.coreEnd - headStart
    let end = 0
    let last = i
    let whole = true
    for (let k = i + 1; k < ws.length && whole; k++) {
      const w = ws[k] as Word
      const part = group(w)
      const short = IBAN_LAST_GROUP.test(part) && length + part.length >= IBAN_MIN
      if (w.coreStart !== w.start || !(IBAN_GROUP.test(part) || short)) break
      length += part.length
      end = w.coreStart + part.length
      last = k
      whole = end === w.end && !short
    }
    if (last === i) continue
    out[out.length - 1] = { ...value(headStart, end), start: head.start }
    i = last
  }
  return out
}

/**
 * Splits free text into runs. The line direction is the dominant script; every maximal run of words of the
 * other script (with their attached punctuation and digits, the spaces between them, and neutral words or a
 * bracketed group sandwiched between them) becomes an isolate in that script's direction. Arabic letters attached to
 * a Latin word («وTab») stay in an Arabic line, before the isolate. Quotes and enclosing
 * brackets at a word's edges stay outside the isolate and end it, and so does the sentence's punctuation.
 *
 * A phone number and an IBAN are one left-to-right value each, digits in groups included: in an Arabic line, or in
 * a text with no letters at all, each is a whole `ltr` isolate. So is a signed number, a sum or an ISO date in an
 * Arabic line. A range («10-20») is two isolates, one for each number, so it starts from the side the line starts from
 * (docs/adr/0013). Concatenating the runs' text always gives back the input.
 */
export function scriptRuns(text: string): ScriptRuns {
  const dir = dominantDir(text)
  const foreign: ScriptDir = dir === 'ltr' ? 'rtl' : 'ltr'
  const ws = words(text, foreign)
  const islands: Array<[number, number]> = []
  for (let i = 0; i < ws.length; i++) {
    const first = ws[i]
    if (!first || first.dir !== foreign || first.coreStart === first.coreEnd) continue
    let last = i
    let end = first.coreEnd
    let closed = first.coreEnd !== first.end
    // Extend through neutral words to the next foreign word, unless a bracket closes the island first.
    let j = i + 1
    while (j < ws.length && !closed) {
      let k = j
      let w = ws[k]
      while (w) {
        const next: number = w.dir === null && w.coreStart === w.start && w.coreEnd === w.end ? k + 1 : afterGroup(text, ws, k, foreign)
        if (next === k) break
        w = ws[(k = next)]
      }
      if (w && w.dir === foreign && w.coreStart === w.start && w.coreStart < w.coreEnd) {
        last = k
        // «f(x, y)»: the bracket the word closes may have been opened by an earlier word of the island.
        end = w.coreEnd === w.end ? w.end : Math.max(w.coreEnd, trimmedEnd(text, first.coreStart, w.end, foreign))
        closed = end !== w.end
        j = k + 1
      } else break
    }
    islands.push([first.coreStart, end])
    i = last
  }
  if (dir === 'rtl' || (dir === null && islands.length === 0 && isNumberRange(text))) {
    // Both lists are in order and neither overlaps itself, so one pass finds the numbers that are free.
    let next = 0
    const free = numberIslands(text).filter(([s, e]) => {
      while (next < islands.length && (islands[next] as [number, number])[1] <= s) next++
      const word = islands[next]
      return word === undefined || word[0] >= e
    })
    for (const island of free) islands.push(island)
    if (free.length > 0) islands.sort((a, b) => a[0] - b[0])
  }
  const runs: ScriptRun[] = []
  let cursor = 0
  for (const [s, e] of islands) {
    if (s > cursor) runs.push({ text: text.slice(cursor, s), isolate: null })
    runs.push({ text: text.slice(s, e), isolate: foreign })
    cursor = e
  }
  if (cursor < text.length) runs.push({ text: text.slice(cursor), isolate: null })
  return { dir, runs }
}

/** Most words a bracketed group inside an island may have. */
const GROUP_LIMIT = 12

/** «(1)», «(final copy)»: the index after a bracketed group that starts at word `k`, or `k` when none does. */
function afterGroup(text: string, ws: readonly Word[], k: number, foreign: ScriptDir): number {
  const open = ws[k] as Word
  if (CLOSER_OF[text.charAt(open.start)] === undefined) return k
  for (let g = k; g < ws.length && g < k + GROUP_LIMIT; g++) {
    const w = ws[g] as Word
    if (w.dir !== null && w.dir !== foreign) return k
    const close = closerIndex(text, open.start, w.end)
    if (close >= 0) return close === w.end - 1 ? g + 1 : k
  }
  return k
}
