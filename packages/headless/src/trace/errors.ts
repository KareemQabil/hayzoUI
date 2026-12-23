export type TraceErrorCode =
  | 'invalid-graph'
  | 'unknown-node'
  | 'cycle'
  | 'missing-input'
  | 'mixed-currency'
  | 'invalid-operands'
  | 'empty-sum'
  | 'not-rounded'
  | 'not-an-input'
  | 'invalid-value'
  | 'invalid-option'
  | 'invalid-document'
  | 'unsupported-version'
  | 'result-mismatch'

/** Every failure of the engine. `nodes` names the values involved, so an interface can point at them. */
export class TraceError extends Error {
  readonly code: TraceErrorCode
  readonly nodes: readonly string[]
  /** What to change, in English (also the end of `message`). */
  readonly fix: string
  /** What is wrong and how to fix it, in Arabic. */
  readonly messageAr: string
  constructor(code: TraceErrorCode, nodes: readonly string[], what: string, fix: string, messageAr: string) {
    super(`[hayzo/trace:${code}] ${what} Fix: ${fix}`)
    this.name = 'TraceError'
    this.code = code
    this.nodes = nodes
    this.fix = fix
    this.messageAr = messageAr
  }
}

const q = (id: string) => JSON.stringify(id)

export const errors = {
  unknownNode: (id: string, from: string | null) =>
    new TraceError(
      'unknown-node',
      from === null ? [id] : [from, id],
      from === null ? `There is no value named ${q(id)}.` : `${q(from)} uses ${q(id)}, which is not defined.`,
      'Check the spelling, or define the value.',
      from === null ? `لا توجد قيمة بالاسم ${q(id)}. يُراجَع الاسم أو تُعرَّف القيمة.` : `القيمة ${q(from)} تستعمل ${q(id)} وهي غير معرَّفة. يُراجَع الاسم أو تُعرَّف القيمة.`,
    ),
  cycle: (path: readonly string[]) =>
    new TraceError(
      'cycle',
      path,
      `The calculation goes round in a circle: ${[...path, path[0] ?? ''].map(q).join(' → ')}.`,
      'Make one of these values an input, or compute it from values that do not depend on it.',
      `الحساب يدور في حلقة: ${[...path, path[0] ?? ''].map(q).join(' ← ')}. تُجعل إحدى هذه القيم مُدخلًا، أو تُحسب مما لا يعتمد عليها.`,
    ),
  missingInput: (ids: readonly string[]) =>
    new TraceError(
      'missing-input',
      ids,
      `No value yet for ${ids.map(q).join(', ')}.`,
      `Supply it with trace.whatIf({ ${q(ids[0] ?? 'id')}: … }) or in createTrace; a missing input is never treated as zero.`,
      `لا قيمة بعد للمُدخل ${ids.map(q).join('، ')}. تُمرَّر بـ whatIf أو في createTrace، ولا يُعامل المُدخل الناقص معاملة الصفر.`,
    ),
  mixedCurrency: (id: string, a: string, b: string) =>
    new TraceError(
      'mixed-currency',
      [id],
      `${q(id)} combines ${a} with ${b}.`,
      'Convert one amount outside the calculation, with a rate and a rounding you choose, and enter the converted amount as an input.',
      `القيمة ${q(id)} تجمع بين العملتين ${a} و${b}. يُحوَّل أحد المبلغين خارج الحساب بسعر وتقريب محدَّدين، ثم يُدخَل المبلغ المحوَّل.`,
    ),
  operands: (id: string, what: string, fix: string, ar: string) => new TraceError('invalid-operands', [id], `${q(id)}: ${what}`, fix, `${q(id)}: ${ar}`),
  emptySum: (id: string) =>
    new TraceError(
      'empty-sum',
      [id],
      `${q(id)} adds up an empty list, so its zero has no currency.`,
      `Name it: step.sum([], { currency: 'EGP' }).`,
      `القيمة ${q(id)} تجمع قائمة فارغة، فلا تُعرف عملة الصفر. تُحدَّد العملة: step.sum([], { currency: 'EGP' }).`,
    ),
  notRounded: (id: string) =>
    new TraceError(
      'not-rounded',
      [id],
      `${q(id)} is not a whole number of minor units, and nothing is rounded silently.`,
      `Add a visible step: step.round(${q(id)}, { mode: 'half-up' }), or read the exact fraction with trace.value(${q(id)}).`,
      `القيمة ${q(id)} ليست عددًا صحيحًا من الوحدات الصغرى، ولا يُقرَّب شيء في الخفاء. تُضاف خطوة ظاهرة: step.round(${q(id)}, { mode: 'half-up' })، أو يُقرأ الكسر الدقيق بـ trace.value.`,
    ),
  notAnInput: (id: string) =>
    new TraceError('not-an-input', [id], `${q(id)} is calculated, so it cannot be set.`, 'Change one of the inputs it depends on: trace.inputsOf(id) lists them.', `القيمة ${q(id)} محسوبة فلا تُضبط مباشرة. يُغيَّر أحد مُدخلاتها، وتسردها trace.inputsOf(id).`),
  value: (id: string, what: string, ar: string) =>
    new TraceError('invalid-value', [id], `${q(id)}: ${what}`, `Pass money(1050, 'EGP') for an amount, or a number or plain decimal string such as '1.5' for anything else.`, `${q(id)}: ${ar} يُمرَّر المبلغ هكذا: money(1050, 'EGP')، وما عداه عددًا أو نصًّا عشريًّا مثل '1.5'.`),
  graph: (id: string, what: string, fix: string, ar: string) => new TraceError('invalid-graph', [id], `${q(id)}: ${what}`, fix, `${q(id)}: ${ar}`),
  option: (what: string, fix: string, ar: string) => new TraceError('invalid-option', [], what, fix, ar),
  document: (what: string, ar: string, nodes: readonly string[] = []) =>
    new TraceError('invalid-document', nodes, `The stored trace cannot be read: ${what}`, 'Pass exactly what JSON.stringify(trace) produced.', `تعذّرت قراءة الحساب المحفوظ: ${ar} يُمرَّر ناتج JSON.stringify(trace) كما هو.`),
}
