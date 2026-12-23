// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { BASE_LAYERS, componentChoiceLayer, componentOverlayLayer, componentTableLayer } from '@hayzo/styles'
import type { TokenLayer } from '@hayzo/tokens'
import type { AtomContract } from '../components/contracts'
import { useExperience } from '../platform/experience'
import {
  ALL_APPEARANCE_SELECTIONS,
  ALL_SELECTIONS,
  DEFAULT_SELECTION,
  EVERY_SELECTION_TIMEOUT,
  behaviorShape,
  expectContractMatchesDom,
  expectIdenticalBehaviorDom,
  expectRecipeReadsOnlyOwnTokens,
  expectTokenNamesFollowOwnership,
  inScope,
  readStyles,
  recipeVariables,
  renderedSlots,
  resolveWithComponentLayer,
  scopeElement,
} from './index'

afterEach(cleanup)

const alias = (path: string, type: string, target: string) => ({ path, type, value: { $ref: target }, overridableBy: [] }) as TokenLayer['tokens'][number]
/** A component layer nobody registered: the situation of every new component. */
const chip: TokenLayer = {
  id: 'hz-components-chip',
  type: 'component',
  tokens: [alias('component.chip.height', 'dimension', 'control.height.sm'), alias('component.chip.radius', 'dimension', 'shape.radius.control'), alias('component.chip.background', 'color', 'color.surface.sunken')],
}
const CHIP_CSS = `/* a comment may mention #fff and var(--hz-color-text-primary) */
@layer hayzo {
  [data-hz='chip'] { --_h: var(--hz-component-chip-height); min-block-size: var(--_h); border-radius: var(--hz-component-chip-radius); background: var( --hz-component-chip-background ); }
}`
const contract = (anatomy: string[]): AtomContract => ({ id: 'atomic.chip', version: '0.0.0', purpose: '', nonGoals: [], element: 'span', accessibleName: '', anatomy, variants: {}, states: [], keyboard: [], aria: [], direction: '', recipe: '', supportedContexts: [], limitations: [], tests: [] })

