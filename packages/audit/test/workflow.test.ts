import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { audit, AuditError, fix, writeBaseline } from '../src/index.ts'
import { globToRegExp, parseGitignore } from '../src/files.ts'
import { auditMemory, copyDir, fixture, ids, removeDir, tempProject } from './helpers.ts'

const temps: string[] = []
const project = (files: Record<string, string>): string => {
  const dir = tempProject(files)
  temps.push(dir)
  return dir
}
afterEach(() => {
  while (temps.length) removeDir(temps.pop() as string)
})

describe('suppression comments', () => {
  test('AUD-41 disable-next-line, disable-line, disable-file and disable/enable blocks suppress exactly the named rules', () => {
    const r = auditMemory({
      'a.css': [
        '/* hayzo-audit-disable-next-line HZ-CSS-001 -- chart legend is always left-to-right */',
        '.a { margin-left: 1px; padding-left: 2px }',
        '.b { margin-left: 3px } /* hayzo-audit-disable-line HZ-CSS-001 */',
        '.c { margin-left: 4px }',
        '/* hayzo-audit-disable HZ-CSS -- vendor block */',
        '.d { margin-left: 5px; float: left }',
        '/* hayzo-audit-enable */',
        '.e { float: left }',
      ].join('\n'),
      'b.tsx': [
        '// hayzo-audit-disable-file HZ-TW-001, HZ-TW-002 -- legacy screen, tracked in the baseline plan',
        'export const A = () => (',
        '  <div className="ml-2 pl-2 text-left">',
        '    {/* hayzo-audit-disable-next-line all -- demo of the wrong pattern */}',
        '    <input type="number" className="pr-1" />',
        '  </div>',
        ')',
      ].join('\n'),
      'c.html': '<!-- hayzo-audit-disable-next-line HZ-NUM-001 -- kiosk keypad only -->\n<input type="number">\n<input type="number">\n',
    })
    expect(r.findings.map((f) => `${f.file}:${f.line}:${f.ruleId}`)).toEqual([
      'a.css:2:HZ-CSS-002',
      'a.css:4:HZ-CSS-001',
      'a.css:8:HZ-CSS-006',
      'b.tsx:3:HZ-TW-004',
      'c.html:3:HZ-NUM-001',
    ])
    expect(r.summary.suppressed).toBe(9)
    expect(r.summary.suppressedWithoutReason).toBe(1) // the disable-line without "-- reason"
  })

  test('AUD-42 a suppression for one rule does not hide another rule on the same line, and an unknown id suppresses nothing', () => {
    const r = auditMemory({
      'a.css': '/* hayzo-audit-disable-next-line HZ-CSS-002 -- x */\n.a { margin-left: 1px }\n/* hayzo-audit-disable-next-line HZ-NOPE-999 -- x */\n.b { margin-left: 1px }\n',
    })
    expect(ids(r)).toEqual(['HZ-CSS-001', 'HZ-CSS-001'])
    expect(r.summary.suppressed).toBe(0)
  })
})

describe('baseline', () => {
  test('AUD-43 a recorded baseline hides old findings, survives moved lines, and still fails on a new or edited line', () => {
    const dir = project({
      'src/a.css': '.a { margin-left: 1px }\n.b { text-align: left }\n',
      'src/b.tsx': 'export const B = () => <input type="number" />\n',
    })
    const first = audit('.', { root: dir })
    expect(ids(first)).toEqual(['HZ-CSS-001', 'HZ-CSS-005', 'HZ-NUM-001'])
    expect(writeBaseline(path.join(dir, 'hayzo-audit-baseline.json'), first.findings)).toBe(3)

    const second = audit('.', { root: dir })
    expect(second.findings).toEqual([])
    expect(second.baselined.length).toBe(3)
    expect(second.summary.baselined).toBe(3)
    expect(second.summary.heuristicScore).toBe(100)

    // Lines move down, one new finding appears, one old line is edited.
    fs.writeFileSync(path.join(dir, 'src/a.css'), '/* header */\n\n.a { margin-left: 1px }\n.b { text-align: right }\n.c { padding-left: 2px }\n')
    const third = audit('.', { root: dir })
    expect(third.findings.map((f) => `${f.line}:${f.ruleId}`)).toEqual(['4:HZ-CSS-005', '5:HZ-CSS-002'])
    expect(third.baselined.map((f) => f.ruleId)).toEqual(['HZ-CSS-001', 'HZ-NUM-001'])

    // The baseline can be switched off.
    expect(audit('.', { root: dir, baseline: false }).findings.length).toBe(4)
  })

  test('AUD-44 two identical offending lines keep separate fingerprints, and a broken baseline file is a usage error', () => {
    const dir = project({ 'a.css': '.a { margin-left: 1px }\n.a { margin-left: 1px }\n' })
    const r = audit('.', { root: dir })
    expect(new Set(r.findings.map((f) => f.fingerprint)).size).toBe(2)
    writeBaseline(path.join(dir, 'hayzo-audit-baseline.json'), [r.findings[0]!])
    expect(audit('.', { root: dir }).findings.length).toBe(1)

    fs.writeFileSync(path.join(dir, 'hayzo-audit-baseline.json'), '{ not json')
    expect(() => audit('.', { root: dir })).toThrowError(AuditError)
    try {
      audit('.', { root: dir })
    } catch (e) {
      expect((e as AuditError).code).toBe('HZA-E006')
      expect((e as AuditError).fix.en).toContain('--update-baseline')
      expect((e as AuditError).fix.ar).toContain('--update-baseline')
    }
    expect(() => audit('.', { root: dir, baseline: 'missing.json' })).toThrowError(/HZA-E006/)
  })
})

