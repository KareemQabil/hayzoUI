// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
// The README's first snippet, with its one import line exactly as written there (resolved to this package's entry).
import { Button, ExperienceScope, TextField } from './index'

afterEach(cleanup)

test('RDM-01 the README snippet works as written: an Arabic RTL form with a labelled field and a button that cannot double-submit', async () => {
  let done!: () => void
  const save = vi.fn(() => new Promise<void>((resolve) => (done = resolve)))
  const { container } = render(
    <ExperienceScope>
      <TextField label="اسم العميل" />
      <Button onPress={save}>حفظ</Button>
    </ExperienceScope>,
  )
  const scope = container.querySelector('[data-hz-experience]')!
  expect([scope.getAttribute('dir'), scope.getAttribute('lang')]).toEqual(['rtl', 'ar-EG'])
  expect(container.querySelectorAll('[dir]')).toHaveLength(1) // direction is stated once, by the scope
  const input = screen.getByLabelText('اسم العميل') as HTMLInputElement
  fireEvent.change(input, { target: { value: 'أحمد Khaled' } })
  expect(input.value).toBe('أحمد Khaled')
  const button = screen.getByRole('button', { name: 'حفظ' })
  fireEvent.click(button)
  fireEvent.click(button)
  expect(save).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true')
  expect(screen.getByRole('button').textContent).toBe('حفظ، جارٍ التنفيذ')
  await act(async () => done())
  expect(screen.getByRole('button').hasAttribute('aria-busy')).toBe(false)
})
