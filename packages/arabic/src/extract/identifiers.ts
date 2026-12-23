/** Message metadata, links, IBANs, phone numbers and order codes: things with a shape of their own. Read first. */
import { normalizeDigits, stripBidiControls } from '../digits'
import { parseDateText } from '../date/parse'
import type { IsoDate } from '../date/iso'
import { validateIban, IBAN_COUNTRIES } from '../iban/index'
import { parsePhone, PHONE_REGIONS, type ParsedPhone, type PhoneRegion } from '../phone/index'
import { clauseBefore, lineStart, weaker, withoutAnd, type Context, type Hit } from './context'
import { BUSINESS, CALL, COUNTED, NEGATION, OWN_PHONE, PHONE_FILLER, PHONE_LABEL, REACH_ME, REACHED, SEEN_IN, SOMEONE_ELSE, THEIRS, WALLET } from './lexicon'
import type { CodeValue, MessageHeader, PhoneValue } from './types'

const HEADER = /^[^\S\n]*\[?(\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}),?[^\S\n]+(\d{1,2}:\d{2}(?::\d{2})?)[^\S\n]*(?:am|pm|ص|م)?\]?[^\S\n]*(?:-[^\S\n]*)?([^:\n]{1,60}):/gmu
const CLOCK_ = String.raw`\d{1,2}:\d{2}(?::\d{2})?[^\S\n]*(?:am|pm|ص|م)?`
const DAY_ = String.raw`\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{1,4})?`
/** The other shapes a copied chat puts its time in: time first, a day without a year, the sender first, a line of its own. */
const STAMPS = [
  new RegExp(String.raw`(?<=^|\n)[^\S\n]*\[?${CLOCK_}[,\s]?[^\S\n]*(${DAY_})\]?[^\S\n]*(?:-[^\S\n]*)?([^:\n]{1,60}):`, 'gu'),
  new RegExp(String.raw`(?<=^|\n)[^\S\n]*\[(${DAY_}),?[^\S\n]*${CLOCK_}\][^\S\n]*([^:\n]{1,60}):`, 'gu'),
  new RegExp(String.raw`(?<=^|\n)([^:\n\[]{1,60}?),?[^\S\n]*\[(${DAY_}),?[^\S\n]*${CLOCK_}\][^\S\n]*(?=\n|$)`, 'gu'),
]
/** A time, or a day and a time, alone on a line above the text it belongs to. */
const BARE_STAMP = new RegExp(String.raw`(?<=^|\n)[^\S\n]*\[?(?:${DAY_}[,\s]{1,3})?${CLOCK_}(?:[,\s]{1,2}${DAY_})?\]?[^\S\n]*(?=\n[^\S\n]*[^\s])`, 'gu')
const FORWARDED = /^[^\S\n]*(?:forwarded(?: message)?|تمت اعاده التوجيه|معاد توجيهها|تم توجيهها)[^\S\n]*$/gmu
const MEDIA = /<media omitted>|<تم استبعاد الوساي?ط>|(?:image|audio|video|sticker) omitted/gu

