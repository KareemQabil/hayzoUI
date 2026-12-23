import { FitError } from './errors'
import type { Measure } from './measure'
import { lostWords, reviewVariants, type FitVariant, type RefusedVariant, type UsableVariant } from './variants'

export interface FitLoss {
  /** The full wording: give it to `aria-label`, `title` or a tooltip. */
  readonly full: string
  /** Words of the full wording that the shown one does not say. */
  readonly words: readonly string[]
  /** A rounded number is shown for an exact one. */
  readonly approximate: boolean
}

export interface FittedText {
  readonly text: string
  /** Which of the given wordings it is: 0 is the full one. */
  readonly level: number
  readonly width: number
  readonly full: string
  /** Null when nothing was lost. */
  readonly lost: FitLoss | null
}

/** Which wordings were in use, for steady choices while the space changes. Opaque: pass the last result back. */
export interface FitMemory {
  readonly signature: string
  readonly positions: readonly number[]
}

export type TextFit =
  | ({ readonly fits: true; readonly refused: readonly RefusedVariant[]; readonly memory: FitMemory } & FittedText)
  | {
      readonly fits: false
      /** Null on purpose: there is no wording that fits, and the engine does not clip. Wrap, move or widen. */
      readonly text: null
      /** The narrowest wording allowed, and how much space it still needs. */
      readonly narrowest: FittedText
      readonly overflowBy: number
      readonly full: string
      readonly refused: readonly RefusedVariant[]
      readonly memory: FitMemory
    }

export interface FitOptions {
  /** The last result for the same label(s). A longer wording then comes back only when it has room to spare. */
  previous?: { readonly memory: FitMemory } | null
  /** The room to spare, in the unit of `measure`. Default: the width of two digits. Used only with `previous`. */
  hysteresis?: number
}

export interface FitTextOptions extends FitOptions {
  /** The shortest wording allowed, by its place in `variants`. Default: the last one. */
  minimum?: number
}

interface Step extends UsableVariant {
  readonly width: number
}

function checkWidth(width: unknown): number {
  if (typeof width !== 'number' || Number.isNaN(width)) throw new FitError('invalid-width', `The width is ${String(width)}.`, 'Pass the space in the unit of measure; Infinity means no limit.', 'العرض ليس رقمًا. يُمرَّر بوحدة القياس نفسها، وInfinity تعني بلا حد.')
  return Math.max(0, width)
}

/** Each text is measured once per call. */
function careful(measure: Measure): Measure {
  if (typeof measure !== 'function') throw new FitError('invalid-measure', 'measure is not a function.', `Pass (text) => width, estimator({ fontSize: 16 }) or columns.`, 'القياس ليس دالة. تُمرَّر دالة تعيد عرض النص، أو estimator أو columns.')
  const known = new Map<string, number>()
  return (text) => {
    let width = known.get(text)
    if (width === undefined) {
      width = measure(text)
      if (typeof width !== 'number' || !(width >= 0) || width === Infinity) throw new FitError('invalid-measure', `measure(${JSON.stringify(text)}) returned ${String(width)}.`, 'Return a finite width of zero or more.', 'دالة القياس أعادت قيمة ليست عرضًا.')
      known.set(text, width)
    }
    return width
  }
}

/**
 * The wordings worth showing, full first, each narrower than the one before. One that is shorter in the author's eyes
 * but not narrower on the line («1.2 ألف» for «1,234») would lose words for nothing, so it is passed over.
 */
function stepsOf(usable: readonly UsableVariant[], minimum: number, measure: Measure): Step[] {
  const steps: Step[] = []
  for (const variant of usable) {
    if (variant.level > minimum) break
    const width = measure(variant.text)
    const last = steps[steps.length - 1]
    if (!last || width < last.width) steps.push({ ...variant, width })
  }
  return steps
}