describe('--fix', () => {
  test('AUD-45 the fixer rewrites only style sheets, never JS or HTML, and a second run changes nothing', () => {
    const dir = copyDir(fixture('plain-css-site'))
    temps.push(dir)
    const before = {
      html: fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
      js: fs.readFileSync(path.join(dir, 'js/main.js'), 'utf8'),
      css: fs.readFileSync(path.join(dir, 'css/site.css'), 'utf8'),
    }
    const dry = fix('.', { root: dir, dryRun: true })
    expect(dry.written).toBe(false)
    expect(dry.totalEdits).toBe(8)
    expect(fs.readFileSync(path.join(dir, 'css/site.css'), 'utf8')).toBe(before.css) // dry run writes nothing
    expect(dry.diff).toContain('--- a/css/site.css')
    expect(dry.diff).toContain('-  float: left;')
    expect(dry.diff).toContain('+  float: inline-start;')
    expect(dry.diff).toContain('+  border-start-start-radius: 6px;')
    expect(dry.diff).not.toContain('index.html')

    const applied = fix('.', { root: dir })
    expect(applied.written).toBe(true)
    expect(applied.files.map((f) => [f.file, f.edits])).toEqual([['css/site.css', 8]])
    const after = fs.readFileSync(path.join(dir, 'css/site.css'), 'utf8')
    expect(after).toBe(dry.files[0]?.after)
    expect(after.split('\n').length).toBe(before.css.split('\n').length)
    expect(fs.readFileSync(path.join(dir, 'index.html'), 'utf8')).toBe(before.html)
    expect(fs.readFileSync(path.join(dir, 'js/main.js'), 'utf8')).toBe(before.js)

    // Idempotent: nothing left to rewrite, and the judgement calls are still reported.
    const again = fix('.', { root: dir })
    expect(again.totalEdits).toBe(0)
    expect(again.diff).toBe('')
    expect(fs.readFileSync(path.join(dir, 'css/site.css'), 'utf8')).toBe(after)
    const rest = audit('css', { root: dir }).findings.map((f) => f.ruleId)
    expect(rest).not.toContain('HZ-CSS-001')
    expect(rest).toContain('HZ-CSS-003')
    expect(rest).toContain('HZ-CSS-008')
    expect(audit('css', { root: dir }).summary.fixable).toBe(0)
  })

  test('AUD-46 the fixer leaves a sheet with [dir] overrides alone and never duplicates an existing logical property', () => {
    const dir = project({
      'overrides.css': '.a { margin-left: 8px }\n[dir="rtl"] .a { margin-left: 0; margin-right: 8px }\n',
      'twin.css': '.b { margin-left: 8px; margin-inline-start: 8px; padding-left: 2px }\n',
      'important.scss': '.c { text-align: LEFT !important; .d { float: right; } }\n',
      'Card.tsx': 'const C = styled.div`\n  margin-left: 4px;\n`\n',
      'page.vue': '<template><p class="x">x</p></template>\n<style>\n.x { padding-right: 4px }\n</style>\n',
    })
    const r = fix('.', { root: dir })
    expect(r.files.map((f) => f.file)).toEqual(['important.scss', 'twin.css'])
    expect(fs.readFileSync(path.join(dir, 'overrides.css'), 'utf8')).toContain('.a { margin-left: 8px }')
    expect(fs.readFileSync(path.join(dir, 'twin.css'), 'utf8')).toBe('.b { margin-left: 8px; margin-inline-start: 8px; padding-inline-start: 2px }\n')
    expect(fs.readFileSync(path.join(dir, 'important.scss'), 'utf8')).toBe('.c { text-align: start !important; .d { float: inline-end; } }\n')
    expect(fs.readFileSync(path.join(dir, 'Card.tsx'), 'utf8')).toContain('margin-left: 4px;')
    expect(fs.readFileSync(path.join(dir, 'page.vue'), 'utf8')).toContain('padding-right: 4px')
    // Still reported, just not rewritten.
    expect(audit('overrides.css', { root: dir }).findings.map((f) => [f.ruleId, Boolean(f.fix)])).toEqual([['HZ-CSS-001', false]])
  })
})

