// @vitest-environment jsdom
import { cleanup } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { receiptTotals } from '@hayzo/arabic/escpos'
import { money, type Rate } from '@hayzo/arabic/money'
import { layer } from '@hayzo/styles/components/tax-summary'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { TAX_SUMMARY_CONTRACT, TaxSummary } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/tax-summary/tax-summary.css')
const egp = (minor: number) => money(minor, 'EGP')
const rows = () => [...document.querySelectorAll<HTMLElement>("[data-slot='row']")].map((row) => [row.dataset.row, row.querySelector('dt')!.textContent, row.querySelector('dd')!.textContent!.replace(/[\u00a0\u202f]/g, ' ')])
const GROUPS: Array<{ amount: ReturnType<typeof egp>; rate: Rate | null }> = [{ amount: egp(1234550), rate: 14 }, { amount: egp(80000), rate: '2.5' }, { amount: egp(1500), rate: null }]

test('TXS-01 README snippet: net, tax with its rate, and total', () => {
  inScope(<TaxSummary amount={egp(10000)} rate={14} />)
  expect(rows()).toEqual([
    ['net', 'قبل الضريبة', '١٠٠٫٠٠ ج.م'],
    ['tax', 'الضريبة ١٤٪', '١٤٫٠٠ ج.م'],
    ['total', 'الإجمالي', '١١٤٫٠٠ ج.م'],
  ])
})

test('TXS-02 a tax-inclusive amount keeps its total to the minor unit', () => {
  inScope(<TaxSummary amount={egp(9999)} rate={14} amountIs="gross" />, { language: 'en' })
  expect(rows().map((row) => row[2])).toEqual(['EGP 87.71', 'EGP 12.28', 'EGP 99.99'])
})

test('TXS-03 one row per rate, each saying what it was computed on, and the columns add up', () => {
  inScope(<TaxSummary groups={GROUPS} />, { language: 'en' })
  expect(rows()).toEqual([
    ['net', 'Before tax', 'EGP 13,160.50'],
    ['tax', 'Tax 14% on 12,345.50', 'EGP 1,728.37'],
    ['tax', 'Tax 2.5% on 800.00', 'EGP 20.00'],
    ['untaxed', 'No tax on 15.00', 'EGP 0.00'],
    ['total', 'Total', 'EGP 14,908.87'],
  ])
})

test('TXS-04 no rate given: a total and no tax row, because no rate is assumed', () => {
  inScope(<TaxSummary amount={egp(10000)} />)
  expect(rows().map((row) => row[0])).toEqual(['total'])
  cleanup()
  const { container } = inScope(<TaxSummary />)
  expect(container.querySelector('[data-hz]')).toBeNull()
})

test('TXS-05 the rate and its sign are one left-to-right piece, whatever the tax is called', () => {
  inScope(<TaxSummary amount={egp(10000)} rate={[1, 40]} taxLabel="ضريبة VAT" />)
  const rate = document.querySelector("[data-slot='rate']")!
  expect([rate.tagName, rate.getAttribute('dir'), rate.textContent]).toEqual(['BDI', 'ltr', '٢٫٥٪'])
  expect(rows()[1]![1]).toBe('ضريبة VAT ٢٫٥٪')
})

test('TXS-06 computed totals are shown with subtotal and discount', () => {
  const totals = receiptTotals({ store: { name: '' }, lines: [{ name: 'أ', unitPrice: egp(10000) }], discount: 10, tax: { rate: 14 } })
  inScope(<TaxSummary totals={totals} />, { language: 'en' })
  expect(rows().map((row) => [row[0], row[2]])).toEqual([['subtotal', 'EGP 100.00'], ['discount', '-EGP 10.00'], ['net', 'EGP 90.00'], ['tax', 'EGP 12.60'], ['total', 'EGP 102.60']])
})

test('TXS-07 rounding is the caller’s to state', () => {
  // 14% of 12.55 is 1.757
  const taxes = (['half-up', 'down', 'up'] as const).map((rounding) => {
    inScope(<TaxSummary amount={egp(1255)} rate={14} rounding={rounding} />, { language: 'en' })
    const text = rows()[1]![2]
    cleanup()
    return text
  })
  expect(taxes).toEqual(['EGP 1.76', 'EGP 1.75', 'EGP 1.76'])
})

test('TXS-08 behaviour DOM is the same in every selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  expectIdenticalBehaviorDom(<TaxSummary groups={GROUPS} />)
})

test('TXS-09 the recipe reads only its own tokens and its line heights hold every catalogue font', () => {
  expectRecipeReadsOnlyOwnTokens(recipe, 'tax-summary', layer)
  expectTokenNamesFollowOwnership(layer)
  for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) for (const [, line] of recipe.matchAll(/line-height: ([\d.]+)/g)) expect(Number(line), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
})

test('TXS-10 the contract lists exactly the rendered slots', () => {
  const { container } = inScope(<TaxSummary groups={GROUPS} />)
  expectContractMatchesDom(TAX_SUMMARY_CONTRACT, container.querySelector("[data-hz='tax-summary']"))
})

test('TXS-11 two rates are already enough for each to say what it was computed on; one rate does not repeat it', () => {
  inScope(<TaxSummary groups={GROUPS.slice(0, 2)} />, { language: 'en' })
  expect(rows().filter((row) => row[0] === 'tax').map((row) => row[1])).toEqual(['Tax 14% on 12,345.50', 'Tax 2.5% on 800.00'])
  cleanup()
  inScope(<TaxSummary groups={GROUPS.slice(0, 1)} />, { language: 'en' })
  expect(rows()[1]![1]).toBe('Tax 14%')
})
