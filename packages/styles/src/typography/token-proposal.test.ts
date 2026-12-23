/**
 * The typography token proposal and the non-token guidance. The proposal is validated against the foundation's
 * real layers through the token engine, so "the styles owner can adopt it" is a checked statement.
 */
import { resolveTokens, type TokenLayer } from '@hayzo/tokens'
import { expect, test } from 'vitest'
import { contextErpLayer, contextPosLayer, primitiveLayer, semanticLayer } from '../tokens'
import {
  DEFAULT_TYPOGRAPHY_FAMILY,
  TYPOGRAPHY_GUIDANCE,
  TYPOGRAPHY_TOKEN_BASIS,
  TypographyError,
  findFont,
  fontFromStack,
  headingScale,
  leadingFor,
  listFonts,
  numeralsFor,
  typographyChecks,
  typographyContextOverrides,
  typographyProposalLayer,
  typographyTokenLayer,
  typographyVisualSystemOverrides,
} from './index'

const value = (layers: readonly TokenLayer[], path: string): unknown => {
  const resolved = resolveTokens(layers)
  expect(resolved.issues, JSON.stringify(resolved.issues)).toEqual([])
  return resolved.tokens[path]?.value
}
const BASE = [primitiveLayer, semanticLayer, typographyProposalLayer] as const
const primitiveFamily = (path: string): string => {
  const token = primitiveLayer.tokens.find((t) => t.path === path)
  const found = token === undefined ? null : fontFromStack(token.value as readonly string[])
  if (found === null) throw new Error(`test setup: no measured family in ${path}`)
  return found.family
}

test('TYP-80 the proposal resolves on top of the foundation layers, and its line heights are the default family\'s measured bounds', () => {
  expect(typographyProposalLayer.type).toBe('semantic')
  expect(resolveTokens([...BASE]).isValid).toBe(true)
  // IBM Plex Sans Arabic (TYP-12): control 1.72, heading 1.46, body 1.86, vocalised 2.44; own Latin 1.1; Latin body by convention 1.5.
  expect(value([...BASE], 'typography.leading.control')).toBe(1.72)
  expect(value([...BASE], 'typography.leading.heading')).toBe(1.46)
  expect(value([...BASE], 'typography.leading.body')).toBe(1.86)
  expect(value([...BASE], 'typography.leading.vocalised')).toBe(2.44)
  expect(value([...BASE], 'typography.leading.latin-control')).toBe(1.1)
  expect(value([...BASE], 'typography.leading.latin-body')).toBe(1.5)
  expect(value([...BASE], 'typography.letter-spacing.arabic')).toEqual({ value: 0, unit: 'em' })
  // sm follows the foundation's own title size (18px in the SaaS defaults).
  expect(value([...BASE], 'typography.heading.sm-size')).toEqual({ value: 18, unit: 'px' })
})

test('TYP-81 the default family of the proposal is the first family of the foundation\'s font.sans stack', () => {
  expect(primitiveFamily('font.sans')).toBe(DEFAULT_TYPOGRAPHY_FAMILY)
  expect(typographyTokenLayer().tokens).toEqual(typographyProposalLayer.tokens)
})

test('TYP-82 a visual system that changes the family overrides the six leading tokens with that family\'s bounds', () => {
  for (const [path, expected] of [['font.naskh', leadingFor('Noto Naskh Arabic')], ['font.geometric', leadingFor('Readex Pro')]] as const) {
    const family = primitiveFamily(path)
    const visual: TokenLayer = { id: 'visual-typography-test', type: 'visual-system', tokens: [{ path: 'typography.family.ui', type: 'font-family', value: { $ref: path }, overridableBy: [] }, ...typographyVisualSystemOverrides(family)] }
    expect(value([...BASE, visual], 'typography.leading.control'), family).toBe(expected.control)
    expect(value([...BASE, visual], 'typography.leading.body'), family).toBe(expected.body)
    expect(value([...BASE, visual], 'typography.leading.vocalised'), family).toBe(expected.vocalised)
  }
  // Noto Naskh Arabic: unvocalised [955, 434], own Latin [770, 240] inside it, hhea 1069 / 634 so k = 435.
  // USE_TYPO_METRICS is on and typo equals hhea, so there is no second set: max(2·955 − 435, 2·434 + 435) = 1475 → 1.48
  expect(leadingFor('Noto Naskh Arabic').control).toBe(1.48)
  expect(findFont('Noto Naskh Arabic')?.alternates).toEqual([])
})

