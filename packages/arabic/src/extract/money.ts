/** Amounts: a quantity whose unit is a currency, or a bare number after a word such as «الإجمالي». */
import { getCurrency } from '../money/currency'
import type { PhoneRegion } from '../generated/phone-plans'
import type { UnitDefinition } from '../quantity/units'
import { NUMBER_WORDS } from '../quantity/lexicon'
import { Scanner, type Amount, type Phrase } from '../quantity/scan'
import { ratio, mulRatio, type Ratio } from '../quantity/rational'
import { clauseBefore, endsAsQuestion, isStop, withoutAnd, type Context, type Hit, weaker } from './context'
import { AMOUNT_LABEL, ASKED, CORRECTION, DEPOSIT, EARLIER, IF, MOVED, NEGATION, NOT_AN_AMOUNT_DUE, NOT_ROLE, NOT_THIS_ORDER, OWED, OWED_FILLER, PER_ONE, ROLE_WORDS, SIZE_WORDS, TOTAL } from './lexicon'
import type { MoneyRole, MoneyValue } from './types'

type Family = 'pound' | 'riyal' | 'dollar' | 'dirham' | 'dinar' | 'euro'
const FAMILY = 'currency:'

const family = (name: Family | string, factor: number, forms: string[], dual: string[] = [], short: string[] = []): UnitDefinition => ({ id: `${FAMILY}${name}`, dimension: `${FAMILY}${name.split('/')[0]}`, factor, forms, dual, short })

/** Currency names behave like units: «خمسة جنيه ونص», «جنيهين», «عشرة جنيه و٥٠ قرش». Factor: hundredths. */
export const CURRENCY_UNITS: readonly UnitDefinition[] = [
  family('pound', 100, ['جنيه', 'جنيهات', 'جنيها', 'pounds'], ['جنيهين', 'جنيهان'], ['ج', 'ج.م', 'l.e', 'le', 'egp']),
  family('pound/100', 1, ['قرش', 'قروش', 'قرشا'], ['قرشين', 'قرشان']),
  family('riyal', 100, ['ريال', 'ريالات', 'ريالا', 'riyal', 'riyals'], ['ريالين', 'ريالان'], ['ر.س', 'sar', 'sr']),
  family('riyal/100', 1, ['هلله', 'هللات'], ['هللتين']),
  family('dollar', 100, ['دولار', 'دولارات', 'دولارا', 'dollar', 'dollars'], ['دولارين'], ['usd']),
  family('euro', 100, ['يورو', 'euro', 'euros'], [], ['eur']),
  family('dirham', 100, ['درهم', 'دراهم', 'درهما'], ['درهمين'], ['aed', 'mad']),
  family('dinar', 1000, ['دينار', 'دنانير', 'دينارا'], ['دينارين'], ['kwd', 'jod', 'bhd', 'د.ك']),
]

const CODES: Readonly<Record<string, string>> = { egp: 'EGP', le: 'EGP', 'l.e': 'EGP', 'ج.م': 'EGP', sar: 'SAR', sr: 'SAR', 'ر.س': 'SAR', usd: 'USD', eur: 'EUR', aed: 'AED', mad: 'MAD', kwd: 'KWD', 'د.ك': 'KWD', jod: 'JOD', bhd: 'BHD', $: 'USD', '€': 'EUR', '£': 'GBP' }
const QUALIFIERS: Readonly<Record<string, string>> = {
  'pound مصري': 'EGP', 'pound سوداني': 'SDG', 'pound استرليني': 'GBP', 'riyal سعودي': 'SAR', 'riyal قطري': 'QAR', 'riyal عماني': 'OMR', 'riyal يمني': 'YER', 'dollar امريكي': 'USD',
  'dirham اماراتي': 'AED', 'dirham مغربي': 'MAD', 'dinar كويتي': 'KWD', 'dinar اردني': 'JOD', 'dinar بحريني': 'BHD', 'dinar عراقي': 'IQD', 'dinar ليبي': 'LYD', 'dinar تونسي': 'TND', 'dinar جزائري': 'DZD', 'dinar جزايري': 'DZD',
}
const HOME: Readonly<Record<PhoneRegion, { family: Family; code: string }>> = { EG: { family: 'pound', code: 'EGP' }, SA: { family: 'riyal', code: 'SAR' } }

export const isCurrency = (unit: UnitDefinition | null): boolean => unit !== null && unit.id.startsWith(FAMILY)

