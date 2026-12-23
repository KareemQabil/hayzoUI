// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { receiptTotals, renderReceiptText, type ReceiptDocument } from '@hayzo/arabic/escpos'
import { money, toDecimalString } from '@hayzo/arabic/money'
import { layer } from '@hayzo/styles/components/receipt'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { ExperienceScope } from '../../platform/experience'
import { RECEIPT_CONTRACT, Receipt } from './index'
import { receiptPageCss } from './use-receipt-page'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/receipt/receipt.css')
const egp = (minor: number) => money(minor, 'EGP')
const RECEIPT: ReceiptDocument = {
  store: { name: 'مقهى الركن Corner', lines: ['هاتف 0100 000 0000'] },
  number: 'INV-2026/0042',
  meta: [{ label: 'الكاشير', value: 'أحمد Khaled' }, { label: 'التاريخ', value: '2026-12-23 14:05', code: true }],
  lines: [
    { name: 'قهوة', quantity: 2, unitPrice: egp(3500) },
    { name: 'Pepsi 330ml', unitPrice: egp(1500), taxRate: null, note: 'بارد' },
    { name: 'سندوتش', quantity: 3, unitPrice: egp(125050), discount: 10 },
  ],
  tax: { rate: 14 },
  payments: [{ label: 'نقدًا', amount: egp(500000) }],
  footer: ['شكرًا لزيارتكم!'],
}
const QR = <img alt="رمز الفاتورة" src="data:," />
const slot = (name: string) => document.querySelector<HTMLElement>(`[data-slot='${name}']`)

test('RC-01 README snippet: store and lines are enough for a named article with a heading, a table and a total', () => {
  inScope(<Receipt receipt={{ store: { name: 'مقهى الركن' }, lines: [{ name: 'قهوة', quantity: 2, unitPrice: egp(3500) }] }} />)
  const article = screen.getByRole('article', { name: 'إيصال' })
  expect(within(article).getByRole('heading', { level: 2, name: 'مقهى الركن' })).toBeTruthy()
  expect(within(article).getAllByRole('row')).toHaveLength(2)
  expect(document.querySelector("[data-row='total'] dd")!.textContent).toBe('٧٠٫٠٠\u00a0ج.م')
  expect(article.dataset.paper).toBe('80mm')
})

test('RC-02 the article is named by its number, or as the caller says', () => {
  inScope(<Receipt receipt={RECEIPT} />)
  expect(screen.getByRole('article', { name: 'إيصال INV-2026/0042' })).toBeTruthy()
  cleanup()
  inScope(<Receipt receipt={RECEIPT} aria-label="نسخة العميل" />)
  expect(screen.getByRole('article', { name: 'نسخة العميل' })).toBeTruthy()
})

test('RC-03 every item is a row under four column headers, on every paper', () => {
  for (const paper of ['58mm', '80mm', 'a4'] as const) {
    inScope(<Receipt receipt={RECEIPT} paper={paper} />)
    expect(screen.getAllByRole('columnheader').map((el) => el.textContent)).toEqual(['الصنف', 'الكمية', 'السعر', 'المبلغ'])
    expect(within(screen.getAllByRole('row')[1]!).getAllByRole('cell').map((el) => el.textContent)).toEqual(['قهوة', '٢', '× ٣٥٫٠٠', '٧٠٫٠٠'])
    cleanup()
  }
})

test('RC-04 identifiers are one left-to-right piece, free text isolates its foreign runs', () => {
  inScope(<Receipt receipt={RECEIPT} />)
  const values = [...slot('meta')!.querySelectorAll('dd')]
  expect(values.map((dd) => dd.firstElementChild!.getAttribute('dir'))).toEqual(['ltr', 'rtl', 'ltr'])
  expect(values[1]!.querySelector('bdi[dir="ltr"]')!.textContent).toBe('Khaled')
  expect(slot('store')!.querySelector('bdi bdi[dir="ltr"]')!.textContent).toBe('Corner')
})

test('RC-05 the paper and the raw printer print the same total', () => {
  inScope(<Receipt receipt={RECEIPT} />, { language: 'en' })
  const total = document.querySelector("[data-row='total'] dd")!.textContent!
  const line = renderReceiptText(RECEIPT, { language: 'en' }).find((l) => l.startsWith('Total'))!
  expect(line.replace(/\s+/g, ' ')).toBe(`Total ${total.replace(/\s/g, ' ')}`)
  expect(total.replace(/[^\d.]/g, '')).toBe(toDecimalString(receiptTotals(RECEIPT).gross))
})

