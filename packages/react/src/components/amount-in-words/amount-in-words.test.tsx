// @vitest-environment jsdom
import { cleanup } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { money } from '@hayzo/arabic/money'
import { layer } from '@hayzo/styles/components/amount-in-words'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { AMOUNT_IN_WORDS_CONTRACT, AmountInWords } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/amount-in-words/amount-in-words.css')
const words = () => document.querySelector<HTMLElement>("[data-slot='words']")!

test('AW-01 README snippet: the amount in the language of the scope', () => {
  inScope(<AmountInWords amount={money(150050, 'EGP')} />)
  expect(words().textContent).toBe('ألف وخمسمائة جنيه مصري وخمسون قرشًا')
  cleanup()
  inScope(<AmountInWords amount={money(150050, 'EGP')} />, { language: 'en' })
  expect(words().textContent).toBe('one thousand five hundred Egyptian pounds and fifty piastres')
})

test('AW-02 dual, feminine subunit and closing phrase pass through', () => {
  inScope(<AmountInWords amount={money(1102, 'SAR')} closing="wrap" />)
  expect(words().textContent).toBe('فقط أحد عشر ريالًا سعوديًا وهللتان لا غير')
})

test('AW-03 a second language carries its own lang and dir', () => {
  inScope(<AmountInWords amount={money(300000, 'SAR')} language="en" closing />)
  expect([words().lang, words().getAttribute('dir'), words().textContent]).toEqual(['en', 'ltr', 'three thousand Saudi riyals only'])
})

test('AW-04 a currency without word forms is said to be unavailable, never guessed, and reported once', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  inScope(<><AmountInWords amount={money(5000, 'KWD')} /><AmountInWords amount={money(5000, 'KWD')} fallback="—" /></>)
  const [first, second] = [...document.querySelectorAll<HTMLElement>('p')] as [HTMLElement, HTMLElement]
  expect([first.textContent, first.hasAttribute('data-unavailable'), second.textContent]).toEqual(['لا تتوفر كتابة هذا المبلغ بالحروف', true, '—'])
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.calls[0]![0]).toContain('nouns')
  warn.mockRestore()
})

test('AW-05 null is no amount and renders nothing; zero is an amount', () => {
  const { container } = inScope(<AmountInWords amount={null} />)
  expect(container.querySelector('[data-hz]')).toBeNull()
  cleanup()
  inScope(<AmountInWords amount={money(0, 'EGP')} />)
  expect(words().textContent).toBe('صفر جنيه مصري')
})

test('AW-06 misuse still throws: a wrong option is the developer’s to see', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(() => inScope(<AmountInWords amount={money(1, 'EGP')} closing={'end' as never} />)).toThrow(/closing/)
  error.mockRestore()
})

test('AW-07 behaviour DOM is the same in every selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  expectIdenticalBehaviorDom(<AmountInWords label="المبلغ" amount={money(150050, 'EGP')} />)
})

test('AW-08 the recipe reads only its own tokens; the line leaves room for tanween', () => {
  expectRecipeReadsOnlyOwnTokens(recipe, 'amount-in-words', layer)
  expectTokenNamesFollowOwnership(layer)
  for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) expect(Number(/line-height: ([\d.]+)/.exec(recipe)![1]), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
})

test('AW-09 the contract lists exactly the rendered slots', () => {
  const { container } = inScope(<AmountInWords label="المبلغ" amount={money(150050, 'EGP')} />)
  expectContractMatchesDom(AMOUNT_IN_WORDS_CONTRACT, container.querySelector("[data-hz='amount-in-words']"))
})
