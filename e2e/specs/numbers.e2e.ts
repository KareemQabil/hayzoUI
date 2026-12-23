import { caret, copy, expect, test, VITE } from './support'

test.beforeEach(async ({ page }) => {
  await page.goto(`${VITE}/checks`)
})

test('E2E-01 a typed ١٬٢٥٠٫٥٠ is kept as typed and stored as 1250.50', async ({ page }) => {
  const input = page.locator('#amount')
  await input.pressSequentially('١٬٢٥٠٫٥٠')
  await expect(input).toHaveValue('١٬٢٥٠٫٥٠')
  await expect(page.getByTestId('amount-value')).toHaveText('1250.50')
  await expect(page.getByTestId('amount-error')).toHaveText('none')
  expect(await caret(input)).toEqual([8, 8])
})

test('E2E-02 typing in the middle keeps the caret after the typed digit', async ({ page }) => {
  const input = page.locator('#amount')
  await input.pressSequentially('١٢٥٠')
  await input.evaluate((el: HTMLInputElement) => el.setSelectionRange(2, 2))
  await page.keyboard.type('٩')
  await expect(input).toHaveValue('١٢٩٥٠')
  expect(await caret(input)).toEqual([3, 3])
  await page.keyboard.press('Backspace')
  await expect(input).toHaveValue('١٢٥٠')
  expect(await caret(input)).toEqual([2, 2])
})

test('E2E-03 leaving the field groups the number and coming back restores the draft', async ({ page }) => {
  const input = page.locator('#amount')
  await input.pressSequentially('1250.5')
  await input.blur()
  await expect(input).toHaveValue(/^١\D٢٥٠٫٥$/)
  await input.focus()
  await expect(input).toHaveValue('١٢٥٠٫٥')
  await expect(page.getByTestId('amount-value')).toHaveText('1250.5')
})

for (const [name, pasted, value] of [
  ['Arabic-Indic digits with a bidi mark', '\u200f١٬٢٥٠٫٥٠', '1250.50'],
  ['Persian digits', '۱۲۵۰٫۵', '1250.5'],
  ['a Latin number with spaces around it', '  1250.50 ', '1250.50'],
] as const)
  test(`E2E-04 pasting ${name} gives ${value} with the caret at the end`, async ({ page }) => {
    const input = page.locator('#amount')
    await copy(page, pasted)
    await input.focus()
    await page.keyboard.press('ControlOrMeta+V')
    await expect(page.getByTestId('amount-value')).toHaveText(value)
    const length = (await input.inputValue()).length
    expect(await caret(input)).toEqual([length, length])
  })

for (const [pasted, value, error] of [['1,250.50', '1250.50', 'none'], ['1,250', 'null', 'ambiguous-comma'], ['1,25', 'null', 'ambiguous-comma']] as const)
  test(`E2E-06 a pasted ${pasted} keeps its text, and a comma that could mean two things is reported instead of guessed`, async ({ page }) => {
    const input = page.locator('#amount')
    await copy(page, pasted)
    await input.focus()
    await page.keyboard.press('ControlOrMeta+V')
    await expect(input).toHaveValue(pasted)
    await expect(page.getByTestId('amount-value')).toHaveText(value)
    await expect(page.getByTestId('amount-error')).toHaveText(error)
  })

test('E2E-05 pasting over a selection replaces only the selection', async ({ page }) => {
  const input = page.locator('#amount')
  await copy(page, '٧٧')
  await input.pressSequentially('١٢٣٤')
  await input.evaluate((el: HTMLInputElement) => el.setSelectionRange(1, 3))
  await page.keyboard.press('ControlOrMeta+V')
  await expect(page.getByTestId('amount-value')).toHaveText('1774')
  expect(await caret(input)).toEqual([3, 3])
})
