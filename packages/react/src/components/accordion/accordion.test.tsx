// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/accordion'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { ACCORDION_CONTRACT, Accordion, useAccordion } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/accordion/accordion.css')
const ITEMS = [
  { value: 'a', label: 'الشحن', content: <a href="#x">تتبّع</a> },
  { value: 'b', label: 'الإرجاع', content: 'ب' },
  { value: 'c', label: 'مقفل', content: 'ج', disabled: true },
  { value: 'd', label: 'الفاتورة', content: 'د' },
]
const header = (name: string) => screen.getByRole('button', { name })
const open = () => screen.getAllByRole('button').filter((b) => b.getAttribute('aria-expanded') === 'true').map((b) => b.textContent)

describe('Accordion — behaviour', () => {
  test('AC-01 README snippet: one section at a time; the header is a button in a heading and names its panel', () => {
    inScope(<Accordion items={[{ value: 'shipping', label: 'الشحن', content: 'يصل خلال يومين.' }, { value: 'returns', label: 'الإرجاع', content: 'خلال ١٤ يومًا.' }]} />)
    fireEvent.click(header('الشحن'))
    fireEvent.click(header('الإرجاع'))
    expect(screen.getAllByRole('region').map((panel) => panel.textContent)).toEqual(['خلال ١٤ يومًا.'])
    cleanup()
    inScope(<Accordion items={ITEMS} />)
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4)
    expect(open()).toEqual([])
    expect(screen.queryByRole('region')).toBeNull()
    fireEvent.click(header('الشحن'))
    expect(header('الشحن').getAttribute('aria-controls')).toBe(screen.getByRole('region', { name: 'الشحن' }).id)
    fireEvent.click(header('الإرجاع'))
    expect(open()).toEqual(['الإرجاع'])
    fireEvent.click(header('الإرجاع'))
    expect(open()).toEqual([])
  })

  test('AC-02 onValueChange speaks of one value or a list; controlled null is «none»; the parent decides', () => {
    const single = vi.fn()
    inScope(<Accordion items={ITEMS} value={null} onValueChange={single} />)
    fireEvent.click(header('الشحن'))
    expect([single.mock.calls, open()]).toEqual([[['a']], []])
    cleanup()
    inScope(<Accordion items={ITEMS} defaultValue="a" onValueChange={single} />)
    fireEvent.click(header('الشحن'))
    expect(single.mock.lastCall).toEqual([null])
    cleanup()
    const several = vi.fn()
    inScope(<Accordion multiple items={ITEMS} defaultValue={['d']} onValueChange={several} />)
    fireEvent.click(header('الشحن'))
    expect(several.mock.calls).toEqual([[['d', 'a']]])
    expect(open()).toEqual(['الشحن', 'الفاتورة'])
  })

  test('AC-03 collapsible={false}: the open header is announced as unavailable, stays focusable and does nothing', () => {
    const onValueChange = vi.fn()
    inScope(<Accordion collapsible={false} items={ITEMS} defaultValue="a" onValueChange={onValueChange} />)
    const first = header('الشحن')
    expect([first.getAttribute('aria-disabled'), first.hasAttribute('disabled')]).toEqual(['true', false])
    fireEvent.click(first)
    expect([open(), onValueChange.mock.calls.length]).toEqual([['الشحن'], 0])
    fireEvent.click(header('الإرجاع'))
    expect(open()).toEqual(['الإرجاع'])
  })

  test.each(['ar', 'en'] as const)('AC-04 ArrowDown, ArrowUp, Home and End move between headers, skip disabled ones, wrap and ignore the direction (%s)', (language) => {
    inScope(<Accordion items={ITEMS} />, { language })
    const press = (key: string) => {
      const left = fireEvent.keyDown(document.activeElement!, { key })
      return [document.activeElement!.textContent, left]
    }
    header('الشحن').focus()
    expect(press('ArrowDown')).toEqual(['الإرجاع', false])
    expect(press('ArrowDown')).toEqual(['الفاتورة', false])
    expect(press('ArrowDown')).toEqual(['الشحن', false])
    expect(press('ArrowUp')).toEqual(['الفاتورة', false])
    expect(press('Home')).toEqual(['الشحن', false])
    expect(press('End')).toEqual(['الفاتورة', false])
    expect(press('ArrowLeft')).toEqual(['الفاتورة', true])
    expect(open()).toEqual([])
  })

  test('AC-05 a disabled section cannot be opened by the person but can be by the program', () => {
    inScope(<Accordion items={ITEMS} defaultValue="c" />)
    expect(header('مقفل').hasAttribute('disabled')).toBe(true)
    expect(open()).toEqual(['مقفل'])
  })

  test('AC-06 content of a closed section is out of the tab order and the accessibility tree; keys pressed inside a panel are left alone', () => {
    inScope(<Accordion items={ITEMS} />)
    expect(screen.queryByRole('link')).toBeNull()
    fireEvent.click(header('الشحن'))
    const link = screen.getByRole('link', { name: 'تتبّع' })
    link.focus()
    expect(fireEvent.keyDown(link, { key: 'ArrowDown' })).toBe(true)
    expect(document.activeElement).toBe(link)
  })

  test('AC-07 more than six sections are not all landmarks; heading level, description, extra and root passthrough', () => {
    const ref = createRef<HTMLDivElement>()
    inScope(<Accordion ref={ref} id="faq" className="c" data-testid="f" headingLevel={2} defaultValue="0" items={Array.from({ length: 7 }, (_, i) => ({ value: `${i}`, label: `سؤال ${i}`, description: i ? undefined : 'شرح', extra: i ? undefined : <button type="button">قائمة</button>, content: 'ج' }))} />)
    expect(screen.queryByRole('region')).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(7)
    expect(screen.getByRole('button', { name: 'قائمة' }).closest('h2')).toBeNull()
    expect([ref.current!.id, ref.current!.className, ref.current!.dataset.testid, ref.current!.dataset.hz]).toEqual(['faq', 'c', 'f', 'accordion'])
    expect(header('سؤال 0شرح').id).toBe('faq-trigger-0')
  })

  test('AC-08 useAccordion drives bare elements without hayzo components or a scope', () => {
    function Host() {
      const { getTriggerProps, getPanelProps } = useAccordion({ items: ['a', { value: 'b', disabled: true }, 'c'], defaultValue: 'a' })
      return <>{['a', 'b', 'c'].map((key) => <div key={key}><button {...getTriggerProps(key)}>{key}</button><section {...getPanelProps(key)}>{key}!</section></div>)}</>
    }
    render(<Host />)
    header('a').focus()
    fireEvent.keyDown(header('a'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(header('c'))
    fireEvent.click(header('c'))
    expect(screen.getByRole('region', { name: 'c' }).textContent).toBe('c!')
    expect(open()).toEqual(['c'])
  })
})

describe('Accordion — gates', () => {
  const Sample = () => <><Accordion items={ITEMS.map((item) => ({ ...item, description: 'وصف', extra: '٣' }))} defaultValue="a" /><Accordion variant="plain" multiple collapsible={false} items={ITEMS} defaultValue={['b']} /></>

  test('AC-09 identical behaviour DOM in every experience selection; the anatomy is what is rendered', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expectIdenticalBehaviorDom(<Sample />)
    expectContractMatchesDom(ACCORDION_CONTRACT, inScope(<Sample />).container.querySelectorAll("[data-hz='accordion']"))
    for (const slot of ACCORDION_CONTRACT.anatomy.slice(1)) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
    // The content belongs to the application: no rule may reach the parts of another component inside a panel.
    expect(recipe).not.toMatch(/\[data-slot='panel'\](\[hidden\])? +\[/)
    expect(recipe).not.toMatch(/\[data-hz='accordion'\] \[data-slot/)
  })

  test('AC-10 the recipe reads exactly its own tokens, they resolve and name their owner in every selection, and its colours pass contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'accordion', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const c = 'component.accordion'
    const surfaces = [...PAGE, `${c}.background`, `${c}.background-hover`]
    const pairs = [{ use: 'text', foreground: `${c}.foreground`, backgrounds: surfaces }, { use: 'text', foreground: `${c}.muted`, backgrounds: surfaces }, { use: 'ui', foreground: `${c}.focus-color`, backgrounds: surfaces }] as const
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })
})
