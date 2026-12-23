import { describe, expect, test } from 'vitest'
import { parseCss, allBlocks, splitTopLevel } from '../src/css/tokenizer.ts'
import { PHYSICAL_PROPS } from '../src/css/analyze.ts'
import { applyEdits } from '../src/index.ts'
import { scanClassString } from '../src/tailwind.ts'
import { auditMemory, ids, mulberry32 } from './helpers.ts'

const css = (source: string, file = 'a.css') => auditMemory({ [file]: source })

describe('CSS tokenizer', () => {
  test('AUD-12 the tokenizer survives comments, strings, url(), nesting and interpolation and keeps exact offsets', () => {
    const source = [
      '/* margin-left: 1px; */',
      '.a::after { content: "}; margin-left: 2px {"; background: url(data:image/png;base64,AA//BB==); margin-left: 3px }',
      '.b { &:hover { padding-right: #{$gap}; } .c & { float: left } }',
      '@media (min-width: 10px) { .d { margin-right: ${(p) => (p.wide ? 1 : 2)}px; } }',
      '.e { margin-left: 4px',
    ].join('\n')
    const root = parseCss(source, { lineComments: true })
    const decls = allBlocks(root).flatMap((b) => b.decls)
    expect(decls.map((d) => d.prop)).toEqual(['content', 'background', 'margin-left', 'padding-right', 'float', 'margin-right', 'margin-left'])
    for (const d of decls) expect(source.slice(d.propStart, d.propEnd).toLowerCase()).toBe(d.prop)
    expect(decls[2]?.value).toBe('3px')
    expect(decls[3]?.block.parent?.prelude).toBe('.b')
    expect(decls[5]?.value).toBe('${(p) => (p.wide ? 1 : 2)}px')
    expect(decls[6]?.value).toBe('4px') // unterminated block at end of file
  })

  test('AUD-13 malformed input never throws: stray braces, unterminated strings and comments', () => {
    for (const source of ['}}}{{{', '.a { color: "red', '/* never closed', '.a { margin-left: ', 'a{b{c{d{', '@media {', '.a{;;;}', '']) {
      expect(() => parseCss(source)).not.toThrow()
      expect(() => css(source)).not.toThrow()
    }
    expect(splitTopLevel('1px calc(2px + 3px) var(--a, 4px 5px) "a b"', 'space')).toEqual(['1px', 'calc(2px + 3px)', 'var(--a, 4px 5px)', '"a b"'])
  })
})