/** Export headers «[23/12/2026, 10:15:32] سارة:». Claimed as metadata (2), so that a line start is still a line start. */
export function readHeaders(ctx: Context, today: string | null): Array<MessageHeader & { a: number; b: number }> {
  const out: Array<MessageHeader & { a: number; b: number }> = []
  const claim = (a: number, b: number): void => {
    for (let i = ctx.tokenAt(a); i < ctx.tokens.length && (ctx.tokens[i] as { a: number }).a < b; i++) ctx.taken[i] = 2
  }
  for (const m of ctx.text.matchAll(HEADER)) {
    const a = m.index
    const b = a + m[0].length
    const senderAt = a + m[0].length - 1 - (m[3] as string).length
    const readings = new Set<IsoDate>()
    for (const order of ['dmy', 'mdy'] as const) {
      const r = parseDateText(m[1] as string, { order, pivotYear: 2079 })
      if (r.ok && r.value) readings.add(r.value.iso)
    }
    const only = readings.size === 1 ? ([...readings][0] as IsoDate) : today !== null && readings.has(today as IsoDate) ? (today as IsoDate) : null
    out.push({ ...ctx.span(a, b), sender: ctx.span(senderAt, b - 1).text.trim(), date: only, a, b })
    claim(a, b)
  }
  const taken = (a: number, b: number): boolean => out.some((h) => a < h.b && b > h.a)
  for (const [n, pattern] of STAMPS.entries()) {
    for (const m of ctx.text.matchAll(pattern)) {
      const [a, b] = [m.index, m.index + m[0].length]
      if (taken(a, b)) continue
      const [day, sender] = (n === 2 ? [m[2], m[1]] : [m[1], m[2]]) as [string, string]
      const senderAt = a + m[0].indexOf(sender, n === 2 ? 0 : m[0].indexOf(day) + day.length)
      const readings = (['dmy', 'mdy'] as const).flatMap((order) => {
        const r = /[/.-].*[/.-]/.test(day) ? parseDateText(day, { order, pivotYear: 2079 }) : null
        return r?.ok && r.value ? [r.value.iso] : []
      })
      out.push({ ...ctx.span(a, b), sender: ctx.span(senderAt, senderAt + sender.length).text.trim(), date: new Set(readings).size === 1 ? (readings[0] as IsoDate) : null, a, b })
      claim(a, b)
    }
  }
  out.sort((x, y) => x.a - y.a)
  for (const m of ctx.text.matchAll(BARE_STAMP)) if (!taken(m.index, m.index + m[0].length)) claim(m.index, m.index + m[0].length)
  for (const pattern of [FORWARDED, MEDIA]) for (const m of ctx.text.matchAll(pattern)) claim(m.index, m.index + m[0].length)
  return out
}

/** Links and e-mail addresses hold digits that are not anybody's phone or quantity. */
export function blockLinks(ctx: Context): void {
  for (const m of ctx.text.matchAll(/(?:https?:\/\/|www\.)[^\s\u00a0]+|(?<![a-z0-9._%+-])[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}\.[a-z.]{2,}/gu)) ctx.take(m.index, m.index + m[0].length)
}

/** «السلام عليكم»: not the district of that name. */
export function blockGreetings(ctx: Context): void {
  for (const m of ctx.text.matchAll(/(?<!\p{L})(?:ال)?سلام[^\S\n]+عليكم(?:[^\S\n]+و?رحمه[^\S\n]+الله(?:[^\S\n]+(?:تعالي[^\S\n]+)?و?بركاته)?)?(?!\p{L})|(?<=^\s*)(?:ال)?سلام(?=[^\S\n]*[,.!\n]|[^\S\n]+و?رحمه|[^\S\n]+(?:انا|عايز|عاوز|ابي|ابغي|لو|ممكن))/gu)) ctx.take(m.index, m.index + m[0].length)
}

/** «1- برجر», «2) بيتزا»: the number of a line in a list counts nothing. */
export function blockListNumbers(ctx: Context): void {
  for (const m of ctx.text.matchAll(/(?<=^|\n)[^\S\n]*(\d{1,2})(?:[.)\-:/])(?!\d)/gu)) ctx.take(m.index, m.index + m[0].length)
}

export function readIbans(ctx: Context): Hit<string>[] {
  const out: Hit<string>[] = []
  const text = ctx.text
  const start = /(?<![a-z0-9])([a-z]{2})[ \u00a0]?\d{2}(?=[ \u00a0-]?[a-z0-9])/gu
  for (const m of text.matchAll(start)) {
    const a = m.index
    if (ctx.isTaken(a, a + 1)) continue
    const wanted = IBAN_COUNTRIES[(m[1] as string).toUpperCase()]?.length ?? null
    let compact = ''
    let b = a
    let k = a
    while (k < text.length && compact.length < (wanted ?? 34)) {
      const ch = text.charAt(k)
      if (/[a-z0-9]/.test(ch)) {
        compact += ch
        b = k + 1
      } else if (!/[ \u00a0-]/.test(ch) || /[^a-z0-9]/.test(text.charAt(k + 1) || ' ')) break
      k++
    }
    const labelled = ctx.before(ctx.tokenAt(a), 3).some((w) => /iban|يبان/.test(w))
    if (compact.length < 15 && !(labelled && compact.length > 6)) continue
    const glued = /[a-z0-9]/.test(text.charAt(b))
    const checked = validateIban(compact)
    if (checked.status === 'valid' && checked.iban && !glued) {
      out.push({ value: checked.iban, key: checked.iban, a, b, conf: 'certain', reason: 'checksum-passed', rank: 1, label: null, alts: [] })
      ctx.take(a, b)
    } else if (labelled || (checked.country !== null && wanted !== null)) {
      while (/[a-z0-9]/.test(text.charAt(b))) b++
      ctx.reject('iban', 'invalid-iban', a, b)
      ctx.take(a, b)
    }
  }
  return out
}

