// Types and pastes into every field the way a person with an Arabic keyboard would.
//
// The method is a comparison, not an opinion: the same value is entered first in Latin digits (the control) and then in
// Arabic digits, or pasted with the invisible marks real text carries. A finding needs the control to work.
import type { Visit } from '../browser.ts'
import { comparable, digitsOf, hasArabicLetters, stripInvisible } from '../arabic.ts'
import { asksForLatin, classifyField, type FieldKind } from '../classify.ts'
import { textIssues } from '../counts.ts'
import type { FieldInfo, FieldState } from '../page/lib.ts'
import type { Recorder } from '../recorder.ts'
import type { Crop, FieldReport, Localized } from '../types.ts'
import { commaAsDecimal, compareValue, errorTextProblem, isRaw, PLANS, type Trial } from '../values.ts'
import { quote, reveal } from '../quote.ts'
import { getRule } from '../rules.ts'
import { probeSearch } from './search.ts'

export interface Outcome {
  /** What the field holds after the last key, and after it is left. */
  typed: string
  left: string
  invalid: boolean
  form: Record<string, string>
  /** Visible text of the page outside the field, normalised for comparison. */
  page: string[]
}

export async function enter(visit: Visit, ref: number, text: string, method: 'type' | 'paste'): Promise<boolean> {
  if (!(await empty(visit, ref))) return false
  if (method === 'paste') await visit.paste(ref, text)
  else await visit.type(text)
  return true
}

/** Selects everything and deletes it; a field that ignores selection gets one Backspace per character. */
export async function empty(visit: Visit, ref: number): Promise<boolean> {
  if (!(await visit.lib('focus', ref))) return false
  await visit.lib('clear', ref)
  await visit.page.keyboard.press('Delete')
  let value = (await visit.lib('state', ref)).value
  if (value) await visit.page.keyboard.press('End')
  for (let i = 0; value && i < 40; i++) {
    await visit.page.keyboard.press('Backspace')
    const next = (await visit.lib('state', ref)).value
    if (next === value) break
    value = next
  }
  return true
}

async function run(visit: Visit, ref: number, text: string, method: 'type' | 'paste'): Promise<Outcome | null> {
  if (!(await enter(visit, ref, text, method))) return null
  await visit.settle(40, 600)
  const typed = (await visit.lib('state', ref)).value
  await visit.lib('blur', ref)
  await visit.settle(80, 1000)
  const state: FieldState = await visit.lib('state', ref)
  const page = (await visit.lib('blocks')).filter((b) => !b.inField).map((b) => comparable(b.text))
  return { typed, left: state.value, invalid: state.invalid, form: state.form, page }
}

async function restore(visit: Visit, f: FieldInfo): Promise<void> {
  if (!(await empty(visit, f.ref))) return
  if (f.value) await visit.cdp.send('Input.insertText', { text: f.value })
  await visit.lib('blur', f.ref)
  await visit.settle(60, 500)
}

/** A line without its numbers. */
const shape = (t: string): string => t.replace(/[\d.,]+|NaN|ليس رقمًا?/gu, '#')
const UNREADABLE = /NaN|ليس رقم|undefined|Infinity|Invalid Date/u
const REFUSAL = /invalid|not valid|valid (?:number|value|amount|phone|date)|must|required|only (?:digits|numbers)|error|wrong|غير (?:صحيح|صالح|مقبول|سليم)|خطأ|خاطئ|يجب|لا بد|أدخل|ادخل|اكتب|مطلوب/iu
/** Lines that change while nobody touches the page. */
async function movingLines(visit: Visit): Promise<Set<string>> {
  const read = async (): Promise<string[]> => (await visit.lib('blocks')).filter((b) => !b.inField).map((b) => comparable(b.text))
  const first = await read()
  await visit.page.waitForTimeout(1100)
  const second = await read()
  return new Set([...onlyIn(first, second), ...onlyIn(second, first)].map(shape))
}
/** Lines that one outcome shows and the other does not. */
const onlyIn = (a: readonly string[], b: readonly string[]): string[] => a.filter((t) => t && !b.includes(t))