test('TYP-83 permissions: a context cannot change a line height, and no layer can give Arabic a letter spacing', () => {
  const rogueContext: TokenLayer = { id: 'context-rogue', type: 'context', tokens: [{ path: 'typography.leading.control', type: 'number', value: 1.2, overridableBy: [] }] }
  const rogueVisual: TokenLayer = { id: 'visual-rogue', type: 'visual-system', tokens: [{ path: 'typography.letter-spacing.arabic', type: 'dimension', value: { value: 0.05, unit: 'em' }, overridableBy: [] }] }
  for (const rogue of [rogueContext, rogueVisual]) {
    const resolved = resolveTokens([...BASE, rogue])
    expect(resolved.isValid, rogue.id).toBe(false)
    expect(resolved.issues.map((issue) => issue.code), rogue.id).toContain('UNAUTHORIZED_OVERRIDE')
  }
  // Latin tracking is a visual system's to change.
  const tracked: TokenLayer = { id: 'visual-tracked', type: 'visual-system', tokens: [{ path: 'typography.letter-spacing.latin', type: 'dimension', value: { value: 0.02, unit: 'em' }, overridableBy: [] }] }
  expect(value([...BASE, tracked], 'typography.letter-spacing.latin')).toEqual({ value: 0.02, unit: 'em' })
})

test('TYP-84 headingScale continues each context\'s own ratio, and the context overrides resolve', () => {
  // 18 / 15 = 1.2: 18, 21.6 → 22, 25.92 → 26, 31.1 → 31
  expect(headingScale(15, 18)).toEqual({ sm: 18, md: 22, lg: 26, xl: 31 })
  // ERP 15 / 13: 15, 17.3 → 17, 19.97 → 20, 23.04 → 23.   POS 21 / 17: 21, 25.94 → 26, 32.04 → 32, 39.58 → 40
  expect(headingScale(13, 15)).toEqual({ sm: 15, md: 17, lg: 20, xl: 23 })
  expect(headingScale(17, 21)).toEqual({ sm: 21, md: 26, lg: 32, xl: 40 })
  const px = (layer: TokenLayer, path: string): number => (layer.tokens.find((t) => t.path === path)?.value as { value: number }).value
  for (const context of [contextErpLayer, contextPosLayer]) {
    const scale = headingScale(px(context, 'control.font-size'), px(context, 'control.title-size'))
    const extended: TokenLayer = { ...context, tokens: [...context.tokens, ...typographyContextOverrides(px(context, 'control.font-size'), px(context, 'control.title-size'))] }
    expect(value([...BASE, extended], 'typography.heading.sm-size'), context.id).toEqual({ value: scale.sm, unit: 'px' })
    expect(value([...BASE, extended], 'typography.heading.xl-size'), context.id).toEqual({ value: scale.xl, unit: 'px' })
  }
})

test('TYP-85 naming follows the foundation rule: nothing a visual system changes is called height, size, padding or gap; everything a context changes ends in size', () => {
  const tokens = typographyProposalLayer.tokens
  expect(tokens).toHaveLength(15)
  for (const token of tokens) {
    // The words AT-ST-03 reserves for context-driven tokens.
    if (token.overridableBy.includes('visual-system')) expect(/height|font-size|padding|gap|size$/.test(token.path), token.path).toBe(false)
    if (token.overridableBy.includes('context')) expect(/size$/.test(token.path), token.path).toBe(true)
    expect(token.overridableBy.includes('theme'), token.path).toBe(false)
  }
  expect(tokens.find((t) => t.path === 'typography.letter-spacing.arabic')?.overridableBy).toEqual([])
})

test('TYP-86 every proposed token states where its value comes from, and the conventions are labelled as conventions', () => {
  const paths = typographyProposalLayer.tokens.map((t) => t.path).sort()
  expect(Object.keys(TYPOGRAPHY_TOKEN_BASIS).sort()).toEqual(paths)
  expect(Object.entries(TYPOGRAPHY_TOKEN_BASIS).filter(([, basis]) => basis.kind === 'derived').map(([path]) => path).sort()).toEqual(['typography.leading.body', 'typography.leading.control', 'typography.leading.heading', 'typography.leading.latin-control', 'typography.leading.vocalised'])
  for (const basis of Object.values(TYPOGRAPHY_TOKEN_BASIS)) expect(basis.from.length).toBeGreaterThan(20)
})

