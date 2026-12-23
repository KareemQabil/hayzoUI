// The Unicode Bidirectional Algorithm (UAX #9): resolving embedding levels.
// Rules P1–P3, X1–X10, W1–W7, N0–N2, I1–I2 and L1 (each paragraph is taken as one line).
// Pure: no DOM, no Intl. Character data comes from ./data (generated from the Unicode Character Database).
import { AL, AN, B, BN, CS, EN, ES, ET, FSI, L, LRE, LRI, LRO, NSM, ON, PDF, PDI, R, RLE, RLI, RLO, S, WS, bidiClassId, brackets } from './data'
import { assertDirection, type ParagraphDirection } from './errors'

export interface ResolveOptions {
  /**
   * Base direction of each paragraph. `'auto'` (default) takes the first strong character of the paragraph
   * (P2–P3) and falls back to left-to-right, exactly like `dir="auto"` in HTML.
   */
  paragraphDirection?: ParagraphDirection
}

export interface BidiParagraph {
  /** UTF-16 offset of the first code unit. */
  start: number
  /** UTF-16 offset after the last code unit; the paragraph separator, if any, is included. */
  end: number
  /** Paragraph embedding level: 0 left-to-right, 1 right-to-left. */
  level: 0 | 1
}

export interface ResolvedLevels {
  /**
   * Resolved embedding level of every UTF-16 code unit (both halves of a surrogate pair carry the same
   * level). Even = left-to-right, odd = right-to-left. Characters that rule X9 removes (LRE, RLE, LRO, RLO,
   * PDF and Boundary Neutrals) are kept and carry the level of the character before them.
   */
  levels: Uint8Array
  /** Level of the first paragraph (0 for an empty string under `'auto'`/`'ltr'`, 1 under `'rtl'`). */
  paragraphLevel: 0 | 1
  /** One entry per paragraph (text is split at paragraph separators; CR LF counts as one). */
  paragraphs: BidiParagraph[]
}

/** Deepest explicit embedding level (BD2). */
const MAX_DEPTH = 125
/** Bracket stack capacity (BD16). */
const MAX_BRACKET_STACK = 63

const isIsolateInitiator = (type: number) => type === LRI || type === RLI || type === FSI
/** Characters rule X9 removes from the paragraph. */
const isRemovedByX9 = (type: number) => type === BN || type === LRE || type === RLE || type === LRO || type === RLO || type === PDF
/** Neutral or isolate formatting character (NI) for rules N1–N2. */
const isNI = (type: number) => type === ON || type === WS || type === S || type === B || type === LRI || type === RLI || type === FSI || type === PDI

/**
 * First strong direction in `types[from, to)` skipping isolates (P2–P3): 0 for L, 1 for R/AL, -1 if none.
 * `match[i]` is the matching PDI of an isolate initiator, or -1.
 */
function firstStrong(types: Uint8Array, match: Int32Array, from: number, to: number): -1 | 0 | 1 {
  for (let i = from; i < to; i++) {
    const type = types[i]!
    if (type === L) return 0
    if (type === R || type === AL) return 1
    if (isIsolateInitiator(type)) {
      const m = match[i]!
      if (m < 0) return -1 // unmatched: everything up to the end of the paragraph is inside the isolate
      i = m
    }
  }
  return -1
}

/**
 * Resolves the levels of one paragraph.
 * @param cps    code points of the whole text
 * @param all    Bidi_Class id of every code point of the whole text
 * @param out    receives one level per code point
 * @returns      the paragraph level
 */
