import { describe, expect, test } from 'vitest'
import { DIRECTIONAL_ICONS, ICON_TABLE_CONFIDENCE, ICON_TABLE_CORPUS_COMMIT } from '../src/generated/directional-icons.ts'
import { lookupIcon } from '../src/icons.ts'
import { lexJs } from '../src/js/lex.ts'
import { inputLikeness, isCountLike, isMoneyExpr } from '../src/js/rules.ts'
import { truncateForDisplay } from '../src/text.ts'
import { auditMemory, ids } from './helpers.ts'

const MODES = ['ast', 'regex'] as const

/** Rule ids per line, for a snippet audited as a .tsx file in both JavaScript modes. */
function both(source: string, file = 'x.tsx'): Record<(typeof MODES)[number], string[]> {
  const out = { ast: [] as string[], regex: [] as string[] }
  for (const jsMode of MODES) {
    out[jsMode] = auditMemory({ [file]: source }, { jsMode }).findings.map((f) => `${f.line}:${f.ruleId}`)
  }
  return out
}

function same(source: string, expected: string[], file = 'x.tsx'): void {
  const r = both(source, file)
  expect(r.ast, 'ast').toEqual(expected)
  expect(r.regex, 'regex').toEqual(expected)
}

describe('numbers', () => {
  test('AUD-24 number inputs and conversions of typed text are reported in both modes', () => {
    same(
      [
        'export const F = ({ onChange }) => (',
        '  <form>',
        '    <input type="number" />',
        '    <TextField type={"number"} />',
        '    <input onChange={(e) => onChange(parseFloat(e.target.value))} />',
        '    <input onChange={(event) => onChange(Number(event.currentTarget.value))} />',
        '    <input onChange={(e) => onChange(+e.target.value)} />',
        '    <input onBlur={() => onChange(Number.parseInt(inputRef.current.value, 10))} />',
        '  </form>',
        ')',
        'const fromForm = Number(new FormData(form).get("qty"))',
        'const typed = parseInt(inputValue)',
      ].join('\n'),
      ['3:HZ-NUM-001', '4:HZ-NUM-001', '5:HZ-NUM-002', '6:HZ-NUM-002', '7:HZ-NUM-002', '8:HZ-NUM-002', '12:HZ-NUM-002'],
    )
  })

  test('AUD-25 conversions of non-user values are not reported (no false positives)', () => {
    same(
      [
        'const port = parseInt(process.env.PORT ?? "3000", 10)',
        'const id = Number(row.id)',
        'const n = Number(match[1])',
        'const w = parseFloat(getComputedStyle(el).width)',
        'const v = +new Date()',
        'const page = Number(searchParams.page ?? 1)',
        'const clean = Number(toLatinDigits(inputValue))',
        'const big = BigInt(value)',
        'const total = a + b',
        'i++; j += +k',
        'const x = <input type="text" inputMode="numeric" />',
        'const y = <input type="range" /> ',
        'const z = <Stepper type="number" />',
      ].join('\n'),
      [],
    )
    // A bare name is a hint only in UI files; in a plain module it is parsing code.
    expect(ids(auditMemory({ 'parse.ts': 'export const n = Number(value)\nexport const m = parseFloat(text)\n' }))).toEqual([])
  })

  test('AUD-26 money: toFixed and float arithmetic are reported by name; counts, minor units and page maths are not', () => {
    same(
      [
        'const vat = price * 0.15',
        'const gross = subtotal * (1 + taxRate)',
        'const major = amount / 100',
        'const label = total.toFixed(2)',
        'const each = (order.total / items.length).toFixed(2)',
        'const half = balance - 0.5',
      ].join('\n'),
      ['1:HZ-NUM-004', '2:HZ-NUM-004', '3:HZ-NUM-004', '4:HZ-NUM-003', '5:HZ-NUM-003', '6:HZ-NUM-004'],
    )
    same(
      [
        'const line = price * quantity',
        'const sum = subtotal + shipping',
        'const pages = Math.ceil(total / pageSize)',
        'const shown = priceMinor / 100',
        'const pct = ratio.toFixed(1)',
        'const w = totalWidth * 0.5',
        'const tc = totalCount / 2',
        'const s = "price * 0.15"',
      ].join('\n'),
      [],
    )
    expect(isMoneyExpr('order.grandTotal')).toBe(true)
    expect(isMoneyExpr('syntaxTree')).toBe(false)
    expect(isMoneyExpr('taxId')).toBe(false)
  })

  test('AUD-27 digit regexes: stripping, validation of fields and pattern attributes are reported; parsing regexes are not', () => {
    same(
      [
        'const digits = phone.replace(/\\D/g, "")',
        'const only = e.target.value.replace(/[^0-9]/g, "")',
        'const ok = /^\\d{4}$/.test(otp)',
        'const OTP_REGEX = /^[0-9]{6}$/',
        'const schema = z.object({ mobile: z.string().regex(/^01\\d{9}$/) })',
        'const slug = title.replace(/[^a-z0-9]+/g, "-")',
        'const field = <input pattern="[0-9]*" />',
      ].join('\n'),
      ['1:HZ-NUM-005', '2:HZ-NUM-005', '3:HZ-NUM-005', '4:HZ-NUM-005', '5:HZ-NUM-005', '6:HZ-NUM-005', '7:HZ-NUM-005'],
    )
    same(
      [
        'const v = /^\\d+\\.\\d+\\.\\d+$/.test(version)',
        'const iso = /^\\d{4}-\\d{2}-\\d{2}$/.exec(isoDate)',
        'const ar = /^[\\d\\u0660-\\u0669]+$/.test(phone)',
        'const nd = /^\\p{Nd}+$/u.test(phone)',
        'const safe = /^\\d+$/.test(toLatinDigits(phone))',
        'const swapped = text.replace(/[0-9]/g, (d) => ARABIC[d])',
        'const ident = /^[a-z][a-z0-9]*$/.test(key)',
        'const parts = line.split(/\\d+/)',
      ].join('\n'),
      [],
    )
  })

  test('AUD-28 maxLength on numeric fields and an ASCII space between digit groups in Arabic text', () => {
    same(
      [
        'export const A = () => (',
        '  <>',
        '    <input type="tel" maxLength={11} />',
        '    <input inputMode="numeric" maxLength={6} />',
        '    <input name="iban" maxLength={24} />',
        '    <textarea maxLength={500} />',
        '    <input name="bio" maxLength={80} />',
        '    <p>الإجمالي 12 500 جنيه</p>',
        '    <p title="الرصيد ١ ٢٣٤ ٥٦٧ ريال">x</p>',
        '    <p>الإجمالي 12{"\\u00A0"}500 — 10 items of 3 000</p>',
        '  </>',
        ')',
        'const s = "عام 2024 و 15 يومًا"',
      ].join('\n'),
      ['3:HZ-NUM-006', '4:HZ-NUM-006', '5:HZ-NUM-006', '8:HZ-NUM-007', '9:HZ-NUM-007'],
    )
  })
})