describe('testing utilities', () => {
  test('RTU-01 inScope renders inside an ExperienceScope: Arabic RTL at default density unless told otherwise; scopeElement finds the scope', () => {
    const Probe = () => <output>{((e) => [e.locale, e.direction, e.density])(useExperience()).join(' ')}</output>
    const ar = inScope(<Probe />)
    expect(ar.container.querySelector('output')!.textContent).toBe('ar-EG rtl default')
    expect([scopeElement(ar.container).getAttribute('dir'), scopeElement(ar.container).getAttribute('lang')]).toEqual(['rtl', 'ar-EG'])
    cleanup()
    expect(inScope(<Probe />, { visual: 'soft', context: 'pos', language: 'en' }).container.querySelector('output')!.textContent).toBe('en-US ltr touch')
    expect(DEFAULT_SELECTION).toEqual({ visual: 'quiet', context: 'saas', language: 'ar' })
    expect(() => scopeElement(document.createElement('div'))).toThrow(/No experience scope/)
  })

  test('RTU-02 behaviorShape keeps roles, ARIA, data hooks and native state; drops style, class, dir, lang, ids, copy and scope attributes', () => {
    const { container } = render(
      <div data-hz="chip" data-tone="danger" data-align="right" data-numerals="arab" className="c" style={{ color: 'red' }} dir="rtl" lang="ar" id="x1" title="t">
        <input type="checkbox" defaultChecked aria-describedby="a b" aria-label="تحديد" readOnly />
        <button data-slot="remove" disabled tabIndex={-1}>حذف</button>
      </div>,
    )
    const root = container.firstElementChild!
    expect(behaviorShape(root)).toBe('<div data-hz=chip data-numerals=arab data-tone=danger><input aria-describedby=# # aria-label=$ checked= readonly= type=checkbox checked=true indeterminate=false></><button data-slot=remove disabled= tabindex=-1></></>')
    expect(behaviorShape(root, ['title', /^lang$/])).toContain('<div data-hz=chip data-numerals=arab data-tone=danger lang=ar title=t>')
    // A scope carrier (the scope element, a portal wrapper) says what the experience is, not what the component does.
    cleanup()
    const carrier = render(<div data-hz-portal="" data-hz-experience="k" data-density="touch" data-region="EG" aria-hidden="true"><b data-slot="x" /></div>).container.firstElementChild!
    expect(behaviorShape(carrier)).toBe('<div data-hz-portal=><b data-slot=x></></>')
  })

  test('RTU-03 behaviorShape tells apart what must differ: a role, a state attribute, a checked box, one more described-by id', () => {
    const shape = (ui: React.ReactNode) => {
      const s = behaviorShape(render(ui).container.firstElementChild!)
      cleanup()
      return s
    }
    const base = shape(<input type="checkbox" aria-describedby="a" />)
    expect(shape(<input type="checkbox" aria-describedby="z" id="other" className="k" />)).toBe(base)
    for (const different of [<input type="checkbox" aria-describedby="a b" />, <input type="checkbox" aria-describedby="a" defaultChecked />, <input type="checkbox" aria-describedby="a" data-invalid="" />, <input type="checkbox" aria-describedby="a" role="switch" />]) {
      expect(shape(different)).not.toBe(base)
    }
  })

  test('RTU-04 expectIdenticalBehaviorDom passes for scope-independent DOM and fails when the DOM follows the experience', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const Stable = () => <button data-hz="chip" aria-pressed="false">{useExperience().locale}</button>
    expect(expectIdenticalBehaviorDom(<Stable />)).toBe('<button aria-pressed=false data-hz=chip></>')
    const FollowsDensity = () => <button data-hz="chip" data-size={useExperience().density} />
    expect(() => expectIdenticalBehaviorDom(<FollowsDensity />)).toThrow(/behaviour DOM differs/)
    const FollowsLanguage = () => (useExperience().direction === 'rtl' ? <button role="switch" /> : <button />)
    expect(() => expectIdenticalBehaviorDom(<FollowsLanguage />)).toThrow(/behaviour DOM differs/)
    expect(document.body.querySelector('[data-hz-experience]')).toBeNull() // every render was cleaned up
    // Default: every selection in both appearances; a narrower list can be stated.
    expect(ALL_APPEARANCE_SELECTIONS).toHaveLength(2 * ALL_SELECTIONS.length)
    const LightOnly = () => <button data-hz="chip" data-size={useExperience().density} />
    expect(expectIdenticalBehaviorDom(<LightOnly />, { selections: ALL_SELECTIONS.filter((s) => s.context === 'erp') })).toContain('data-size=compact')
  })

  test('RTU-05 resolveWithComponentLayer resolves an unregistered component layer in every selection, with the context sizes and no issues', () => {
    expect(BASE_LAYERS.some((l) => l.id === chip.id)).toBe(false)
    const all = resolveWithComponentLayer(chip)
    expect(all.map((r) => r.selection)).toEqual(ALL_APPEARANCE_SELECTIONS)
    expect(all.flatMap((r) => r.issues)).toEqual([])
    const height = (context: string) => [...new Set(all.filter((r) => r.selection.context === context).map((r) => r.variables['--hz-component-chip-height']))]
    expect([height('erp'), height('saas'), height('pos')].every((h) => h.length === 1)).toBe(true)
    expect(parseFloat(height('erp')[0]!)).toBeLessThan(parseFloat(height('pos')[0]!))
    expect(all[0]!.variables['--hz-component-button-height-md']).toBeDefined() // the base layers are still there
    expect(resolveWithComponentLayer(chip)).toBe(all) // cached per layer object
  })

  test('RTU-06 resolveWithComponentLayer: a registered layer resolves from the registry; a second layer under a registered id and a broken alias are reported as issues, not thrown', () => {
    expect(BASE_LAYERS).toContain(componentChoiceLayer)
    const registered = resolveWithComponentLayer(componentChoiceLayer)
    expect(registered.flatMap((r) => r.issues)).toEqual([])
    expect(registered[0]!.variables['--hz-component-checkbox-size']).toBeDefined()
    const impostor = resolveWithComponentLayer({ ...componentChoiceLayer, tokens: componentChoiceLayer.tokens.slice(0, 3) })
    expect(impostor.every((r) => r.issues.length > 0 && Object.keys(r.variables).length === 0)).toBe(true)
    const broken = resolveWithComponentLayer({ ...chip, tokens: [alias('component.chip.height', 'dimension', 'control.no-such-token')] })
    expect(broken.every((r) => r.issues.length > 0)).toBe(true)
  })

  test('RTU-07 expectRecipeReadsOnlyOwnTokens accepts a correct recipe and returns its public variables (comments and --_private ignored)', () => {
    expect(expectRecipeReadsOnlyOwnTokens(CHIP_CSS, 'chip', chip)).toEqual(['--hz-component-chip-background', '--hz-component-chip-height', '--hz-component-chip-radius'])
    expect(recipeVariables(CHIP_CSS)).toContain('--_h')
    expect(expectRecipeReadsOnlyOwnTokens(CHIP_CSS, ['chip', 'tag'], chip)).toHaveLength(3)
  })

  test('RTU-08 expectRecipeReadsOnlyOwnTokens rejects: a foreign or semantic token, an unresolved token, a colour literal, a missing @layer, an overridable or literal layer token', () => {
    const fails = (css: string, layer: TokenLayer = chip, prefix = 'chip') => expect(() => expectRecipeReadsOnlyOwnTokens(css, prefix, layer))
    fails(CHIP_CSS.replace('--hz-component-chip-radius', '--hz-component-button-radius')).toThrow(/variables outside/)
    fails(CHIP_CSS.replace('--hz-component-chip-radius', '--hz-shape-radius-control')).toThrow(/variables outside/)
    fails(CHIP_CSS.replace('--hz-component-chip-radius', '--hz-component-chip-shadow')).toThrow(/unresolved/)
    fails(CHIP_CSS.replace('border-radius:', 'color: #161C2A; border-radius:')).toThrow(/colour literals/)
    fails(CHIP_CSS.replace('border-radius:', 'color: rgb(0 0 0 / 50%); border-radius:')).toThrow(/colour literals/)
    fails(CHIP_CSS.replace('@layer hayzo {', '@media all {')).toThrow(/@layer hayzo/)
    fails('@layer hayzo { [data-hz="chip"] { display: block } }').toThrow(/reads no component token/)
    fails(CHIP_CSS, { ...chip, tokens: [...chip.tokens.slice(1), { ...chip.tokens[0]!, overridableBy: ['context'] }] }).toThrow(/must not be overridable/)
    fails(CHIP_CSS, { ...chip, tokens: [...chip.tokens.slice(1), { ...chip.tokens[0]!, value: { value: 28, unit: 'px' } } as TokenLayer['tokens'][number]] }).toThrow(/must be an alias/)
    fails(CHIP_CSS, { ...chip, type: 'semantic' }).toThrow(/component layer/)
  })

  test('RTU-09 expectTokenNamesFollowOwnership: sizes may follow the context, treatment may follow the visual system, and a misnamed token is rejected', () => {
    expect(expectTokenNamesFollowOwnership(chip)).toEqual({ byContext: ['--hz-component-chip-height'], byVisualSystem: ['--hz-component-chip-radius'] })
    // A size hidden behind a treatment name, and a treatment hidden behind a size name.
    expect(() => expectTokenNamesFollowOwnership({ ...chip, tokens: [alias('component.chip.thickness', 'dimension', 'control.height.sm')] })).toThrow(/change with the context/)
    expect(() => expectTokenNamesFollowOwnership({ ...chip, tokens: [alias('component.chip.height', 'dimension', 'shape.radius.control')] })).toThrow(/change with the visual system/)
  })

  test('RTU-10 expectContractMatchesDom: exact anatomy, combined over several roots, nested components keep their own slots', () => {
    const { container } = render(
      <>
        <span data-hz="chip"><i data-slot="icon" /><b data-slot="label" /></span>
        <span data-hz="chip">
          <b data-slot="label" />
          <button data-hz="button" data-slot="remove"><span data-slot="spinner" /></button>
        </span>
      </>,
    )
    const roots = container.querySelectorAll("[data-hz='chip']")
    expect(expectContractMatchesDom(contract(['root', 'icon', 'label', 'remove']), roots)).toEqual(['icon', 'label', 'remove'])
    expect(renderedSlots(roots[1]!)).toEqual(['label', 'remove']) // `spinner` belongs to the nested button
    expect(expectContractMatchesDom(contract(['root', 'icon', 'label', 'remove']), roots[0], { notRendered: ['remove'] })).toEqual(['icon', 'label'])
  })

  test('RTU-11 expectContractMatchesDom rejects: an unlisted slot, an unrendered slot, a root without data-hz, no root, a wrong notRendered name', () => {
    const { container } = render(<span data-hz="chip"><i data-slot="icon" /><b data-slot="label" /></span>)
    const root = container.firstElementChild!
    expect(() => expectContractMatchesDom(contract(['root', 'label']), root)).toThrow(/missing from the contract anatomy/)
    expect(() => expectContractMatchesDom(contract(['root', 'icon', 'label', 'remove']), root)).toThrow(/were not rendered/)
    expect(() => expectContractMatchesDom(contract(['root', 'icon', 'label']), root.firstElementChild)).toThrow(/must carry data-hz/)
    expect(() => expectContractMatchesDom(contract(['root', 'icon', 'label']), container.querySelector('.nope'))).toThrow(/no root element/)
    expect(() => expectContractMatchesDom(contract(['root', 'icon', 'label']), root, { notRendered: ['nope'] })).toThrow(/notRendered names a slot/)
    expect(() => expectContractMatchesDom(contract(['icon', 'label']), root)).toThrow(/anatomy must list "root"/)
  })

  test('RTU-13 every existing family recipe passes gate 3 through the shared function: choice, overlay and table, in light and dark', () => {
    expect(expectRecipeReadsOnlyOwnTokens(readStyles('@hayzo/styles/recipes/choice.css'), ['checkbox', 'radio', 'switch', 'tabs'], componentChoiceLayer).length).toBeGreaterThan(60)
    expect(expectRecipeReadsOnlyOwnTokens(readStyles('@hayzo/styles/recipes/overlay.css'), ['popover', 'tooltip', 'dialog', 'drawer'], componentOverlayLayer).length).toBeGreaterThan(40)
    expect(expectRecipeReadsOnlyOwnTokens(readStyles('@hayzo/styles/recipes/table.css'), 'table', componentTableLayer).length).toBeGreaterThan(10)
    for (const layer of [componentChoiceLayer, componentOverlayLayer, componentTableLayer]) expectTokenNamesFollowOwnership(layer)
  })

  test('RTU-12 readStyles reads a stylesheet through the package exports, from any cwd', () => {
    expect(readStyles('@hayzo/styles/recipes/layer.css')).toMatch(/@layer hayzo;/)
    expect(readStyles('@hayzo/styles/recipes/button.css')).toContain("[data-hz='button']")
  })
})
