// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { checkContrast, PAGE } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/spinner'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { SPINNER_CONTRACT, Spinner } from './index'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const recipe = readStyles('@hayzo/styles/components/spinner/spinner.css')

describe('Spinner — behaviour', () => {
  test('SP2-01 README snippet: <Spinner /> alone says «جارٍ التحميل» in Arabic and "Loading" in English', () => {
    inScope(<Spinner />)
    expect(screen.getByRole('status').textContent).toBe('جارٍ التحميل')
    cleanup()
    inScope(<Spinner />, { language: 'en' })
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })

  test('SP2-02 the label is yours, shown on request with foreign words isolated, or changed through labels', () => {
    inScope(<><Spinner label="جارٍ تصدير PDF" showLabel /><Spinner labels={{ loading: 'لحظة' }} /></>)
    const [first, second] = screen.getAllByRole('status')
    expect(first!.querySelector("[data-slot='label'] bdi bdi")!.textContent).toBe('PDF')
    expect((first!.querySelector("[data-slot='label']") as HTMLElement).style.position).toBe('')
    expect(second!.textContent).toBe('لحظة')
    expect((second!.querySelector("[data-slot='label']") as HTMLElement).style.position).toBe('absolute')
  })

  test('SP2-03 delay: the live region exists first and stays empty, then drawing and text arrive together; unmounting stops the timer', () => {
    vi.useFakeTimers()
    const { unmount } = inScope(<Spinner delay={300} />)
    const status = screen.getByRole('status')
    act(() => void vi.advanceTimersByTime(299))
    expect([status.childElementCount, status.dataset.state]).toEqual([0, 'waiting'])
    act(() => void vi.advanceTimersByTime(1))
    expect(screen.getByRole('status')).toBe(status)
    expect([status.textContent, status.dataset.state]).toEqual(['جارٍ التحميل', 'visible'])
    unmount()
    inScope(<Spinner delay={300} />).unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('SP2-04 decorative: hidden from assistive technology, no role and no text', () => {
    const { container } = inScope(<Spinner decorative />)
    const root = container.querySelector("[data-hz='spinner']")!
    expect([root.getAttribute('aria-hidden'), root.hasAttribute('role'), root.textContent]).toEqual(['true', false, ''])
  })

  test('SP2-05 ref and DOM attributes reach the root; its own hooks survive', () => {
    const ref = createRef<HTMLSpanElement>()
    inScope(<Spinner ref={ref} size="lg" id="s" className="host" {...{ 'data-hz': 'mine' }} />)
    expect([ref.current!.id, ref.current!.className, ref.current!.dataset.hz, ref.current!.dataset.size]).toEqual(['s', 'host', 'spinner', 'lg'])
  })
})

describe('Spinner — gates', () => {
  const Sample = () => <><Spinner /><Spinner size="sm" decorative /><Spinner size="lg" showLabel /></>
  test('SP2-06 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectIdenticalBehaviorDom(<Sample />)).toContain('role=status')
  })

  test('SP2-07 the recipe reads every spinner token and nothing else, does not turn with reduced motion, and passes contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'spinner', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    for (const guard of ['@media (prefers-reduced-motion: reduce)', "[data-motion='reduced']"]) expect(recipe.slice(recipe.indexOf(guard)).split('}')[0]).toContain('hz-spinner-breathe')
    const pairs = [{ use: 'ui' as const, foreground: 'component.spinner.color', backgrounds: PAGE }, { use: 'text' as const, foreground: 'component.spinner.label-color', backgrounds: PAGE }]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent: [], uncomputable: [] })
  })

  test('SP2-08 the contract anatomy is exactly the rendered slots', () => {
    const { container } = inScope(<Sample />)
    expect(expectContractMatchesDom(SPINNER_CONTRACT, container.querySelectorAll("[data-hz='spinner']"))).toEqual(['indicator', 'label'])
    for (const size of SPINNER_CONTRACT.variants.size!) expect(recipe).toContain(`[data-size='${size}']`)
  })
})