export async function probeInputs(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<FieldReport[]> {
  const reports: FieldReport[] = []
  const fields = await visit.lib('fields')
  const moving = fields.length ? await movingLines(visit) : new Set<string>()
  for (const f of fields) {
    const { kind, reasons } = classifyField(f)
    const report: FieldReport = { locator: await visit.lib('locator', f.ref), label: f.label || f.placeholder || f.near, kind, reasons, outcome: 'probed' }
    reports.push(report)
    if (f.disabled || f.readonly) report.outcome = 'skipped: disabled or read-only'
    else if (kind === 'password' || kind === 'card') report.outcome = 'skipped: credentials and cards are never typed'
    else if (kind === 'email' || kind === 'url') report.outcome = 'skipped: Latin by nature'
    else if (/^(date|datetime-local|month|week|time)$/.test(f.type)) report.outcome = "skipped: the browser's own date control"
    else if (visit.session.left() < 6000) report.outcome = 'skipped: time limit'
    else if (kind === 'search') {
      if (wants('HZP-SEA')) report.outcome = await probeSearch(visit, rec, f, wants)
      await restore(visit, f)
    } else if (wants('HZP-INP') || wants('HZP-NUM')) {
      report.outcome = await probeField(visit, rec, f, kind, moving, wants)
      await restore(visit, f)
    }
    if (report.outcome === 'skipped: time limit') rec.skip('HZP-INP', 'Time limit reached before every field was tried.', 'انتهى الوقت قبل تجربة كل الحقول.')
    if (await visit.returnIfMoved()) {
      rec.skip('HZP-INP', 'Using a field moved the page to another address; the remaining fields were not tried.', 'استخدام أحد الحقول نقل الصفحة إلى عنوان آخر، فلم تُجرَّب بقية الحقول.')
      break
    }
  }
  return reports
}

const HOW: Record<Trial['how'], Localized> = {
  'arabic-indic': { en: 'Arabic-Indic digits', ar: 'أرقام عربية مشرقية' },
  extended: { en: 'Persian/Urdu digits', ar: 'أرقام فارسية أو أردية' },
  'mixed-separator': { en: 'Arabic digits with a Latin point', ar: 'أرقام عربية مع نقطة لاتينية' },
  pasted: { en: 'pasted text', ar: 'نص ملصوق' },
  international: { en: 'the number with its country code', ar: 'الرقم بمفتاح الدولة' },
}
const COMMA_FIX: Localized = {
  en: 'The comma in a number like 1,250.5 is a grouping mark, not a decimal point. Decide per value: when both marks are present the last one is the decimal mark, ٫ is always decimal and ٬ always grouping; when one comma is followed by exactly three digits, ask instead of guessing. Do not replace every comma with a point.',
  ar: 'الفاصلة في رقم مثل 1,250.5 تفصل الآلاف وليست علامة عشرية. احكم على كل قيمة: إن اجتمعت العلامتان فالأخيرة هي العشرية، و٫ عشرية دائمًا، و٬ للآلاف دائمًا. وإن جاءت فاصلة واحدة بعدها ثلاثة أرقام فاسأل ولا تخمّن. ولا تبدّل كل فاصلة بنقطة.',
}
const shown = (s: string): string => (s === '' ? '∅' : quote(s))

async function probeField(visit: Visit, rec: Recorder, f: FieldInfo, kind: FieldKind, moving: ReadonlySet<string>, wants: (id: string) => boolean): Promise<string> {
  const plan = PLANS[kind]
  if (!plan) return probeWords(visit, rec, f, wants)
  const base = (await visit.lib('blocks')).filter((b) => !b.inField).map((b) => comparable(b.text))

  let control: { text: string; outcome: Outcome } | null = null
  for (const candidate of plan.controls) {
    const text = f.maxlength > 0 && kind === 'code' ? candidate.slice(0, f.maxlength) : candidate
    const outcome = await run(visit, f.ref, text, 'type')
    if (!outcome) return 'skipped: could not be focused'
    if (!outcome.invalid && compareValue(kind, outcome.left, text) === 'same') {
      control = { text, outcome }
      break
    }
  }
  if (!control) return 'skipped: no Latin value was accepted either'
  // Run the control twice: whatever differs between the two (a clock, a counter) changes by itself and is not compared.
  const restless = new Set<string>(moving)
  const repeatControl = async (): Promise<boolean> => {
    const again = await run(visit, f.ref, control.text, 'type')
    if (!again) return false
    for (const t of [...onlyIn(control.outcome.page, again.page), ...onlyIn(again.page, control.outcome.page)]) restless.add(shape(t))
    return true
  }
  if (!(await repeatControl())) return 'skipped: could not be focused'
  const calm = (lines: readonly string[]): string[] => lines.filter((t) => !restless.has(shape(t)))
  const good = control.outcome.page
  const mirrored = Object.keys(control.outcome.form).filter((k) => compareValue(kind, control.outcome.form[k]!, control.text) === 'same')

  const readsComma = (trial: Trial, o: Outcome): boolean => kind === 'amount' && commaAsDecimal(trial.text, o.left)
  /** What went wrong with this trial, compared with the control; null when nothing did. */
  const judge = (trial: Trial, o: Outcome): { rule: string; detail: Localized; byPage: boolean } | null => {
    const say = (rule: string, en: string, ar: string, byPage = false): ReturnType<typeof judge> => ({ rule, detail: { en, ar }, byPage })
    const after = compareValue(kind, o.left, control.text)
    if (trial.how === 'international') {
      // A field may insist on the local form. What it may not do is drop part of the number without a word.
      if (after === 'same' || digitsOf(o.left) === digitsOf(trial.text)) return null
      if (calm(onlyIn(o.page, good)).some((t) => REFUSAL.test(t))) return null
      return say('HZP-INP-010', `the field held ${shown(o.left)} and no message appeared`, `صار في الحقل ${shown(o.left)} ولم تظهر أي رسالة`)
    }
    if (after !== 'same') {
      if (compareValue(kind, o.typed, control.text) === 'same') return say('HZP-INP-003', `after leaving the field it held ${shown(o.left)}`, `بعد مغادرة الحقل صار فيه ${shown(o.left)}`)
      const comma = readsComma(trial, o)
      return say(trial.method === 'paste' ? 'HZP-INP-002' : 'HZP-INP-001', `the field held ${shown(o.left)}${comma ? ', the same number with its grouping comma read as a decimal mark' : ''}`, `صار في الحقل ${shown(o.left)}${comma ? '، أي أن فاصلة الآلاف قُرئت علامة عشرية' : ''}`)
    }
    if (o.invalid) return say('HZP-INP-004', 'the field kept it but marked it invalid', 'أبقاه الحقل لكنه عدّه غير صحيح')
    const wrong = mirrored.find((k) => compareValue(kind, o.form[k] ?? '', control.text) !== 'same')
    if (wrong) return say('HZP-INP-005', `the form would send ${quote(wrong)} as ${shown(o.form[wrong] ?? '')}`, `النموذج سيرسل ${quote(wrong)} بالقيمة ${shown(o.form[wrong] ?? '')}`)
    const news = calm(onlyIn(o.page, good))
    const lost = calm(onlyIn(good, o.page))
    if (!news.length && !lost.length) return null
    // A line that gives another number for the same value, or none at all, is a wrong result.
    for (const was of lost.filter((t) => /\d/.test(t))) {
      const now = news.find((t) => shape(t) === shape(was) && t !== was)
      if (now) return say('HZP-INP-005', `the page showed ${shown(now)} instead of ${shown(was)}`, `عرضت الصفحة ${shown(now)} بدل ${shown(was)}`, true)
    }
    const leak = news.find((t) => UNREADABLE.test(t))
    if (leak) return say('HZP-INP-005', `the page showed ${shown(leak)}`, `عرضت الصفحة ${shown(leak)}`, true)
    // A new line is a refusal only when it reads like one; a page may also just say that it converted the digits.
    const refusal = news.find((t) => REFUSAL.test(t))
    return refusal ? say('HZP-INP-004', `the page answered ${shown(refusal)}`, `ردّت الصفحة بالنص ${shown(refusal)}`, true) : null
  }

  interface Failure { trial: Trial; outcome: Outcome; rule: string; detail: Localized; crop: Crop | null }
  const failures: Failure[] = []
  const errors = new Set<string>()
  let raw: { trial: Trial; name: string; value: string } | null = null
  for (const trial of plan.trials(control.text)) {
    if (visit.session.left() < 3000) break
    const o = await run(visit, f.ref, trial.text, trial.method)
    if (!o) break
    let verdict = judge(trial, o)
    if (verdict) {
      // Nothing is reported from one occurrence. A difference on the page is also checked against the control once more.
      const { rule } = verdict
      if (!failures.some((x) => x.rule === rule)) {
        if (verdict.byPage && !(await repeatControl())) break
        const second = await run(visit, f.ref, trial.text, trial.method)
        verdict = judge(trial, o)?.rule === rule && second ? judge(trial, second) : null
      }
      if (verdict?.rule === rule) failures.push({ trial, outcome: o, rule, detail: verdict.detail, crop: await visit.crop(f.ref, HOW[trial.how], 56) })
    } else if (mirrored.length && !raw && mirrored.every((k) => isRaw(o.form[k] ?? ''))) raw = { trial, name: mirrored[0]!, value: o.form[mirrored[0]!]! }
    for (const t of calm(onlyIn(o.page, good))) if (t.length < 160 && !base.includes(t)) errors.add(t)
  }
  const reacts = calm(onlyIn(good, base)).length > 0 || calm(onlyIn(base, good)).length > 0

  // One finding per field and kind of failure, listing every way that triggers it.
  const byRule = new Map<string, Failure[]>()
  for (const x of failures) byRule.set(x.rule, [...(byRule.get(x.rule) ?? []), x])
  for (const [rule, list] of byRule) {
    if (!wants(rule)) continue
    const first = list[0]!
    const label = f.label || f.placeholder || f.name || kind
    // The remedy follows the measurement: a comma misread is not cured by removing invisible marks.
    const commas = list.filter((x) => (rule === 'HZP-INP-001' || rule === 'HZP-INP-002') && readsComma(x.trial, x.outcome)).length
    const general = getRule(rule).fix
    const fix = commas === 0 ? general : commas === list.length ? COMMA_FIX : { en: `${COMMA_FIX.en} ${general.en}`, ar: `${COMMA_FIX.ar} ${general.ar}` }
    const ways = (lang: 'en' | 'ar'): string => list.map((x) => `${shown(x.trial.text)}: ${x.detail[lang]}`).join(lang === 'ar' ? '؛ ' : '; ')
    await rec.add(visit, {
      id: rule,
      status: 'proven',
      severity: list.every((x) => x.trial.how === 'extended') ? 'warning' : 'error',
      ref: f.ref,
      excerpt: label,
      did: {
        en: `Entered ${shown(control.text)} in ${quote(label)} and it was accepted. Then entered the same value as ${[...new Set(list.map((x) => HOW[x.trial.how].en))].join(', ')}.`,
        ar: `أُدخل ${shown(control.text)} في ${quote(label)} فقُبل. ثم أُدخلت القيمة نفسها بهذه الصور: ${[...new Set(list.map((x) => HOW[x.trial.how].ar))].join('، ')}.`,
      },
      expected: { en: `The same result as ${shown(control.text)}, or an error that explains itself.`, ar: `النتيجة نفسها كما مع ${shown(control.text)}، أو رسالة خطأ واضحة.` },
      observed: { en: `${ways('en')}.`, ar: `${ways('ar')}.` },
      fix,
      measured: { kind, control: control.text, controlHeld: control.outcome.left, trials: list.map((x) => ({ how: x.trial.how, method: x.trial.method, entered: reveal(x.trial.text), afterLastKey: reveal(x.outcome.typed), afterLeaving: reveal(x.outcome.left), invalid: x.outcome.invalid })) },
      crops: list.slice(0, 2).map((x) => x.crop),
      reproduce: [`Open ${visit.url}.`, `Focus ${await visit.lib('locator', f.ref)}, ${first.trial.method} ${JSON.stringify(reveal(first.trial.text))}, then leave the field.`],
    })
  }
  if (raw && wants('HZP-INP-008'))
    await rec.add(visit, {
      id: 'HZP-INP-008', status: 'needs-a-person', severity: 'info', ref: f.ref, excerpt: f.label || f.name,
      did: { en: `Entered ${shown(raw.trial.text)} and read the form data without sending it.`, ar: `أُدخل ${shown(raw.trial.text)} وقُرئت بيانات النموذج دون إرسالها.` },
      expected: { en: `${quote(control.text)}, or a server that reads Arabic digits.`, ar: `القيمة ${quote(control.text)}، أو خادم يقرأ الأرقام العربية.` },
      observed: { en: `The form would send ${quote(raw.name)} as ${shown(raw.value)}. Only the server can say whether that is read correctly.`, ar: `سيرسل النموذج ${shown(raw.value)}. ولا يعرف إلا الخادم هل تُقرأ صحيحة.` },
    })
  if (wants('HZP-INP-006') && kind !== 'code' && kind !== 'date' && kind !== 'iban') await probeCaret(visit, rec, f, kind, control.text)
  if (wants('HZP-INP-007')) await probeError(visit, rec, f, calm, good, errors)
  if (kind === 'integer' && reacts && wants('HZP-NUM-001')) await probeNouns(visit, rec, f)
  if (wants('HZP-BID-001')) await probeOrder(visit, rec, f)
  return 'probed'
}

const ARABIC_CARET_FIX: Localized = {
  en: 'The caret jumps because converting the Arabic digits assigns a new value to the field. Remember selectionStart before the assignment and restore it with setSelectionRange after it; the conversion keeps the length, so the place is the same.',
  ar: 'يقفز المؤشر لأن تحويل الأرقام العربية يضع في الحقل قيمة جديدة. احفظ selectionStart قبل وضع القيمة وأعده بعدها بـ setSelectionRange، فالتحويل لا يغيّر الطول والموضع هو نفسه.',
}

interface CaretTry { before: string; at: number; head: string; wanted: string; got: string; result: 'right' | 'jumped' | 'lost' }

/** Two digits typed in the middle must land next to each other, in the order they were typed: tried in both digit sets. */
async function probeCaret(visit: Visit, rec: Recorder, f: FieldInfo, kind: FieldKind, control: string): Promise<void> {
  if (f.holds !== 'value' || digitsOf(control).length < 2) return
  const attempt = async (first: string, second: string): Promise<CaretTry | null> => {
    if (!(await enter(visit, f.ref, control, 'type'))) return null
    await visit.settle(40, 300)
    const before = (await visit.lib('state', f.ref)).value
    const digits = digitsOf(before)
    // The caret goes after the second digit, wherever the formatting put it.
    let at = 0
    for (let seen = 0; at < before.length && seen < Math.min(2, digits.length - 1); at++) if (digitsOf(before[at]!)) seen++
    if (!(await visit.lib('caret', f.ref, at))) return null
    const head = digitsOf(before.slice(0, at))
    await visit.key(first)
    await visit.settle(40, 300)
    const between = digitsOf((await visit.lib('state', f.ref)).value)
    await visit.key(second)
    await visit.settle(40, 300)
    const got = (await visit.lib('state', f.ref)).value
    const wanted = `${head}34${digits.slice(head.length)}`
    // Both digits arrived but in another order: the caret moved. Anything else is another defect, reported elsewhere.
    const arrived = digitsOf(got).length === wanted.length && between === `${head}3${digits.slice(head.length)}`
    return { before, at, head, wanted, got, result: digitsOf(got) === wanted ? 'right' : arrived ? 'jumped' : 'lost' }
  }
  // A jump counts when it happens twice.
  const tryTwice = async (first: string, second: string): Promise<CaretTry | null> => {
    const one = await attempt(first, second)
    if (one?.result !== 'jumped') return one
    const two = await attempt(first, second)
    return two?.result === 'jumped' ? two : null
  }
  const arabic = await tryTwice('٣', '٤')
  const crop = arabic?.result === 'jumped' ? await visit.crop(f.ref, { en: 'After typing ٣٤', ar: 'بعد كتابة ٣٤' }, 40) : null
  const latin = await tryTwice('3', '4')
  const failed = [arabic, latin].filter((t) => t?.result === 'jumped')
  const one = failed[0]
  if (!one) return
  const both = failed.length === 2
  const byArabic = one === arabic
  const pair = byArabic ? '٣٤' : '34'
  const other = byArabic ? latin : arabic
  const label = f.label || f.placeholder || kind
  const contrast: Localized = both
    ? { en: ` The Latin digits ${quote('34')} do the same: ${shown(latin!.got)}.`, ar: ` والأرقام اللاتينية ${quote('34')} تفعل الشيء نفسه: ${shown(latin!.got)}.` }
    : other?.result === 'right'
      ? byArabic
        ? { en: ` Only Arabic digits do this: ${quote('34')} in the same place gives ${shown(other.got)}, which is right.`, ar: ` يحدث هذا مع الأرقام العربية وحدها: كتابة ${quote('34')} في الموضع نفسه تعطي ${shown(other.got)}، وهو الصحيح.` }
        : { en: ` Only Latin digits do this: ${quote('٣٤')} in the same place gives ${shown(other.got)}, which is right.`, ar: ` يحدث هذا مع الأرقام اللاتينية وحدها: كتابة ${quote('٣٤')} في الموضع نفسه تعطي ${shown(other.got)}، وهو الصحيح.` }
      : { en: ` The same could not be compared with ${byArabic ? 'Latin' : 'Arabic'} digits: the field did not keep them there.`, ar: ` ولم تمكن المقارنة بالأرقام ${byArabic ? 'اللاتينية' : 'العربية'}: لم يُبقها الحقل في هذا الموضع.` }
  await rec.add(visit, {
    id: 'HZP-INP-006', status: 'proven', severity: 'error', ref: f.ref, excerpt: label,
    did: { en: `Entered ${shown(control)}, put the caret after ${quote(one.head)} and typed ${quote(pair)}. Then the same with the other digits.`, ar: `أُدخل ${shown(control)}، ووُضع المؤشر بعد ${quote(one.head)}، وكُتب ${quote(pair)}. ثم أُعيد ذلك بالأرقام الأخرى.` },
    expected: { en: `The digits read ${quote(one.wanted)}.`, ar: `تصير الأرقام ${quote(one.wanted)}.` },
    observed: { en: `After ${quote(pair)} the field holds ${shown(one.got)}: the caret moved after the first digit.${contrast.en}`, ar: `بعد ${quote(pair)} صار في الحقل ${shown(one.got)}: انتقل المؤشر بعد أول رقم.${contrast.ar}` },
    ...(byArabic && other?.result === 'right' ? { fix: ARABIC_CARET_FIX } : {}),
    measured: { before: one.before, caretAt: one.at, wanted: one.wanted, arabicDigits: arabic && { result: arabic.result, got: arabic.got }, latinDigits: latin && { result: latin.result, got: latin.got } },
    crops: [crop ?? (await visit.crop(f.ref, { en: 'After typing', ar: 'بعد الكتابة' }, 40))],
    reproduce: [`Open ${visit.url}.`, `Type ${JSON.stringify(control)} in ${await visit.lib('locator', f.ref)}, put the caret after ${JSON.stringify(one.head)} and type ${JSON.stringify(pair)}.`],
  })
}

/** Enters letters where a number belongs and reads the message that appears. */
async function probeError(visit: Visit, rec: Recorder, f: FieldInfo, calm: (l: readonly string[]) => string[], good: readonly string[], seen: Set<string>): Promise<void> {
  const bad = await run(visit, f.ref, 'abc', 'type')
  if (!bad) return
  const messages = new Set([...seen, ...onlyIn(calm(bad.page), good)])
  const blocks = await visit.lib('blocks')
  const pageIsArabic = blocks.filter((b) => hasArabicLetters(b.text)).length > blocks.length / 2
  const known = new Set(good.map(shape))
  for (const m of messages) {
    // A result line that went wrong is reported as a wrong result, not as a message.
    if (known.has(shape(m))) continue
    const problem = errorTextProblem(m)
    if (!problem || (problem === 'english' && !pageIsArabic)) continue
    const block = blocks.find((b) => comparable(b.text) === m)
    await rec.add(visit, {
      id: 'HZP-INP-007', status: 'proven', severity: 'warning', ref: block?.ref ?? f.ref, excerpt: m, group: `${f.ref}`,
      did: { en: `Entered a wrong value in ${quote(f.label || f.placeholder || f.name)} and read the text that appeared.`, ar: `أُدخلت قيمة خاطئة في ${quote(f.label || f.placeholder || f.name)} وقُرئ النص الذي ظهر.` },
      expected: { en: 'A message in Arabic that says what to correct.', ar: 'رسالة بالعربية تقول ما الذي يُصحَّح.' },
      observed: problem === 'english' ? { en: `The page is Arabic and the message is ${quote(m)}.`, ar: `الصفحة عربية والرسالة ${quote(m)}.` } : { en: `The message shows an internal value: ${quote(m)}.`, ar: `الرسالة تعرض قيمة داخلية: ${quote(m)}.` },
      crops: [await visit.crop(f.ref, { en: 'The field and its message', ar: 'الحقل ورسالته' }, 72)],
    })
    return
  }
}

/** A quantity that drives a phrase on the page: read the phrase for the numbers that change the noun. */
async function probeNouns(visit: Visit, rec: Recorder, f: FieldInfo): Promise<void> {
  for (const n of ['1', '2', '3', '11', '100']) {
    const o = await run(visit, f.ref, n, 'type')
    if (!o || digitsOf(o.left) !== n) continue
    for (const b of await visit.lib('blocks')) {
      if (b.inField) continue
      for (const i of textIssues(b.text, true)) {
        if (i.rule !== 'HZP-NUM-001' || digitsOf(i.found) !== n) continue
        await rec.add(visit, {
          id: i.rule, status: i.status, severity: i.severity, ref: b.ref, excerpt: b.text, group: i.found,
          did: { en: `Entered ${n} in ${quote(f.label || f.name)} and read the phrase it drives.`, ar: `أُدخل ${n} في ${quote(f.label || f.name)} وقُرئت العبارة التي يغيّرها.` },
          expected: { en: `${quote(i.expected)}, by the agreement rule for this number.`, ar: `${quote(i.expected)}، بقاعدة العدد والمعدود لهذا العدد.` },
          observed: { en: `The page shows ${quote(i.found)}.`, ar: `تعرض الصفحة ${quote(i.found)}.` },
        })
      }
    }
  }
}

/** The field may format the number with plain spaces, which reverses the groups of Arabic digits. */
async function probeOrder(visit: Visit, rec: Recorder, f: FieldInfo): Promise<void> {
  const { value } = await visit.lib('state', f.ref)
  if (f.holds !== 'value' || digitsOf(value).length < 8 || !(await visit.lib('fieldOrder', f.ref, value))) return
  await rec.add(visit, {
    id: 'HZP-BID-001', status: 'proven', severity: 'error', ref: f.ref, excerpt: value,
    did: { en: 'Entered a number and measured where its groups are drawn.', ar: 'أُدخل رقم وقيس موضع مجموعاته.' },
    expected: { en: 'The groups run left to right.', ar: 'المجموعات مرتبة من اليسار إلى اليمين.' },
    observed: { en: `The groups of ${quote(value)} are drawn in reverse.`, ar: `مجموعات ${quote(value)} مرسومة معكوسة.` },
  })
}

/** Names and free text: Arabic letters must survive wherever Latin ones do. */
async function probeWords(visit: Visit, rec: Recorder, f: FieldInfo, wants: (id: string) => boolean): Promise<string> {
  if (!wants('HZP-INP-009')) return 'probed'
  if (asksForLatin(f)) return 'skipped: asks for Latin letters'
  const [control, arabic] = f.maxlength > 0 && f.maxlength < 12 ? ['Ali', 'علي'] : ['Ahmed Ali', 'أحمد عبدالله']
  const good = await run(visit, f.ref, control, 'type')
  if (!good) return 'skipped: could not be focused'
  const kept = (o: Outcome, text: string): boolean => stripInvisible(o.left).normalize('NFC').replace(/\s+/gu, ' ').trim() === text
  if (good.invalid || !kept(good, control)) return 'skipped: no Latin value was accepted either'
  const o = await run(visit, f.ref, arabic, 'type')
  if (!o || (kept(o, arabic) && !o.invalid)) return 'probed'
  const label = f.label || f.placeholder || f.name || f.near
  await rec.add(visit, {
    id: 'HZP-INP-009', status: 'proven', severity: 'error', ref: f.ref, excerpt: label,
    did: { en: `Entered ${shown(control)} in ${quote(label)} and it was accepted. Then typed ${shown(arabic)}.`, ar: `أُدخل ${shown(control)} في ${quote(label)} فقُبل. ثم كُتب ${shown(arabic)}.` },
    expected: { en: `The field keeps ${shown(arabic)}.`, ar: `يبقى في الحقل ${shown(arabic)}.` },
    observed: o.invalid && kept(o, arabic) ? { en: 'The field kept it but marked it invalid.', ar: 'أبقاه الحقل لكنه عدّه غير صحيح.' } : { en: `The field held ${shown(o.left)}.`, ar: `صار في الحقل ${shown(o.left)}.` },
    measured: { control, entered: arabic, held: o.left, invalid: o.invalid },
    crops: [await visit.crop(f.ref, { en: 'After typing', ar: 'بعد الكتابة' }, 56)],
  })
  return 'probed'
}