interface PhoneReading {
  value: PhoneValue
  conf: Hit<PhoneValue>['conf']
  reason: Hit<PhoneValue>['reason']
}

const DATE_SHAPE = /^(?:\d{1,2}[-.]\d{1,2}[-.]\d{2,4}|\d{4}[-.]\d{1,2}[-.]\d{1,2})$/

function phoneValue(p: ParsedPhone): PhoneValue | null {
  return p.status === 'valid' && p.e164 && p.region && p.type ? { e164: p.e164, region: p.region, type: p.type } : null
}

function readPhone(text: string, region: PhoneRegion | undefined, labelled: boolean): PhoneReading | null {
  const international = /^(?:\+|00)/.test(text)
  const digits = text.replace(/\D/g, '')
  const zero = digits.startsWith('0')
  const accept = (value: PhoneValue, conf: PhoneReading['conf'], reason: PhoneReading['reason']): PhoneReading | null => {
    if (international) return { value, conf: 'certain', reason: 'valid-format' }
    // Without the zero, or without a label, a landline is any run of eight digits.
    if (!zero && !digits.startsWith(value.region === 'EG' ? '20' : '966')) return value.type === 'mobile' || labelled ? { value, conf: 'likely', reason: 'missing-trunk-zero' } : null
    if (value.type !== 'mobile' && !labelled) return { value, conf: 'likely', reason: 'unlabelled-landline' }
    return { value, conf, reason }
  }
  if (region !== undefined || international) {
    const own = phoneValue(parsePhone(text, region === undefined ? { region: 'EG' } : { region }))
    if (own) {
      const other = PHONE_REGIONS.filter((r) => r !== region).some((r) => phoneValue(parsePhone(text, { region: r }))?.type === 'mobile')
      // 050 1234567 is a landline in Egypt and a mobile in Saudi Arabia.
      return own.type !== 'mobile' && other && !international ? accept(own, 'likely', 'other-region') : accept(own, 'certain', 'valid-format')
    }
  }
  const found = PHONE_REGIONS.filter((r) => r !== region).flatMap((r) => phoneValue(parsePhone(text, { region: r })) ?? [])
  const mobiles = found.filter((v) => v.type === 'mobile')
  const only = mobiles.length === 1 && (zero || digits.startsWith('20') || digits.startsWith('966')) ? mobiles[0] : undefined
  return only ? accept(only, 'likely', region === undefined ? 'no-region' : 'other-region') : null
}