function resolveParagraph(cps: number[], all: Uint8Array, out: Uint8Array, start: number, end: number, direction: ParagraphDirection): 0 | 1 {
  const m = end - start
  /** Original classes. */
  const original = all.subarray(start, end)

  // BD9: matching PDI for every isolate initiator (and whether a PDI matches one).
  const match = new Int32Array(m).fill(-1)
  const matchedPdi = new Uint8Array(m)
  {
    const open: number[] = []
    for (let i = 0; i < m; i++) {
      const type = original[i]!
      if (isIsolateInitiator(type)) open.push(i)
      else if (type === PDI && open.length > 0) {
        match[open.pop()!] = i
        matchedPdi[i] = 1
      }
    }
  }

  // P2–P3.
  const paragraphLevel: 0 | 1 = direction === 'ltr' ? 0 : direction === 'rtl' ? 1 : firstStrong(original, match, 0, m) === 1 ? 1 : 0

  // X1–X8: explicit levels and overrides.
  const levels = new Uint8Array(m)
  /** Classes after the explicit rules (overrides applied); the W, N and I rules read these. */
  const types = Uint8Array.from(original)
  {
    const stackLevel = new Uint8Array(MAX_DEPTH + 3)
    /** 0 neutral, otherwise L + 1 or R + 1. */
    const stackOverride = new Uint8Array(MAX_DEPTH + 3)
    const stackIsolate = new Uint8Array(MAX_DEPTH + 3)
    let top = 0
    stackLevel[0] = paragraphLevel
    let overflowIsolates = 0
    let overflowEmbeddings = 0
    let validIsolates = 0
    for (let i = 0; i < m; i++) {
      const type = original[i]!
      switch (type) {
        case RLE:
        case LRE:
        case RLO:
        case LRO: {
          const current = stackLevel[top]!
          levels[i] = current
          const rtl = type === RLE || type === RLO
          const next = rtl ? (current + 1) | 1 : (current + 2) & ~1
          if (next <= MAX_DEPTH && overflowIsolates === 0 && overflowEmbeddings === 0) {
            top++
            stackLevel[top] = next
            stackOverride[top] = type === RLO ? R + 1 : type === LRO ? L + 1 : 0
            stackIsolate[top] = 0
          } else if (overflowIsolates === 0) overflowEmbeddings++
          break
        }
        case RLI:
        case LRI:
        case FSI: {
          const current = stackLevel[top]!
          levels[i] = current
          if (stackOverride[top]! !== 0) types[i] = stackOverride[top]! - 1
          const closing = match[i]!
          const rtl = type === RLI || (type === FSI && firstStrong(original, match, i + 1, closing < 0 ? m : closing) === 1)
          const next = rtl ? (current + 1) | 1 : (current + 2) & ~1
          if (next <= MAX_DEPTH && overflowIsolates === 0 && overflowEmbeddings === 0) {
            validIsolates++
            top++
            stackLevel[top] = next
            stackOverride[top] = 0
            stackIsolate[top] = 1
          } else overflowIsolates++
          break
        }
        case PDI: {
          if (overflowIsolates > 0) overflowIsolates--
          else if (validIsolates > 0) {
            overflowEmbeddings = 0
            while (stackIsolate[top]! === 0) top--
            top--
            validIsolates--
          }
          levels[i] = stackLevel[top]!
          if (stackOverride[top]! !== 0) types[i] = stackOverride[top]! - 1
          break
        }
        case PDF: {
          if (overflowIsolates > 0) {
            // Inside an overflowed isolate: ignored.
          } else if (overflowEmbeddings > 0) overflowEmbeddings--
          else if (stackIsolate[top]! === 0 && top >= 1) top--
          levels[i] = stackLevel[top]!
          break
        }
        case B:
          levels[i] = paragraphLevel
          break
        case BN:
          levels[i] = stackLevel[top]!
          break
        default:
          levels[i] = stackLevel[top]!
          if (stackOverride[top]! !== 0) types[i] = stackOverride[top]! - 1
      }
    }
  }

  // X9: the remaining rules see the paragraph without the removed characters.
  const kept: number[] = []
  for (let i = 0; i < m; i++) if (!isRemovedByX9(original[i]!)) kept.push(i)
  const k = kept.length
  /** Final levels. `levels` keeps the explicit levels, which sos/eos of later sequences still need. */
  const resolved = Uint8Array.from(levels)

  if (k > 0) {
    // X10: level runs, as [from, to) positions in `kept`.
    const runStart: number[] = []
    const runEnd: number[] = []
    /** Position in `kept` → index of the level run that starts there, or -1. */
    const runAt = new Int32Array(k).fill(-1)
    for (let p = 0; p < k; ) {
      const level = levels[kept[p]!]!
      let q = p + 1
      while (q < k && levels[kept[q]!]! === level) q++
      runAt[p] = runStart.length
      runStart.push(p)
      runEnd.push(q)
      p = q
    }
    const used = new Uint8Array(runStart.length)
    const bracketData = brackets()

    const resolveSequence = (runs: number[]) => {
      let length = 0
      for (const r of runs) length += runEnd[r]! - runStart[r]!
      /** Paragraph-local index of every character of the isolating run sequence. */
      const seq = new Int32Array(length)
      {
        let n = 0
        for (const r of runs) for (let p = runStart[r]!; p < runEnd[r]!; p++) seq[n++] = kept[p]!
      }
      const firstPos = runStart[runs[0]!]!
      const lastPos = runEnd[runs[runs.length - 1]!]! - 1
      const level = levels[seq[0]!]!
      const before = firstPos > 0 ? levels[kept[firstPos - 1]!]! : paragraphLevel
      const lastIndex = seq[length - 1]!
      const after = isIsolateInitiator(original[lastIndex]!) || lastPos + 1 >= k ? paragraphLevel : levels[kept[lastPos + 1]!]!
      const sos = Math.max(level, before) & 1 ? R : L
      const eos = Math.max(level, after) & 1 ? R : L
      const embedding = level & 1 ? R : L

      const st = new Uint8Array(length)
      for (let j = 0; j < length; j++) st[j] = types[seq[j]!]!

      // W1: nonspacing marks take the type of the previous character.
      for (let j = 0; j < length; j++) {
        if (st[j]! !== NSM) continue
        if (j === 0) st[j] = sos
        else {
          const previous = st[j - 1]!
          st[j] = isIsolateInitiator(previous) || previous === PDI ? ON : previous
        }
      }
      // W2: European numbers after an Arabic letter become Arabic numbers. W3: AL becomes R.
      {
        let strong = sos
        for (let j = 0; j < length; j++) {
          const type = st[j]!
          if (type === L || type === R || type === AL) strong = type
          else if (type === EN && strong === AL) st[j] = AN
        }
        for (let j = 0; j < length; j++) if (st[j]! === AL) st[j] = R
      }
      // W4: a single separator between two numbers of the same kind joins them.
      for (let j = 1; j < length - 1; j++) {
        const type = st[j]!
        if (type !== ES && type !== CS) continue
        const previous = st[j - 1]!
        if (previous !== st[j + 1]!) continue
        if (previous === EN || (previous === AN && type === CS)) st[j] = previous
      }
      // W5: European terminators next to a European number join it.
      for (let j = 0; j < length; ) {
        if (st[j]! !== ET) {
          j++
          continue
        }
        let e = j + 1
        while (e < length && st[e]! === ET) e++
        if ((j > 0 && st[j - 1]! === EN) || (e < length && st[e]! === EN)) st.fill(EN, j, e)
        j = e
      }
      // W6: the remaining separators and terminators become neutral.
      for (let j = 0; j < length; j++) {
        const type = st[j]!
        if (type === ES || type === ET || type === CS) st[j] = ON
      }
      // W7: European numbers after L become L.
      {
        let strong = sos
        for (let j = 0; j < length; j++) {
          const type = st[j]!
          if (type === L || type === R) strong = type
          else if (type === EN && strong === L) st[j] = L
        }
      }

      // N0: paired brackets (BD14–BD16).
      {
        const openPos: number[] = []
        const openClose: number[] = []
        const pairs: Array<[number, number]> = []
        for (let j = 0; j < length; j++) {
          if (st[j]! !== ON) continue
          const cp = cps[start + seq[j]!]!
          const closing = bracketData.open.get(cp)
          if (closing !== undefined) {
            if (openPos.length === MAX_BRACKET_STACK) break
            openPos.push(j)
            openClose.push(closing)
            continue
          }
          const self = bracketData.close.get(cp)
          if (self === undefined) continue
          for (let s = openPos.length - 1; s >= 0; s--) {
            if (openClose[s]! !== self) continue
            pairs.push([openPos[s]!, j])
            openPos.length = s
            openClose.length = s
            break
          }
        }
        pairs.sort((a, b) => a[0] - b[0])
        /** Strong direction of a type for N0: numbers count as R. -1 when not strong. */
        const strongOf = (type: number) => (type === L ? L : type === R || type === EN || type === AN ? R : -1)
        for (const [open, close] of pairs) {
          let sawEmbedding = false
          let sawOpposite = false
          for (let j = open + 1; j < close; j++) {
            const strong = strongOf(st[j]!)
            if (strong === embedding) {
              sawEmbedding = true
              break
            }
            if (strong !== -1) sawOpposite = true
          }
          let direction = -1
          if (sawEmbedding) direction = embedding
          else if (sawOpposite) {
            let context = sos
            for (let j = open - 1; j >= 0; j--) {
              const strong = strongOf(st[j]!)
              if (strong !== -1) {
                context = strong
                break
              }
            }
            direction = context === embedding ? embedding : embedding === L ? R : L
          }
          if (direction === -1) continue
          st[open] = direction
          st[close] = direction
          // Marks that follow a resolved bracket follow its type.
          for (let j = open + 1; j < length && types[seq[j]!]! === NSM; j++) st[j] = direction
          for (let j = close + 1; j < length && types[seq[j]!]! === NSM; j++) st[j] = direction
        }
      }

      // N1–N2: neutrals between two strong texts of the same direction take it; the rest take the embedding direction.
      for (let j = 0; j < length; ) {
        if (!isNI(st[j]!)) {
          j++
          continue
        }
        let e = j + 1
        while (e < length && isNI(st[e]!)) e++
        const left = j === 0 ? sos : st[j - 1]! === L ? L : R
        const right = e === length ? eos : st[e]! === L ? L : R
        st.fill(left === right ? left : embedding, j, e)
        j = e
      }

      // I1–I2.
      for (let j = 0; j < length; j++) {
        const type = st[j]!
        let implicit = level
        if (level & 1) {
          if (type === L || type === EN || type === AN) implicit = level + 1
        } else if (type === R) implicit = level + 1
        else if (type === AN || type === EN) implicit = level + 2
        resolved[seq[j]!] = implicit
      }
    }

    // Isolating run sequences (BD13): a run that ends with a matched isolate initiator continues in the run
    // that starts with its PDI.
    for (let r = 0; r < runStart.length; r++) {
      if (used[r]! === 1) continue
      if (matchedPdi[kept[runStart[r]!]!]! === 1) continue
      const runs = [r]
      used[r] = 1
      for (let current = r; ; ) {
        const last = kept[runEnd[current]! - 1]!
        if (!isIsolateInitiator(original[last]!) || match[last]! < 0) break
        // The matching PDI is a kept character; find its position in `kept` by binary search.
        const target = match[last]!
        let lo = runEnd[current]!
        let hi = k - 1
        while (lo < hi) {
          const mid = (lo + hi) >>> 1
          if (kept[mid]! < target) lo = mid + 1
          else hi = mid
        }
        const next = lo < k && kept[lo]! === target ? runAt[lo]! : -1
        if (next < 0 || used[next]! === 1) break
        runs.push(next)
        used[next] = 1
        current = next
      }
      resolveSequence(runs)
    }
    // Defensive: a run that no sequence claimed is resolved on its own (cannot happen for well-formed input).
    for (let r = 0; r < runStart.length; r++) {
      if (used[r]! === 0) {
        used[r] = 1
        resolveSequence([r])
      }
    }
  }

  // Characters removed by X9 take the level of the character before them (UAX #9 §5.2).
  for (let i = 0; i < m; i++) if (isRemovedByX9(original[i]!)) resolved[i] = i > 0 ? resolved[i - 1]! : paragraphLevel

  // L1: separators, and whitespace / isolate formatting before them or at the end of the line, return to the paragraph level.
  {
    let trailing = true
    for (let i = m - 1; i >= 0; i--) {
      const type = original[i]!
      if (type === B || type === S) {
        resolved[i] = paragraphLevel
        trailing = true
      } else if (isRemovedByX9(type)) {
        if (trailing) resolved[i] = paragraphLevel
      } else if (type === WS || isIsolateInitiator(type) || type === PDI) {
        if (trailing) resolved[i] = paragraphLevel
      } else trailing = false
    }
  }

  out.set(resolved, start)
  return paragraphLevel
}