/** Phrases of the text that no other reader claimed. */
export function freePhrases(ctx: Context): Phrase[] {
  const open = ctx.tokens.map((t, i) => (ctx.taken[i] ? { ...t, kind: 'punct' as const, text: '\u0000' } : t))
  const scanner = new Scanner(ctx.folded, open, ctx.units)
  const out: Phrase[] = []
  for (let i = 0; i < open.length; ) {
    const p = scanner.phrase(i)
    if (p) out.push(p)
    i = p ? p.end : i + 1
  }
  return out
}

export interface MoneyOptions {
  region: PhoneRegion | undefined
  currency: string | undefined
}

/** Returns the hits and the phrases that are not money. */
export function readMoney(ctx: Context, phrases: readonly Phrase[], options: MoneyOptions, isItem: (i: number) => boolean): { hits: Hit<MoneyValue>[]; rest: Phrase[] } {
  const hits: Hit<MoneyValue>[] = []
  const rest: Phrase[] = []
  const home = options.region === undefined ? null : HOME[options.region]
  const fallback = options.currency ?? home?.code ?? null

  const resolve = (unit: UnitDefinition, last: number): { code: string; certain: boolean; next: number } | null => {
    const name = unit.id.slice(FAMILY.length).split('/')[0] as Family
    const typed = CODES[ctx.tokens[last]?.text ?? '']
    if (typed !== undefined && (typed === 'EGP' || typed === 'SAR' || getCurrency(typed))) return { code: typed, certain: true, next: last + 1 }
    const qualified = QUALIFIERS[`${name} ${ctx.word(last + 1).replace(/^ال/, '').replace(/ي[ها]$/, 'ي')}`]
    if (qualified !== undefined && getCurrency(qualified)) return { code: qualified, certain: true, next: last + 2 }
    if (home?.family === name) return { code: home.code, certain: true, next: last + 1 }
    if (name === 'euro') return { code: 'EUR', certain: true, next: last + 1 }
    if (name === 'pound') return { code: 'EGP', certain: false, next: last + 1 }
    if (name === 'riyal') return { code: 'SAR', certain: false, next: last + 1 }
    if (name === 'dollar') return { code: 'USD', certain: false, next: last + 1 }
    return null
  }

  for (let index = 0; index < phrases.length; index++) {
    const p = phrases[index] as Phrase
    const body = p.body
    const readings = body.kind === 'exact' ? [body.amount] : body.kind === 'ambiguous' ? body.readings.flatMap((r) => (r.kind === 'exact' ? [r.amount] : [])) : body.kind === 'approximate' && body.about?.kind === 'exact' ? [body.about.amount] : []
    const unit = body.kind === 'range' ? body.to.unit : (readings[0]?.unit ?? (body.kind === 'approximate' ? body.unit : null))
    let start = p.start
    let end = p.end
    let currency: { code: string; certain: boolean } | null = null
    let assumed = false

    const prefix = CODES[ctx.free(start - 1)?.text ?? '']
    if (isCurrency(unit)) {
      const last = lastCurrencyToken(ctx, p)
      const found = resolve(unit as UnitDefinition, last)
      if (!found) {
        ctx.reject('money', 'currency-ambiguous', at(ctx, start).a, at(ctx, end - 1).b)
        claim(ctx, start, end)
        continue
      }
      currency = found
      end = Math.max(end, found.next)
    } else if (unit === null && prefix !== undefined && getCurrency(prefix)) {
      currency = { code: prefix, certain: true }
      start--
    } else if (unit === null && ['$', '€', '£'].includes(ctx.free(end)?.text ?? '')) {
      currency = { code: CODES[ctx.free(end)?.text ?? ''] as string, certain: true }
      end++
    }

    const before = ctx.before(start, 5)
    const beforeFree = nearLabels(ctx, start)
    const first = readings[0]
    if (!currency) {
      // «الإجمالي ٤٥٠», «ب٢٠٠»: a number that a price word points at.
      const gram = unit?.id === 'g' && ctx.tokens[p.end - 1]?.text === 'جم'
      const label = beforeFree.find((w) => TOTAL.has(w) || AMOUNT_LABEL.has(w) || ROLE_WORDS.some(([, words]) => words.has(w)))
      const glued = ctx.word(start - 1) === 'ب'
      const named = isItem(end) || (ctx.word(end) !== '' && !AMOUNT_LABEL.has(ctx.word(end)) && !TOTAL.has(ctx.word(end)) && !isStop(ctx.word(end)) && !['فقط', 'شامل', 'كاش', 'صح'].includes(withoutAnd(ctx.word(end))) && !glued)
      const wanted = (label !== undefined && (unit === null || gram) && !(named && !gram)) || (glued && unit === null && !isItem(end))
      const digitsOnly = ctx.tokens[p.start]?.text ?? ''
      if (!wanted || !first || first.implied || /^ل?كل$/.test(before[0] ?? '') || SIZE_WORDS.has(before[0] ?? '') || (p.digits && /^\d{7,}$/.test(digitsOnly)) || digitsOnly === 'ميه') {
        rest.push(p)
        continue
      }
      if (fallback === null || !getCurrency(fallback)) {
        ctx.reject('money', 'currency-ambiguous', at(ctx, start).a, at(ctx, end - 1).b)
        rest.push(p)
        continue
      }
      currency = { code: fallback, certain: false }
      assumed = true
    }
    const a = at(ctx, start).a
    const b = at(ctx, end - 1).b
    if (body.kind === 'range') {
      ctx.reject('money', 'amount-range', a, b)
      claim(ctx, start, end)
      continue
    }
    if (!first || first.implied) {
      if (body.kind !== 'approximate') claim(ctx, start, end)
      continue
    }
    const digits = getCurrency(currency.code)?.minorDigits ?? 2
    const minors = readings.flatMap((r) => toMinor(r, digits))
    // «1.250 جنيه»: three digits after the point are not piastres; many write thousands this way.
    const thousands = digits < 3 && body.kind === 'exact' && /^\d{1,3}\.\d{3}$/.test(ctx.tokens[p.start]?.text ?? '')
    if (thousands) minors.unshift(...readings.flatMap((r) => toMinor({ ...r, v: mulRatio(r.v, ratio(1000n)) }, digits)))
    if (minors.length === 0) {
      ctx.reject('money', 'amount-invalid', a, b)
      claim(ctx, start, end)
      continue
    }
    if (NEGATION.has(before[0] ?? '') && before[0] !== 'غير') {
      ctx.reject('money', 'negated', a, b)
      claim(ctx, start, end)
      continue
    }

    // «المجموع ٣٠٠ … بعد الشحن ٣٣٠», «يبقى الكل ٣٣٠», «شامل التوصيل»: the figure to pay is the one with everything in it.
    const added = beforeFree.findIndex((w) => /^(?:ال)?(?:توصيل|شحن|خصم|ضريبه)$/.test(w))
    const linked = added >= 0 ? (beforeFree[added + 1] ?? '') : ''
    const read = roleOf(ctx, start, end, beforeFree)
    const role: MoneyRole = linked === 'بعد' && hits.some((h) => h.value.role === 'total') ? 'total' : read
    const final = role === 'total' && (linked === 'بعد' || linked === 'شامل' || linked === 'مع' || beforeFree.some((w) => /^(?:الكل|النهائي|النهايي|الصافي|يبقي|بقي|بالتوصيل|بالشحن)$/.test(w)))
    const partial = role === 'total' && linked === 'قبل'
    const minor = minors[0] as number
    let conf: Hit<MoneyValue>['conf'] = 'certain'
    let reason: Hit<MoneyValue>['reason'] = 'labelled'
    const limit = (to: 'likely' | 'unsure', why: Hit<MoneyValue>['reason']): void => {
      if (conf === 'certain' || (conf === 'likely' && to === 'unsure')) {
        conf = to
        reason = why
      }
    }
    // Refunds, balances, coupons and limits are about other money.
    const behind = ctx.closeAfter(end, 3)
    const foreign = beforeFree.some(givenBack) || (role !== 'total' && behind.some(givenBack))
    if (foreign) limit('unsure', 'not-the-total')
    // «الواحدة ب ٨٠ جنيه»: the price of one is no answer to what the order costs.
    if (role === 'price' && [...beforeFree, ctx.word(end)].some((w) => PER_ONE.has(w))) limit('unsure', 'not-the-total')
    if (role !== 'total' && role !== 'unspecified') limit('likely', 'not-the-total')
    if (role !== 'total' && [...beforeFree, ...behind].some(moved)) limit('likely', 'not-the-total')
    // An amount is the total only when the message says so.
    const clause = clauseBefore(ctx, start)
    if (!saidToBeOwed(ctx, end, beforeFree)) limit('likely', 'amount-unlabelled')
    if (clause.some((w) => EARLIER.has(w)) || behind.some((w) => EARLIER.has(w))) limit('likely', 'reported')
    if (clause.some((w) => IF.has(w))) limit('likely', 'hedged')
    if (clause.slice(0, 4).some((w) => NEGATION.has(w))) limit('likely', 'not-the-total')
    if (endsAsQuestion(ctx, end)) limit('likely', 'asked')
    if (before.slice(0, 3).some((w) => NOT_AN_AMOUNT_DUE.has(w))) limit('likely', 'not-the-total')
    if (before.slice(0, 3).some((w) => CORRECTION.has(w)) && !before.slice(0, 1).some((w) => TOTAL.has(w))) limit('likely', 'corrected')
    // «عندكم عرض ٢ بيتزا ب١٥٠ جنيه؟» asks about a price.
    if (/^[^\S\n]*[؟?]/.test(ctx.text.slice(b, b + 4)) || [...beforeFree, ...ctx.closeAfter(end, 2)].some((w) => ASKED.has(w))) limit('likely', 'asked')
    // «كان ٥٠٠ جنيه بقى ٤٥٠ جنيه»
    const past = before.slice(0, 2).some((w) => w === 'كان' || w === 'كانت')
    if (past || ['بقي', 'بقت', 'وبقي', 'صار'].includes(ctx.word(end))) limit('likely', 'corrected')
    if (assumed) limit('likely', 'currency-assumed')
    else if (!currency.certain) limit('likely', 'currency-of-region')
    if (body.kind === 'approximate') limit('unsure', 'estimate')
    if (role === 'paid' && [...beforeFree, ctx.word(end)].some((w) => DEPOSIT.has(w))) limit('likely', 'not-the-total')
    if (moreFollows(ctx, end, phrases[index + 1], isItem)) limit('unsure', 'ambiguous-number')
    // «٢٥٠ج جبنة»: that «ج» is as likely grams.
    if (ctx.word(end - 1) === 'ج' && isItem(end)) limit('unsure', 'ambiguous-number')
    if (thousands) limit('unsure', 'ambiguous-number')
    if (body.kind === 'ambiguous') limit(minors.length > 1 ? 'unsure' : 'likely', minors.length > 1 ? 'ambiguous-number' : 'separator-read')
    const code = currency.code
    const value = (m: number): MoneyValue => ({ minor: m, currency: code, role })
    const key = (m: number): string => `${code} ${m}`
    hits.push({
      value: value(minor), key: key(minor), a, b, conf, reason, rank: past || foreign ? 0 : role === 'total' ? (final ? 4 : partial ? 2 : 3) : 1, label: null,
      alts: minors.slice(1).map((m) => ({ value: value(m), key: key(m), a, b, reason: 'ambiguous-number' as const })),
    })
    claim(ctx, start, end)
  }
  finalOf(ctx, hits)
  return { hits, rest }
}