describe('CSS rules', () => {
  test('AUD-14 physical longhands are reported with their logical twin and carry a fix only in style sheets', () => {
    const r = css('.a { margin-left: 1px; padding-right: 2px; border-left-color: red; border-bottom-right-radius: 3px; scroll-margin-left: 4px }')
    expect(r.findings.map((f) => [f.ruleId, f.match, f.suggestion, Boolean(f.fix)])).toEqual([
      ['HZ-CSS-001', 'margin-left', 'margin-inline-start', true],
      ['HZ-CSS-002', 'padding-right', 'padding-inline-end', true],
      ['HZ-CSS-004', 'border-left-color', 'border-inline-start-color', true],
      ['HZ-CSS-007', 'border-bottom-right-radius', 'border-end-end-radius', true],
      ['HZ-CSS-001', 'scroll-margin-left', 'scroll-margin-inline-start', true],
    ])
    const embedded = auditMemory({ 'a.html': '<style>.a { margin-left: 1px }</style><p style="padding-left: 2px">x</p>' })
    expect(embedded.findings.map((f) => [f.ruleId, Boolean(f.fix)])).toEqual([['HZ-CSS-001', false], ['HZ-CSS-002', false]])
  })

  test('AUD-15 centring, symmetric offsets, keywords and direction-scoped selectors are not reported', () => {
    const clean = [
      '.modal { left: 50%; transform: translateX(-50%) }',
      '.modal2 { left: 50%; translate: -50% 0 }',
      '.stretch { left: 0; right: 0 }',
      '.reset { left: auto; right: inherit }',
      '[dir="rtl"] .a { margin-left: 4px; text-align: right; float: left; right: 0 }',
      ':dir(ltr) .b { padding-left: 4px }',
      "html[dir='rtl'] .c { border-left: 1px solid }",
      '.rtl .d { margin-right: 1px }',
      "[data-dir='rtl'] .e { text-align: right }",
      '.text-right { text-align: right }',
      "[data-align='left'] { text-align: left }",
      '.pull-left { float: left }',
      'pre { text-align: left }',
      '.m { margin: 0 auto; padding: 1px 2px 3px 2px; border-radius: 4px; inset: 0 }',
      '.t { transform: translateX(0) scale(1.1) rotate(3deg); transform-origin: center top }',
    ].join('\n')
    expect(ids(css(clean))).toEqual([])
  })

  test('AUD-16 asymmetric shorthands, offsets, positions and directional transforms are reported without a fix', () => {
    const r = css(
      [
        '.a { margin: 1px 2px 3px 4px }',
        '.b { border-radius: 8px 0 0 8px }',
        '.c { border-radius: 8px 0 }',
        '.d { inset: 0 auto 0 0 }',
        '.e { position: absolute; left: 12px }',
        '.f { background-position: left 4px center }',
        '.g { transform: translate3d(100%, 0, 0) }',
        '.h { transform-origin: left center }',
        '.i { translate: 20px 0 }',
      ].join('\n'),
    )
    expect(r.findings.map((f) => [f.ruleId, f.line, Boolean(f.fix)])).toEqual([
      ['HZ-CSS-008', 1, false],
      ['HZ-CSS-008', 2, false],
      ['HZ-CSS-008', 3, false],
      ['HZ-CSS-008', 4, false],
      ['HZ-CSS-003', 5, false],
      ['HZ-CSS-009', 6, false],
      ['HZ-CSS-010', 7, false],
      ['HZ-CSS-010', 8, false],
      ['HZ-CSS-010', 9, false],
    ])
    expect(r.findings[0]?.suggestion).toBe('margin-block: 1px 3px; margin-inline: 4px 2px')
  })

  test('AUD-17 typography: letter-spacing, line-height, clipping heights, text-transform, bidi-override, direction', () => {
    const r = css(
      [
        '.a { letter-spacing: 0.05em }',
        ':lang(ar) .b { letter-spacing: 1px }',
        '.c { line-height: 1 }',
        '.d { line-height: 130% }',
        '.e { font-size: 16px; line-height: 18px }',
        '.f { height: 24px; overflow: hidden; font-size: 12px }',
        '.g { max-height: 3em; -webkit-line-clamp: 2; line-height: 1.5 }',
        '.h { text-transform: capitalize }',
        '.i { unicode-bidi: bidi-override }',
        '.j { direction: ltr }',
      ].join('\n'),
    )
    expect(r.findings.map((f) => [f.ruleId, f.line, f.severity, f.confidence])).toEqual([
      ['HZ-CSS-011', 1, 'warning', 'likely'],
      ['HZ-CSS-011', 2, 'warning', 'certain'],
      ['HZ-CSS-012', 3, 'warning', 'review'],
      ['HZ-CSS-012', 4, 'info', 'review'],
      ['HZ-CSS-012', 5, 'info', 'review'],
      ['HZ-CSS-013', 6, 'warning', 'review'],
      ['HZ-CSS-013', 7, 'warning', 'review'],
      ['HZ-CSS-014', 8, 'info', 'review'],
      ['HZ-CSS-015', 9, 'error', 'likely'],
      ['HZ-CSS-017', 10, 'warning', 'likely'],
    ])
    // Not reported: zero or variable spacing, Latin-only scopes, generous line heights, avatars, hidden helpers.
    const clean = css(
      [
        '.a { letter-spacing: 0; letter-spacing: normal; letter-spacing: var(--t) }',
        ':lang(en) .b { letter-spacing: 0.1em; text-transform: uppercase; line-height: 1.1 }',
        "[dir='ltr'] .c { letter-spacing: 1px }",
        '.d { line-height: 1.6; line-height: normal; line-height: var(--lh); line-height: 0 }',
        '.avatar { height: 40px; overflow: hidden }',
        '.sr { block-size: 1px; overflow: hidden; white-space: nowrap; clip: rect(0 0 0 0) }',
        'code { letter-spacing: 0.02em; text-transform: uppercase }',
      ].join('\n'),
    )
    expect(ids(clean)).toEqual([])
  })

  test('AUD-18 font stacks: named Latin families are reported, Arabic-capable, generic, variable, mono and icon stacks are not', () => {
    const r = css(
      [
        'body { font-family: Inter, sans-serif }',
        '.a { font: 500 14px/1.6 Poppins, sans-serif }',
        ':root { --font-heading: "Playfair Display", serif }',
        '.ok1 { font-family: Inter, "Noto Sans Arabic", sans-serif }',
        '.ok2 { font-family: Cairo, sans-serif }',
        '.ok3 { font-family: system-ui, sans-serif }',
        '.ok4 { font-family: var(--font-sans) }',
        '.ok5 { font-family: "JetBrains Mono", monospace }',
        '.ok6 { font-family: "Font Awesome 6 Free" }',
        '.ok7 { font-family: "خط الرقعة", serif }',
        '.ok8 { --font-size-lg: 18px; --font-weight-bold: 700 }',
        '@font-face { font-family: Brand; src: url(a.woff2) }',
      ].join('\n'),
    )
    expect(r.findings.map((f) => [f.ruleId, f.line, f.match])).toEqual([
      ['HZ-CSS-016', 1, 'Inter, sans-serif'],
      ['HZ-CSS-016', 2, 'Poppins, sans-serif'],
      ['HZ-CSS-016', 3, '"Playfair Display", serif'],
    ])
  })

  test('AUD-19 CSS inside styled-components and emotion templates is analysed in both JavaScript modes, never fixed', () => {
    const source = [
      "import styled, { css, keyframes } from 'styled-components'",
      'const Card = styled.div`',
      '  margin-left: ${(p) => p.gap}px;',
      '  text-align: left;',
      '`',
      'const Btn = styled(Button).attrs({ type: "button" })`',
      '  padding-right: 8px;',
      '`',
      'const mixin = css`float: right;`',
      'const notCss = html`margin-left: 4px;`',
    ].join('\n')
    for (const jsMode of ['ast', 'regex'] as const) {
      const r = auditMemory({ 'card.ts': source }, { jsMode })
      expect(r.findings.map((f) => [f.ruleId, f.line, Boolean(f.fix)]), jsMode).toEqual([
        ['HZ-CSS-001', 3, false],
        ['HZ-CSS-005', 4, false],
        ['HZ-CSS-002', 7, false],
        ['HZ-CSS-006', 9, false],
      ])
    }
  })

  test('AUD-20 seed 20261223, 600 generated style sheets: findings equal a naive model and --fix is exact and idempotent', () => {
    const random = mulberry32(20261223)
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T
    const physical = Object.keys(PHYSICAL_PROPS)
    const logical = ['margin-inline', 'padding-inline', 'border-block-end', 'inset-inline-start', 'margin-block', 'color', 'gap', 'display']
    const values = ['0', '4px', '1rem', 'var(--x)', 'calc(1px + 2px)', 'auto', '1px solid red']
    const spaces = ['', ' ', '  ', '\n  ', '\t']
    const noise = ['', '/* margin-left: 9px */', '/* } */', '']
    for (let n = 0; n < 600; n++) {
      let source = ''
      let expectedCount = 0
      const expectedProps: string[] = []
      const blocks = 1 + Math.floor(random() * 4)
      for (let b = 0; b < blocks; b++) {
        source += `.c${b}${pick(spaces)}{${pick(noise)}`
        const used = new Set<string>()
        const decls = Math.floor(random() * 6)
        for (let d = 0; d < decls; d++) {
          const isPhysical = random() < 0.5
          const prop = isPhysical ? pick(physical) : pick(logical)
          if (used.has(prop)) continue
          used.add(prop)
          const upper = isPhysical && random() < 0.15
          source += `${pick(spaces)}${upper ? prop.toUpperCase() : prop}${pick(['', ' '])}:${pick(spaces)}${pick(values)}${random() < 0.2 ? ' !important' : ''};${pick(noise)}`
          if (isPhysical) {
            expectedCount++
            expectedProps.push(PHYSICAL_PROPS[prop]?.to as string)
          }
        }
        source += `${pick(spaces)}}\n`
      }
      const r = auditMemory({ 'g.css': source }, { rules: ['HZ-CSS-001', 'HZ-CSS-002', 'HZ-CSS-004', 'HZ-CSS-007'] })
      expect(r.findings.length, source).toBe(expectedCount)
      expect(r.findings.map((f) => f.suggestion)).toEqual(expectedProps)
      const edits = r.findings.map((f) => f.fix).filter((e) => e !== undefined)
      expect(edits.length).toBe(expectedCount)
      const fixed = applyEdits(source, edits).text
      expect(fixed.length - source.length).toBe(edits.reduce((sum, e) => sum + e.text.length - (e.end - e.start), 0))
      const again = auditMemory({ 'g.css': fixed }, { rules: ['HZ-CSS-001', 'HZ-CSS-002', 'HZ-CSS-004', 'HZ-CSS-007'] })
      expect(again.findings, fixed).toEqual([])
    }
  })
})

