// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/breadcrumb'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { BREADCRUMB_CONTRACT, Breadcrumb } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/breadcrumb/breadcrumb.css')
const EN = { language: 'en' } as const
const PATH = [{ label: 'الرئيسية', href: '/' }, { label: 'المشتريات', href: '/p' }, { label: 'الموردون', href: '/s' }, { label: 'الفواتير', href: '/i' }, 'فاتورة ١١٨']
const crumbs = () => screen.getAllByRole('listitem').map((li) => li.textContent)

describe('Breadcrumb — behaviour', () => {
  test('BC-01 README snippet: links up to the last item, which is the current page and not a link', () => {
    inScope(<Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'الفواتير', href: '/invoices' }, 'فاتورة ١١٨']} />)
    expect(screen.getByRole('navigation', { name: 'مسار التنقل' })).toBeTruthy()
    expect(screen.getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['الرئيسية', '/'], ['الفواتير', '/invoices']])
    const current = document.querySelectorAll("[aria-current='page']")
    expect([current.length, current[0]!.textContent, current[0]!.tagName]).toEqual([1, 'فاتورة ١١٨', 'SPAN'])
  })

  test('BC-02 the last item is not a link even with an address, and an item without one in the middle is text without aria-current', () => {
    inScope(<Breadcrumb items={['المجموعة', { label: 'هنا', href: '/here' }]} />)
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    expect([...document.querySelectorAll('[aria-current]')].map((el) => el.textContent)).toEqual(['هنا'])
  })

  test('BC-03 the separator points along the path: left in RTL, right in LTR, hidden from assistive technology; your own replaces it', () => {
    const path = () => [...document.querySelectorAll("[data-slot='separator'] path")].map((p) => p.getAttribute('d'))
    inScope(<Breadcrumb items={PATH} />)
    const rtl = path()
    expect(rtl).toHaveLength(4)
    expect([...document.querySelectorAll("[data-slot='separator']")].every((s) => s.getAttribute('aria-hidden') === 'true')).toBe(true)
    cleanup()
    inScope(<Breadcrumb items={PATH} />, EN)
    expect(path()[0]).not.toBe(rtl[0])
    // The chevron's tip is its middle point: x of the first «l»/«L» step decides the side it points to.
    expect([rtl[0]!.startsWith('M10'), path()[0]!.startsWith('M6')]).toEqual([true, true])
    cleanup()
    inScope(<Breadcrumb items={PATH.slice(0, 2)} separator="/" />)
    expect(document.querySelector("[data-slot='separator']")!.textContent).toBe('/')
  })

  test('BC-04 maxItems hides the middle behind one named button; it opens in place and focus lands on the first revealed link', () => {
    inScope(<Breadcrumb items={PATH} maxItems={3} />)
    expect(crumbs()).toEqual(['الرئيسية', '…', 'الفواتير', 'فاتورة ١١٨'])
    const more = screen.getByRole('button', { name: 'إظهار المستويات المخفية' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(more)
    expect(crumbs()).toEqual(PATH.map((item) => (typeof item === 'string' ? item : item.label)))
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'المشتريات' }))
    cleanup()
    // One hidden level is not worth a button of the same size.
    inScope(<Breadcrumb items={PATH} maxItems={4} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  test('BC-05 a label that mixes scripts is isolated run by run', () => {
    inScope(<Breadcrumb items={[{ label: 'شركة Nile Foods للتوريد', href: '/n' }, 'x']} />)
    const link = screen.getByRole('link', { name: 'شركة Nile Foods للتوريد' })
    expect([...link.querySelectorAll('bdi bdi')].map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['ltr', 'Nile Foods']])
  })

  test('BC-06 renderLink hands a router everything it needs; root passthrough and ref', () => {
    const ref = createRef<HTMLElement>()
    inScope(<Breadcrumb ref={ref} className="c" data-testid="b" aria-label="مسار الفاتورة" items={PATH.slice(0, 2)} renderLink={({ href, ...link }, item) => <a data-router={String(item.label)} href={`#${href}`} {...link} />} />)
    const link = screen.getByRole('link', { name: 'الرئيسية' })
    expect([link.getAttribute('href'), link.getAttribute('data-router'), link.getAttribute('data-slot')]).toEqual(['#/', 'الرئيسية', 'link'])
    const nav = screen.getByRole('navigation', { name: 'مسار الفاتورة' })
    expect([ref.current === nav, nav.className, nav.getAttribute('data-testid'), nav.hasAttribute('dir')]).toEqual([true, 'c', 'b', false])
  })
})

describe('Breadcrumb — gates', () => {
  const Sample = () => <><Breadcrumb maxItems={2} items={[{ label: 'الرئيسية', href: '/', icon: <i /> }, ...PATH.slice(1)]} /><Breadcrumb items={['أ', 'ب']} /></>

  test('BC-07 identical behaviour DOM in every experience selection; the anatomy is what is rendered', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expectIdenticalBehaviorDom(<Sample />)
    expectContractMatchesDom(BREADCRUMB_CONTRACT, inScope(<Sample />).container.querySelectorAll("[data-hz='breadcrumb']"))
    for (const slot of BREADCRUMB_CONTRACT.anatomy.slice(1)) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
  })

  test('BC-08 the recipe reads exactly its own tokens, they resolve and name their owner in every selection, and its colours pass contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'breadcrumb', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const pairs = [...['foreground', 'muted', 'link', 'link-hover'].map((name) => ({ use: 'text' as const, name })), { use: 'ui' as const, name: 'focus-color' }].map(({ use, name }) => ({ use, foreground: `component.breadcrumb.${name}`, backgrounds: [...PAGE] }))
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })
})
