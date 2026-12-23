import { expect, NEXT, NEXT_DEV, test } from './support'

const servers = process.env.HAYZO_NEXT_DEV === '1' ? { production: NEXT, development: NEXT_DEV } : { production: NEXT }

for (const [mode, url] of Object.entries(servers)) {
  test(`E2E-30 Next ${mode}: a server page prints pure results and renders components with their styles`, async ({ page }) => {
    await page.goto(url)
    await expect(page.getByTestId('money')).toContainText('1,250.50')
    await expect(page.getByTestId('number')).toHaveText(/١\D٢٥٠٫٥/)
    await expect(page.getByTestId('date')).toContainText('23 ديسمبر 2026')
    await expect(page.getByTestId('count')).toContainText('3 فواتير')
    await expect(page.getByTestId('contract')).toContainText('button')
    const button = page.getByRole('button', { name: 'حفظ' })
    expect(await button.evaluate((el) => getComputedStyle(el).backgroundColor), 'the recipe is loaded').not.toMatch(/rgba\(0, 0, 0, 0\)|rgb\(239, 239, 239\)/)
  })

  test(`E2E-31 Next ${mode}: a client page hydrates cleanly and reads a typed ١٬٢٥٠٫٥٠`, async ({ page }) => {
    await page.goto(`${url}/form`)
    await page.getByLabel('المبلغ').pressSequentially('١٬٢٥٠٫٥٠')
    await expect(page.getByTestId('total')).toContainText('1,250.50')
    await page.getByRole('button', { name: 'حفظ' }).click()
    await expect(page.getByRole('dialog', { name: 'تم الحفظ' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'حفظ' })).toBeFocused()
  })
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('E2E-32 Next: the server output is already right-to-left and styled', async ({ page }) => {
    await page.goto(NEXT)
    await expect(page.getByRole('button', { name: 'حفظ' })).toBeVisible()
    await expect(page.locator('[data-hz-experience]')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByTestId('money')).toContainText('1,250.50')
  })
})
