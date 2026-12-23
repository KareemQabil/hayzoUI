// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ALL_APPEARANCE_SELECTIONS, defineBrand, experienceCss, experienceSelector, resolveExperienceStyle, type ExperienceSelection } from '@hayzo/styles'
import { readExperienceScope } from '../behavior/overlay/layers'
import { tokenOn } from '../testing'
import { ExperienceScope, useExperience, type ExperienceValue } from './experience'

afterEach(cleanup)

const scopeOf = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-hz-experience]')!
const inlineVariables = (element: HTMLElement): Record<string, string> => {
  const variables: Record<string, string> = {}
  for (let index = 0; index < element.style.length; index += 1) {
    const name = element.style.item(index)
    variables[name] = element.style.getPropertyValue(name).trim()
  }
  return variables
}
/** The variable block of experienceCss for a selector, as a map. */
function stylesheetVariables(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {\n`)
  const body = css.slice(start + selector.length + 3, css.indexOf('\n}', start))
  return Object.fromEntries(body.split('\n').map((line) => {
    const text = line.trim().replace(/;$/, '')
    return [text.slice(0, text.indexOf(':')), text.slice(text.indexOf(':') + 1).trim()]
  }))
}

function Probe({ onValue, children }: { onValue: (value: ExperienceValue) => void; children?: ReactNode }) {
  onValue(useExperience())
  return <>{children}</>
}
const capture = () => {
  const values: ExperienceValue[] = []
  return { values, onValue: (value: ExperienceValue) => void values.push(value), last: () => values[values.length - 1]! }
}

describe('ExperienceScope', () => {
  test('XS-01 README snippet: one JSX line, zero configuration — Arabic, right-to-left, Arabic-Indic digits, light, Egyptian defaults', () => {
    const probe = capture()
    const { container } = render(<ExperienceScope><Probe onValue={probe.onValue}>مرحبًا</Probe></ExperienceScope>)
    const scope = scopeOf(container)
    expect(scope.textContent).toBe('مرحبًا')
    expect([scope.dir, scope.lang]).toEqual(['rtl', 'ar-EG'])
    expect({ ...scope.dataset }).toMatchObject({ numerals: 'arab', calendar: 'gregory', appearance: 'light', contrast: 'normal', brand: 'neutral-blue', density: 'default', motion: 'full', mixedScript: 'ui', region: 'EG', currency: 'EGP', timeZone: 'Africa/Cairo', weekStart: '6', hourCycle: 'h12', hzExperience: 'quiet · saas-responsive · ar-EG', hzDelivery: 'inline' })
    expect(tokenOn(scope, '--hz-component-button-height-md')).toBe('40px')
    expect(probe.last()).toMatchObject({ locale: 'ar-EG', direction: 'rtl', numberingSystem: 'arab', calendar: 'gregory', defaultCurrency: 'EGP', firstDayOfWeek: 6, timeZone: 'Africa/Cairo', hourCycle: 'h12', appearance: 'light', brand: 'neutral-blue', density: 'default' })
    expect(probe.last().regional).toMatchObject({ status: 'supported', region: 'EG' })

    // The two option lines of the README, as written.
    const dark = render(<ExperienceScope selection={{ appearance: 'dark' }}>…</ExperienceScope>)
    expect(scopeOf(dark.container).dataset).toMatchObject({ appearance: 'dark', hzExperience: 'quiet · saas-responsive · ar-EG · dark' })
    const saudi = render(<ExperienceScope selection={{ visual: 'soft', context: 'pos', locale: 'ar-SA', numerals: 'latn' }}>…</ExperienceScope>)
    expect(scopeOf(saudi.container).lang).toBe('ar-SA')
    expect(scopeOf(saudi.container).dataset).toMatchObject({ numerals: 'latn', currency: 'SAR', weekStart: '7', timeZone: 'Asia/Riyadh', density: 'touch', hzExperience: 'soft · pos-touch · ar-SA' })
  })

  test('XS-02 every preference reaches useExperience() and the scope element with its true value — arabext stays arabext', () => {
    const probe = capture()
    const selection: ExperienceSelection = { visual: 'soft', context: 'pos', language: 'ar', locale: 'ar-SA', appearance: 'dark', numerals: 'arabext', calendar: 'islamic-umalqura', currency: 'KWD', timeZone: 'Asia/Kuwait', firstDayOfWeek: 1, hourCycle: 'h23', motion: 'reduced', contrast: 'more', mixedScriptAlignment: 'content', brand: 'nile-green' }
    const { container } = render(<ExperienceScope selection={selection}><Probe onValue={probe.onValue} /></ExperienceScope>)
    const scope = scopeOf(container)
    expect([scope.dir, scope.lang]).toEqual(['rtl', 'ar-SA'])
    expect({ ...scope.dataset }).toMatchObject({ numerals: 'arabext', calendar: 'islamic-umalqura', appearance: 'dark', contrast: 'more', brand: 'nile-green', density: 'touch', motion: 'reduced', mixedScript: 'content', region: 'SA', currency: 'KWD', timeZone: 'Asia/Kuwait', weekStart: '1', hourCycle: 'h23', hzExperience: 'soft · pos-touch · ar-SA · dark · nile-green · contrast-more' })
    expect(probe.last()).toMatchObject({ locale: 'ar-SA', region: 'SA', numberingSystem: 'arabext', calendar: 'islamic-umalqura', defaultCurrency: 'KWD', timeZone: 'Asia/Kuwait', firstDayOfWeek: 1, hourCycle: 'h23', motion: 'reduced', contrast: 'more', mixedScriptAlignment: 'content', appearance: 'dark', brand: 'nile-green', density: 'touch' })
    expect(probe.last().regional.applied).toEqual({})
  })

  test('XS-03 an unknown regional fact is absent, not invented: an English scope has no currency, week start, time zone or hour cycle', () => {
    const probe = capture()
    const { container } = render(<ExperienceScope selection={{ language: 'en' }}><Probe onValue={probe.onValue} /></ExperienceScope>)
    const scope = scopeOf(container)
    expect([scope.dir, scope.lang, scope.dataset.numerals, scope.dataset.region]).toEqual(['ltr', 'en-US', 'latn', 'US'])
    for (const name of ['data-currency', 'data-time-zone', 'data-week-start', 'data-hour-cycle']) expect(scope.hasAttribute(name), name).toBe(false)
    const value = probe.last()
    expect(value.regional).toMatchObject({ status: 'unsupported', region: 'US' })
    expect([value.defaultCurrency, value.timeZone, value.firstDayOfWeek, value.hourCycle]).toEqual([undefined, undefined, undefined, undefined])
  })

  test('XS-04 a nested scope inherits the parent selection and overrides only what it is given', () => {
    const outer = capture()
    const inner = capture()
    const english = capture()
    const { container } = render(
      <ExperienceScope selection={{ visual: 'soft', context: 'pos', locale: 'ar-SA', numerals: 'latn', brand: 'nile-green' }}>
        <Probe onValue={outer.onValue} />
        <ExperienceScope selection={{ appearance: 'dark' }} data-testid="inner">
          <Probe onValue={inner.onValue} />
          <ExperienceScope selection={{ language: 'en', context: 'erp' }} data-testid="english">
            <Probe onValue={english.onValue} />
          </ExperienceScope>
        </ExperienceScope>
      </ExperienceScope>,
    )
    expect(scopeOf(container).dataset.hzExperience).toBe('soft · pos-touch · ar-SA · nile-green')
    expect(screen.getByTestId('inner').dataset.hzExperience).toBe('soft · pos-touch · ar-SA · dark · nile-green')
    expect(screen.getByTestId('english').dataset.hzExperience).toBe('soft · erp-compact · en-US · dark · nile-green')
    expect(outer.last()).toMatchObject({ appearance: 'light', locale: 'ar-SA', numberingSystem: 'latn', brand: 'nile-green', density: 'touch', defaultCurrency: 'SAR' })
    expect(inner.last()).toEqual({ ...outer.last(), appearance: 'dark' })
    // Language and locale move together; everything else the grandparent stated is still there.
    expect(english.last()).toMatchObject({ locale: 'en-US', direction: 'ltr', numberingSystem: 'latn', appearance: 'dark', brand: 'nile-green', density: 'compact' })
    expect(screen.getByTestId('english').dir).toBe('ltr')
    expect(screen.getByTestId('inner').style.getPropertyValue('--hz-color-surface-canvas')).toBe('#0F131C')
    expect(scopeOf(container).style.getPropertyValue('--hz-color-surface-canvas')).toBe('#FFFFFF')
  })

  test('XS-05 inline and stylesheet delivery define identical variable sets for all 36 compositions; stylesheet delivery writes none inline', () => {
    for (const selection of ALL_APPEARANCE_SELECTIONS) {
      const inline = render(<ExperienceScope selection={selection} />)
      const sheet = render(<ExperienceScope selection={selection} delivery="stylesheet" />)
      const inlineScope = scopeOf(inline.container)
      const sheetScope = scopeOf(sheet.container)
      const key = inlineScope.dataset.hzExperience!
      const sheetVariables = stylesheetVariables(experienceCss(selection), experienceSelector(key))
      expect(Object.keys(sheetVariables).length).toBeGreaterThan(300)
      // Inline delivery states the semantic values and reaches the component tokens through the shared alias rule.
      expect(Object.fromEntries(Object.keys(sheetVariables).map((name) => [name, tokenOn(inlineScope, name)]))).toEqual(sheetVariables)
      expect(Object.keys(inlineVariables(inlineScope)).filter((name) => !(name in sheetVariables))).toEqual([])
      expect(sheetScope.style.length).toBe(0)
      expect(sheetScope.hasAttribute('style')).toBe(false)
      // Same attributes either way (so the same selector and the same recipes apply); only the delivery marker differs.
      const attributes = (element: HTMLElement) => Object.fromEntries([...element.attributes].filter((a) => a.name !== 'style' && a.name !== 'data-hz-delivery').map((a) => [a.name, a.value]))
      expect(attributes(sheetScope)).toEqual(attributes(inlineScope))
      expect([inlineScope.dataset.hzDelivery, sheetScope.dataset.hzDelivery]).toEqual(['inline', 'stylesheet'])
      inline.unmount()
      sheet.unmount()
    }
  })

  test('XS-06 only custom properties are written inline, so a portal that copies them copies everything; appearance and the rest travel as attributes', () => {
    const { container } = render(<ExperienceScope selection={{ visual: 'soft', context: 'pos', language: 'ar', appearance: 'dark', numerals: 'arabext', calendar: 'islamic-umalqura' }}><span id="point" /></ExperienceScope>)
    const scope = scopeOf(container)
    expect(Object.keys(inlineVariables(scope)).filter((name) => !name.startsWith('--'))).toEqual([])
    const snapshot = readExperienceScope(container.querySelector('#point'))!
    expect(snapshot.attributes).toEqual({
      dir: 'rtl', lang: 'ar-EG', 'data-numerals': 'arabext', 'data-density': 'touch', 'data-motion': 'full', 'data-hz-experience': 'soft · pos-touch · ar-EG · dark',
      'data-appearance': 'dark', 'data-contrast': 'normal', 'data-brand': 'neutral-blue', 'data-calendar': 'islamic-umalqura', 'data-mixed-script': 'ui',
      'data-region': 'EG', 'data-currency': 'EGP', 'data-time-zone': 'Africa/Cairo', 'data-week-start': '6', 'data-hour-cycle': 'h12',
    })
    expect(snapshot.variables).toEqual(inlineVariables(scope))
  })

  test('XS-07 color-scheme and paint are attribute rules rendered once for inline delivery; dark paints its canvas by default, light does not', () => {
    const view = render(
      <>
        <ExperienceScope data-testid="light" />
        <ExperienceScope selection={{ appearance: 'dark' }} data-testid="dark" />
        <ExperienceScope selection={{ appearance: 'dark' }} paint={false} data-testid="dark-unpainted" />
        <ExperienceScope paint data-testid="light-painted" />
      </>,
    )
    expect(screen.getByTestId('light').dataset.appearance).toBe('light')
    expect(screen.getByTestId('dark').dataset.appearance).toBe('dark')
    expect(['light', 'dark', 'dark-unpainted', 'light-painted'].map((id) => screen.getByTestId(id).hasAttribute('data-hz-paint'))).toEqual([false, true, false, true])
    const sheets = document.querySelectorAll('style[data-href="hayzo-experience-base"]')
    expect(sheets).toHaveLength(1)
    expect(sheets[0]!.parentElement).toBe(document.head)
    expect(sheets[0]!.textContent).toContain("[data-hz-experience][data-appearance='dark'] { color-scheme: dark; }")
    expect(sheets[0]!.textContent).toContain('[data-hz-experience][data-hz-paint] { background-color: var(--hz-color-surface-canvas); color: var(--hz-color-text-primary); }')
    expect(view.container.querySelector('style')).toBeNull()
    // React hoists the sheet ahead of the host's stylesheets, so it must never be the first to name a cascade layer.
    expect(sheets[0]!.textContent).not.toContain('@layer')
    // Stylesheet delivery renders no sheet of its own: the host's experienceCss output already holds these rules.
    cleanup()
    document.head.querySelectorAll('style[data-href]').forEach((node) => node.remove())
    render(<ExperienceScope delivery="stylesheet" />)
    expect(document.querySelectorAll('style[data-href="hayzo-experience-base"]')).toHaveLength(0)
  })

  test('XS-08 a brand comes from the catalogue by id; nested scopes inherit the catalogue', () => {
    const acme = defineBrand({ id: 'acme', accent: '#7A1FA2' })
    const catalogue = { brands: [acme] }
    const probe = capture()
    const { container } = render(
      <ExperienceScope catalogue={catalogue} brand="acme">
        <ExperienceScope selection={{ appearance: 'dark' }} data-testid="inner"><Probe onValue={probe.onValue} /></ExperienceScope>
      </ExperienceScope>,
    )
    const outer = scopeOf(container)
    expect(outer.dataset.brand).toBe('acme')
    expect(outer.dataset.hzExperience).toBe('quiet · saas-responsive · ar-EG · acme')
    expect(tokenOn(outer, '--hz-component-button-primary-background')).toBe('#7A1FA2')
    expect(screen.getByTestId('inner').dataset.hzExperience).toBe('quiet · saas-responsive · ar-EG · dark · acme')
    expect(probe.last()).toMatchObject({ brand: 'acme', appearance: 'dark' })
    // The brand prop is shorthand for selection.brand and wins over it.
    const both = render(<ExperienceScope selection={{ brand: 'nile-green' }} brand="desert-amber" />)
    expect(scopeOf(both.container).dataset.brand).toBe('desert-amber')
  })

  test('XS-09 a selection that cannot be composed renders an alert with the typed issue and its fix — no children, no fallback styling', () => {
    const { container } = render(<ExperienceScope brand="acme"><button>لا يظهر</button></ExperienceScope>)
    const alert = screen.getByRole('alert')
    expect(alert.getAttribute('data-hz-experience-error')).toBe('selection')
    expect(alert.querySelector('[data-code]')!.getAttribute('data-code')).toBe('unknown-brand')
    expect(alert.textContent).toContain('defineBrand')
    expect(alert.textContent).toMatch(/العلامة غير موجودة/)
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.querySelector('[data-hz-experience]')).toBeNull()
    for (const [selection, code] of [[{ region: 'AE' }, 'unsupported-region'], [{ locale: 'ar-AE' }, 'unsupported-locale'], [{ visual: 'brutal' }, 'unknown-visual-system']] as const) {
      const view = render(<ExperienceScope selection={selection} />)
      expect(view.container.querySelector('[data-code]')!.getAttribute('data-code')).toBe(code)
      view.unmount()
    }
  })

  test('XS-10 re-rendering with an equal inline selection object does not re-resolve: the context value keeps its identity', () => {
    const probe = capture()
    const spy = vi.fn()
    const Tree = ({ tick }: { tick: number }) => (
      <ExperienceScope selection={{ visual: 'soft', context: 'erp', language: 'ar' }} data-tick={tick}>
        <Probe onValue={(value) => { probe.onValue(value); spy() }} />
      </ExperienceScope>
    )
    const view = render(<Tree tick={1} />)
    view.rerender(<Tree tick={2} />)
    view.rerender(<Tree tick={3} />)
    expect(spy).toHaveBeenCalledTimes(3)
    expect(probe.values[1]).toBe(probe.values[0])
    expect(probe.values[2]).toBe(probe.values[0])
    expect(scopeOf(view.container).dataset.tick).toBe('3')
  })

  test('XS-11 host attributes pass through to the scope element: className, id, data-*, style (after the variables) and ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(<ExperienceScope ref={ref} id="app" className="shell" data-screen="checkout" style={{ minHeight: '10px' }} />)
    const scope = scopeOf(container)
    expect(ref.current).toBe(scope)
    expect([scope.id, scope.className, scope.dataset.screen, scope.style.minHeight]).toEqual(['app', 'shell', 'checkout', '10px'])
    expect(tokenOn(scope, '--hz-component-button-height-md')).toBe('40px')
    // Stylesheet delivery keeps the host style and still writes no variables.
    const sheet = render(<ExperienceScope delivery="stylesheet" style={{ minHeight: '10px' }} />)
    expect(inlineVariables(scopeOf(sheet.container))).toEqual({ 'min-height': '10px' })
  })

  test('XS-12 the scope renders the same variables the pure resolver returns, and useExperience outside a scope still throws', () => {
    const selection: ExperienceSelection = { visual: 'editorial', context: 'erp', language: 'en', appearance: 'dark', contrast: 'more' }
    const resolved = resolveExperienceStyle(selection)
    if (!resolved.ok) throw new Error('unreachable')
    const { container } = render(<ExperienceScope selection={selection} />)
    const scope = scopeOf(container)
    expect(inlineVariables(scope)).toEqual(resolved.style.scopeVariables)
    // Component tokens are not repeated on the element, and none is lost: each reaches its resolved value.
    expect(Object.keys(inlineVariables(scope)).filter((name) => name.startsWith('--hz-component-'))).toEqual([])
    for (const [name, value] of Object.entries(resolved.style.variables)) expect(tokenOn(scope, name), name).toBe(value)
    expect(scopeOf(container).dataset.hzLayers).toBe(resolved.style.layers.join(' '))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Probe onValue={() => {}} />)).toThrowError(/inside an <ExperienceScope>/)
    error.mockRestore()
  })
})