export function readPhones(ctx: Context, region: PhoneRegion | undefined): Hit<PhoneValue>[] {
  const out: Hit<PhoneValue>[] = []
  for (const run of ctx.text.matchAll(/(?<![a-z0-9]|\d[.,/])\+?\(?\d(?:[ \u00a0().-]{0,3}\d){6,}(?![a-z]|[.,/]\d)/gu)) {
    if (ctx.isTaken(run.index, run.index + run[0].length)) continue
    const groups = [...run[0].matchAll(/\+?\(?\d+/g)].map((g) => ({ a: run.index + g.index, b: run.index + g.index + g[0].length }))
    let used = false
    for (let i = 0; i < groups.length; ) {
      const a = (groups[i] as { a: number }).a
      const token = ctx.tokenAt(a)
      const near = ctx.closeBefore(token, 4)
      // An identity, account or postal number can have the length of a phone.
      if (near.slice(0, 2).some((w) => /^(?:ال)?(?:هويه|قومي|اقامه|بطاقه|حساب|سجل|ضريبي)$/.test(w))) break
      const labelled = near.some((w) => PHONE_LABEL.has(w) || PHONE_LABEL.has(w.replace(/^و/, '')))
      let best: { reading: PhoneReading; b: number; j: number } | null = null
      for (let j = i; j < groups.length && j < i + 7; j++) {
        const b = (groups[j] as { b: number }).b
        const slice = ctx.text.slice(a, b)
        const count = slice.replace(/\D/g, '').length
        if (count > 15) break
        if (count < 8 || DATE_SHAPE.test(slice)) continue
        const reading = readPhone(slice, region, labelled)
        if (reading) best = { reading, b, j }
      }
      if (!best) {
        i++
        continue
      }
      used = true
      const next = ctx.after(ctx.tokenAt(best.b), 2)
      const { value, conf, reason } = best.reading
      const old = [near[0], next[0]].some((w) => w === 'القديم' || w === 'قديم' || w === 'مقفول') || near.some((w) => /^و?مت?\p{L}{3,}ش$/u.test(w))
      if (NEGATION.has(near[0] ?? '') || next[0] === 'غلط') ctx.reject('phone', 'negated', a, best.b)
      else {
        const later = ctx.closeAfter(ctx.tokenAt(best.b), 4)
        const other = near.slice(0, 3).some((w) => SOMEONE_ELSE.has(w)) || later.some((w) => SOMEONE_ELSE.has(w) || w === 'مقفول' || w === 'غلط')
        const own = near.slice(0, 2).some((w) => OWN_PHONE.has(w.replace(/^و/, ''))) || (next[0] !== undefined && OWN_PHONE.has(next[0]) && near.length === 0)
        const weak = (other || old) && conf === 'certain'
        out.push({ value, key: value.e164, a, b: best.b, conf: weak ? 'likely' : conf, reason: weak ? 'someone-else' : reason, rank: other || old ? 0 : own ? 2 : 1, label: null, alts: [] })
      }
      ctx.take(a, best.b)
      i = best.j + 1
    }
    if (!used && !DATE_SHAPE.test(run[0])) {
      const digits = run[0].replace(/\D/g, '')
      const near = ctx.before(ctx.tokenAt(run.index), 3)
      const labelled = near.some((w) => PHONE_LABEL.has(w.replace(/^و/, '')) && !['رقم', 'الرقم'].includes(w))
      const foreign = /^\+/.test(run[0])
      if (foreign || ((labelled || /^0[15]/.test(digits)) && digits.length >= 7 && digits.length <= 14)) {
        const b = run.index + run[0].length
        ctx.reject('phone', foreign && parsePhone(run[0]).status === 'unsupported' ? 'unsupported-phone' : 'invalid-phone', run.index, b)
        ctx.take(run.index, b)
      }
    }
  }
  return out
}

/** «واتساب» is one word; «ورقمي» is «و» + «رقمي». */
const bare = (w: string): string => (w.startsWith('وات') ? w : withoutAnd(w))
const notTheirs = (w: string): boolean => SOMEONE_ELSE.has(w) || THEIRS.test(w) || SEEN_IN.has(w) || WALLET.has(w) || BUSINESS.has(w)

/**
 * Whose number is it? A valid number proves that it is a phone, not that it belongs to the person ordering: the
 * message may hold the shop's, the ad's, or the wallet a transfer went to. `certain` stays only where the message says
 * so (its own label, a form label, a name or an address right before it) or where the number stands alone.
 * `beside`: folded spans of the sender's own name and address. Runs after they are read.
 */
export function settlePhones(ctx: Context, hits: Hit<PhoneValue>[], beside: ReadonlyArray<readonly [number, number]>): void {
  const { tokens } = ctx
  const spoken = (from: number, to: number): string[] => tokens.slice(Math.max(0, from), to).flatMap((t) => (t.kind === 'word' ? [bare(t.text)] : []))
  const wallet = spoken(0, tokens.length).some((w) => WALLET.has(w))
  const isLabel = (k: number): boolean => PHONE_LABEL.has(bare(tokens[k]?.text ?? '')) && !CALL.has(bare(tokens[k]?.text ?? ''))
  const failed = ctx.rejected.some((r) => r.kind === 'phone')
  const verdicts = hits.map((h): 'own' | 'stated' | 'open' | 'other' | 'wallet' => {
    const first = ctx.tokenAt(h.a)
    const end = ctx.tokenAt(h.b)
    // «جنب المحل، موبايل 010…»: the clause of the number speaks first; «ده رقم المندوب، 010…» has only the one before.
    let near: string[] = []
    let c = first - 1
    for (; c >= 0 && !(tokens[c]?.kind === 'nl' || tokens[c]?.kind === 'num' || /^[,.;?!]$/.test(tokens[c]?.text ?? '')); c--) if (tokens[c]?.kind === 'word') near.push(bare(tokens[c]?.text ?? ''))
    if (near.length === 0) near = ctx.closeBefore(first, 6).map(bare)
    const behind: string[] = []
    for (let n = end; n < tokens.length && behind.length < 4; n++) {
      const t = tokens[n]
      if (t?.kind === 'nl' || t?.kind === 'num' || /^[,.;?!]$/.test(t?.text ?? '') || (t?.kind === 'word' && /^و(?!ات)/.test(t.text) && behind.length > 0)) break
      if (t?.kind === 'word') behind.push(bare(t.text))
    }
    const labels = near.findIndex((w) => !PHONE_FILLER.has(w))
    const close = near.slice(0, labels < 0 ? near.length : labels + 1)
    const ownAt = close.findIndex((w) => OWN_PHONE.has(w) || REACH_ME.has(w))
    const invited = ownAt >= 0 && REACH_ME.has(close[ownAt] ?? '')
    const said = ownAt >= 0 && !NEGATION.has(near[ownAt + 1] ?? '') && !(invited && near.some((w) => notTheirs(w)))
    if (behind.slice(0, said ? 2 : 4).some((w) => notTheirs(w) && !WALLET.has(w) && !w.startsWith('عند'))) return 'other'
    if (said || (near.length === 0 && OWN_PHONE.has(behind[0] ?? ''))) return 'own'
    // «فودافون كاش 010…», «حولت من 010…»: where money went, and nobody's phone until they say so.
    if (near.some((w) => WALLET.has(w)) || behind.some((w) => WALLET.has(w))) return 'wallet'
    if (h.rank === 0 || near.some((w) => notTheirs(w) || REACHED.has(w)) || behind.some((w) => WALLET.has(w) || REACHED.has(w))) return 'other'
    if (clauseBefore(ctx, first).some((w) => NEGATION.has(w))) return 'other'

    let from = first
    while (from > 0 && tokens[from - 1]?.kind !== 'nl') from--
    let above = from - 1
    while (above > 0 && tokens[above - 1]?.kind !== 'nl') above--
    const previous = spoken(above, from)
    let k = first - 1
    while (k >= from && tokens[k]?.kind === 'punct') k--
    // «الموبايل: 010…», «ت 010…» at the start of a line or after a mark.
    let label = -1
    while (k >= from && tokens[k]?.kind === 'word' && (isLabel(k) || PHONE_FILLER.has(tokens[k]?.text ?? '')) ) {
      if (isLabel(k)) label = k
      k--
    }
    const openLabel = label >= 0 && (lineStart(ctx, label) || tokens[label - 1]?.kind === 'punct' || tokens[label - 1]?.kind === 'num' || (tokens[label]?.text ?? '').startsWith('و') || beside.some(([, b]) => ctx.tokenAt(b) === label))
    if (openLabel) return previous.some((w) => SEEN_IN.has(w) || THEIRS.test(w)) ? 'open' : 'stated'
    // «حولت ٢٠٠ جنيه من 010…»
    if (wallet) return /^(?:من|علي|الي|ل)$/.test(tokens[first - 1]?.text ?? '') ? 'wallet' : 'open'
    let e = end
    while (tokens[e]?.kind === 'punct') e++
    const below = spoken(e + 1, tokens.findIndex((t, i) => i > e && t.kind === 'nl') < 0 ? tokens.length : tokens.findIndex((t, i) => i > e && t.kind === 'nl'))
    const alone = lineStart(ctx, first) && (e >= tokens.length || tokens[e]?.kind === 'nl')
    if (alone && ![...previous, ...below].some((w) => notTheirs(w) || REACHED.has(w))) return 'stated'
    if (label < 0 && beside.some(([, b]) => k >= 0 && b === tokens[k]?.b)) return 'stated'
    return 'open'
  })
  hits.forEach((h, i) => {
    // The same number twice: «رقمي» once settles it, «رقمكم» once spoils it.
    const all = verdicts.filter((_, n) => hits[n]?.key === h.key)
    const own = all.includes('own')
    const other = all.includes('other')
    const cap = (reason: Hit<PhoneValue>['reason'], to: Hit<PhoneValue>['conf'] = 'likely'): void => {
      if (weaker(h.conf, to) === h.conf) return
      h.conf = to
      h.reason = reason
    }
    if (all.includes('wallet')) cap('wallet-number', 'unsure')
    else if (other) cap('someone-else')
    else if (!own && !all.includes('stated')) cap('owner-unstated')
    if (failed) cap('several-values')
    if (verdicts[i] === 'own') h.rank = Math.max(h.rank, 2)
    else if (verdicts[i] === 'other' || verdicts[i] === 'wallet') h.rank = 0
  })
}

const CODE = String.raw`#?[^\S\n]*([a-z]{0,6}(?:-|\/)?\d[a-z0-9]*(?:[-\/][a-z0-9]+)*)`
const LABELLED_CODE = new RegExp(
  String.raw`(?<![\p{L}\d])[وبل]?(?:(رقم|كود|رقمها|رقمه)[^\S\n]+)?(?:ال|لل)?(?:(طلبيه|طلبي|طلب|اوردري|اوردر|order)|(فاتوره|فواتير|invoice|inv(?=[^\S\n]*(?:no|#)))|(شحنه|بوليصه|تتبع|tracking|awb))((?:[^\S\n]*(?:رقمها|رقمه|رقم|كود|number|no\.?|num|id|#|بتاعي|بتاعتي|حقي|حقتي))*)[^\S\n]*[:=.-]?[^\S\n]*${CODE}(?![\p{L}])`,
  'gu',
)
const BARE_CODE = /(?<![\p{L}\d#])(?:((?:ord|order|so|po)-?\d[\d-]{2,}|#\d{3,})|(inv-?\d[\d-]{2,}))(?![\p{L}\d])/gu

export function readCodes(ctx: Context, countsSomething: (token: number) => boolean): Hit<CodeValue>[] {
  const out: Hit<CodeValue>[] = []
  const add = (type: CodeValue['type'], a: number, b: number, conf: Hit<CodeValue>['conf'], label: [number, number] | null): void => {
    let from = a
    let to = b
    while (ctx.text.charAt(from) === '#') from++
    while (/[-/]/.test(ctx.text.charAt(to - 1))) to--
    if (ctx.isTaken(from, to)) return
    if (label && NEGATION.has(ctx.closeBefore(ctx.tokenAt(label[0]), 1)[0] ?? '')) {
      ctx.reject('code', 'negated', from, to)
      ctx.take(from, to)
      return
    }
    const code = normalizeDigits(stripBidiControls(ctx.span(from, to).text).text).text
    out.push({ value: { type, code }, key: code.toLowerCase(), a: from, b: to, conf: label && conf === 'certain' && code.length < 3 ? 'likely' : conf, reason: label ? (code.length < 3 ? 'short-code' : 'labelled') : 'code-shape', rank: label ? 2 : 1, label, alts: [] })
    ctx.take(from, to)
  }
  for (const m of ctx.text.matchAll(LABELLED_CODE)) {
    const code = m[6] as string
    const b = m.index + m[0].length
    const a = b - code.length
    const said = m[1] !== undefined || /رقم|كود|number|no|num|id|#/.test(m[5] ?? '') || ctx.text.slice(m.index, a).includes('#')
    const digits = code.replace(/\D/g, '').length
    // «طلب ٣ كيلو» is an order of three kilos; «أوردر ١:» is the first of a list.
    if (!said && (/^\d+$/.test(code) ? digits < 4 || countsSomething(ctx.tokenAt(b)) : digits < 3)) continue
    if (/^\s*:/.test(ctx.text.slice(b, b + 2)) && digits < 3) continue
    if (COUNTED.has(ctx.word(ctx.tokenAt(b)))) continue
    if (said && digits < 2 && countsSomething(ctx.tokenAt(b))) continue
    add(m[2] !== undefined ? 'order' : m[3] !== undefined ? 'invoice' : 'shipment', a, b, said ? 'certain' : 'likely', [m.index, a])
  }
  for (const m of ctx.text.matchAll(BARE_CODE)) add(m[2] !== undefined ? 'invoice' : m[1]?.startsWith('#') ? 'unknown' : 'order', m.index, m.index + m[0].length, 'likely', null)
  return out
}
