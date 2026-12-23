// Reviewer's tests: inputs the first test suite did not try. Each one failed before the fix named in its comment,
// except the symmetry, fuzz and encoding checks, which pin behaviour that was already right.
import { describe, expect, test } from 'vitest'
import { applyEdits, fix, formatJson, formatText, lineDiff, toSarif, type AuditOptions, type Finding } from '../src/index.ts'
import { globToRegExp, parseGitignore } from '../src/files.ts'
import { hash16 } from '../src/text.ts'
import { auditMemory, fixture, mulberry32 } from './helpers.ts'

const fixMemory = (files: Record<string, string>, options: AuditOptions = {}) =>
  fix('.', { root: fixture('shadcn-tailwind'), config: false, baseline: false, files, ...options })
const brief = (findings: readonly Finding[]): string[] => findings.map((f) => `${f.line}:${f.column} ${f.ruleId}${f.fix ? ' fix' : ''} ${f.match}`)

const LRI = '\u2066'
const RLI = '\u2067'
const PDI = '\u2069'

/**
 * A strict reader of the unified diff format: every hunk must sit after the previous one, its counts must match its
 * body, its context and removed lines must equal the file, and a missing final line break must be marked.
 */
function applyUnified(before: string, diff: string): string {
  const pieces = before.split('\n')
  const endsWithBreak = pieces[pieces.length - 1] === ''
  const lines = endsWithBreak ? pieces.slice(0, -1) : pieces
  const d = diff.split('\n')
  if (d[d.length - 1] === '') d.pop()
  expect(d[0]).toMatch(/^--- a\//)
  expect(d[1]).toMatch(/^\+\+\+ b\//)
  const out = [...lines]
  let lastEnd = 0
  let i = 2
  while (i < d.length) {
    const header = /^@@ -(\d+),(\d+) \+(\d+),(\d+) @@$/.exec(d[i] as string)
    expect(header, `hunk header: ${d[i]}`).not.toBeNull()
    const [start, oldCount, newStart, newCount] = (header as RegExpExecArray).slice(1).map(Number) as [number, number, number, number]
    expect(start).toBe(newStart)
    expect(start, 'hunks must not overlap').toBeGreaterThan(lastEnd)
    i++
    const oldLines: string[] = []
    const newLines: string[] = []
    while (i < d.length && !(d[i] as string).startsWith('@@')) {
      const l = d[i] as string
      if (l.startsWith('\\')) {
        expect(l).toBe('\\ No newline at end of file')
        // Only the last line of a file without a final line break may carry the marker.
        expect(endsWithBreak).toBe(false)
        expect(start + oldLines.length - 1).toBe(lines.length)
      } else if (l.startsWith(' ')) {
        oldLines.push(l.slice(1))
        newLines.push(l.slice(1))
      } else if (l.startsWith('-')) oldLines.push(l.slice(1))
      else if (l.startsWith('+')) newLines.push(l.slice(1))
      else throw new Error(`unexpected diff line: ${JSON.stringify(l)}`)
      i++
    }
    expect(oldLines.length).toBe(oldCount)
    expect(newLines.length).toBe(newCount)
    expect(lines.slice(start - 1, start - 1 + oldCount)).toEqual(oldLines)
    if (!endsWithBreak && start - 1 + oldCount === lines.length) expect(diff).toContain('\\ No newline at end of file')
    out.splice(start - 1, oldCount, ...newLines)
    lastEnd = start - 1 + oldCount
  }
  return out.join('\n') + (endsWithBreak ? '\n' : '')
}

describe('--fix must not change what is on screen today', () => {
  test('AUD-67 a sheet that declares direction: rtl is reported but never rewritten; a left-to-right sheet still is', () => {
    // Before: text-align: right became `end`, which is the LEFT side under direction: rtl — the page was mirrored.
    const rtl = 'body { direction: rtl; }\n.title { text-align: right; float: right; margin-left: 20px; border-top-left-radius: 4px }\n'
    const r = auditMemory({ 'legacy.css': rtl })
    expect(brief(r.findings)).toEqual([
      '1:8 HZ-CSS-017 direction: rtl',
      '2:10 HZ-CSS-005 text-align: right',
      '2:29 HZ-CSS-006 float: right',
      '2:43 HZ-CSS-001 margin-left',
      '2:62 HZ-CSS-007 border-top-left-radius',
    ])
    expect(r.summary.fixable).toBe(0)
    const fixed = fixMemory({ 'legacy.css': rtl })
    expect(fixed.totalEdits).toBe(0)
    expect(fixed.diff).toBe('')
    // Upper case and !important do not hide the declaration.
    expect(auditMemory({ 'a.scss': '.x { DIRECTION: RTL !important; .y { padding-left: 1px } }\n' }).summary.fixable).toBe(0)
    // direction: ltr pins an element left to right, where start is left: the rename is still exact.
    const ltr = '.phone { direction: ltr; text-align: left; }\n'
    expect(fixMemory({ 'a.css': ltr }).files[0]?.after).toBe('.phone { direction: ltr; text-align: start; }\n')
    // One sheet's declaration does not stop another sheet.
    expect(fixMemory({ 'rtl.css': rtl, 'ok.css': '.a { margin-left: 1px }\n' }).files.map((f) => f.file)).toEqual(['ok.css'])
  })

  test('AUD-68 @page margins, Sass nested properties and Less @{} interpolation are neither misreported nor rewritten', () => {
    // @page: the sides are the sides of the paper. Before: margin-left was rewritten to margin-inline-start.
    const page = '@page { margin-left: 2cm; margin-right: 1cm }\n@page :left { margin-left: 3cm; @top-left { text-align: left } }\n.a { margin-left: 1px }\n'
    expect(brief(auditMemory({ 'print.css': page }).findings)).toEqual(['3:6 HZ-CSS-001 fix margin-left'])
    expect(fixMemory({ 'print.css': page }).files[0]?.after).toBe(page.replace('.a { margin-left', '.a { margin-inline-start'))

    // Sass nested properties: `left` inside `margin: { … }` is margin-left, not the offset `left`.
    // Before: reported as HZ-CSS-003 with the wrong suggestion inset-inline-start.
    const nested = '.a { margin: { left: 1px; right: 2px; } border: { left: 1px solid; } position: absolute; left: 4px; }\n'
    expect(brief(auditMemory({ 'a.scss': nested }).findings)).toEqual([`1:${nested.lastIndexOf('left') + 1} HZ-CSS-003 left`])
    // A pseudo-class selector is not a property namespace.
    expect(brief(auditMemory({ 'b.scss': '.a { &:hover { left: 4px } a:focus { right: 1px } }\n' }).findings).map((s) => s.split(' ')[1])).toEqual(['HZ-CSS-003', 'HZ-CSS-003'])

    // Less @{var} in a selector: before, its braces opened and closed a block of their own, the rule that followed
    // lost its selector, and a utility that names its side (or a [dir] rule) lost its protection and was rewritten.
    const less = '.float-left-@{bp} { float: left; }\n.b { color: red; margin-@{side}: 1px; margin-left: 2px }\n'
    expect(brief(auditMemory({ 'a.less': less }).findings)).toEqual(['2:39 HZ-CSS-001 fix margin-left'])
    expect(fixMemory({ 'a.less': less }).files[0]?.after).toBe(less.replace('margin-left', 'margin-inline-start'))
    const scoped = '[dir="rtl"] .col-@{n} { margin-left: 0 }\n.col { margin-left: 4px }\n'
    expect(brief(auditMemory({ 'b.less': scoped }).findings)).toEqual(['2:8 HZ-CSS-001 margin-left'])
  })

  test('AUD-69 seed 6901, 600 generated edits: the dry-run diff is a valid unified diff that reproduces the fixed file', () => {
    // Before: two changes one line apart produced overlapping hunks that `git apply` rejects, and a file without a
    // final line break had no "\ No newline at end of file" marker.
    const sheet = '.a {\n  margin-left: 1px;\n  color: red;\n  margin-right: 1px;\n}\n'
    const fixed = fixMemory({ 'a.css': sheet })
    expect(fixed.diff).toBe(
      '--- a/a.css\n+++ b/a.css\n@@ -1,5 +1,5 @@\n .a {\n-  margin-left: 1px;\n+  margin-inline-start: 1px;\n   color: red;\n-  margin-right: 1px;\n+  margin-inline-end: 1px;\n }\n',
    )
    expect(applyUnified(sheet, fixed.diff)).toBe(fixed.files[0]?.after)

    const noEol = '.a { float: left }\n.b { color: blue }\n.c { text-align: right }'
    const fixedNoEol = fixMemory({ 'a.css': noEol })
    expect(fixedNoEol.diff).toBe(
      '--- a/a.css\n+++ b/a.css\n@@ -1,3 +1,3 @@\n-.a { float: left }\n+.a { float: inline-start }\n .b { color: blue }\n-.c { text-align: right }\n\\ No newline at end of file\n+.c { text-align: end }\n\\ No newline at end of file\n',
    )
    expect(applyUnified(noEol, fixedNoEol.diff)).toBe(fixedNoEol.files[0]?.after)
    // The final context line of a file without a line break is marked too.
    expect(lineDiff('f', 'a\nb', 'A\nb')).toBe('--- a/f\n+++ b/f\n@@ -1,2 +1,2 @@\n-a\n+A\n b\n\\ No newline at end of file\n')
    // A change on the last line of a file that ends with a line break has no phantom empty context line.
    expect(lineDiff('f', 'a\nb\n', 'a\nB\n')).toBe('--- a/f\n+++ b/f\n@@ -1,2 +1,2 @@\n a\n-b\n+B\n')
    expect(lineDiff('f', 'same\n', 'same\n')).toBe('')
    expect(lineDiff('f', '', '')).toBe('')

    const random = mulberry32(6901)
    let hunksSeen = 0
    for (let n = 0; n < 600; n++) {
      const count = 1 + Math.floor(random() * 14)
      const eol = random() < 0.3 ? '\r\n' : '\n'
      const lines: string[] = []
      const changed: string[] = []
      for (let k = 0; k < count; k++) {
        const text = ['', 'x', '  margin-left: 1px;', '}', 'نَصٌّ عربي', '@@ -1,1 +1,1 @@', '-minus', '+plus', '\\ slash'][Math.floor(random() * 9)] as string
        lines.push(text)
        changed.push(random() < 0.35 ? text + '!' : text)
      }
      const tail = random() < 0.5 ? eol : ''
      // A file cannot end in an empty line that has no line break: that is the same text as one line fewer.
      if (tail === '' && lines[count - 1] === '') lines[count - 1] = changed[count - 1] = 'x'
      const before = lines.join(eol) + tail
      const after = changed.join(eol) + tail
      const diff = lineDiff('g.css', before, after)
      if (before === after) {
        expect(diff).toBe('')
        continue
      }
      hunksSeen += diff.split('\n').filter((l) => /^@@ -\d+,\d+ \+\d+,\d+ @@$/.test(l)).length
      expect(applyUnified(before, diff), JSON.stringify({ before, after })).toBe(after)
    }
    expect(hunksSeen).toBeGreaterThan(600)
  })

  test('AUD-70 --fix keeps a byte order mark and CRLF line breaks, and is idempotent on its own output', () => {
    const source = '\uFEFF.a {\r\n  margin-left: 2px;\r\n  text-align: left;\r\n}\r\n'
    const first = fixMemory({ 'a.css': source })
    const after = first.files[0]?.after as string
    expect(after).toBe('\uFEFF.a {\r\n  margin-inline-start: 2px;\r\n  text-align: start;\r\n}\r\n')
    expect(fixMemory({ 'a.css': after }).totalEdits).toBe(0)
    // Positions are reported as an editor shows them: the mark is not a column.
    expect(brief(auditMemory({ 'b.css': '\uFEFF.a { margin-left: 2px }\n' }).findings)).toEqual(['1:7 HZ-CSS-001 fix margin-left'])
    // Stale or overlapping edits are dropped, never applied on top of each other.
    expect(applyEdits('abcdef', [{ start: 1, end: 3, text: 'X' }, { start: 2, end: 4, text: 'Y' }, { start: 5, end: 99, text: 'Z' }, { start: 4, end: 3, text: 'W' }])).toEqual({ text: 'abYef', applied: 1 })
  })
})

describe('suppression comments', () => {
  test('AUD-71 words in a reason written without "--" never widen a suppression, and "all" counts only in first place', () => {
    // Before: the word "css" in the sentence was read as the area CSS and hid the float finding as well.
    const one = auditMemory({ 'a.css': '/* hayzo-audit-disable-next-line HZ-CSS-001 legacy css kept, see src dir */\n.a { margin-left: 1px; float: left }\n' })
    expect(brief(one.findings)).toEqual(['2:24 HZ-CSS-006 fix float: left'])
    expect(one.summary).toMatchObject({ suppressed: 1, suppressedWithoutReason: 0 })
    // Before: "all" anywhere in the sentence suppressed every rule.
    const two = auditMemory({ 'a.css': '/* hayzo-audit-disable-next-line HZ-CSS-006 all floats here are charts */\n.a { margin-left: 1px; float: left }\n' })
    expect(brief(two.findings)).toEqual(['2:6 HZ-CSS-001 fix margin-left'])
    // A sentence with no selector suppresses nothing.
    const three = auditMemory({ 'a.css': '/* hayzo-audit-disable-next-line because the css dir is legacy */\n.a { margin-left: 1px }\n' })
    expect(three.summary.suppressed).toBe(0)
    // Still supported: several selectors, an area, `all`, an empty list, and every comment syntax.
    const four = auditMemory({
      'a.css': '/* hayzo-audit-disable-next-line HZ-CSS-001, hz-css-006 */\n.a { margin-left: 1px; float: left; text-align: left }\n/* hayzo-audit-disable-next-line */\n.b { margin-left: 1px }\n/* hayzo-audit-disable-next-line HZ-CSS */\n.c { float: left }\n',
      'b.tsx': 'export const A = () => (\n  <div>\n    {/* hayzo-audit-disable-next-line all */}\n    <p className="ml-2 text-left" />\n    {/* hayzo-audit-disable-next-line HZ-TW-001 */}\n    <p className="ml-2 text-left" />\n  </div>\n)\n',
      'c.html': '<html lang="en" dir="ltr"><body>\n<!-- hayzo-audit-disable-next-line HZ-NUM-001 -->\n<input type="number">\n</body></html>\n',
    })
    expect(four.findings.map((f) => `${f.file}:${f.line} ${f.ruleId}`)).toEqual(['a.css:2 HZ-CSS-005', 'b.tsx:6 HZ-TW-004'])
    expect(four.summary).toMatchObject({ suppressed: 8, suppressedWithoutReason: 8 })
  })
})

describe('bidi safety of the report', () => {
  test('AUD-72 suggestions, notes and file names that carry direction controls are printed as visible code points', () => {
    // Before: the suggestion for a class with an arbitrary value, the note that quotes a lang value and a hostile
    // file name reached the report with a raw U+202E.
    const result = auditMemory({
      'a.tsx': 'export const A = () => <div className="ml-[\u202E3px] p-2" />\n',
      'index.html': '<html lang="ar-\u202EEG"><body></body></html>\n',
      'x\u202Egnp.css': '.a { margin-left: 2px }\n',
      'pages/\u2067y\u2069.css': '.a { padding-left: 2px }\n',
    })
    const tw = result.findings.find((f) => f.ruleId === 'HZ-TW-001') as Finding
    expect([tw.match, tw.suggestion]).toEqual(['ml-[<U+202E>3px]', 'ms-[<U+202E>3px]'])
    const dir = result.findings.find((f) => f.ruleId === 'HZ-DIR-003') as Finding
    expect(dir.note?.en).toContain('lang="ar-<U+202E>EG"')
    expect(dir.note?.ar).toContain('lang="ar-<U+202E>EG"')
    for (const f of result.findings) {
      expect(`${f.match}${f.suggestion ?? ''}${f.note?.ar ?? ''}${f.note?.en ?? ''}${f.snippet}`, f.ruleId).not.toMatch(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/)
    }
    const en = formatText(result, { lang: 'en', maxPerRule: 0 })
    expect(en).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/)
    expect(en).toContain('x<U+202E>gnp.css:1:6')
    expect(en).toContain('pages/<U+2067>y<U+2069>.css:1:6')
    const ar = formatText(result, { lang: 'ar', maxPerRule: 0 })
    expect(ar).not.toMatch(/[\u202A-\u202E]/)
    for (const line of ar.split('\n')) {
      // Only the report's own isolates remain, and they are balanced and properly nested on every line.
      let depth = 0
      for (const ch of line) {
        if (ch === LRI || ch === RLI) depth++
        else if (ch === PDI) depth--
        expect(depth, line).toBeGreaterThanOrEqual(0)
      }
      expect(depth, line).toBe(0)
      expect(line).not.toContain('\u2068')
    }
    // Machine formats keep the real path (a consumer needs it), and SARIF percent-encodes it.
    const sarif = JSON.stringify(toSarif(result))
    expect(sarif).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/)
    expect(sarif).toContain('x%E2%80%AEgnp.css')
    expect((JSON.parse(formatJson(result)) as { findings: Finding[] }).findings.some((f) => f.file === 'x\u202Egnp.css')).toBe(true)
  })

  test('AUD-73 SARIF locations are valid relative URI references for names with #, ?, spaces, brackets and Arabic letters', () => {
    // Before: `#` and `?` were left as they are, so the rest of the name became a fragment or a query.
    const result = auditMemory({
      'app/[id]/page #1?.css': '.a { margin-left: 1px }\n',
      'صفحات/الرئيسية.css': '.a { margin-left: 1px }\n',
    })
    const uris = (toSarif(result) as { runs: { results: { locations: { physicalLocation: { artifactLocation: { uri: string } } }[] }[] }[] }).runs[0]?.results.map(
      (r) => r.locations[0]?.physicalLocation.artifactLocation.uri as string,
    ) as string[]
    expect(uris).toEqual(['app/%5Bid%5D/page%20%231%3F.css', '%D8%B5%D9%81%D8%AD%D8%A7%D8%AA/%D8%A7%D9%84%D8%B1%D8%A6%D9%8A%D8%B3%D9%8A%D8%A9.css'])
    for (const uri of uris) {
      expect(uri).toMatch(/^[A-Za-z0-9\-._~%/!$&'()*+,;=:@]+$/)
      expect(result.findings.map((f) => f.file)).toContain(decodeURIComponent(uri))
    }
  })
})

describe('digits, document element and ignore patterns', () => {
  test('AUD-74 mixed digit systems are found in hyphenated dates and phone numbers, and range tables are still left alone', () => {
    // Before: any run that contained a hyphen was skipped, so a date such as 2024-١٢-٠١ was never reported.
    const r = auditMemory({
      'a.ts': [
        'export const a = "2024-١٢-٠١"',
        'export const b = "010-١٢٣٤-5678"',
        'export const c = "۱۴۰۳-05-۱۲"',
        'export const digits = "0-9٠-٩۰-۹"',
        'export const re = /^[0-9٠-٩۰-۹]+$/',
        'export const d = "2024-12-01"',
        'export const e = "٢٠٢٤-١٢-٠١"',
        'export const f = "١٢٣-456"',
        'export const g = "السعر ١٢٫٥٠ أو 12.50"',
        'export const h = "١2٣"',
        '',
      ].join('\n'),
    }, { rules: ['HZ-SRC-002'] })
    expect(brief(r.findings)).toEqual([
      '1:19 HZ-SRC-002 2024-١٢-٠١',
      '2:19 HZ-SRC-002 010-١٢٣٤-5678',
      '3:19 HZ-SRC-002 ۱۴۰۳-05-۱۲',
      '8:19 HZ-SRC-002 ١٢٣-456',
      '10:19 HZ-SRC-002 ١2٣',
    ])
    expect(r.findings.map((f) => f.confidence)).toEqual(['review', 'review', 'review', 'review', 'likely'])
  })

  test('AUD-75 <HTML LANG="AR"> in an HTML file is the document element whatever its letter case', () => {
    // Before: only the lower-case spelling was recognised, so an upper-case page was never checked.
    const upper = auditMemory({ 'index.html': '<!DOCTYPE HTML>\n<HTML LANG="AR">\n<BODY></BODY>\n</HTML>\n' })
    expect(upper.findings.map((f) => `${f.line}:${f.column} ${f.ruleId} ${f.severity}`)).toEqual(['2:1 HZ-DIR-003 error'])
    expect(auditMemory({ 'index.html': '<Html>\n</Html>\n' }).findings.map((f) => f.ruleId)).toEqual(['HZ-DIR-002', 'HZ-DIR-003'])
    expect(auditMemory({ 'index.html': '<HTML lang="ar" DIR="rtl"></HTML>\n' }).findings).toEqual([])
    // In JSX the name is case-sensitive: <HTML> is somebody's component, <html> and next/document's <Html> are not.
    for (const jsMode of ['ast', 'regex'] as const) {
      const jsx = auditMemory({ 'layout.tsx': 'export const A = () => <HTML><p /></HTML>\nexport const B = () => <html><body /></html>\n' }, { jsMode })
      expect(jsx.findings.map((f) => `${f.line} ${f.ruleId}`), jsMode).toEqual(['2 HZ-DIR-002', '2 HZ-DIR-003'])
    }
  })

  test('AUD-76 a negated character class in .gitignore and in config globs means "any character but these", as git reads it', () => {
    // Before: `[!b]` was translated to a class that matches `!` or `b`, the opposite of git.
    const [rule] = parseGitignore('src/[!b].css\n', '/repo')
    expect(rule?.re.test('src/c.css')).toBe(true)
    expect(rule?.re.test('src/b.css')).toBe(false)
    expect(rule?.re.test('src/!.css')).toBe(true)
    expect(globToRegExp('gen[!0-9].css').test('lib/genx.css')).toBe(true)
    expect(globToRegExp('gen[!0-9].css').test('lib/gen7.css')).toBe(false)
    expect(globToRegExp('gen[0-9].css').test('lib/gen7.css')).toBe(true)
    expect(globToRegExp('a[b!].css').test('a!.css')).toBe(true) // `!` is literal when it is not first
  })
})

describe('long lines and large inputs', () => {
  test('AUD-77 a one-line minified sheet and a one-line bundle with thousands of findings are audited within 10 s each', () => {
    // Before: every finding re-normalised and re-hashed its whole line, so 300 KB on one line took about 25 s and
    // 900 KB about 220 s. Measured after the fix on the review machine: well under one second each.
    let css = ''
    for (let i = 0; css.length < 400 * 1024; i++) css += `.c${i}{margin-left:${i % 7}px;padding-right:4px;color:#333;float:left;text-align:right;line-height:1.2}`
    let js = ''
    for (let i = 0; js.length < 400 * 1024; i++) js += `function f${i}(e){var price=parseFloat(e.target.value);return h("div",{className:"ml-2 pr-4 text-left"},price.toFixed(2)+" items")};`
    // 20,000 terms: with every node reading its whole left side this took about 26 s; bounded, under 1 s.
    let chain = 'export const s = a0'
    for (let i = 1; i < 20000; i++) chain += ` + a${i} + " items "`
    for (const [name, text, jsMode, least] of [
      ['vendor.css', css, 'auto', 15000],
      ['bundle.js', js, 'ast', 10000],
      ['bundle.js', js, 'regex', 10000],
      ['chain.ts', chain, 'ast', 0],
      ['chain.ts', chain, 'regex', 0],
    ] as const) {
      const started = performance.now()
      const r = auditMemory({ [name]: text }, { jsMode })
      const elapsed = performance.now() - started
      expect(r.skipped, name).toEqual([])
      expect(r.summary.total, name).toBeGreaterThanOrEqual(least)
      expect(elapsed, `${name} ${jsMode}: ${Math.round(elapsed)} ms`).toBeLessThan(10000)
    }
    // The regex fallback blanks comments to spaces; a long commented-out block must not make its patterns backtrack.
    const commented = 'export const a = b\n' + '// const old = parseFloat(input.value) + count + " items"\n'.repeat(4000) + 'export const c = +d\n'
    const started = performance.now()
    expect(auditMemory({ 'old.js': commented }, { jsMode: 'regex' }).findings).toEqual([])
    expect(performance.now() - started).toBeLessThan(10000)
  }, 90000)

  test('AUD-78 fingerprints keep their documented form: rule, file, normalised line text and occurrence index', () => {
    // The speed-up above must not invalidate a baseline that an adopter has already committed.
    const r = auditMemory({ 'src/a.css': '.a {\n\t margin-left:   1px;  \n}\n.b {\n  margin-left: 1px;\n  margin-left: 1px; padding-left: 2px\n}\n' })
    expect(r.findings.map((f) => [f.ruleId, f.line, f.fingerprint])).toEqual([
      ['HZ-CSS-001', 2, hash16('HZ-CSS-001\u0000src/a.css\u0000margin-left: 1px;\u00000')],
      ['HZ-CSS-001', 5, hash16('HZ-CSS-001\u0000src/a.css\u0000margin-left: 1px;\u00001')],
      ['HZ-CSS-001', 6, hash16('HZ-CSS-001\u0000src/a.css\u0000margin-left: 1px; padding-left: 2px\u00000')],
      ['HZ-CSS-002', 6, hash16('HZ-CSS-002\u0000src/a.css\u0000margin-left: 1px; padding-left: 2px\u00000')],
    ])
    expect(new Set(r.findings.map((f) => f.fingerprint)).size).toBe(4)
    // Two findings of one rule on one line differ by the occurrence index only.
    const same = auditMemory({ 'b.css': '.a{margin-left:1px}.b{margin-left:1px}\n' })
    expect(same.findings.map((f) => f.fingerprint)).toEqual([
      hash16('HZ-CSS-001\u0000b.css\u0000.a{margin-left:1px}.b{margin-left:1px}\u00000'),
      hash16('HZ-CSS-001\u0000b.css\u0000.a{margin-left:1px}.b{margin-left:1px}\u00001'),
    ])
  })

  test('AUD-79 on a long line the code frame quotes a window around the finding and underlines the match itself', () => {
    // Before: the quote was always the first 240 characters, and the caret sat under the trailing ellipsis.
    const line = '.a{color:red}'.repeat(40) + '.b{margin-left:1px}' + '.c{color:blue}'.repeat(40)
    const r = auditMemory({ 'v.css': line + '\n.d { margin-left: 2px }\n' })
    const [far, near] = r.findings as [Finding, Finding]
    expect(far.column).toBe(524)
    expect(far.snippetStart).toBe(464)
    expect(far.snippet.startsWith('\u2026')).toBe(true)
    expect(far.snippet.length).toBeLessThanOrEqual(242)
    expect(far.snippet.slice(1 + far.column - (far.snippetStart as number), 1 + far.endColumn - (far.snippetStart as number))).toBe('margin-left')
    expect(near.snippetStart).toBeUndefined()
    expect(near.snippet).toBe('.d { margin-left: 2px }')
    const frame = formatText(r, { lang: 'en' }).split('\n')
    const quoted = frame.findIndex((l) => l.includes('\u2026:red}'))
    const caret = frame[quoted + 1] as string
    expect(caret.trimEnd().endsWith('^'.repeat(11))).toBe(true)
    expect((frame[quoted] as string).slice(caret.indexOf('^'), caret.lastIndexOf('^') + 1)).toBe('margin-left')

    // The window never starts between a letter and its tashkeel, or inside a surrogate pair.
    for (const filler of ['بَ', '😀']) {
      const padded = `/* ${filler.repeat(150)} */ .x{margin-left:1px}` + ' '.repeat(300)
      for (let shift = 0; shift < 4; shift++) {
        const f = auditMemory({ 'w.css': ' '.repeat(shift) + padded + '\n' }).findings[0] as Finding
        expect(f.snippetStart).toBeGreaterThan(1)
        const first = f.snippet[1] as string
        expect(/\p{M}/u.test(first), `${filler} shift ${shift}`).toBe(false)
        expect(/[\uDC00-\uDFFF]/.test(first), `${filler} shift ${shift}`).toBe(false)
        expect(f.snippet.slice(1 + f.column - (f.snippetStart as number), 1 + f.endColumn - (f.snippetStart as number))).toBe('margin-left')
      }
    }
  })
})

describe('symmetry, encodings and hostile input', () => {
  test('AUD-80 left and right are treated as mirror images: every left rule has a right twin with the mirrored suggestion', () => {
    const mirror = (s: string): string =>
      // A logical corner is block side then inline side; only the inline side mirrors.
      s.replace(/border-(start|end)-(start|end)-radius/g, (_m, block: string, inline: string) => `border-${block.toUpperCase()}-${inline === 'start' ? 'END' : 'START'}-radius`).replace(/left|right|start|end|\b(ml|mr|pl|pr|ms|me|ps|pe)-|-(l|r|s|e|tl|tr|bl|br|ss|se|es|ee)(?=-|$)/g, (m, sp: string | undefined, side: string | undefined) => {
        const swap: Record<string, string> = { left: 'right', right: 'left', start: 'end', end: 'start', ml: 'mr', mr: 'ml', pl: 'pr', pr: 'pl', ms: 'me', me: 'ms', ps: 'pe', pe: 'ps', l: 'r', r: 'l', s: 'e', e: 's', tl: 'tr', tr: 'tl', bl: 'br', br: 'bl', ss: 'se', se: 'ss', es: 'ee', ee: 'es' }
        if (sp !== undefined) return `${swap[sp]}-`
        if (side !== undefined) return `-${swap[side]}`
        return swap[m] as string
      }).replace(/START|END/g, (m) => m.toLowerCase())
    const css = ['margin-left: 1px', 'padding-left: 1px', 'scroll-margin-left: 1px', 'border-left: 1px solid', 'border-left-color: red', 'border-top-left-radius: 2px', 'border-bottom-left-radius: 2px', 'text-align: left', 'float: left', 'clear: left', 'left: 4px']
    for (const decl of css) {
      const l = auditMemory({ 'a.css': `.a { ${decl} }\n` }).findings
      const r = auditMemory({ 'a.css': `.a { ${mirror(decl)} }\n` }).findings
      expect(l.length, decl).toBe(1)
      expect(r.map((f) => [f.ruleId, f.suggestion, Boolean(f.fix)]), decl).toEqual(l.map((f) => [f.ruleId, mirror(f.suggestion as string), Boolean(f.fix)]))
      // The rewrite of the mirrored declaration is the mirror of the rewrite.
      const fl = fixMemory({ 'a.css': `.a { ${decl} }\n` }).files[0]?.after
      const fr = fixMemory({ 'a.css': `.a { ${mirror(decl)} }\n` }).files[0]?.after
      if (fl !== undefined) expect(fr, decl).toBe(mirror(fl).replace('.e {', '.a {'))
      else expect(fr).toBeUndefined()
    }
    const classes = ['ml-2', '-ml-px', 'pl-[3px]', 'scroll-ml-4', 'left-0', 'text-left', 'rounded-l-md', 'rounded-tl', 'rounded-bl-lg', 'border-l-2', 'float-left', 'clear-left', 'md:hover:ml-auto', '!pl-1']
    for (const cls of classes) {
      const l = auditMemory({ 'a.tsx': `export const A = () => <p className="${cls}" />\n` }).findings
      const r = auditMemory({ 'a.tsx': `export const A = () => <p className="${mirror(cls)}" />\n` }).findings
      expect(l.length, cls).toBe(1)
      expect(l[0]?.suggestion, cls).toBeDefined()
      expect(r.map((f) => [f.ruleId, f.suggestion]), cls).toEqual(l.map((f) => [f.ruleId, mirror(f.suggestion as string)]))
    }
    for (const key of ['marginLeft', 'paddingLeft', 'borderLeftWidth', 'borderTopLeftRadius']) {
      const twin = key.replace('Left', 'Right')
      const l = auditMemory({ 'a.tsx': `export const s = { ${key}: 4 }\n` }).findings
      const r = auditMemory({ 'a.tsx': `export const s = { ${twin}: 4 }\n` }).findings
      expect(l.map((f) => f.suggestion?.replace(/Start(?!.*Start)/, 'End')), key).toEqual(r.map((f) => f.suggestion))
      expect(l.length).toBe(1)
    }
  })

  test('AUD-81 empty, whitespace-only and non-BMP input: no findings from nothing, and columns count UTF-16 units in both modes', () => {
    const blank = auditMemory({ 'a.css': '', 'b.tsx': '   \n\n\t', 'c.html': '\n', 'd.vue': '', 'e.scss': '\uFEFF', 'f.ts': '\r\n\r\n' })
    expect(blank.findings).toEqual([])
    expect(blank.skipped).toEqual([])
    expect(blank.summary.filesScanned).toBe(6)
    expect(blank.summary.heuristicScore).toBe(100)
    for (const jsMode of ['ast', 'regex'] as const) {
      const r = auditMemory({
        'a.tsx': [
          'const face = "😀😀"; const n = parseFloat(e.target.value)',
          'const عدد = items.length; const m = `${عدد} عناصر`',
          'const s = "السِّعْرُ 10 000 ريال، ومـــرحـــبا ١٢ ٣٤٥"',
          'export const A = () => <p className="𝒳 ml-2">المجموع 1 000 000</p>',
          '',
        ].join('\n'),
      }, { jsMode })
      expect(brief(r.findings), jsMode).toEqual([
        '1:32 HZ-NUM-002 parseFloat(e.target.value)',
        '3:22 HZ-NUM-007 10 000',
        '3:48 HZ-NUM-007 ١٢ ٣٤٥',
        '4:41 HZ-TW-001 ml-2',
        '4:55 HZ-NUM-007 1 000 000', // the astral letter before it counts as two columns
      ])
      // The NBSP suggestion keeps every digit and only replaces the spaces.
      expect(r.findings.filter((f) => f.ruleId === 'HZ-NUM-007').map((f) => f.suggestion)).toEqual(['10\\u00A0000', '١٢\\u00A0٣٤٥', '1\\u00A0000\\u00A0000'])
    }
  })

  test('AUD-83 property names that every object inherits (toString, constructor, valueOf) are not style keys, CSS properties or icons', () => {
    // Before: the rule tables were read with table[name], so `toString: …` in any object literal was reported as
    // HZ-STY-001 with a function as its suggestion. Found by running the tool on this repository's packages.
    for (const jsMode of ['ast', 'regex'] as const) {
      const r = auditMemory({
        'model.ts': 'export const money = { toString: () => "", valueOf: () => 0, constructor: Object, hasOwnProperty: 1, isPrototypeOf: 2 }\n',
        'Box.tsx': 'import { constructor, toString as ToString } from "lucide-react"\nexport const A = () => <div sx={{ toString: 1, valueOf: 2, constructor: 3 }} style={{ hasOwnProperty: 4 }}><ToString /></div>\n',
        'a.scss': '.a { constructor: x; toString: y; valueOf: 1px; hasOwnProperty: none }\n',
      }, { jsMode })
      expect(brief(r.findings), jsMode).toEqual([])
      expect(r.skipped, jsMode).toEqual([])
    }
    // The real keys next to them are still found, with a string suggestion.
    const real = auditMemory({ 'a.tsx': 'export const s = { toString: 1, marginLeft: 4 }\nexport const B = () => <i sx={{ valueOf: 1, ml: 2 }} />\n' })
    expect(real.findings.map((f) => [f.ruleId, f.match, f.suggestion])).toEqual([
      ['HZ-STY-001', 'marginLeft', 'marginInlineStart'],
      ['HZ-STY-001', 'ml', 'marginInlineStart'],
    ])
  })

  test('AUD-82 seed 8201, 600 random inputs per file kind: no analyser error, valid positions, and the same answer twice', () => {
    const random = mulberry32(8201)
    const atoms = [
      '{', '}', '(', ')', '[', ']', '<', '>', '/', '*', '"', "'", '`', '${', '#{', '@{', ';', ':', ',', '.', '=', '+', '-', '?', '!', '\\', '\n', '\r\n', ' ', '\t',
      'margin-left', 'text-align: left', 'float', 'direction: rtl', '@page', '@media', 'url(', '/*', '*/', '//', '<!--', '-->', '<style>', '</style>', '<script>', '</script>',
      '<html', '<input type="number"', 'className="ml-2', 'class=', 'dir="rtl"', 'parseFloat(', 'e.target.value', '.toFixed(2)', 'price', 'count', ' items', 'new Date(', '.toLocaleString()',
      'import { ChevronRight } from "lucide-react"', 'styled.div`', 'hayzo-audit-disable-next-line', 'hayzo-audit-disable', 'hayzo-audit-enable', 'HZ-CSS-001', 'all', '--',
      'toString: 1,', 'constructor: x;', '{ valueOf: 2 }', 'sx={{ hasOwnProperty: 1 }}',
      'ك', 'تَ', 'ـ', '١', '۲', '3', '\u202E', '\u2066', '\u2069', '\u200F', '😀', '\uD83D', '\uDE00', '\uFEFF', '\u00A0', '/\\d+/.test(phone)', '=== 1 ?', "'s' : ''",
    ]
    const names = ['f.css', 'f.scss', 'f.less', 'f.tsx', 'f.js', 'f.html', 'f.vue', 'f.svelte', 'f.astro']
    let total = 0
    for (let n = 0; n < 600; n++) {
      let text = ''
      const length = Math.floor(random() * 60)
      for (let k = 0; k < length; k++) text += atoms[Math.floor(random() * atoms.length)]
      const name = names[n % names.length] as string
      for (const jsMode of ['ast', 'regex'] as const) {
        const a = auditMemory({ [name]: text }, { jsMode })
        expect(a.skipped, JSON.stringify(text)).toEqual([])
        const lines = text.split('\n')
        for (const f of a.findings) {
          expect(f.line >= 1 && f.line <= lines.length, JSON.stringify({ text, f })).toBe(true)
          expect(f.column >= 1 && f.column <= (lines[f.line - 1] as string).length + 1, JSON.stringify({ text, f })).toBe(true)
          expect(f.endLine > f.line || f.endColumn >= f.column, JSON.stringify({ text, f })).toBe(true)
          expect(f.fingerprint).toMatch(/^[0-9a-f]{16}$/)
          expect(typeof f.match).toBe('string')
          expect(['string', 'undefined']).toContain(typeof f.suggestion)
          expect(`${f.match}${f.snippet}${f.suggestion ?? ''}`).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/)
          if (f.fix) expect(/\.(?:css|scss|less)$/.test(f.file)).toBe(true)
        }
        const b = auditMemory({ [name]: text }, { jsMode })
        expect(b.findings).toEqual(a.findings)
        total += a.findings.length
        // The reports of any input can be produced.
        expect(formatText(a, { lang: 'ar' })).not.toMatch(/[\u202A-\u202E]/)
        expect(() => JSON.parse(formatJson(a))).not.toThrow()
        expect(() => JSON.stringify(toSarif(a))).not.toThrow()
        // The fixer never throws, never changes the number of lines, and its output has nothing left to fix.
        if (/\.(?:css|scss|less)$/.test(name) && jsMode === 'ast') {
          const fixed = fixMemory({ [name]: text })
          const after = fixed.files[0]?.after
          if (after !== undefined) {
            expect(after.split('\n').length).toBe(text.split('\n').length)
            expect(fixMemory({ [name]: after }).totalEdits, JSON.stringify({ text, after })).toBe(0)
          }
        }
      }
    }
    expect(total).toBeGreaterThan(300)
  }, 120000)
})