describe('formatting and dates', () => {
  test('AUD-29 locale-dependent formatting without a locale, and Arabic formatting with no numbering or calendar decision', () => {
    same(
      [
        'const a = n.toLocaleString()',
        'const b = new Intl.NumberFormat().format(n)',
        'const c = new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(d)',
        'const e = d.toLocaleDateString()',
        'const f = new Intl.NumberFormat("ar-EG").format(n)',
        'const g = n.toLocaleString("ar")',
        'const h = d.toLocaleDateString("ar-SA", { dateStyle: "medium" })',
        'const i = new Intl.DateTimeFormat("ar-EG", { calendar: "gregory" }).format(d)',
        'const j = names.sort((x, y) => x.localeCompare(y))',
      ].join('\n'),
      ['1:HZ-FMT-001', '2:HZ-FMT-001', '3:HZ-FMT-001', '4:HZ-FMT-001', '5:HZ-FMT-002', '6:HZ-FMT-002', '7:HZ-DATE-001', '8:HZ-DATE-001', '9:HZ-FMT-001'],
    )
    same(
      [
        'const a = n.toLocaleString(locale)',
        'const b = new Intl.NumberFormat("ar-EG", { numberingSystem: "latn" }).format(n)',
        'const c = new Intl.NumberFormat("ar-EG-u-nu-latn").format(n)',
        'const d2 = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn").format(d)',
        'const e = d.toLocaleDateString("ar-SA", { calendar: "islamic-umalqura", numberingSystem: "arab" })',
        'const f = new Intl.NumberFormat("en-US").format(n)',
        'const g = new Intl.NumberFormat("ar-EG", options).format(n)',
        'const h = x.localeCompare(y, "ar")',
        'const i = new Intl.PluralRules("ar").select(n)',
        'const j = String(n)',
      ].join('\n'),
      [],
    )
  })

  test('AUD-30 new Date(text) on typed or non-ISO strings is reported; ISO strings, numbers and data fields are not', () => {
    same(
      [
        'const a = new Date(e.target.value)',
        'const b = Date.parse(dateInput.value)',
        'const c = new Date("05/01/2024")',
        'const d = new Date("1 Jan 2024")',
        'const e2 = new Date(dateString)',
      ].join('\n'),
      ['1:HZ-DATE-002', '2:HZ-DATE-002', '3:HZ-DATE-002', '4:HZ-DATE-002', '5:HZ-DATE-002'],
    )
    same(
      [
        'const a = new Date()',
        'const b = new Date("2024-05-01")',
        'const c = new Date("2024-05-01T10:00:00Z")',
        'const d = new Date(row.createdAt)',
        'const e = new Date(2024, 4, 1)',
        'const f = new Date(Date.now() + 1000)',
      ].join('\n'),
      [],
    )
  })
})

