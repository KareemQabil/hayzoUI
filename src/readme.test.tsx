// @vitest-environment jsdom
// The first snippets of the root README, run as written there: every `expression // result` line is looked up in the
// file and its result compared with what the code returns.
import fs from 'node:fs'
import path from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { matchText } from '@hayzo/arabic'
import { formatDate } from '@hayzo/arabic/date'
import { amountInWords, money } from '@hayzo/arabic/money'
import { parseNumber } from '@hayzo/arabic/number'
import { counted } from '@hayzo/arabic/plural'
import { CurrencyField, ExperienceScope } from '@hayzo/react'
import { afterEach, expect, test } from 'vitest'

afterEach(cleanup)
const readme = fs.readFileSync(path.resolve(import.meta.dirname, '../README.md'), 'utf8')
const plain = (text: string) => text.replace(/[\u2066-\u2069\u200e\u200f\u061c]/g, '').replace(/[\u00a0\u202f]/g, ' ')

test('RDM-02 the quick look of the README returns what its comments say', () => {
  const order = { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }
  expect(readme).toContain(`const order = { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }`)
  const lines: [string, string][] = [
    [`parseNumber('١٬٢٥٠٫٥٠').canonical`, `'${parseNumber('١٬٢٥٠٫٥٠').canonical}'`],
    [`parseNumber('1,250').suggestions`, parseNumber('1,250').suggestions.map((s) => s.canonical).join(' or ')],
    [`matchText('فاطمة أحمد', 'فاطمه احمد').match`, String(matchText('فاطمة أحمد', 'فاطمه احمد').match)],
    ['counted(3, order)', plain(counted(3, order))],
    ['counted(11, order)', plain(counted(11, order))],
    [`formatDate('2026-12-24', { calendar: 'islamic-umalqura' })`, plain(formatDate('2026-12-24', { calendar: 'islamic-umalqura' }))],
    [`amountInWords(money(125050, 'EGP'))`, plain(amountInWords(money(125050, 'EGP')))],
  ]
  const shown = lines.map(([code]) => readme.split('\n').find((line) => line.startsWith(code))?.split('// ')[1] ?? 'not in the README')
  expect(lines.map(([, result], i) => (shown[i] as string).startsWith(result) ? result : shown[i])).toEqual(lines.map(([, result]) => result))
})

test('RDM-03 the README field is an Arabic right-to-left amount that accepts Arabic digits, with nothing configured', () => {
  expect(readme).toContain('<CurrencyField label="المبلغ المدفوع" currency="EGP" />')
  const { container } = render(
    <ExperienceScope>
      <CurrencyField label="المبلغ المدفوع" currency="EGP" name="paid" />
    </ExperienceScope>,
  )
  expect(container.querySelector('[data-hz-experience]')?.getAttribute('dir')).toBe('rtl')
  const input = screen.getByLabelText(/المبلغ المدفوع/) as HTMLInputElement
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value: '١٬٢٥٠٫٥٠' } })
  fireEvent.blur(input)
  expect(input.getAttribute('aria-invalid')).not.toBe('true')
  expect(container.querySelector<HTMLInputElement>('input[name="paid"]')?.value).toMatch(/^1250\.50?$/)
})
