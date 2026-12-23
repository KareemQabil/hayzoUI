/** What a project usually writes instead, executed live on the same input. Only where the comparison teaches something. */
export interface Naive {
  code: string
  run(input: never): unknown
}
const naive = <I>(code: string, run: (input: I) => unknown): Naive => ({ code, run: run as (input: never) => unknown })
type Pair = [string, string]

export const NAIVE: Readonly<Record<string, Naive>> = {
  nfc: naive<string>('text', (s) => s),
  foldForeignLetters: naive<string>('text.toLowerCase()', (s) => s.toLowerCase()),
  foldPresentation: naive<string>("text.normalize('NFC')", (s) => s.normalize('NFC')),
  repairHamza: naive<string>("text.normalize('NFC')", (s) => s.normalize('NFC')),
  cleanInvisible: naive<string>('text.trim()', (s) => s.trim()),
  isArabicWord: naive<string>('/^[ا-ي ]+$/.test(text)', (s) => /^[ا-ي ]+$/.test(s)),
  smsSegments: naive<{ repeat: string; times: number }>('Math.ceil(text.length / 160)', (x) => Math.ceil(x.repeat.repeat(x.times).length / 160)),
  stripMarks: naive<string>("text.normalize('NFD').replace(/\\p{Mn}/gu, '')", (s) => s.normalize('NFD').replace(/\p{Mn}/gu, '')),
  marksCompatible: naive<Pair>('a.toLowerCase().includes(b)', ([a, b]) => a.toLowerCase().includes(b)),
  truncateGraphemes: naive<{ text: string; max: number }>('text.slice(0, max)', (x) => x.text.slice(0, x.max)),
  foldInitialHamza: naive<string>('text.toLowerCase()', (s) => s.toLowerCase()),
  foldAlefForms: naive<string>('text.toLowerCase()', (s) => s.toLowerCase()),
  foldEgyptian: naive<string>('text.toLowerCase()', (s) => s.toLowerCase()),
  hamzaSeatEqual: naive<Pair>('a.localeCompare(b) === 0', ([a, b]) => a.localeCompare(b) === 0),
  toAsciiDigits: naive<string>('String(Number(text))', (s) => String(Number(s))),
  parseDecimal: naive<string>('String(parseFloat(text))', (s) => String(parseFloat(s))),
  parseDecimalRegion: naive<{ text: string }>('String(parseFloat(text))', (x) => String(parseFloat(x.text))),
  digitSet: naive<string>("/[0-9]/.test(text) ? 'latn' : null", (s) => (/[0-9]/.test(s) ? 'latn' : null)),
  pluralCategory: naive<number>("n === 1 ? 'one' : 'other'", (n) => (n === 1 ? 'one' : 'other')),
  countUnit: naive<{ n: number; unit: string }>('`${n} ${n === 1 ? one : many}`', (x) => `${x.n} ${x.unit === 'day' ? (x.n === 1 ? 'يوم' : 'أيام') : x.n === 1 ? 'دقيقة' : 'دقائق'}`),
  joinList: naive<string[]>("items.join(' و ')", (items) => items.join(' و ')),
  isolateValue: naive<string>('`${value}`', (s) => `${s}`),
  acceptsNumericInput: naive<string>('/^[0-9]+$/.test(text)', (s) => /^[0-9]+$/.test(s)),
  matchShortcut: naive<{ key: string; want: string }>('event.key === want', (x) => x.key === x.want),
  keyToText: naive<string>('key.length === 1 ? key : null', (s) => (s.length === 1 ? s : null)),
  sortAr: naive<string[]>('[...items].sort()', (items) => [...items].sort()),
  sortNumericAr: naive<string[]>('[...items].sort()', (items) => [...items].sort()),
  baseEqual: naive<Pair>('a === b', ([a, b]) => a === b),
  indexLetter: naive<{ name: string }>('name[0]', (x) => x.name[0]),
  splitForAnimation: naive<string>("text.split('')", (s) => s.split('')),
  splitGiven: naive<string>("name.split(' ')[0]", (s) => s.split(' ')[0]),
  initials: naive<{ name: string; count: number }>("name.split(' ').map((w) => w[0]).join('')", (x) => x.name.split(' ').slice(0, x.count).map((w) => w[0]).join('')),
  compoundKey: naive<string>("name.replaceAll(' ', '')", (s) => s.replace(/ /g, '')),
  alFamily: naive<Pair>("fold(a).replaceAll(' ', '') === b", ([a, b]) => a.replace(/ /g, '').replace('آ', 'ا') === b),
  lookupPlural: naive<string>("word + 'ات'", (s) => s + 'ات'),
  attachLam: naive<{ word: string }>("'لـ' + word", (x) => 'لـ' + x.word),
  hasBidiOverride: naive<string>('/[<>:"|?*]/.test(name)', (s) => /[<>:"|?*]/.test(s)),
}

export function runNaive(op: string, input: unknown): { code: string; actual: unknown } | null {
  const n = Object.prototype.hasOwnProperty.call(NAIVE, op) ? NAIVE[op] : undefined
  if (!n) return null
  try {
    return { code: n.code, actual: n.run(input as never) }
  } catch (error) {
    return { code: n.code, actual: 'throws: ' + (error instanceof Error ? error.message : String(error)) }
  }
}
