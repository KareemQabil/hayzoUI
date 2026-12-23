import type { Locator, Page } from '@playwright/test'
import { drawn, expect, test, VITE } from './support'

test.beforeEach(async ({ page }) => {
  await page.goto(`${VITE}/checks`)
  await page.evaluate(() => document.fonts.ready)
})

test('E2E-20 digit groups are drawn in the order they are read, inside a right-to-left sentence', async ({ page }) => {
  expect(await drawn(page.getByTestId('money'), '[٠-٩]')).toBe('١٢٥٠٥٠٠٠٠')
  expect(await drawn(page.getByTestId('phone'), '[0-9]')).toBe('201012345678')
  // Hijri date: the day is on the right of the year, digits inside each number left to right.
  expect(await drawn(page.getByTestId('date'), '[٠-٩]')).toBe('١٤٤٨١٤')
})

test('E2E-21 the order check itself can fail: groups split by ASCII spaces are drawn reversed', async ({ page }) => {
  await page.evaluate(() => document.querySelector('[data-testid="money"]')!.replaceChildren('١ ٢٥٠ ٠٠٠'))
  expect(await drawn(page.getByTestId('money'), '[٠-٩]')).toBe('٠٠٠٢٥٠١')
})

/** Pixel rows that hold dark ink in and just around an element. */
async function inkOf(page: Page, copy: Locator) {
  const box = (await copy.boundingBox())!
  const image = await page.screenshot({ clip: { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 } })
  return page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height)
    let count = 0
    for (let y = 0; y < bitmap.height; y++)
      for (let x = 0; x < bitmap.width; x++)
        if (data[(y * bitmap.width + x) * 4]! < 128) {
          count++
          break
        }
    return count
  }, [...image])
}

/**
 * The ink of an element compared with the same text drawn in the open. Both are painted black on white and the pixel
 * rows that hold ink are counted: a control that cuts a tail or a mark holds fewer rows than the open copy.
 */
async function inkRows(page: Page, element: Locator) {
  await element.evaluate((el) => {
    document.getElementById('e2e-ink')?.remove()
    const style = getComputedStyle(el)
    const text = el instanceof HTMLInputElement ? el.value : el.textContent!
    const stage = document.createElement('div')
    stage.id = 'e2e-ink'
    stage.dir = style.direction
    stage.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;display:flex;gap:80px;align-items:flex-start;padding:80px'
    // The component again, inside a copy of its scope element, so its recipe applies unchanged. Only paint is overridden.
    el.toggleAttribute('data-e2e-ink', true)
    const scope = el.closest('[data-hz-experience]')!.cloneNode(false) as HTMLElement
    const root = el.closest('[data-hz]')!.cloneNode(true) as HTMLElement
    el.toggleAttribute('data-e2e-ink', false)
    scope.append(root)
    // Nothing else may leave ink near the element (a field's own label would fill the rows a clipped mark is missing).
    root.style.visibility = 'hidden'
    for (const node of [root, ...root.querySelectorAll<HTMLElement>('*')])
      node.style.cssText += ';color:#000!important;background:#fff!important;border-color:transparent!important;box-shadow:none!important;outline:none!important'
    ;(root.hasAttribute('data-e2e-ink') ? root : root.querySelector<HTMLElement>('[data-e2e-ink]')!).style.visibility = 'visible'
    const open = document.createElement('span')
    open.id = 'e2e-ink-open'
    open.textContent = text
    open.style.cssText = `white-space:pre;font:${style.font};line-height:3;color:#000`
    stage.append(scope, open)
    document.body.append(stage)
  })
  return { real: await inkOf(page, page.locator('#e2e-ink [data-e2e-ink]')), open: await inkOf(page, page.locator('#e2e-ink-open')) }
}

async function expectWholeInk(page: Page, element: Locator) {
  const ink = await inkRows(page, element)
  expect(ink.open, 'the open copy has ink').toBeGreaterThan(8)
  expect(ink.real, `rows of ink, ${ink.open} in the open`).toBeGreaterThanOrEqual(ink.open - 1)
}

test('E2E-22 buttons and labels do not cut the tails of غ ع ج or the marks above them', async ({ page }) => {
  for (const part of ['[data-hz="button"]', '[data-slot="label"]'])
    for (const element of await page.getByTestId('tall').locator(part).all()) await expectWholeInk(page, element)
})

test('E2E-24 a text field cuts no more of its marks than a bare <input> in the same font', async ({ page, browserName }) => {
  // Not "cuts nothing": Chromium clips the text of any <input> to about the font's own ascent and descent, whatever the
  // line-height or height, so stacked marks (لِلَّٰهِ, إِ) lose rows in a bare input too. Measured in the Chromium of Playwright 1.63, DejaVu
  // Sans 15 px: 19 rows of 24. Only the font's metrics can change that; this test keeps the component from adding to it.
  const field = page.getByTestId('tall').locator('input')
  const { real, open } = await inkRows(page, field)
  await page.evaluate(() => {
    const copy = document.querySelector<HTMLInputElement>('#e2e-ink [data-e2e-ink]')!
    const bare = document.createElement('input')
    bare.id = 'e2e-ink-bare'
    bare.value = copy.value
    bare.dir = 'rtl'
    bare.style.cssText = `font:${getComputedStyle(copy).font};line-height:normal;border:0;padding:0;margin:0;outline:0;color:#000;background:#fff`
    document.getElementById('e2e-ink')!.replaceChildren(bare)
  })
  const bare = await inkOf(page, page.locator('#e2e-ink-bare'))
  test.info().annotations.push({ type: 'ink', description: `${browserName}: field ${real}, bare input ${bare}, open ${open} rows` })
  console.log(`E2E-24 ${browserName}: field ${real}, bare input ${bare}, open ${open} rows of ink`)
  expect(bare).toBeGreaterThan(8)
  expect(real).toBeGreaterThanOrEqual(bare - 1)
})

test('E2E-23 the ink check itself can fail: a one-line box that hides overflow is caught', async ({ page }) => {
  await page.addStyleTag({ content: '[data-hz="button"]{overflow:hidden!important;height:14px!important;min-height:0!important;line-height:1!important;padding-block:0!important}' })
  const ink = await inkRows(page, page.getByTestId('tall').locator('[data-hz="button"]').first())
  expect(ink.real).toBeLessThan(ink.open - 1)
})