test('RC-06 payment shows the change, or what is still due', () => {
  inScope(<Receipt receipt={RECEIPT} />)
  expect(document.querySelector("[data-row='change'] dt")!.textContent).toBe('الباقي للعميل')
  cleanup()
  inScope(<Receipt receipt={{ ...RECEIPT, payments: [{ label: 'نقدًا', amount: egp(100) }] }} />)
  expect(document.querySelector("[data-row='due'] dt")!.textContent).toBe('المتبقي على العميل')
  cleanup()
  inScope(<Receipt receipt={{ ...RECEIPT, payments: [] }} />)
  expect(slot('payment')).toBeNull()
})

test('RC-07 the QR slot holds what the caller drew and nothing when there is none', () => {
  inScope(<Receipt receipt={RECEIPT} qr={QR} />)
  expect(within(slot('qr')!).getByRole('img', { name: 'رمز الفاتورة' })).toBeTruthy()
  cleanup()
  inScope(<Receipt receipt={RECEIPT} />)
  expect(slot('qr')).toBeNull()
})

test('RC-08 the total in words is the amount the total row shows', () => {
  inScope(<Receipt receipt={{ store: { name: 'س' }, lines: [{ name: 'ص', unitPrice: egp(1200) }] }} words />)
  expect(slot('words')!.textContent).toBe('فقط اثنا عشر جنيهًا مصريًا لا غير')
})