/** «المجموع ٥٠٠ والشحن ٥٠ = ٥٥٠», «المجموع ٥٠٠، بالشحن ٥٥٠»: a later figure that holds the goods and the delivery is the one to pay. */
function finalOf(ctx: Context, hits: Hit<MoneyValue>[]): void {
  const open = hits.filter((h) => h.rank > 0 && (h.value.role === 'total' || h.value.role === 'unspecified' || h.value.role === 'shipping')).slice(0, 12)
  for (const s of [...open].reverse()) {
    if (s.value.role === 'total' && s.rank > 3) return
    const before = open.filter((h) => h.b <= s.a && h.value.currency === s.value.currency)
    const goods = before.filter((h) => h.value.role !== 'shipping' && h.value.minor < s.value.minor)
    const withDelivery = /(?:(?:بال|شامل |شامله |مع )(?:ال)?(?:شحن|توصيل)[^\n\d]{0,8}|=[^\n\d]{0,3})$/.test(ctx.text.slice(Math.max(0, s.a - 24), s.a))
    const from = goods.find((t) => (withDelivery && t.value.role === 'total') || before.some((f) => f.value.role === 'shipping' && t.value.minor + f.value.minor === s.value.minor))
    if (!from) continue
    s.value = { ...s.value, role: 'total' }
    s.rank = 4
    s.conf = weaker(s.conf, 'likely')
    s.reason = 'with-delivery'
    from.conf = weaker(from.conf, 'likely')
    from.reason = 'with-delivery'
    return
  }
}