function minimumOf(minimum: number | undefined, id: string): number {
  if (minimum === undefined) return Infinity
  if (!Number.isInteger(minimum) || minimum < 0) throw new FitError('invalid-option', `${id}minimum is ${JSON.stringify(minimum)}.`, 'Give the place of the shortest wording allowed, from 0 (never shortened).', 'الخيار minimum هو رقم أقصر صيغة مسموحة، بدءًا من 0 أي بلا اختصار.')
  return minimum
}

function fitted(step: Step, full: string): FittedText {
  return { text: step.text, level: step.level, width: step.width, full, lost: step.text === full ? null : { full, words: lostWords(full, step.text), approximate: step.approximate } }
}

/** Two digits: about the width a label gains or loses when a number beside it changes. */
const roomToSpare = (options: FitOptions, measure: Measure): number => {
  const margin = options.hysteresis ?? measure('00')
  if (typeof margin !== 'number' || !(margin >= 0)) throw new FitError('invalid-option', `hysteresis is ${String(margin)}.`, 'Pass zero or a positive width.', 'الخيار hysteresis عرض موجب أو صفر.')
  return margin
}

/**
 * The first position whose width fits, but coming back to a fuller one only with `spare` room. `widths` never grows.
 * Going shorter is immediate: text that overflows is worse than text that changes.
 */
function choose(count: number, fits: (position: number, spare: number) => boolean, before: number | undefined, spare: () => number): number {
  let raw = 0
  while (raw < count && !fits(raw, 0)) raw++
  if (before === undefined || raw >= before || before >= count) return raw
  const margin = spare()
  let settled = raw
  while (settled < before && !fits(settled, margin)) settled++
  return settled
}

const remembered = (options: FitOptions, signature: string): readonly number[] | undefined => (options.previous?.memory.signature === signature ? options.previous.memory.positions : undefined)

/**
 * The fullest wording that fits: `fitText(['المبلغ المستحق شامل الضريبة', 'المبلغ المستحق', 'المستحق'], width, measure)`.
 * Never cuts. When not even the shortest fits, `fits` is false and `text` is null.
 */
export function fitText(variants: readonly FitVariant[] | string, width: number, measure: Measure, options: FitTextOptions = {}): TextFit {
  const space = checkWidth(width)
  const widthOf = careful(measure)
  const { usable, refused } = reviewVariants(typeof variants === 'string' ? [variants] : variants)
  const full = (usable[0] as UsableVariant).text
  const steps = stepsOf(usable, minimumOf(options.minimum, ''), widthOf)
  const signature = `text:${usable.length}`
  // Positions are levels, so the memory stays right when a changed number makes another wording worth showing.
  const old = remembered(options, signature)?.[0]
  const before = old === undefined ? undefined : steps.filter((step) => step.level <= old).length - 1
  const at = choose(steps.length, (k, spare) => (steps[k] as Step).width + spare <= space, before, () => roomToSpare(options, widthOf))
  const chosen = steps[at]
  if (chosen) return { fits: true, ...fitted(chosen, full), refused, memory: { signature, positions: [chosen.level] } }
  const last = steps[steps.length - 1] as Step
  return { fits: false, text: null, narrowest: fitted(last, full), overflowBy: last.width - space, full, refused, memory: { signature, positions: [last.level] } }
}

// -------------------------------------------------------------------------------------------------- group

export interface FitItem {
  readonly id: string
  /** Wordings from full to shortest, or one text that is never shortened. */
  readonly variants: readonly FitVariant[] | string
  /** Items with a higher number are shortened later. Default 0. */
  readonly priority?: number
  /** The shortest wording allowed, by its place in `variants`; 0 means never shortened. Default: the last one. */
  readonly minimum?: number
  /** Items with the same name change level together. Default: all items of the same priority. */
  readonly siblings?: string
}

export interface FitGroupOptions extends FitOptions {
  /** Space between two neighbours in one line. Default 0. Not used with a width per item. */
  gap?: number
  /**
   * 'steady' (default): widening the space never shortens anything. 'fill': room left over goes to less important
   * items, which uses the line better, but such an item can get shorter again while the line grows.
   */
  use?: 'steady' | 'fill'
}

export interface FittedItem extends FittedText {
  readonly id: string
}
export interface RefusedItemVariant extends RefusedVariant {
  readonly id: string
}

