import { describe, expect, test } from 'vitest'
import { ALL_APPEARANCE_SELECTIONS, COMPONENT_ALIASES, componentAliasCss, experienceCss, resolveExperienceStyle, type OpenExperienceSelection } from '@hayzo/styles'

const selections: OpenExperienceSelection[] = [...ALL_APPEARANCE_SELECTIONS, ...(['more', 'forced'] as const).flatMap((contrast) => (['light', 'dark'] as const).map((appearance) => ({ visual: 'soft', context: 'pos', language: 'ar', appearance, contrast })))]

describe('component aliases', () => {
  test('CAL-01 following the shared rule gives every component token the value the engine resolved, in every experience', () => {
    for (const selection of selections) {
      const result = resolveExperienceStyle(selection)
      if (!result.ok) throw new Error(JSON.stringify(selection))
      const { variables, scopeVariables } = result.style
      const read = (name: string): string | undefined => scopeVariables[name] ?? (COMPONENT_ALIASES.has(name) ? read(COMPONENT_ALIASES.get(name)!) : undefined)
      expect(Object.keys(variables).filter((name) => read(name) !== variables[name]), JSON.stringify(selection)).toEqual([])
    }
  })

  test('CAL-02 a scope writes a small part of the tokens, and the rule states each alias once with no specificity', () => {
    const result = resolveExperienceStyle()
    if (!result.ok) throw new Error('default selection')
    const written = Object.keys(result.style.scopeVariables)
    expect(written.length).toBeLessThan(150)
    expect(written.filter((name) => name.startsWith('--hz-component-'))).toEqual([])
    const css = componentAliasCss()
    expect(css.startsWith(':where([data-hz-experience]){')).toBe(true)
    expect(css.match(/:var\(/g)).toHaveLength(COMPONENT_ALIASES.size)
    expect(COMPONENT_ALIASES.size + written.length).toBe(Object.keys(result.style.variables).length)
  })

  test('CAL-03 the static stylesheet stays complete on its own, so a host without React needs no second file', () => {
    expect(experienceCss()).toMatch(/--hz-component-button-height-md: 40px;/)
  })
})