// The verbs in any person or tense: «رجعوه», «هترجعولي», «اتحول», «هدفع».
const givenBack = (w: string): boolean => NOT_THIS_ORDER.has(w) || /^[هحبيتنا]{0,3}(?:رجع|سترد|سترجع)/.test(w)
const moved = (w: string): boolean => MOVED.has(w) || /^[هحبيتنا]{0,3}(?:حول|دفع|سدد)/.test(w)

/** «الإجمالي ٤٥٠ جنيه», «المبلغ المطلوب للأوردر ٤٥٠»: a label for what is owed, with nothing between that changes it. */
function saidToBeOwed(ctx: Context, end: number, before: readonly string[]): boolean {
  // «الإجمالي شامل التوصيل ٦٠» is the total; «إجمالي التوصيل ٦٠» is not.
  const label = before.findIndex((w, k) => !OWED_FILLER.has(w) || (/^(?:التوصيل|الشحن)$/.test(w) && !NOT_ROLE.has(before[k + 1] ?? '')))
  const near = label < 0 ? before : before.slice(0, label + 1)
  if (near.some((w) => TOTAL.has(w) || OWED.has(w))) return true
  return TOTAL.has(ctx.word(end)) && ctx.free(end + 1)?.kind !== 'num' && !NUMBER_WORDS.has(ctx.word(end + 1))
}

