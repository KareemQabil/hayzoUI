// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { createRef, type ComponentPropsWithRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/link'
import { contrastRatio } from '@hayzo/tokens/color'
import { DEFAULT_SELECTION, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { LINK_CONTRACT, Link } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/link/link.css')
const ENGLISH = { ...DEFAULT_SELECTION, language: 'en' as const }

/** Stands for a router's link: it owns the address and spreads the rest, as the README asks. */
function RouterLink({ to, ...props }: { to: string } & ComponentPropsWithRef<'a'>) {
  return <a {...props} href={`/app${to}`} data-router="" />
}

describe('Link — behaviour', () => {
  test('LK-01 README snippet: a plain link with its text as its name and mixed text isolated', () => {
    inScope(<Link href="/invoices">فواتير Acme</Link>)
    const link = screen.getByRole('link', { name: 'فواتير Acme' })
    expect([link.tagName, link.getAttribute('href'), link.hasAttribute('target'), link.hasAttribute('rel'), link.querySelector('svg')]).toEqual(['A', '/invoices', false, false, null])
    expect(link.querySelector('bdi bdi')!.textContent).toBe('Acme')
  })

  test('LK-02 a new tab is safe and announced in the scope’s language without any option', () => {
    inScope(<Link href="https://example.com" target="_blank" rel="nofollow">الموقع</Link>)
    const link = screen.getByRole('link', { name: 'الموقع (يفتح في تبويب جديد)' })
    expect([link.getAttribute('rel'), link.querySelectorAll('svg').length]).toEqual(['nofollow noopener', 1])
    cleanup()
    inScope(<Link href="https://example.com" target="_blank" external>Site</Link>, ENGLISH)
    expect(screen.getByRole('link', { name: 'Site (external link, opens in a new tab)' })).toBeTruthy()
  })

  test('LK-03 external alone announces the other site and stays in the tab; labels can be replaced', () => {
    inScope(<Link href="https://example.com" external labels={{ external: 'موقع حكومي' }}>الضرائب</Link>)
    const link = screen.getByRole('link', { name: 'الضرائب (موقع حكومي)' })
    expect([link.hasAttribute('target'), link.hasAttribute('rel')]).toEqual([false, false])
    expect(link.querySelector('svg')!.dataset.icon).toBe('external-link')
  })

  test('LK-04 render hands every prop to a router link: content, ref, handlers and the hooks the recipe reads', () => {
    const ref = createRef<HTMLAnchorElement>()
    const click = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    inScope(<Link ref={ref} render={(props) => <RouterLink {...props} to="/orders" />} onClick={click} tone="neutral" aria-current="page">الطلبات</Link>)
    const link = screen.getByRole('link', { name: 'الطلبات' })
    fireEvent.click(link)
    expect(click).toHaveBeenCalledTimes(1)
    expect([ref.current === link, link.getAttribute('href'), link.hasAttribute('data-router'), link.dataset.hz, link.dataset.tone, link.getAttribute('aria-current')]).toEqual([true, '/app/orders', true, 'link', 'neutral', 'page'])
  })

  test('LK-05 disabled is still announced as a link, goes nowhere, and does not reach the router', () => {
    const click = vi.fn()
    const render = vi.fn(() => <a href="/x">x</a>)
    inScope(<Link href="/reports" target="_blank" disabled onClick={click} render={render}>التقارير</Link>)
    const link = screen.getByRole('link', { name: /التقارير/ })
    fireEvent.click(link)
    expect([link.getAttribute('aria-disabled'), link.hasAttribute('href'), link.hasAttribute('tabindex'), click.mock.calls.length, render.mock.calls.length]).toEqual(['true', false, false, 0, 0])
  })

  test('LK-06 root passthrough: className, style, id and data-* reach the anchor; own hooks cannot be clobbered', () => {
    const hostile = { 'data-hz': 'mine', 'data-disabled': '' }
    inScope(<Link href="#a" className="c" id="x" style={{ opacity: 0.5 }} data-testid="t" {...hostile}><b>أ</b></Link>)
    const link = screen.getByTestId('t')
    expect([link.className, link.id, link.style.opacity, link.dataset.hz, link.hasAttribute('data-disabled'), link.querySelector('bdi')]).toEqual(['c', 'x', '0.5', 'link', false, null])
  })
})

describe('Link — review', () => {
  test('LK-10 interpolated text is one text: foreign words and phone groups are isolated as in a plain string', () => {
    const number = 'INV-2026-1'
    inScope(<><Link href="#a">فاتورة {number} {7}</Link><Link href="tel:0101234">٠١٠ ١٢٣٤</Link></>)
    const isolates = (name: string) => [...screen.getByRole('link', { name }).querySelectorAll('bdi')].map((b) => [b.getAttribute('dir'), b.textContent])
    expect(isolates('فاتورة INV-2026-1 7')).toEqual([['rtl', 'فاتورة INV-2026-1 7'], ['ltr', 'INV-2026-1']])
    expect(isolates('٠١٠ ١٢٣٤').slice(-2)).toEqual([['ltr', '٠١٠'], ['ltr', '١٢٣٤']])
  })

  test('LK-11 a target keyword is recognised in any case, and the caller’s own aria-disabled is kept', () => {
    inScope(<Link href="#a" target="_BLANK" aria-disabled="true">الموقع</Link>)
    const link = screen.getByRole('link', { name: 'الموقع (يفتح في تبويب جديد)' })
    expect([link.getAttribute('rel'), link.getAttribute('aria-disabled')]).toEqual(['noopener', 'true'])
  })
})

describe('Link — gates', () => {
  const Sample = () => (
    <>
      <Link href="#1">الفواتير</Link>
      <Link href="#2" external target="_blank" tone="neutral" underline="hover">Docs</Link>
      <Link href="#3" disabled>قريبًا</Link>
    </>
  )
  test('LK-07 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=link', 'aria-disabled=true', 'data-slot=icon']) expect(shape, hook).toContain(hook)
  })

  test('LK-08 the recipe reads only its tokens and the contract matches the DOM', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'link', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
    const { container } = inScope(<Sample />)
    expect(expectContractMatchesDom(LINK_CONTRACT, container.querySelectorAll("[data-hz='link']"))).toEqual(['icon'])
  })

  test('LK-09 link text has 4.5:1 and the focus ring 3:1 on the page, in light and dark', () => {
    for (const { variables, selection } of resolveWithComponentLayer(layer)) {
      for (const page of ['--hz-color-surface-canvas', '--hz-color-surface-raised']) {
        const ratio = (name: string) => contrastRatio(variables[`--hz-component-link-${name}`]!, variables[page]!)
        for (const text of ['color-accent', 'color-accent-hover', 'color-neutral', 'color-neutral-hover']) expect(ratio(text), `${text} ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(4.5)
        expect(ratio('focus-color')).toBeGreaterThanOrEqual(3)
      }
    }
  })
})
