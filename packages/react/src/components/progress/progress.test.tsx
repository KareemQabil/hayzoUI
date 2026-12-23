// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { checkContrast, PAGE } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/progress'
import { safeLineHeight } from '@hayzo/styles/typography'
import { ExperienceScope } from '../../platform/experience'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { PROGRESS_CONTRACT, Progress, readProgress } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/progress/progress.css')
const bar = () => screen.getByRole('progressbar')
const root = () => bar().closest<HTMLElement>("[data-hz='progress']")!
const slot = (name: string) => root().querySelector<HTMLElement>(`[data-slot='${name}']`)
const aria = () => ['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((name) => bar().getAttribute(name))

describe('Progress — behaviour', () => {
  test('PG-01 README snippet: a label and a value give a named bar with «٤٥٪» in Arabic', () => {
    inScope(<Progress label="رفع الملفات" value={45} />)
    expect(screen.getByRole('progressbar', { name: 'رفع الملفات' })).toBe(bar())
    expect(aria()).toEqual(['0', '100', '45', '٤٥٪'])
    expect(slot('value')!.innerHTML).toBe('<bdi dir="ltr">٤٥٪</bdi>')
    expect(slot('range')!.style.inlineSize).toBe('45%')
    expect([root().dataset.state, bar().hasAttribute('dir')]).toEqual(['progressing', false])
  })

  test('PG-02 digits and percent sign follow the numerals and not the language', () => {
    for (const [selection, text] of [[{ language: 'ar', numerals: 'latn' }, '45%'], [{ language: 'ar', numerals: 'arab' }, '٤٥٪'], [{ language: 'en' }, '45%']] as const) {
      inScope(<Progress label="x" value={45} />, selection)
      expect([slot('value')!.textContent, bar().getAttribute('aria-valuetext')]).toEqual([text, text])
      cleanup()
    }
  })

  test('PG-03 no value, null or a broken value is indeterminate: no numbers are claimed, and it says so in words', () => {
    for (const value of [undefined, null, Number.NaN, Number.POSITIVE_INFINITY]) {
      inScope(<Progress label="رفع" value={value} />)
      expect(aria()).toEqual([null, null, null, 'جارٍ التنفيذ'])
      expect([root().dataset.state, slot('value'), slot('range')!.style.inlineSize]).toEqual(['indeterminate', null, ''])
      cleanup()
    }
    inScope(<Progress label="Upload" />, { language: 'en' })
    expect(bar().getAttribute('aria-valuetext')).toBe('In progress')
  })

  test('PG-04 the figure is rounded down without binary noise, clamped, and 100 % only at the end', () => {
    const read = (value: number, options = {}) => readProgress(value, options).text
    expect([read(0.29, { max: 1 }), read(0.57, { max: 1 }), read(99.99), read(99.99999999999), read(100), read(250), read(-5)]).toEqual(['29%', '57%', '99%', '99%', '100%', '100%', '0%'])
    expect([read(1, { max: 3, fractionDigits: 1, numerals: 'arab' }), read(15, { min: 10, max: 20 })]).toEqual(['٣٣٫٣٪', '50%'])
    expect(readProgress(5, { min: 10, max: 10 })).toMatchObject({ value: null, percent: null, text: '' })
  })

  test('PG-05 seed 20261223, 600 cases: the figure agrees with exact integer division in both numerals', () => {
    let seed = 20261223
    const random = () => { // mulberry32
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    for (let i = 0; i < 600; i++) {
      const max = 1 + Math.floor(random() * 5000)
      const value = Math.floor(random() * (max + 1))
      const expected = String((BigInt(value) * 100n) / BigInt(max))
      expect(readProgress(value, { max }).text, `${value}/${max}`).toBe(`${expected}%`)
      expect(readProgress(value, { max, numerals: 'arab' }).text).toBe(`${expected.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!)}٪`)
    }
  })

  test('PG-06 formatValue replaces what is shown and what is spoken with the same words; showValue hides only the figure', () => {
    inScope(<Progress label="رفع" value={3} max={5} formatValue={({ value, max, text }) => `${value} من ${max} (${text})`} />)
    expect([slot('value')!.textContent, bar().getAttribute('aria-valuetext')]).toEqual(['3 من 5 (٦٠٪)', '3 من 5 (٦٠٪)'])
    cleanup()
    inScope(<Progress label="رفع" value={3} max={5} showValue={false} />)
    expect([slot('value'), bar().getAttribute('aria-valuetext')]).toEqual([null, '٦٠٪'])
  })

  test('PG-07 an error marks the bar, is announced, and describes it before the description', () => {
    inScope(<Progress label="رفع" value={62} description="catalog.xlsx" error="انقطع الاتصال" id="up" />)
    expect(screen.getByRole('alert').textContent).toBe('انقطع الاتصال')
    expect(bar().getAttribute('aria-describedby')).toBe('up-error up-description')
    expect([root().id, root().hasAttribute('data-invalid'), slot('error-icon')!.getAttribute('aria-hidden')]).toEqual(['up', true, 'true'])
    cleanup()
    inScope(<Progress label="رفع" error="توقف" />)
    expect(bar().hasAttribute('aria-valuetext')).toBe(false) // a stopped bar must not say that it is in progress
  })

  test('PG-08 complete at the maximum; ref goes to the progressbar and DOM attributes to the root', () => {
    const ref = createRef<HTMLDivElement>()
    inScope(<Progress ref={ref} label="رفع" value={5} max={5} size="lg" className="host" {...{ 'data-hz': 'mine', 'data-invalid': '' }} />)
    expect(ref.current).toBe(bar())
    expect([root().dataset.state, root().dataset.size, root().className, root().hasAttribute('data-invalid')]).toEqual(['complete', 'lg', 'host', false])
  })

  test('PG-13 a total that is not a number of things (Infinity, NaN, zero) is an unknown length, never an ARIA value that is not a number', () => {
    for (const max of [Number.POSITIVE_INFINITY, Number.NaN, 0]) {
      inScope(<Progress label="رفع" value={0} max={max} />)
      expect(aria(), String(max)).toEqual([null, null, null, 'جارٍ التنفيذ'])
      cleanup()
    }
  })

  test('PG-14 going from known to unknown and back in one bar: no value is left behind', () => {
    const ui = (value: number | null) => <ExperienceScope selection={{ language: 'ar' }}><Progress label="رفع" value={value} /></ExperienceScope>
    const { rerender } = render(ui(45))
    const element = bar()
    rerender(ui(null))
    expect([bar(), aria(), slot('range')!.style.inlineSize]).toEqual([element, [null, null, null, 'جارٍ التنفيذ'], ''])
    rerender(ui(0))
    expect([aria(), slot('range')!.style.inlineSize, root().dataset.state]).toEqual([['0', '100', '0', '٠٪'], '0%', 'progressing'])
  })

  test('PG-09 a mixed-script label is isolated and still names the bar', () => {
    inScope(<Progress label="رفع catalog.xlsx" value={1} />)
    expect(screen.getByRole('progressbar', { name: 'رفع catalog.xlsx' })).toBe(bar())
    expect(slot('label')!.querySelector('bdi bdi')!.textContent).toBe('catalog.xlsx')
  })
})

describe('Progress — gates', () => {
  const Sample = () => <><Progress label="رفع" value={40} size="sm" description="ملف" /><Progress label="رفع" /><Progress label="رفع" value={62} size="lg" error="توقف" /></>
  test('PG-10 identical behaviour DOM in every experience selection: the direction of the fill is style, not markup', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['role=progressbar', 'aria-valuenow=40', 'data-state=indeterminate', 'data-invalid=']) expect(shape, hook).toContain(hook)
  })

  test('PG-11 the recipe reads every progress token and nothing else, is logical apart from the mirrored movement, stands still on request and passes contrast', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'progress', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const css = recipe.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/\b(left|right)\b|letter-spacing|\d(px|rem)\b/)
    expect(css).toMatch(/:dir\(rtl\)[^{]*\{ --_from: translateX\(100%\); --_to: translateX\(-250%\); \}/)
    expect(css.match(/hz-progress-breathe 2/g)).toHaveLength(2)
    expect(css).toMatch(/@media \(forced-colors: active\)/)
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) expect(Number(/line-height: ([\d.]+)/.exec(css)![1]), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
    const own = (use: 'text' | 'ui', name: string, ...backgrounds: string[]) => ({ use, foreground: `component.progress.${name}`, backgrounds })
    const pairs = [own('text', 'label-color', ...PAGE), own('text', 'help-color', ...PAGE), own('text', 'error-color', ...PAGE), own('ui', 'range', ...PAGE, 'component.progress.track'), own('ui', 'range-invalid', ...PAGE, 'component.progress.track')]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent: [], uncomputable: [] })
  })

  test('PG-12 the contract anatomy is exactly the rendered slots, and every slot and size has a selector', () => {
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(PROGRESS_CONTRACT, container.querySelectorAll("[data-hz='progress']"))
    for (const name of PROGRESS_CONTRACT.anatomy.slice(1)) expect(recipe).toContain(`[data-slot='${name}']`)
    for (const size of PROGRESS_CONTRACT.variants.size!) expect(recipe).toContain(`[data-size='${size}']`)
  })
})
