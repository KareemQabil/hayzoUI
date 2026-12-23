// @vitest-environment jsdom
/**
 * Review regressions for ExperienceScope. XSR-01, XSR-02 and XSR-03 were wrong before the review (a misspelt field
 * rendered the default in silence; a corrected selection kept showing the old error; an inline catalogue re-resolved
 * on every render). The rest guard behaviour that was right and untested.
 */
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { defineBrand, experienceCss, resolveExperienceStyle, type OpenExperienceSelection } from '@hayzo/styles'
import { readExperienceScope } from '../behavior/overlay/layers'
import { ExperienceScope, useExperience, type ExperienceValue } from './experience'

afterEach(cleanup)

const scopeOf = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-hz-experience]')
const acme = defineBrand({ id: 'acme', accent: '#7A1FA2' })
const other = defineBrand({ id: 'other', accent: '#0B6E4F' })

function Probe({ onValue, children }: { onValue: (value: ExperienceValue) => void; children?: ReactNode }) {
  onValue(useExperience())
  return <>{children}</>
}

describe('ExperienceScope — review regressions', () => {
  test('XSR-01 a misspelt selection field is an alert with unknown-field and its fix — the scope does not render the default in silence', () => {
    const { container } = render(
      <ExperienceScope selection={{ apearance: 'dark' } as never}>
        <span>child</span>
      </ExperienceScope>,
    )
    expect(scopeOf(container)).toBeNull()
    expect(screen.queryByText('child')).toBeNull()
    const alert = screen.getByRole('alert')
    expect(alert.getAttribute('data-hz-experience-error')).toBe('selection')
    expect(alert.querySelector('[data-code]')?.getAttribute('data-code')).toBe('unknown-field')
    expect(alert.textContent).toContain('selection.apearance')
    expect(alert.textContent).toContain('appearance')
    // Nested: the parent stays styled, the scope with the typo says so.
    cleanup()
    const nested = render(
      <ExperienceScope selection={{ appearance: 'dark' }}>
        <ExperienceScope selection={{ numeral: 'latn' } as never}>inner</ExperienceScope>
      </ExperienceScope>,
    )
    expect(nested.container.querySelectorAll('[data-hz-experience]')).toHaveLength(1)
    expect(screen.getByRole('alert').textContent).toContain('selection.numeral')
  })

  test('XSR-02 correcting a selection re-resolves: "6" then 6, null then unstated, a typo then the right name', () => {
    const steps: readonly (readonly [bad: Record<string, unknown>, good: Partial<OpenExperienceSelection>, check: (scope: HTMLElement) => void])[] = [
      [{ firstDayOfWeek: '6' }, { firstDayOfWeek: 6 }, (scope) => expect(scope.dataset.weekStart).toBe('6')],
      [{ appearance: null }, {}, (scope) => expect(scope.dataset.appearance).toBe('light')],
      [{ apearance: 'dark' }, { appearance: 'dark' }, (scope) => expect(scope.dataset.appearance).toBe('dark')],
      [{ brand: null }, { brand: 'nile-green' }, (scope) => expect(scope.dataset.brand).toBe('nile-green')],
    ]
    for (const [bad, good, check] of steps) {
      const view = render(<ExperienceScope selection={bad as never}>x</ExperienceScope>)
      expect(scopeOf(view.container), JSON.stringify(bad)).toBeNull()
      expect(screen.getByRole('alert')).toBeTruthy()
      view.rerender(<ExperienceScope selection={good}>x</ExperienceScope>)
      const scope = scopeOf(view.container)
      expect(scope, JSON.stringify(good)).not.toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      check(scope!)
      cleanup()
    }
  })

  test('XSR-03 an inline catalogue with the same entries does not re-resolve: the context value keeps its identity; new entries do re-resolve', () => {
    const values: ExperienceValue[] = []
    const Tree = ({ tick, brands, brand }: { tick: number; brands: readonly (typeof acme)[]; brand: string }) => (
      <ExperienceScope catalogue={{ brands: [...brands] }} brand={brand} data-tick={tick}>
        <Probe onValue={(value) => void values.push(value)} />
      </ExperienceScope>
    )
    const view = render(<Tree tick={1} brands={[acme]} brand="acme" />)
    view.rerender(<Tree tick={2} brands={[acme]} brand="acme" />)
    view.rerender(<Tree tick={3} brands={[acme]} brand="acme" />)
    expect(values.length).toBeGreaterThanOrEqual(3)
    expect(new Set(values).size).toBe(1)
    expect(scopeOf(view.container)!.dataset).toMatchObject({ tick: '3', brand: 'acme' })
    const accent = scopeOf(view.container)!.style.getPropertyValue('--hz-color-action-primary')

    // A different entry list is a different catalogue: the scope follows it.
    view.rerender(<Tree tick={4} brands={[acme, other]} brand="other" />)
    expect(scopeOf(view.container)!.dataset.brand).toBe('other')
    expect(scopeOf(view.container)!.style.getPropertyValue('--hz-color-action-primary')).not.toBe(accent)
    // Removing the entry the selection names is reported, not papered over with the catalogue that was kept.
    view.rerender(<Tree tick={5} brands={[acme]} brand="other" />)
    expect(scopeOf(view.container)).toBeNull()
    expect(screen.getByRole('alert').querySelector('[data-code]')?.getAttribute('data-code')).toBe('unknown-brand')
    // And dropping the catalogue altogether falls back to the built-ins only.
    cleanup()
    const Bare = ({ withCatalogue }: { withCatalogue: boolean }) => (
      <ExperienceScope catalogue={withCatalogue ? { brands: [acme] } : undefined} brand={withCatalogue ? 'acme' : undefined}>x</ExperienceScope>
    )
    const bare = render(<Bare withCatalogue />)
    expect(scopeOf(bare.container)!.dataset.brand).toBe('acme')
    bare.rerender(<Bare withCatalogue={false} />)
    expect(scopeOf(bare.container)!.dataset.brand).toBe('neutral-blue')
  })

  test('XSR-04 a portal copies every attribute the scope writes for its consumers; only evidence and delivery attributes stay behind', () => {
    const selection: Partial<OpenExperienceSelection> = { visual: 'soft', context: 'pos', locale: 'ar-SA', numerals: 'arabext', calendar: 'islamic-umalqura', appearance: 'dark', contrast: 'more', motion: 'reduced', mixedScriptAlignment: 'content', brand: 'desert-amber' }
    for (const delivery of ['inline', 'stylesheet'] as const) {
      const { container } = render(<ExperienceScope selection={selection} delivery={delivery}><button type="button">فتح</button></ExperienceScope>)
      const scope = scopeOf(container)!
      const snapshot = readExperienceScope(container.querySelector('button'))!
      const written = scope.getAttributeNames().filter((name) => name !== 'style')
      const stayBehind = ['data-hz-layers', 'data-hz-delivery', 'data-hz-paint']
      expect(written.filter((name) => !(name in snapshot.attributes) && !stayBehind.includes(name)), delivery).toEqual([])
      expect(snapshot.attributes).toMatchObject({ dir: 'rtl', lang: 'ar-SA', 'data-numerals': 'arabext', 'data-calendar': 'islamic-umalqura', 'data-appearance': 'dark', 'data-contrast': 'more', 'data-brand': 'desert-amber', 'data-motion': 'reduced', 'data-mixed-script': 'content', 'data-region': 'SA', 'data-currency': 'SAR', 'data-time-zone': 'Asia/Riyadh', 'data-week-start': '7', 'data-hour-cycle': 'h12' })
      // With stylesheet delivery the portal has no inline variables to copy; it gets them from the same selector.
      const resolved = resolveExperienceStyle({ visual: 'soft', context: 'pos', ...selection })
      if (!resolved.ok) throw new Error('expected the selection to resolve')
      expect(Object.keys(snapshot.variables).length).toBe(delivery === 'inline' ? Object.keys(resolved.style.scopeVariables).length : 0)
      expect(snapshot.attributes['data-hz-experience']).toBe(resolved.style.key)
      expect(experienceCss({ visual: 'soft', context: 'pos', ...selection })).toContain(`[data-hz-experience='${resolved.style.key}'] {`)
      cleanup()
    }
  })

  test('XSR-05 an English scope inside an Arabic one flips direction and digits only: same tokens, and stated preferences still inherited', () => {
    const { container } = render(
      <ExperienceScope selection={{ locale: 'ar-SA', region: 'SA', calendar: 'islamic-umalqura', appearance: 'dark', brand: 'nile-green' }}>
        <ExperienceScope selection={{ language: 'en' }} data-testid="inner">Invoice</ExperienceScope>
      </ExperienceScope>,
    )
    const [outer, inner] = [...container.querySelectorAll<HTMLElement>('[data-hz-experience]')]
    expect([outer!.dir, outer!.lang, outer!.dataset.numerals]).toEqual(['rtl', 'ar-SA', 'arab'])
    expect([inner!.dir, inner!.lang, inner!.dataset.numerals]).toEqual(['ltr', 'en-US', 'latn'])
    // The region was stated on the parent, so the English scope keeps Saudi facts instead of losing them.
    expect(inner!.dataset).toMatchObject({ region: 'SA', currency: 'SAR', weekStart: '7', timeZone: 'Asia/Riyadh', calendar: 'islamic-umalqura', appearance: 'dark', brand: 'nile-green' })
    const variables = (element: HTMLElement) => Object.fromEntries(Array.from({ length: element.style.length }, (_, index) => [element.style.item(index), element.style.getPropertyValue(element.style.item(index))]))
    expect(variables(inner!)).toEqual(variables(outer!))
  })
})