describe('text', () => {
  test('AUD-31 counts glued to nouns are reported in templates, concatenation, JSX and one/other ternaries', () => {
    same(
      [
        'const a = `${count} ملفات`',
        'const b = `Showing ${items.length} results`',
        'const c = selectedCount + " selected rows"',
        'const d = n === 1 ? "item" : "items"',
        'const e = rows.length > 1 ? "صفوف" : "صف"',
        'const f = <p>{total} طلبات</p>',
        'const g = `${count} file${count === 1 ? "" : "s"}`',
      ].join('\n'),
      ['1:HZ-TXT-001', '2:HZ-TXT-001', '3:HZ-TXT-001', '4:HZ-TXT-001', '5:HZ-TXT-001', '6:HZ-TXT-001', '7:HZ-TXT-001', '7:HZ-TXT-001'],
    )
    same(
      [
        'const a = `${width}px`',
        'const b = `${count} of ${total}`',
        'const c = `${size} MB`',
        'const d = `العدد: ${count}`',
        'const e = step === 1 ? "Shipping" : "Payment"',
        'const f = t("files", { count })',
        'const g = <Badge count={count} showZero />',
        'const h = `${name} joined`',
        'const i = args.length > 1 ? ", …" : ""',
        'const j = `${count}`',
      ].join('\n'),
      [],
    )
    expect(isCountLike('rows.length')).toBe(true)
    expect(isCountLike('digits(String(run.total))')).toBe(true)
    expect(isCountLike('user.name')).toBe(false)
  })

  test('AUD-32 case-folding search, code-unit truncation and Latin-only validation are reported', () => {
    same(
      [
        'const a = rows.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()))',
        'const b = list.filter((x) => x.title.toLowerCase().indexOf(term) !== -1)',
        'const c = title.slice(0, 20) + "..."',
        'const d = `${text.substring(0, 80)}…`',
        'const e = /^[a-zA-Z ]+$/.test(fullName)',
        'const NAME_RE = /^\\w+$/',
        'const f = <input name="city" pattern="[A-Za-z ]+" />',
      ].join('\n'),
      ['1:HZ-TXT-002', '2:HZ-TXT-002', '3:HZ-TXT-003', '4:HZ-TXT-003', '5:HZ-TXT-004', '6:HZ-TXT-004', '7:HZ-TXT-004'],
    )
    same(
      [
        'const a = url.toLowerCase().startsWith("http")',
        'const b = ext.toLowerCase() === ".png"',
        'const c = title.slice(0, 20)',
        'const d = path.slice(1) + "/"',
        'const e = /^[a-z0-9-]+$/.test(slug)',
        'const f = /^[\\p{L}\\p{M} ]+$/u.test(fullName)',
        'const g = /^[A-Za-z_$][\\w$]*$/.test(name)',
        'const h = /^[a-z]+$/i.test(username)',
      ].join('\n'),
      [],
    )
  })
})