interface GroupCommon {
  readonly refused: readonly RefusedItemVariant[]
  readonly memory: FitMemory
}
export type GroupFit =
  | (GroupCommon & {
      readonly fits: true
      readonly items: readonly FittedItem[]
      /** The whole line with its gaps; with a width per item, the widest use of a cell is each item's own. */
      readonly width: number
      /** Names of the items that lost something, for exposing their full wording. */
      readonly shortened: readonly string[]
    })
  | (GroupCommon & {
      readonly fits: false
      /** Null on purpose: nothing is clipped. Wrap the line, scroll, or move items to a menu. */
      readonly items: null
      readonly narrowest: readonly FittedItem[]
      readonly overflowBy: number
      /** The cells that are too small; with one width for the line, every item. */
      readonly overflowing: readonly string[]
    })

interface Entry {
  readonly item: FitItem
  readonly full: string
  readonly steps: readonly Step[]
  readonly set: number
}
interface SiblingSet {
  readonly key: string
  readonly members: number[]
  priority: number
  deepest: number
}

/** What an item shows when its set is at `level`: its own narrowest wording up to there. */
function atLevel(entry: Entry, level: number): Step {
  let chosen = entry.steps[0] as Step
  for (const step of entry.steps) {
    if (step.level > level) break
    chosen = step
  }
  return chosen
}

/**
 * Wordings for several labels at once. With one `width` they share a line (a toolbar, a receipt line); with a width
 * per item each has its own cell (a table header).
 *
 * The less important are shortened first, all siblings together, one level at a time, so there is one fixed road from
 * «everything in full» to «everything at its shortest» and a width only decides how far along it to stop. That is what
 * makes the choice steady and the work linear in the number of wordings.
 */
