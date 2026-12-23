// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'
import { money } from '@hayzo/arabic/money'
import { layer } from '@hayzo/styles/components/order-line'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { ORDER_LINE_CONTRACT, ORDER_SUMMARY_CONTRACT, OrderLine, OrderSummary, type OrderSummaryLine } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/order-line/order-line.css')
const egp = (minor: number) => money(minor, 'EGP')
const slot = (name: string, root: ParentNode = document) => root.querySelector<HTMLElement>(`[data-slot='${name}']`)
const LINES: OrderSummaryLine[] = [
  { id: 'a', name: 'قهوة Espresso', quantity: 2, unitPrice: egp(3500) },
  { id: 'b', name: 'Pepsi 330ml', unitPrice: egp(1500), taxRate: null },
  { id: 'c', name: 'سندوتش', quantity: 3, unitPrice: egp(125050), discount: 10, note: 'بدون بصل' },
]

test('OL-01 README snippet: quantity, name, unit price and the computed total, each named for a screen reader', () => {
  inScope(<ul><OrderLine name="قهوة Espresso" quantity={2} unitPrice={egp(3500)} /></ul>)
  const text = screen.getByRole('listitem').textContent!
  expect(text).toContain('الكمية: ٢')
  expect(text).toContain('السعر: ٣٥٫٠٠\u00a0ج.م')
  expect(text).toContain('المبلغ: ٧٠٫٠٠\u00a0ج.م')
})

test('OL-02 the total is exact where floats are not: 3 × 0.10 and 0.335 kg', () => {
  inScope(<ul><OrderLine name="أ" quantity="0.1" unitPrice={money(300, 'KWD')} /><OrderLine name="ب" quantity="0.335" unit="كجم" unitPrice={egp(100)} rounding="down" /></ul>)
  const [a, b] = screen.getAllByRole('listitem') as [HTMLElement, HTMLElement]
  expect(slot('total', a)!.textContent).toContain('٠٫٠٣٠')
  expect(slot('total', b)!.textContent).toContain('٠٫٣٣')
  expect(slot('quantity', b)!.textContent).toContain('٠٫٣٣٥\u00a0كجم')
})

test('OL-03 a mixed name isolates its foreign run, and amounts are isolated', () => {
  inScope(<ul><OrderLine name="قهوة Espresso مزدوجة" unitPrice={egp(3500)} /></ul>)
  expect(slot('name')!.querySelector('bdi[dir="ltr"]')!.textContent).toBe('Espresso')
  expect(slot('total')!.querySelector('bdi')!.getAttribute('dir')).toBe('rtl')
})

test('OL-04 a discount shows what was taken off and the total after it', () => {
  inScope(<ul><OrderLine name="أ" quantity={3} unitPrice={egp(125050)} discount={10} /></ul>)
  expect(slot('discount')!.textContent).toMatch(/خصم الصنف: .*٣٧٥٫١٥/)
  expect(slot('total')!.textContent).toContain('٣\u202f٣٧٦٫٣٥')
})

test('OL-05 README snippet: the summary is a labelled section with a list and totals that agree with the lines', () => {
  inScope(<OrderSummary lines={LINES} tax={{ rate: 14 }} discount={5} />)
  const section = screen.getByRole('region', { name: 'ملخص الطلب' })
  expect(within(section).getAllByRole('listitem')).toHaveLength(3)
  const amount = (row: string) => section.querySelector(`[data-row='${row}'] [data-slot='amount']`)!.textContent
  // 70 + 15 + 3376.35 = 3461.35; −5% = 3288.28
  expect(amount('subtotal')).toContain('٣\u202f٤٦١٫٣٥')
  expect(amount('net')).toContain('٣\u202f٢٨٨٫٢٨')
})

test('OL-06 an empty order says so; without a currency it shows no total at all', () => {
  inScope(<OrderSummary lines={[]} />)
  expect(slot('empty')!.textContent).toBe('لا أصناف في الطلب بعد')
  expect(slot('totals')!.textContent).toContain('٠٫٠٠\u00a0ج.م')
  cleanup()
  inScope(<OrderSummary lines={[]} />, { language: 'en' })
  expect(slot('empty')!.textContent).toBe('No items in this order yet')
  expect(slot('totals')).toBeNull()
})