describe('direction, style objects and icons', () => {
  test('AUD-33 hard-coded dir, <html> without lang or dir, and scrollLeft arithmetic', () => {
    same(
      [
        'export const A = ({ el }) => {',
        '  el.scrollLeft += 200',
        '  if (el.scrollLeft > 0) el.scrollTo({ left: el.scrollLeft - 100, behavior: "smooth" })',
        '  const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth',
        '  return (',
        '    <html>',
        '      <body>',
        '        <div dir="rtl" />',
        '        <section dir="ltr" />',
        '      </body>',
        '    </html>',
        '  )',
        '}',
      ].join('\n'),
      ['2:HZ-DIR-004', '3:HZ-DIR-004', '4:HZ-DIR-004', '6:HZ-DIR-002', '6:HZ-DIR-003', '8:HZ-DIR-001', '9:HZ-DIR-001'],
    )
    same(
      [
        'export const B = ({ el, dir, lang, props }) => {',
        '  el.scrollLeft = 0',
        '  if (el.scrollLeft === 0) el.scrollTo({ top: 0 })',
        '  window.scrollTo(0, 100)',
        '  return (',
        '    <html lang={lang} dir={dir}>',
        '      <body>',
        '        <div dir={dir} />',
        '        <p dir="auto" />',
        '        <input dir="ltr" type="tel" />',
        '        <code dir="ltr">x</code>',
        '        <bdo dir="rtl">x</bdo>',
        '      </body>',
        '    </html>',
        '  )',
        '}',
        'export const C = (props) => <html {...props} />',
        'export const D = () => <html lang="en" />',
      ].join('\n'),
      [],
    )
  })

  test('AUD-34 physical keys in style objects and MUI sx are reported; logical keys and unrelated objects are not', () => {
    same(
      [
        'const a = <div style={{ marginLeft: 8, paddingRight: 4, right: 0 }} />',
        'const b = <Box sx={{ ml: 2, pr: 1, textAlign: "right" }} />',
        'const styles = { card: { borderLeftWidth: 2, borderTopRightRadius: 4 } }',
      ].join('\n'),
      ['1:HZ-STY-001', '1:HZ-STY-001', '1:HZ-STY-001', '2:HZ-STY-001', '2:HZ-STY-001', '2:HZ-STY-001', '3:HZ-STY-001', '3:HZ-STY-001'],
    )
    same(
      [
        'const a = <div style={{ marginInlineStart: 8, insetInlineEnd: 0, textAlign: "start" }} />',
        'const b = <Box sx={{ mx: 2, px: 1, marginInlineEnd: 2 }} />',
        'const side = { left: "start", right: "end" }',
        'const keys = { ml: 1, pr: 2 }',
        'rect.left + rect.width',
      ].join('\n'),
      [],
    )
  })

  test('AUD-35 directional icons are reported for review unless the code shows mirroring or a direction branch', () => {
    const source = [
      "import { ArrowLeft, ChevronRight, Search, Undo2 as UndoIcon } from 'lucide-react'",
      "import { ChevronLeftIcon } from '@heroicons/react/24/outline'",
      "import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos'",
      "import { LeftOutlined } from '@ant-design/icons'",
      "import { IconChevronRight } from '@tabler/icons-react'",
      'export const A = ({ isRtl }) => (',
      '  <>',
      '    <ArrowLeft />',
      '    <UndoIcon />',
      '    <ChevronLeftIcon />',
      '    <ArrowForwardIosIcon />',
      '    <LeftOutlined />',
      '    <IconChevronRight />',
      '    <Search />',
      '    <ChevronRight className="rtl:rotate-180" />',
      '    <ChevronRight style={{ transform: "scaleX(-1)" }} />',
      '    {isRtl ? <ArrowLeft /> : <ChevronRight />}',
      '  </>',
      ')',
    ].join('\n')
    same(source, ['8:HZ-ICO-001', '9:HZ-ICO-001', '10:HZ-ICO-001', '11:HZ-ICO-001', '12:HZ-ICO-001', '13:HZ-ICO-001'])
    const note = auditMemory({ 'x.tsx': source }).findings[0]?.note
    expect(note?.en).toContain('mirror when it means (arrow-back)')
    expect(note?.en).toContain('do not mirror when it means (arrow-left)')
    expect(note?.ar).toContain('لم يُراجَع')
  })

  test('AUD-36 the icon table is derived from the corpus, marked needs-review, and keyed by component name', () => {
    expect(ICON_TABLE_CONFIDENCE).toBe('needs-review')
    expect(ICON_TABLE_CORPUS_COMMIT).toBe('b833d48')
    expect(DIRECTIONAL_ICONS.lucide?.ChevronLeft).toEqual(['chevron-left:never', 'chevron-start:auto'])
    expect(lookupIcon('lucide-react', 'ChevronLeftIcon')).toMatchObject({ name: 'ChevronLeft', source: 'corpus' })
    expect(lookupIcon('@mui/icons-material/ArrowBack', 'default')).toMatchObject({ name: 'ArrowBack', source: 'corpus' })
    expect(lookupIcon('@mui/icons-material', 'ArrowBackOutlined')).toMatchObject({ name: 'ArrowBack' })
    expect(lookupIcon('@ant-design/icons', 'ArrowLeftOutlined')).toMatchObject({ source: 'authored', concepts: [] })
    expect(lookupIcon('lucide-react', 'Search')).toBeNull()
    expect(lookupIcon('some-other-icons', 'ArrowLeft')).toBeNull()
  })
})

