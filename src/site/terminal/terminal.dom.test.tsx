// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { SiteProvider } from '../prefs'
import { ControlBar } from '../ui/ControlBar'
import Terminal from './Terminal'

beforeEach(() => localStorage.clear())
afterEach(cleanup)
const show = () => render(<SiteProvider initial={{ language: 'ar', numerals: 'latn' }}><ControlBar /><Terminal today="2026-12-24" /></SiteProvider>)
const input = () => screen.getByRole<HTMLInputElement>('textbox')
const type = (value: string) => { fireEvent.change(input(), { target: { value } }); fireEvent.submit(input().form!) }
const canonical = (root: HTMLElement) => [...root.querySelectorAll('[data-canonical]')].map((e) => e.textContent)

test('TRM-20 a question is answered by its number or its button, and the line that ran is shown', () => {
  const { container } = show()
  type('مبلغ ألف ونص')
  type('٢')
  expect(canonical(container).at(-1)).toBe('100050 EGP')
  type('مبلغ ألف ونص')
  fireEvent.click(container.querySelector('.hzt-choice:not(:disabled)')!)
  expect(canonical(container).at(-1)).toBe('150000 EGP')
  expect(container.textContent).toContain('مبلغ 1500')
})

test('TRM-21 changing the numerals redraws earlier answers and leaves the stored values alone', () => {
  const { container } = show()
  type('مبلغ 75')
  const before = canonical(container)
  expect(container.textContent).toContain('75.00')
  fireEvent.click(screen.getByRole('radio', { name: 'أرقام عربية مشرقية' }))
  expect(container.textContent).toContain('٧٥٫٠٠')
  expect(canonical(container)).toEqual(before)
})

test('TRM-22 the arrows walk the history, Tab completes or leaves the field, and «مسح» empties the log', () => {
  show()
  type('هاتف 01000000101')
  fireEvent.keyDown(input(), { key: 'ArrowUp' })
  expect(input().value).toBe('هاتف 01000000101')
  fireEvent.keyDown(input(), { key: 'ArrowDown' })
  expect(input().value).toBe('')
  expect(fireEvent.keyDown(input(), { key: 'Tab' })).toBe(true)
  fireEvent.change(input(), { target: { value: 'كم' } })
  expect(fireEvent.keyDown(input(), { key: 'Tab' })).toBe(false)
  expect(input().value).toBe('كمية ')
  type('مسح')
  expect(screen.getByRole('log').childElementCount).toBe(0)
})
