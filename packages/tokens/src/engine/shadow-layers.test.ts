import { describe, expect, test } from 'vitest'
import { CSS_SYSTEM_COLORS, generateCssVariables, isCssSystemColor, resolveTokens, validateTokenLayers, type TokenLayer } from './index'

const px = (value: number) => ({ value, unit: 'px' as const })

const semantic: TokenLayer = {
  id: 'semantic',
  type: 'semantic',
  tokens: [
    { path: 'color.shadow.ambient', type: 'color', value: '#161C2A1F', overridableBy: ['theme'] },
    { path: 'color.shadow.key', type: 'color', value: '#161C2A29', overridableBy: ['theme'] },
    {
      path: 'elevation.overlay',
      type: 'shadow',
      value: [
        { x: px(0), y: px(4), blur: px(12), color: { $ref: 'color.shadow.ambient' } },
        { x: px(0), y: px(16), blur: px(40), color: { $ref: 'color.shadow.key' } },
      ],
      overridableBy: ['visual-system'],
    },
  ],
}
const component: TokenLayer = {
  id: 'component',
  type: 'component',
  tokens: [{ path: 'component.dialog.shadow', type: 'shadow', value: { $ref: 'elevation.overlay' }, overridableBy: [] }],
}
const dark: TokenLayer = {
  id: 'dark',
  type: 'theme',
  tokens: [
    { path: 'color.shadow.ambient', type: 'color', value: '#00000066', overridableBy: [] },
    { path: 'color.shadow.key', type: 'color', value: '#00000080', overridableBy: [] },
  ],
}

const css = (layers: readonly TokenLayer[]) => {
  const result = generateCssVariables(resolveTokens(layers))
  if (!result.isValid) throw new Error(JSON.stringify(result.issues))
  return result.variables
}