test('TYP-87 the proposed weights exist in the three families the foundation ships', () => {
  const weight = (path: string): number => typographyProposalLayer.tokens.find((t) => t.path === path)?.value as number
  for (const path of ['font.sans', 'font.naskh', 'font.geometric']) {
    const family = findFont(primitiveFamily(path))
    expect(family?.weights, path).toContain(weight('typography.weight.body'))
    expect(family?.weights, path).toContain(weight('typography.weight.heading'))
  }
})

test('TYP-88 numeralsFor reports the measured digit facts per family, and an unmeasured family is an error', () => {
  // Cairo: Latin digits equal-width by default, Arabic-Indic and Extended proportional with no tnum.
  expect(numeralsFor('Cairo')).toEqual({ family: 'Cairo', latin: 'default', arabicIndic: 'none', extendedArabicIndic: 'none', needsTabularNums: false, tabularColumns: { latin: true, arabicIndic: false, extendedArabicIndic: false } })
  // Vazirmatn: Arabic-Indic digits are equal-width only through tnum.
  expect(numeralsFor('Vazirmatn')).toMatchObject({ latin: 'default', arabicIndic: 'tnum', needsTabularNums: true, tabularColumns: { latin: true, arabicIndic: true, extendedArabicIndic: true } })
  // Readex Pro has no Extended Arabic-Indic digits at all.
  expect(numeralsFor('Readex Pro').extendedArabicIndic).toBe('absent')
  expect(numeralsFor('IBM Plex Sans Arabic').tabularColumns).toEqual({ latin: true, arabicIndic: false, extendedArabicIndic: false })
  // Counts over the 37 interface families: Arabic-Indic digits fill a numeric column in 19 of them.
  const ui = listFonts({ interfaceText: true })
  expect(ui.filter((f) => numeralsFor(f).tabularColumns.arabicIndic)).toHaveLength(19)
  expect(ui.filter((f) => numeralsFor(f).arabicIndic === 'tnum').map((f) => f.family)).toEqual(['Estedad', 'Fustat', 'Google Sans', 'Lateef', 'Noto Naskh Arabic UI', 'Vazirmatn'])
  let error: unknown
  try {
    numeralsFor('Dubai')
  } catch (caught) {
    error = caught
  }
  expect(error).toBeInstanceOf(TypographyError)
  expect((error as TypographyError).code).toBe('TYP_UNKNOWN_FONT')
})

test('TYP-89 the guidance is complete and consistent with the checks: its declarations raise no finding, and each rule is bilingual and sourced', () => {
  expect(TYPOGRAPHY_GUIDANCE.map((g) => g.id)).toEqual(['letter-spacing', 'word-spacing', 'numerals-in-data', 'line-height-never-normal', 'truncation-single-line', 'truncation-multi-line', 'justification', 'emphasis'])
  for (const guidance of TYPOGRAPHY_GUIDANCE) {
    expect(/[\u0600-\u06ff]/.test(guidance.rule.ar), guidance.id).toBe(true)
    expect(guidance.rule.en.length, guidance.id).toBeGreaterThan(40)
    expect(['derived', 'specification', 'corpus-finding', 'script'], guidance.id).toContain(guidance.evidence)
    // What the guidance tells a recipe to write must itself pass the checks (ellipsis is reported as info by design).
    const findings = typographyChecks(guidance.css, { direction: 'rtl' }).filter((f) => f.severity !== 'info')
    expect(findings, guidance.id).toEqual([])
  }
  expect(TYPOGRAPHY_GUIDANCE.find((g) => g.id === 'numerals-in-data')?.css).toEqual({ 'font-variant-numeric': 'tabular-nums lining-nums' })
  // Natural line height: Almarai (905 + 211) / 1000 = 1.12 up to Noto Sans Arabic (1374 + 738) / 1000 = 2.11.
  expect(TYPOGRAPHY_GUIDANCE.find((g) => g.id === 'line-height-never-normal')?.rule.en).toContain('from 1.12 to 2.11 across the 37 measured interface families')
  expect(TYPOGRAPHY_GUIDANCE.find((g) => g.id === 'line-height-never-normal')?.rule.en).toContain('In 4 of them hhea also differs')
})