test('RC-09 a page exactly as long as the receipt is written for one print and removed after it', () => {
  inScope(<Receipt receipt={RECEIPT} paper="58mm" />)
  const article = screen.getByRole('article')
  article.getBoundingClientRect = () => ({ height: 378 }) as DOMRect
  const injected = () => [...document.head.querySelectorAll('style')].map((el) => el.textContent!).filter((css) => /^@page hz-receipt-\w+ \{ size/.test(css))
  window.dispatchEvent(new Event('beforeprint'))
  expect(injected()).toHaveLength(1)
  // 378 px = 100.01 mm
  expect(injected()[0]).toContain('size: 58mm 102mm; margin: 0')
  expect(injected()[0]).toContain(`[data-hz-page='${article.getAttribute('data-hz-page')}']`)
  window.dispatchEvent(new Event('beforeprint'))
  expect(injected()).toHaveLength(1)
  window.dispatchEvent(new Event('afterprint'))
  expect([injected().length, article.hasAttribute('data-hz-page')]).toEqual([0, false])
})

test('RC-10 A4 uses the recipe page, and an unmounted receipt leaves nothing behind', () => {
  const { unmount } = inScope(<Receipt receipt={RECEIPT} paper="a4" />)
  window.dispatchEvent(new Event('beforeprint'))
  expect(screen.getByRole('article').hasAttribute('data-hz-page')).toBe(false)
  unmount()
  const second = inScope(<Receipt receipt={RECEIPT} />)
  window.dispatchEvent(new Event('beforeprint'))
  second.unmount()
  expect([...document.head.querySelectorAll('style')].some((el) => /^@page hz-receipt/.test(el.textContent!))).toBe(false)
  expect(receiptPageCss('p', '80mm', 0)).toContain('size: 80mm 20mm')
})

test('RC-11 the recipe has a valid page for each paper, prints in system colours and never writes `auto` lengths', () => {
  const css = recipe.replace(/\/\*[\s\S]*?\*\//g, '')
  expect([...css.matchAll(/@page ([\w-]+) \{ size: ([^;]+);/g)].map((m) => [m[1], m[2]])).toEqual([['hz-receipt-58', '58mm 297mm'], ['hz-receipt-80', '80mm 297mm'], ['hz-receipt-a4', 'A4']])
  expect(css).toMatch(/@media print \{[\s\S]*color-scheme: light;[\s\S]*background: Canvas;[\s\S]*color: CanvasText;/)
  expect(css).not.toMatch(/\b(?:left|right)\b|letter-spacing|margin-(?:left|right)/)
})

test('RC-12 server totals are shown as given', () => {
  const totals = { ...receiptTotals(RECEIPT) }
  inScope(<Receipt receipt={{ ...RECEIPT, totals: { ...totals, net: egp(100), tax: egp(14), gross: egp(114), taxes: [{ rate: 14, net: egp(100), tax: egp(14), gross: egp(114) }] } }} />, { language: 'en' })
  expect(document.querySelector("[data-row='total'] dd")!.textContent).toBe('EGP\u00a01.14')
})

const sample = (
  <>
    <Receipt receipt={{ ...RECEIPT, discount: 5 }} paper="58mm" qr={QR} words />
    <Receipt receipt={{ ...RECEIPT, lines: [], currency: 'EGP' }} />
  </>
)

test('RC-13 behaviour DOM is the same in every selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  expectIdenticalBehaviorDom(sample)
})

test('RC-14 the recipe reads only its own tokens and its line heights hold every catalogue font', () => {
  expectRecipeReadsOnlyOwnTokens(recipe, 'receipt', layer)
  expectTokenNamesFollowOwnership(layer)
  for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) for (const [, line] of recipe.matchAll(/line-height: ([\d.]+)/g)) expect(Number(line), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi' }))
  expect(recipe).toMatch(/\[data-slot='words'\] \{[^}]*line-height: 1\.92/)
})

test('RC-15 the contract lists exactly the rendered slots', () => {
  const { container } = inScope(sample)
  expectContractMatchesDom(RECEIPT_CONTRACT, container.querySelectorAll("[data-hz='receipt']"))
})

test('RC-16 attributes reach the root and `ref` the article', () => {
  let node: HTMLElement | null = null
  inScope(<Receipt ref={(el) => void (node = el)} id="r1" data-order="42" receipt={RECEIPT} headingLevel={3} />)
  expect(node).toBe(screen.getByRole('article'))
  expect([node!.id, node!.dataset.order]).toEqual(['r1', '42'])
  expect(screen.getByRole('heading', { level: 3 })).toBeTruthy()
})

test('RC-17 words are left out, not left empty, for a currency that has none', () => {
  inScope(<Receipt receipt={{ store: { name: 'س' }, lines: [{ name: 'ص', unitPrice: money(1200, 'KWD') }] }} words />)
  expect(slot('words')).toBeNull()
})

test('RC-18 StrictMode and a change of paper leave one print listener and one page', () => {
  const ui = (paper: '58mm' | '80mm' | 'a4') => <StrictMode><ExperienceScope><Receipt receipt={RECEIPT} paper={paper} /></ExperienceScope></StrictMode>
  const pages = () => [...document.head.querySelectorAll('style')].filter((el) => /^@page hz-receipt-\w+ \{ size/.test(el.textContent!))
  const { rerender, unmount } = render(ui('58mm'))
  rerender(ui('80mm'))
  window.dispatchEvent(new Event('beforeprint'))
  expect(pages().map((el) => /size: (\w+)/.exec(el.textContent!)![1])).toEqual(['80mm'])
  rerender(ui('a4'))
  expect(pages()).toHaveLength(0)
  unmount()
  window.dispatchEvent(new Event('beforeprint'))
  expect(pages()).toHaveLength(0)
})

test('RC-19 a returned item keeps its minus beside its number', () => {
  inScope(<Receipt receipt={{ store: { name: 'س' }, lines: [{ name: 'ص', quantity: -2, unit: 'كجم', unitPrice: egp(100) }] }} />, { language: 'ar', numerals: 'latn' })
  const inner = document.querySelector("td[data-cell='quantity'] bdi bdi")!
  expect([inner.textContent, inner.getAttribute('dir')]).toEqual(['-2', 'ltr'])
})

test('RC-20 the recipe lets a long code break inside the name column and wide figures wrap on 58 mm', () => {
  // Seen in Chromium: with `break-word` a 60-letter code pushed the amounts off 80 mm paper. jsdom has no layout, so the rule is held here.
  expect(recipe).toMatch(/td\[data-cell='name'\] \{[^}]*overflow-wrap: anywhere/)
  expect(recipe).toMatch(/\[data-paper='58mm'\] \[data-slot='line'\] tr \{ display: flex; flex-wrap: wrap; \}/)
})