describe('structured shadows: geometry and colour are separate facts', () => {
  test('SHD-01 a structured shadow serialises to the same box-shadow text a literal string would', () => {
    const variables = css([semantic, component])
    expect(variables['--hz-elevation-overlay']).toBe('0px 4px 12px #161C2A1F, 0px 16px 40px #161C2A29')
    expect(variables['--hz-component-dialog-shadow']).toBe(variables['--hz-elevation-overlay'])
  })

  test('SHD-02 a theme changes the shadow colour without touching the geometry it does not own', () => {
    const variables = css([semantic, component, dark])
    expect(variables['--hz-component-dialog-shadow']).toBe('0px 4px 12px #00000066, 0px 16px 40px #00000080')
    const rogue: TokenLayer = { id: 'rogue', type: 'theme', tokens: [{ path: 'elevation.overlay', type: 'shadow', value: 'none', overridableBy: [] }] }
    expect(resolveTokens([semantic, component, rogue]).issues.map((issue) => issue.code)).toContain('UNAUTHORIZED_OVERRIDE')
  })

  test('SHD-03 a visual system changes the geometry and keeps following the theme colour', () => {
    const visual: TokenLayer = {
      id: 'visual',
      type: 'visual-system',
      tokens: [{ path: 'elevation.overlay', type: 'shadow', value: [{ inset: true, x: px(0), y: px(-1), blur: px(2), spread: px(1), color: { $ref: 'color.shadow.key' } }], overridableBy: [] }],
    }
    expect(css([semantic, component, visual])['--hz-component-dialog-shadow']).toBe('inset 0px -1px 2px 1px #161C2A29')
    expect(css([semantic, component, visual, dark])['--hz-component-dialog-shadow']).toBe('inset 0px -1px 2px 1px #00000080')
  })

  test('SHD-04 provenance records which colour tokens a structured shadow read, through aliases too', () => {
    const resolution = resolveTokens([semantic, component])
    expect(resolution.tokens['elevation.overlay']?.colorReferences).toEqual(['color.shadow.ambient', 'color.shadow.key'])
    expect(resolution.tokens['component.dialog.shadow']?.colorReferences).toEqual(['color.shadow.ambient', 'color.shadow.key'])
    expect(resolution.tokens['component.dialog.shadow']?.referenceChain).toEqual(['component.dialog.shadow', 'elevation.overlay'])
    expect(resolution.tokens['color.shadow.key']?.colorReferences).toBeUndefined()
  })

  test('SHD-05 an unknown or non-colour reference inside a shadow layer is rejected with the engine codes', () => {
    const withColor = (color: unknown): TokenLayer[] => [
      { id: 'semantic', type: 'semantic', tokens: [
        { path: 'size.x', type: 'dimension', value: px(1), overridableBy: [] },
        { path: 'elevation.a', type: 'shadow', value: [{ x: px(0), y: px(1), color }], overridableBy: [] } as never,
      ] },
    ]
    expect(validateTokenLayers(withColor({ $ref: 'color.missing' })).map((issue) => issue.code)).toEqual(['UNKNOWN_REFERENCE'])
    expect(validateTokenLayers(withColor({ $ref: 'size.x' })).map((issue) => issue.code)).toEqual(['TOKEN_TYPE_MISMATCH'])
    expect(validateTokenLayers(withColor({ $ref: 'color.shadow', expectedType: 'dimension' })).map((issue) => issue.code)).toContain('INVALID_TOKEN_VALUE')
    expect(resolveTokens(withColor({ $ref: 'color.missing' })).isValid).toBe(false)
  })

  test('SHD-06 malformed structured shadows are INVALID_TOKEN_VALUE: empty list, negative blur, spread without blur, bad unit, unknown key, bad colour', () => {
    const invalid: unknown[] = [
      [],
      [{ x: px(0), y: px(1), blur: px(-1), color: '#000000' }],
      [{ x: px(0), y: px(1), spread: px(1), color: '#000000' }],
      [{ x: { value: 0, unit: 'vh' }, y: px(1), color: '#000000' }],
      [{ x: px(0), y: px(1), color: '#000000', glow: true }],
      [{ x: px(0), y: px(1), color: 'rgb(0 0 0)' }],
      [{ x: px(0), y: px(1), color: 'var(--x)' }],
      [{ x: px(0), color: '#000000' }],
      [{ x: px(0), y: px(Number.POSITIVE_INFINITY), color: '#000000' }],
      [{ inset: 'yes', x: px(0), y: px(1), color: '#000000' }],
      ['0px 1px #000'],
    ]
    for (const value of invalid) {
      const issues = validateTokenLayers([{ id: 'semantic', type: 'semantic', tokens: [{ path: 'elevation.a', type: 'shadow', value, overridableBy: [] }] }])
      expect(issues.map((issue) => issue.code), JSON.stringify(value)).toEqual(['INVALID_TOKEN_VALUE'])
    }
  })

  test('SHD-07 literal strings keep working unchanged, including none', () => {
    const variables = css([{ id: 'semantic', type: 'semantic', tokens: [
      { path: 'elevation.none', type: 'shadow', value: 'none', overridableBy: [] },
      { path: 'elevation.soft', type: 'shadow', value: '0px 1px 2px #161C2A14, 0px 4px 12px #161C2A14', overridableBy: [] },
    ] }])
    expect(variables).toEqual({ '--hz-elevation-none': 'none', '--hz-elevation-soft': '0px 1px 2px #161C2A14, 0px 4px 12px #161C2A14' })
  })

  test('SHD-08 the resolved shadow is a detached frozen snapshot: editing the input afterwards changes nothing', () => {
    const layer = { x: px(0), y: px(4), blur: px(12), color: { $ref: 'color.shadow.key' } as { $ref: string } | string }
    const layers = [{ id: 'semantic', type: 'semantic', tokens: [
      { path: 'color.shadow.key', type: 'color', value: '#161C2A29', overridableBy: [] },
      { path: 'elevation.a', type: 'shadow', value: [layer], overridableBy: [] },
    ] }]
    const resolution = resolveTokens(layers)
    layer.color = '#FF0000'
    layer.y.value = 99
    expect(generateCssVariables(resolution).variables['--hz-elevation-a']).toBe('0px 4px 12px #161C2A29')
    expect(Object.isFrozen(resolution.tokens['elevation.a']?.value)).toBe(true)
  })
})

describe('system colours', () => {
  test('SHD-09 CSS system colours are accepted as colour values (any case) and pass through to CSS untouched', () => {
    expect(CSS_SYSTEM_COLORS).toContain('CanvasText')
    expect(isCssSystemColor('canvastext')).toBe(true)
    expect(isCssSystemColor('#000000')).toBe(false)
    const variables = css([{ id: 'semantic', type: 'semantic', tokens: [
      { path: 'color.text', type: 'color', value: 'CanvasText', overridableBy: [] },
      { path: 'color.accent', type: 'color', value: 'Highlight', overridableBy: [] },
      { path: 'elevation.a', type: 'shadow', value: [{ x: px(0), y: px(1), color: { $ref: 'color.accent' } }], overridableBy: [] },
    ] }])
    expect(variables).toEqual({ '--hz-color-text': 'CanvasText', '--hz-color-accent': 'Highlight', '--hz-elevation-a': '0px 1px Highlight' })
  })

  test('SHD-10 names that are not system colours are still rejected: no arbitrary CSS reaches a colour token', () => {
    for (const value of ['red', 'rgb(0 0 0)', 'var(--x)', 'Canvas; color: red', 'ThreeDFace', '']) {
      const issues = validateTokenLayers([{ id: 'semantic', type: 'semantic', tokens: [{ path: 'color.x', type: 'color', value, overridableBy: [] }] }])
      expect(issues.map((issue) => issue.code), value).toEqual(['INVALID_TOKEN_VALUE'])
    }
  })
})