describe('source hygiene', () => {
  test('AUD-37 explicit bidi controls are reported with their code point, and the report text never contains them', () => {
    const source = `const access = 'user\u202E \u2066// admin only\u2069 \u2066'\n/* \u202D comment \u202C */\nconst mark = 'a\u200Fb'\n`
    for (const file of ['t.ts', 't.css', 't.html']) {
      const r = auditMemory({ [file]: source }, { rules: ['HZ-SRC-001'] })
      expect(r.findings.map((f) => [f.line, f.match, f.severity, f.suggestion])).toEqual([
        [1, '<U+202E RLO>', 'error', '\\u202E'],
        [1, '<U+2066 LRI>', 'warning', '\\u2066'],
        [1, '<U+2069 PDI>', 'warning', '\\u2069'],
        [1, '<U+2066 LRI>', 'warning', '\\u2066'],
        [2, '<U+202D LRO>', 'error', '\\u202D'],
        [2, '<U+202C PDF>', 'error', '\\u202C'],
      ])
      for (const f of r.findings) {
        expect(f.snippet).not.toMatch(/[\u202A-\u202E\u2066-\u2069\u200E\u200F]/)
        expect(f.confidence).toBe('certain')
      }
      expect(r.findings[0]?.snippet).toContain('<U+202E>')
    }
  })

  test('AUD-38 mixed digit systems: Arabic-Indic, Extended and Latin digits in one number', () => {
    const r = auditMemory({
      'd.ts': [
        "const a = '٢٠٢4'", // contiguous: Arabic-Indic + Latin
        "const b = '۴۵٦'", // contiguous: Extended + Arabic-Indic (look-alikes)
        "const c = '١٢٫5'", // joined by the Arabic decimal separator
        "const d = '2024/٠٥/٠١'",
        "const ok1 = '٢٠٢٤ (2024)'",
        "const ok2 = /[0-9٠-٩۰-۹]/",
        "const ok3 = '0123456789٠١٢٣٤٥٦٧٨٩'",
        "const ok4 = '١٢٣٫٤٥ و ۱۲۳'",
        "const ok5 = 'اللَّهُمَّ ١٢ ـــ 12'",
      ].join('\n'),
    })
    expect(r.findings.map((f) => [f.line, f.ruleId, f.match, f.confidence])).toEqual([
      [1, 'HZ-SRC-002', '٢٠٢4', 'likely'],
      [2, 'HZ-SRC-002', '۴۵٦', 'likely'],
      [3, 'HZ-SRC-002', '١٢٫5', 'review'],
      [4, 'HZ-SRC-002', '2024/٠٥/٠١', 'review'],
    ])
    expect(r.findings[1]?.note?.en).toContain('Extended Arabic-Indic')
  })
})

