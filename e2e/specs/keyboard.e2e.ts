import { expect, test, VITE } from './support'

test.beforeEach(async ({ page }) => {
  await page.goto(`${VITE}/checks`)
})

// Physical arrows, logical result: "next" is to the left in Arabic and to the right in English.
for (const [scope, first, second, next, previous] of [
  ['rtl', 'الأول', 'الثاني', 'ArrowLeft', 'ArrowRight'],
  ['ltr', 'First', 'Second', 'ArrowRight', 'ArrowLeft'],
] as const)
  test(`E2E-10 ${next} moves to the next tab in ${scope}`, async ({ page }) => {
    const root = page.getByTestId(scope)
    const one = root.getByRole('tab', { name: first })
    const two = root.getByRole('tab', { name: second })
    const [a, b] = [(await one.boundingBox())!, (await two.boundingBox())!]
    expect(scope === 'rtl' ? a.x > b.x : a.x < b.x, 'the second tab sits where the arrow points').toBe(true)
    await one.focus()
    await page.keyboard.press(next)
    await expect(two).toBeFocused()
    await expect(two).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press(previous)
    await expect(one).toBeFocused()
  })

test('E2E-11 a dialog takes focus, keeps it, and gives it back to the button that opened it', async ({ page }) => {
  const opener = page.getByTestId('open-dialog')
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('textbox')).toBeFocused()
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((el) => el.contains(document.activeElement)), `after ${i + 1} tabs`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
})
