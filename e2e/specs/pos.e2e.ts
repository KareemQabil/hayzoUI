import { expect, SITE, test } from './support'

const PAGE = `${SITE}/#/site/pos`

test('E2E-50 a sale by keyboard alone, where a held Enter does not close the receipt', async ({ page }) => {
  await page.goto(PAGE)
  await page.getByRole('radio', { name: 'لوحة مفاتيح وماسح' }).check()
  await page.getByRole('searchbox').first().focus()
  for (const code of ['2000001', '٢٠٠٠٠١٠']) {
    await page.keyboard.type(code)
    await page.keyboard.press('Enter')
  }
  await page.keyboard.press('Control+Enter')
  await expect(page.getByRole('textbox', { name: 'المبلغ المستلم من العميل' })).toBeFocused()
  await page.keyboard.type('200')
  for (let i = 0; i < 5; i++) {
    await page.keyboard.down('Enter')
    await page.waitForTimeout(60)
  }
  const receipt = page.getByRole('dialog', { name: 'تم البيع' })
  await expect(receipt).toBeVisible()
  await page.keyboard.up('Enter')
  await expect(receipt).toContainText('T1-000001')
  await page.keyboard.press('Enter')
  await expect(receipt).toBeHidden()
})

test('E2E-51 a card charged with a lost answer is charged once, across a reload', async ({ page }) => {
  await page.goto(PAGE)
  await page.getByRole('radio', { name: 'يخصم ويضيع الرد' }).check()
  await page.locator('button[data-entry]').first().click()
  await page.getByRole('button', { name: /^دفع/ }).click()
  await page.getByRole('radio', { name: 'بطاقة' }).check()
  await page.getByRole('button', { name: /^خصم المبلغ من البطاقة/ }).click()
  await expect(page.getByRole('button', { name: 'سؤال البنك عن النتيجة' })).toBeFocused()
  await page.reload()
  await page.getByRole('button', { name: 'متابعة الدفع' }).click()
  await page.getByRole('button', { name: 'سؤال البنك عن النتيجة' }).click()
  await expect(page.getByRole('dialog', { name: 'تم البيع' })).toBeVisible()
  await expect(page.locator('.hzs-pos-book div', { hasText: 'مبالغ خُصمت من بطاقات' }).locator('dd')).toHaveText(/^[1١]$/)
})

test('E2E-52 the receipt is printed alone', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'print() cannot be observed the same way in the other two')
  await page.addInitScript(() => {
    window.print = () => void ((window.parent as unknown as { printed: string }).printed = document.body.innerText)
  })
  await page.goto(PAGE)
  await page.locator('button[data-entry]').first().click()
  await page.getByRole('button', { name: /^دفع/ }).click()
  await page.locator('[data-hz=numeric-keypad] button').first().click()
  await page.getByRole('button', { name: 'إتمام البيع' }).click()
  await page.getByRole('button', { name: 'طباعة الإيصال' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed ?? '')).toContain('T1-000001')
  expect(await page.evaluate(() => (window as unknown as { printed: string }).printed)).not.toContain('جرّب المشكلات')
})