/**
 * Resolves the embedding level of every UTF-16 code unit of `text` with the Unicode Bidirectional Algorithm.
 *
 * ```ts
 * resolveLevels('اشتريت iPhone').levels // 1 for the Arabic and the space, 2 for "iPhone"
 * resolveLevels('abc', 'rtl').levels    // Uint8Array [2, 2, 2]
 * ```
 *
 * Each paragraph is treated as one line (rule L1 is applied at the paragraph end).
 */
export function resolveLevels(text: string, options: ResolveOptions | ParagraphDirection = {}): ResolvedLevels {
  const direction = typeof options === 'string' ? options : (options.paragraphDirection ?? 'auto')
  assertDirection(direction, 'paragraphDirection')

  const cps: number[] = []
  const offsets: number[] = []
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!
    cps.push(cp)
    offsets.push(i)
    i += cp > 0xffff ? 2 : 1
  }
  const count = cps.length
  const classes = new Uint8Array(count)
  for (let i = 0; i < count; i++) classes[i] = bidiClassId(cps[i]!)

  const cpLevels = new Uint8Array(count)
  const paragraphs: BidiParagraph[] = []
  for (let start = 0; start < count; ) {
    let end = start
    while (end < count && classes[end]! !== B) end++
    if (end < count) end += cps[end]! === 0x0d && cps[end + 1] === 0x0a ? 2 : 1
    const level = resolveParagraph(cps, classes, cpLevels, start, end, direction)
    paragraphs.push({ start: offsets[start]!, end: end < count ? offsets[end]! : text.length, level })
    start = end
  }

  const levels = new Uint8Array(text.length)
  for (let i = 0; i < count; i++) {
    const offset = offsets[i]!
    levels[offset] = cpLevels[i]!
    if (cps[i]! > 0xffff) levels[offset + 1] = cpLevels[i]!
  }
  return { levels, paragraphLevel: paragraphs[0]?.level ?? (direction === 'rtl' ? 1 : 0), paragraphs }
}
