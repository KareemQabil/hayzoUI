/** Is this output acceptable? Each comparator accepts every form a reader would call right, and nothing else. */
import { isDeepStrictEqual } from 'node:util'
import { paragraphs, type Draw } from './markup.ts'
import { clusters, CURRENCY, dropMarks, EXPONENT, plain, show, visible } from './text.ts'
import type { Expect, Outcome, Verdict } from './types.ts'

export interface JudgeTools {
  draw: Draw
}

export interface ReadAmount {
  minor: number
  negative: boolean
  grouped: boolean
  /** The number as written, with ASCII digits. */
  token: string
}

/** Reads the one number of a formatted amount. Any grouping mark and any digit system; decimals must be exact. */
export function readAmount(text: string, exponent: number): ReadAmount | { problem: string } {
  const seen = plain(text)
  const tokens = seen.match(/\d(?:[\d.,'’\u066b\u066c\u060c ]*\d)?/g) ?? []
  if (tokens.length !== 1) return { problem: tokens.length === 0 ? 'no number in the text' : `more than one number: ${tokens.join(' | ')}` }
  const token = tokens[0] as string
  const match = new RegExp(`^(\\d{1,3}(?:([.,'’\\u066c\\u060c ])\\d{3})?(?:\\2\\d{3})*|\\d+)${exponent > 0 ? `([.,\\u066b])(\\d{${exponent}})` : ''}$`).exec(token)
  if (!match) return { problem: `“${token}” is not a number with ${exponent} decimals` }
  const [, whole = '', group, decimal, fraction = ''] = match
  if (group !== undefined && group === decimal) return { problem: `“${token}” uses one mark for groups and decimals` }
  return {
    minor: Number(whole.replace(/\D/g, '') + fraction),
    negative: /[-\u2212]/.test(seen) || /\(.*\)/.test(seen),
    grouped: group !== undefined,
    token,
  }
}

function describe(expect: Expect): string {
  switch (expect.kind) {
    case 'any-of':
      return expect.values.map(show).join(' or ') + (expect.orThrow ? ' or an error' : '')
    case 'rows':
      return expect.exact ? `ids ${show(expect.include)}, in list order` : `has ${show(expect.include)}, in list order${expect.exclude.length > 0 ? `, without ${show(expect.exclude)}` : ''}`
    case 'money':
      return `${expect.minor / 10 ** EXPONENT[expect.currency]} with ${EXPONENT[expect.currency]} decimals${expect.grouped ? ', grouped' : ''}, and ${expect.currency} in any known form`
    case 'money-drawn':
      return 'digits drawn in reading order in a right-to-left line, with any minus next to them'
    case 'label':
      return expect.wordings.map((w) => (expect.number === 'required' ? `“${expect.count} ${w}”` : `“${w}”`)).join(' or ')
    case 'label-ending':
      return expect.endings.map((w) => `“${expect.count} ${w}”`).join(' or ')
    case 'date':
      return `${expect.day} ${expect.months.join(' / ')} ${expect.year}`
    case 'cut':
      return `a start of the title (at least ${expect.minKeep} characters) and “…”, ${expect.max} characters at most, no character split`
    case 'facts':
      return Object.entries(expect.facts).map(([k, v]) => `${k}: ${v.map(show).join(' or ')}`).join('; ')
    case 'markup-text':
      return `reads “${expect.text}”`
    case 'markup-drawn':
      return `drawn left to right, unbroken: ${expect.ltr.map((t) => `“${t}”`).join(', ')}`
  }
}

export function judge(expect: Expect, outcome: Outcome, tools: JudgeTools): Verdict {
  const expected = describe(expect)
  if (outcome.status !== 'returned') {
    const actual = outcome.status === 'timeout' ? 'timeout' : `${outcome.status}: ${visible(outcome.error)}`
    return { pass: outcome.status === 'threw' && expect.kind === 'any-of' && expect.orThrow === true, expected, actual }
  }
  let reason: string | null
  try {
    reason = problem(expect, outcome.value, tools)
  } catch (error) {
    // Output of an unexpected shape is a failed case, never a crash of the runner.
    reason = `not the shape the signature promises (${error instanceof Error ? error.message : String(error)})`
  }
  return { pass: reason === null, expected, actual: show(outcome.value), ...(reason === null ? {} : { reason }) }
}

function asText(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError(`expected text, got ${value === null ? 'null' : typeof value}`)
  return value
}

/** `null` when acceptable, otherwise what is wrong. */
function problem(expect: Expect, value: unknown, tools: JudgeTools): string | null {
  switch (expect.kind) {
    case 'any-of':
      return expect.values.some((v) => isDeepStrictEqual(v, value) || (v === 0 && value === 0)) ? null : 'different value'
    case 'rows': {
      const ids = (value as { id: number }[]).map((row) => row.id)
      if (expect.exact) return isDeepStrictEqual(ids, expect.include) ? null : `got ids ${show(ids)}`
      const missing = expect.include.filter((id) => !ids.includes(id))
      const extra = expect.exclude.filter((id) => ids.includes(id))
      if (missing.length > 0) return `missing ${show(missing)}`
      if (!isDeepStrictEqual(ids.filter((id) => expect.include.includes(id)), expect.include)) return `not in list order: ${show(ids)}`
      return extra.length > 0 ? `should not find ${show(extra)}` : null
    }
    case 'money': {
      const text = asText(value)
      const read = readAmount(text, EXPONENT[expect.currency])
      if ('problem' in read) return read.problem
      if (read.minor !== Math.abs(expect.minor)) return `reads as ${read.minor} minor units`
      if (read.negative !== expect.minor < 0) return expect.minor < 0 ? 'the minus is lost' : 'a minus appeared'
      if (expect.grouped && !read.grouped) return 'no thousands separators'
      return CURRENCY[expect.currency].test(dropMarks(plain(text))) ? null : 'the currency is not recognisable'
    }
    case 'money-drawn': {
      const text = asText(value)
      const token = (plain(text).match(/\d(?:[\d.,'’\u066b\u066c\u060c ]*\d)?/) ?? [])[0]
      if (token === undefined) return 'no number in the text'
      const drawn = plain(tools.draw(`الإجمالي: ${text}`, 'rtl'))
      const at = drawn.indexOf(token)
      if (at < 0) return `drawn as “${drawn}”`
      if (expect.minor >= 0) return null
      const [before, after] = [drawn.slice(0, at), drawn.slice(at + token.length)]
      return /[-\u2212()]\s?$/.test(before) || /^\s?[-\u2212()]/.test(after) ? null : `the minus is drawn away from the number: “${drawn}”`
    }
    case 'label':
    case 'label-ending': {
      const text = dropMarks(plain(asText(value))).replace(/(\d)[.,\u066c\u060c '](?=\d{3}\b)/g, '$1')
      const words = expect.kind === 'label' ? expect.wordings : expect.endings
      const accepted = words.flatMap((w) => {
        const bare = dropMarks(w)
        return expect.kind === 'label' && expect.number === 'optional' ? [bare, `${expect.count} ${bare}`] : [`${expect.count} ${bare}`]
      })
      return accepted.includes(text) ? null : `reads “${text}”`
    }
    case 'date': {
      const text = dropMarks(plain(asText((value as Record<string, unknown>)[expect.field])))
      const numbers = (text.match(/\d+/g) ?? []).map(Number)
      const right = numbers.length === 2 && numbers.includes(expect.day) && numbers.includes(expect.year)
      if (!right) return `numbers ${show(numbers)} instead of ${expect.day} and ${expect.year}`
      return expect.months.some((m) => foldName(text).includes(foldName(m))) ? null : 'another month, or no month name'
    }
    case 'cut': {
      const text = dropEdgeControls(asText(value))
      if (clusters(text).length > expect.max) return `${clusters(text).length} characters`
      if (!text.endsWith('…')) return 'does not end with “…”'
      const kept = text.slice(0, -1).trimEnd()
      const parts = clusters(expect.text)
      let start = ''
      let count = 0
      for (const part of parts) {
        if (start.length >= kept.length) break
        start += part
        count++
      }
      if (!expect.text.startsWith(kept)) return 'the kept part is not the start of the title'
      if (start !== kept) return 'cut inside a character'
      return count >= expect.minKeep ? null : `only ${count} characters kept`
    }
    case 'facts': {
      const facts = value as Record<string, unknown>
      const wrong = Object.entries(expect.facts).filter(([key, accepted]) => !accepted.some((a) => isDeepStrictEqual(a, facts[key])))
      return wrong.length === 0 ? null : wrong.map(([key]) => `${key} is ${show(facts[key])}`).join('; ')
    }
    case 'markup-text': {
      const text = plain(paragraphs(asText(value)).map((p) => p.text).join(' '))
      return text === plain(expect.text) ? null : `reads “${text}”`
    }
    case 'markup-drawn': {
      const drawn = paragraphs(asText(value)).map((p) => plain(tools.draw(p.text, p.base)))
      const broken = expect.ltr.filter((t) => !drawn.some((d) => d.includes(plain(t))))
      return broken.length === 0 ? null : `drawn as “${drawn.join(' / ')}”`
    }
  }
}

/** Month names with and without hamza or final dots are the same name. */
function foldName(text: string): string {
  return dropMarks(text).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
}

function dropEdgeControls(text: string): string {
  return text.replace(/^[\u061c\u200e\u200f\u2066-\u2069]+|[\u061c\u200e\u200f\u2066-\u2069]+$/g, '')
}