export function fitGroup(items: readonly FitItem[], width: number | readonly number[], measure: Measure, options: FitGroupOptions = {}): GroupFit {
  const { gap = 0, use = 'steady' } = options
  if (!Array.isArray(items)) throw new FitError('invalid-item', 'The items are not a list.', `Pass [{ id: 'save', variants: ['حفظ التغييرات', 'حفظ'] }].`, 'العناصر ليست قائمة.')
  if (typeof gap !== 'number' || !(gap >= 0) || gap === Infinity) throw new FitError('invalid-option', `gap is ${String(gap)}.`, 'Pass zero or a positive width.', 'الخيار gap عرض موجب أو صفر.')
  if (use !== 'steady' && use !== 'fill') throw new FitError('invalid-option', `use is ${JSON.stringify(use)}.`, `Use 'steady' or 'fill'.`, `الخيار use إما 'steady' أو 'fill'.`)
  const cells = typeof width === 'number' ? null : [...width].map(checkWidth)
  const line = typeof width === 'number' ? checkWidth(width) : 0
  if (cells && cells.length !== items.length) throw new FitError('invalid-width', `${cells.length} widths for ${items.length} items.`, 'Give one width for the line, or one for each item.', 'عدد العروض لا يساوي عدد العناصر.')
  const widthOf = careful(measure)

  const refused: RefusedItemVariant[] = []
  const sets: SiblingSet[] = []
  const setAt = new Map<string, number>()
  const ids = new Set<string>()
  const entries = items.map((item, i): Entry => {
    if (item === null || typeof item !== 'object' || typeof item.id !== 'string' || ids.has(item.id)) throw new FitError('invalid-item', `Item ${i} has no name of its own.`, 'Give each item a different id.', `العنصر رقم ${i} بلا اسم خاص به. لكل عنصر id مختلف.`)
    ids.add(item.id)
    const priority = item.priority ?? 0
    if (typeof priority !== 'number' || Number.isNaN(priority)) throw new FitError('invalid-item', `${item.id}: priority is ${String(priority)}.`, 'Use a number; higher is shortened later.', `أولوية ${item.id} ليست رقمًا.`)
    const review = reviewVariants(typeof item.variants === 'string' ? [item.variants] : item.variants)
    for (const each of review.refused) refused.push({ id: item.id, ...each })
    const steps = stepsOf(review.usable, minimumOf(item.minimum, `${item.id}: `), widthOf)
    const key = item.siblings === undefined ? `priority ${priority}` : `named ${item.siblings}`
    let set = setAt.get(key)
    if (set === undefined) {
      set = sets.push({ key, members: [], priority, deepest: 0 }) - 1
      setAt.set(key, set)
    }
    const group = sets[set] as SiblingSet
    group.members.push(i)
    group.priority = Math.max(group.priority, priority)
    group.deepest = Math.max(group.deepest, (steps[steps.length - 1] as Step).level)
    return { item, full: (review.usable[0] as UsableVariant).text, steps, set }
  })

  const levels = sets.map(() => 0)
  const show = (entry: Entry): Step => atLevel(entry, levels[entry.set] as number)
  const lineWidth = () => entries.reduce((sum, entry) => sum + show(entry).width, 0) + gap * Math.max(0, entries.length - 1)
  const result = (): FittedItem[] => entries.map((entry) => ({ id: entry.item.id, ...fitted(show(entry), entry.full) }))
  const success = (memory: FitMemory): GroupFit => {
    const shown = result()
    return { fits: true, items: shown, width: cells ? Math.max(0, ...shown.map((item) => item.width)) : lineWidth(), shortened: shown.filter((item) => item.lost !== null).map((item) => item.id), refused, memory }
  }

  if (cells) {
    const signature = `cells:${sets.map((set) => `${set.key}/${set.deepest}`).join('|')}`
    const old = remembered(options, signature)
    const overflowing: string[] = []
    let overflowBy = 0
    sets.forEach((set, s) => {
      const fits = (level: number, spare: number) => set.members.every((i) => atLevel(entries[i] as Entry, level).width + spare <= (cells[i] as number))
      const level = choose(set.deepest + 1, fits, old?.[s], () => roomToSpare(options, widthOf))
      levels[s] = Math.min(level, set.deepest)
      if (level > set.deepest) {
        for (const i of set.members) {
          const over = atLevel(entries[i] as Entry, set.deepest).width - (cells[i] as number)
          if (over <= 0) continue
          overflowing.push((entries[i] as Entry).item.id)
          overflowBy = Math.max(overflowBy, over)
        }
      }
    })
    const memory = { signature, positions: [...levels] }
    return overflowing.length === 0 ? success(memory) : { fits: false, items: null, narrowest: result(), overflowBy, overflowing, refused, memory }
  }

  // The road: every (set, level) once, least important first, then the mildest level, then the later items.
  const road = sets.flatMap((set, s) => Array.from({ length: set.deepest }, (_, k) => ({ s, level: k + 1, priority: set.priority })))
  road.sort((a, b) => a.priority - b.priority || a.level - b.level || b.s - a.s)
  const totals = [lineWidth()]
  for (const { s, level } of road) {
    levels[s] = level
    totals.push(lineWidth())
  }
  const signature = `line:${road.map((stop) => `${stop.s}.${stop.level}`).join(' ')}`
  const stop = choose(totals.length, (k, spare) => (totals[k] as number) + spare <= line, remembered(options, signature)?.[0], () => roomToSpare(options, widthOf))
  if (stop >= totals.length) {
    return { fits: false, items: null, narrowest: result(), overflowBy: (totals[totals.length - 1] as number) - line, overflowing: entries.map((entry) => entry.item.id), refused, memory: { signature, positions: [road.length] } }
  }
  levels.fill(0)
  for (const { s, level } of road.slice(0, stop)) levels[s] = level
  if (use === 'fill') {
    const order = sets.map((_, s) => s).sort((a, b) => (sets[b] as SiblingSet).priority - (sets[a] as SiblingSet).priority || a - b)
    for (const s of order) {
      const now = levels[s] as number
      for (let level = 0; level < now; level++) {
        levels[s] = level
        if (lineWidth() <= line) break
        levels[s] = now
      }
    }
  }
  return success({ signature, positions: [stop] })
}