/** «مية جنيه وخمسة», «ألف جنيه إلا عشرة»: the sum goes on after the currency. */
function moreFollows(ctx: Context, end: number, next: Phrase | undefined, isItem: (i: number) => boolean): boolean {
  const link = ctx.word(end)
  if (!next || next.start !== end + 1 || next.body.kind !== 'exact') return false
  if (link === 'الا' || link === 'ناقص') return true
  return link === 'و' && next.body.amount.unit === null && (ctx.free(next.end)?.kind !== 'word' || isStop(ctx.word(next.end))) && !isItem(next.end)
}

const at = (ctx: Context, i: number): { a: number; b: number } => ctx.tokens[i] as { a: number; b: number }
function claim(ctx: Context, start: number, end: number): void {
  for (let i = start; i < end; i++) ctx.taken[i] = 1
}

function lastCurrencyToken(ctx: Context, p: Phrase): number {
  for (let i = p.end - 1; i >= p.start; i--) if (isCurrency(ctx.units.get(ctx.tokens[i]?.text ?? '')?.unit ?? null)) return i
  return p.end - 1
}

function toMinor(amount: Amount, digits: number): number[] {
  const unit = amount.unit
  // «٥٠ قرش» alone is counted in piastres.
  const small: Ratio = unit !== null && unit.id.includes('/') ? ratio(1n, 100n) : ratio(1n)
  const r = mulRatio(mulRatio(amount.v, small), ratio(10n ** BigInt(digits)))
  return r.d === 1n && r.n >= 0n && r.n <= BigInt(Number.MAX_SAFE_INTEGER) ? [Number(r.n)] : []
}

/** Up to five words before the amount, not crossing a line, a comma or another amount. */
function nearLabels(ctx: Context, start: number): string[] {
  const out: string[] = []
  for (let k = start - 1; k >= 0 && out.length < 5; k--) {
    const t = ctx.tokens[k] as { kind: string; text: string }
    if (t.kind === 'nl' || t.kind === 'num' || /^[,.;?!]$/.test(t.text) || (ctx.taken[k] && t.kind === 'word')) break
    if (t.kind === 'word') out.push(withoutAnd(t.text))
  }
  return out
}

function roleOf(ctx: Context, start: number, end: number, before: readonly string[]): MoneyRole {
  if (before.some((w) => TOTAL.has(w))) return 'total'
  for (let i = 0; i < before.length; i++) {
    if (NOT_ROLE.has(before[i + 1] ?? '')) continue
    for (const [role, words] of ROLE_WORDS) if (words.has(before[i] as string)) return role
  }
  const next = ctx.word(end)
  // «ب٨٠ جنيه الإجمالي ٢٠٠»: that word names the amount after it.
  if (ctx.free(end + 1)?.kind === 'num' || NUMBER_WORDS.has(ctx.word(end + 1))) return 'unspecified'
  if (TOTAL.has(next)) return 'total'
  if (PER_ONE.has(next)) return 'price'
  if (!NOT_ROLE.has(next)) for (const [role, words] of ROLE_WORDS) if (role !== 'price' && words.has(next)) return role
  return 'unspecified'
}