describe('helpers', () => {
  test('AUD-39 the fallback lexer keeps comments, strings, templates and regex literals out of the code view', () => {
    const source = "const a = 'x // y'; // parseFloat(v)\nconst b = `t ${fn('}')} u`; /* Number(v) */ const re = /[/]\\d+/g; const c = a / b / 2\nconst d = <p>don't parseFloat(v) here</p>"
    const lx = lexJs(source)
    expect(lx.masked.length).toBe(source.length)
    expect(lx.masked).not.toContain('Number(v)')
    expect(lx.masked.split('\n')[0]).not.toContain('parseFloat')
    expect(lx.masked).toContain('a / b / 2')
    expect(lx.literals.filter((l) => l.kind === 'regex').map((l) => source.slice(l.start, l.end))).toEqual(['/[/]\\d+/g'])
    expect(lx.templates.map((t) => t.exprs.map((e) => source.slice(e.start, e.end)))).toEqual([["fn('}')"]])
    expect(lx.masked.split('\n')[2]).toContain("don't parseFloat(v) here")
    expect(() => lexJs('`unterminated ${ { ')).not.toThrow()
    expect(() => lexJs("'unterminated")).not.toThrow()
  })

  test('AUD-40 input likeness is name- and shape-based; truncation for display never splits tashkeel or a surrogate pair', () => {
    expect(inputLikeness('e.target.value')).toBe('strong')
    expect(inputLikeness('(event.currentTarget.value ?? "").trim()')).toBe('strong')
    expect(inputLikeness("document.querySelector('#qty').value")).toBe('strong')
    expect(inputLikeness('option.value')).toBe('weak')
    expect(inputLikeness('searchQuery')).toBe('weak')
    expect(inputLikeness('row.id')).toBeNull()
    expect(inputLikeness("'12'")).toBeNull()
    const vocalised = 'اللَّهُمَّ إِنِّي أَسْأَلُكَ'
    for (let n = 1; n < vocalised.length; n++) {
      const cut = truncateForDisplay(vocalised, n)
      expect(cut.endsWith('\u2026')).toBe(true)
      // The character after the cut is never a combining mark: the cut is on a letter boundary.
      expect(/\p{M}/u.test(vocalised[cut.length - 1] ?? 'x')).toBe(false)
    }
    expect(truncateForDisplay('ab😀cd', 3)).toBe('ab\u2026')
    expect(truncateForDisplay('كلمة', 10)).toBe('كلمة')
    expect(truncateForDisplay('كـــتاب طويل جدًا', 4)).toBe('كـــ\u2026') // tatweel is a letter-like extender, kept
  })
})