describe('Tailwind class scanner', () => {
  const scan = (s: string, major: number | null = 3) => scanClassString(s, 1.4, major).map((h) => [h.ruleId, h.token, h.suggestion])

  test('AUD-21 physical utilities map to logical ones through variants, important marks, negatives and arbitrary values', () => {
    expect(scan('ml-2 md:hover:pr-4 !ml-[3px] -mr-px lg:left-0 right-[10%] text-right rounded-tl-lg border-r-2 scroll-pl-4 float-right')).toEqual([
      ['HZ-TW-001', 'ml-2', 'ms-2'],
      ['HZ-TW-002', 'md:hover:pr-4', 'md:hover:pe-4'],
      ['HZ-TW-001', '!ml-[3px]', '!ms-[3px]'],
      ['HZ-TW-001', '-mr-px', '-me-px'],
      ['HZ-TW-003', 'lg:left-0', 'lg:start-0'],
      ['HZ-TW-003', 'right-[10%]', 'end-[10%]'],
      ['HZ-TW-004', 'text-right', 'text-end'],
      ['HZ-TW-005', 'rounded-tl-lg', 'rounded-ss-lg'],
      ['HZ-TW-006', 'border-r-2', 'border-e-2'],
      ['HZ-TW-002', 'scroll-pl-4', 'scroll-ps-4'],
      ['HZ-TW-007', 'float-right', 'float-end'],
    ])
  })

  test('AUD-22 logical utilities, centring, custom class names and author-handled rtl: pairs are not reported', () => {
    expect(scan('ms-2 pe-4 start-0 end-4 text-start rounded-s-md border-e mx-4 px-2 inset-x-0 leading-normal tracking-normal')).toEqual([])
    expect(scan('absolute left-1/2 -translate-x-1/2')).toEqual([])
    expect(scan('left-panel right-side ml-auto-fill pl-container border-left text-leftover')).toEqual([])
    expect(scan('ml-2 rtl:mr-2 rtl:ml-0')).toEqual([])
    expect(scan('ltr:tracking-wide ltr:leading-tight')).toEqual([])
    expect(scan('The margin-left of the left-hand panel is right-aligned')).toEqual([])
  })

  test('AUD-23 tracking, tight leading, directional motion and Tailwind 3 space-x are reported; Tailwind 4 space-x is not', () => {
    expect(scan('tracking-tight leading-none leading-[1.1] leading-6 space-x-2 divide-x -translate-x-full origin-top-left bg-right').map((h) => h[0])).toEqual([
      'HZ-TW-009', 'HZ-TW-010', 'HZ-TW-010', 'HZ-TW-008', 'HZ-TW-008', 'HZ-TW-011', 'HZ-TW-011', 'HZ-TW-011',
    ])
    expect(scan('space-x-2 divide-x', 4)).toEqual([])
    expect(scan('space-x-2', null).map((h) => h[0])).toEqual(['HZ-TW-008'])
    expect(scan('space-x-2 rtl:space-x-reverse')).toEqual([])
  })
})