describe('files and configuration', () => {
  test('AUD-47 .gitignore (nested, negated, anchored), dependency and build folders, and test files are skipped', () => {
    const bad = '.a { margin-left: 1px }\n'
    const dir = project({
      '.gitignore': '# comment\ngenerated/\n*.gen.css\n/only-root.css\n!keep.gen.css\nlogs/**/*.css\n',
      'src/app.css': bad,
      'src/only-root.css': bad,
      'only-root.css': bad,
      'src/x.gen.css': bad,
      'src/keep.gen.css': bad,
      'generated/out.css': bad,
      'src/generated/out.css': bad,
      'logs/a/b/c.css': bad,
      'node_modules/pkg/index.css': bad,
      'dist/app.css': bad,
      '.next/static/a.css': bad,
      'src/vendor.min.css': bad,
      'src/nested/.gitignore': 'secret.css\n',
      'src/nested/secret.css': bad,
      'src/nested/open.css': bad,
      'src/Button.test.tsx': 'export const t = <div className="ml-2" />\n',
      'src/Button.stories.tsx': 'export const s = <div className="ml-2" />\n',
      'src/__tests__/a.tsx': 'export const t = <div className="ml-2" />\n',
      'src/types.d.ts': 'declare const x: { marginLeft: number }\n',
      'notes.txt': 'margin-left',
      'style.sass': '.a\n  margin-left: 1px\n',
    })
    const r = audit('.', { root: dir })
    expect(r.findings.map((f) => f.file)).toEqual(['src/app.css', 'src/keep.gen.css', 'src/nested/open.css', 'src/only-root.css'])
    expect(r.skipped).toEqual([{ file: 'style.sass', reason: 'indented Sass syntax is not supported' }])
    expect(audit('.', { root: dir, includeTests: true }).findings.map((f) => f.file)).toContain('src/Button.test.tsx')
    // A file named explicitly is audited even when it would be skipped by a directory walk.
    expect(audit(['dist/app.css'], { root: dir }).findings.length).toBe(1)
    // Auditing a sub-folder still honours the .gitignore above it.
    expect(audit('src', { root: dir }).findings.map((f) => f.file)).toEqual(['src/app.css', 'src/keep.gen.css', 'src/nested/open.css', 'src/only-root.css'])
    expect(() => audit('nope', { root: dir })).toThrowError(/HZA-E003/)
  })

  test('AUD-48 glob and gitignore patterns translate as documented', () => {
    expect(globToRegExp('src/**/*.css').test('src/a/b/c.css')).toBe(true)
    expect(globToRegExp('src/**/*.css').test('src/c.css')).toBe(true)
    expect(globToRegExp('*.css').test('deep/down/c.css')).toBe(true)
    expect(globToRegExp('legacy/').test('legacy/a/b.tsx')).toBe(true)
    expect(globToRegExp('legacy').test('src/legacy/a.tsx')).toBe(true)
    expect(globToRegExp('src/*.{ts,tsx}').test('src/a.tsx')).toBe(true)
    expect(globToRegExp('src/*.{ts,tsx}').test('src/a/b.tsx')).toBe(false)
    const rules = parseGitignore('a/\n!b\n\\#c\n d \n', '/r')
    expect(rules.map((r) => [r.negate, r.dirOnly])).toEqual([[false, true], [true, false], [false, false], [false, false]])
  })

  test('AUD-49 hayzo-audit.config.json: rules off, severity override, thresholds, extra Arabic fonts, exclude', () => {
    const files = {
      'src/a.css': '.a { margin-left: 1px; line-height: 1.45; font-family: "Brand Sans", sans-serif; text-transform: uppercase }\n',
      'legacy/old.css': '.z { margin-left: 1px }\n',
    }
    const plain = project(files)
    expect(ids(audit('.', { root: plain }))).toEqual(['HZ-CSS-001', 'HZ-CSS-001', 'HZ-CSS-016', 'HZ-CSS-014'])
    const configured = project({
      ...files,
      'hayzo-audit.config.json': JSON.stringify({
        exclude: ['legacy/**'],
        rules: { 'HZ-CSS-014': 'off', 'HZ-CSS-001': 'error' },
        thresholds: { minLineHeight: 1.5 },
        arabicFonts: ['Brand Sans'],
      }),
    })
    const r = audit('.', { root: configured })
    expect(r.findings.map((f) => [f.ruleId, f.severity])).toEqual([['HZ-CSS-001', 'error'], ['HZ-CSS-012', 'info']])
    expect(ids(audit('.', { root: configured, config: false })).length).toBe(4)
  })

  test('AUD-50 an invalid config file or rule id is a coded error with a fix in Arabic and English', () => {
    const cases: [string, string][] = [
      ['{ nope', 'HZA-E004'],
      ['[]', 'HZA-E004'],
      ['{"rulez":{}}', 'HZA-E004'],
      ['{"rules":{"HZ-CSS-999":"off"}}', 'HZA-E005'],
      ['{"rules":{"HZ-CSS-001":"loud"}}', 'HZA-E004'],
      ['{"failOn":"sometimes"}', 'HZA-E004'],
      ['{"thresholds":{"minLineHeight":-1}}', 'HZA-E004'],
      ['{"exclude":"src"}', 'HZA-E004'],
    ]
    for (const [content, code] of cases) {
      const dir = project({ 'hayzo-audit.config.json': content, 'a.css': '.a{}' })
      let error: AuditError | null = null
      try {
        audit('.', { root: dir })
      } catch (e) {
        error = e as AuditError
      }
      expect(error, content).toBeInstanceOf(AuditError)
      expect(error?.code, content).toBe(code)
      expect(error?.messages.ar.length).toBeGreaterThan(10)
      expect(error?.fix.en.length).toBeGreaterThan(10)
      expect(error?.fix.ar.length).toBeGreaterThan(10)
    }
    expect(() => auditMemory({ 'a.css': '.a{}' }, { rules: ['HZ-XYZ-1'] })).toThrowError(/HZA-E005/)
    expect(() => auditMemory({ 'a.css': '.a{}' }, { ignore: ['banana'] })).toThrowError(/HZA-E005/)
  })

  test('AUD-51 rule filters accept ids and areas; in-memory audits never read the audited files from disk', () => {
    const files = { 'does/not/exist.css': '.a { margin-left: 1px; letter-spacing: 1px }\n', 'x.tsx': 'export const X = () => <i className="pl-2" />\n' }
    expect(ids(auditMemory(files))).toEqual(['HZ-CSS-001', 'HZ-CSS-011', 'HZ-TW-002'])
    expect(ids(auditMemory(files, { rules: ['HZ-CSS'] }))).toEqual(['HZ-CSS-001', 'HZ-CSS-011'])
    expect(ids(auditMemory(files, { rules: ['tw', 'HZ-CSS-011'] }))).toEqual(['HZ-CSS-011', 'HZ-TW-002'])
    expect(ids(auditMemory(files, { ignore: ['CSS'] }))).toEqual(['HZ-TW-002'])
    const r = auditMemory(files)
    expect(r.summary.filesByKind).toEqual({ css: 1, js: 1, markup: 0 })
    expect(r.findings[0]).toMatchObject({ file: 'does/not/exist.css', line: 1, column: 6, endColumn: 17 })
  })

  test('AUD-52 unreadable input is skipped with a reason instead of failing: binary content and oversized files', () => {
    const dir = project({
      'bin.css': '.a { margin-left: 1px }\u0000\u0000',
      'big.css': '.a { margin-left: 1px }\n'.repeat(60000),
      'ok.css': '.a { margin-left: 1px }\n',
      'bom.css': '\uFEFF.a { margin-left: 1px }\n',
    })
    const r = audit('.', { root: dir })
    expect(r.findings.map((f) => `${f.file}:${f.line}:${f.column}`)).toEqual(['bom.css:1:7', 'ok.css:1:6'])
    expect(r.skipped).toEqual([
      { file: 'big.css', reason: 'larger than 1048576 bytes' },
      { file: 'bin.css', reason: 'binary content' },
    ])
  })
})