test('OL-07 actions receive their line, and the other rows are not rebuilt when one is removed', () => {
  function Order() {
    const [lines, setLines] = useState(LINES)
    return <OrderSummary lines={lines} renderActions={(line) => <button onClick={() => setLines((all) => all.filter((l) => l !== line))}>{`حذف ${line.name}`}</button>} />
  }
  inScope(<Order />)
  const last = screen.getAllByRole('listitem')[2]
  fireEvent.click(screen.getByRole('button', { name: 'حذف قهوة Espresso' }))
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getAllByRole('listitem')[1]).toBe(last)
})

test('OL-08 attributes reach the root and `ref` the element; labels can be replaced', () => {
  let li: HTMLLIElement | null = null
  inScope(<ul><OrderLine ref={(node) => void (li = node)} id="x" data-sku="7" className="c" name="أ" unitPrice={egp(1)} labels={{ quantity: 'العدد' }} /></ul>)
  expect(li).toBe(screen.getByRole('listitem'))
  expect([li!.id, li!.dataset.sku, li!.className, li!.dataset.hz]).toEqual(['x', '7', 'c', 'order-line'])
  expect(li!.textContent).toContain('العدد: ١')
})

const sample = (
  <>
    <OrderSummary lines={LINES} tax={{ rate: 14 }} currency="EGP" renderActions={() => <button>x</button>} />
    <OrderSummary lines={[]} currency="EGP" />
  </>
)

test('OL-09 behaviour DOM is the same in every selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  expectIdenticalBehaviorDom(sample)
})

test('OL-10 the recipe reads only its own tokens and its line heights hold every catalogue font', () => {
  expectRecipeReadsOnlyOwnTokens(recipe, 'order-line', layer)
  expectTokenNamesFollowOwnership(layer)
  for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) for (const [, line] of recipe.matchAll(/line-height: ([\d.]+)/g)) expect(Number(line), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
})

test('OL-11 both contracts list exactly the rendered slots', () => {
  const { container } = inScope(sample)
  expectContractMatchesDom(ORDER_LINE_CONTRACT, container.querySelectorAll("[data-hz='order-line']"))
  expectContractMatchesDom(ORDER_SUMMARY_CONTRACT, container.querySelectorAll("[data-hz='order-summary']"))
})

test('OL-12 in English the figures are written the English way', () => {
  inScope(<ul><OrderLine name="Coffee" quantity={2} unitPrice={egp(3500)} /></ul>, { language: 'en' })
  expect(screen.getByRole('listitem').textContent).toBe('Qty: 2 ×CoffeePrice: EGP\u00a035.00Amount: EGP\u00a070.00')
})

test('OL-13 a returned item: the minus of the quantity is on the side where its amounts have it', () => {
  const quantity = () => slot('quantity')!.querySelector('bdi bdi')!
  const line = <ul><OrderLine name="قهوة" quantity="-1.5" unit="كجم" unitPrice={egp(3500)} /></ul>
  inScope(line)
  expect([quantity().textContent, quantity().getAttribute('dir')]).toEqual(['-١٫٥', 'rtl'])
  expect(slot('total')!.textContent).toContain('٥٢٫٥٠')
  cleanup()
  inScope(line, { language: 'ar', numerals: 'latn' })
  expect([quantity().textContent, quantity().getAttribute('dir')]).toEqual(['-1.5', 'ltr'])
})

test('OL-14 an order where everything is free takes a percentage discount', () => {
  inScope(<OrderSummary lines={[{ name: 'أ', unitPrice: egp(0) }, { name: 'ب', unitPrice: egp(0), taxRate: null }]} discount={10} tax={{ rate: 14 }} />)
  expect(document.querySelector("[data-row='total'] dd")!.textContent).toContain('٠٫٠٠')
})

test('OL-15 vocalised, long and unbroken names are rendered whole', () => {
  const name = `قَهْوَةٌ مُخْتَصَّة ${'Supercalifragilistic'.repeat(10)} ${'بن '.repeat(80).trim()}`
  inScope(<ul><OrderLine name={name} unitPrice={egp(1)} /></ul>)
  expect(slot('name')!.textContent).toBe(name)
})
