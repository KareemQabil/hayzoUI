import { test as base, expect, type Locator, type Page } from '@playwright/test'

export const SITE = 'http://127.0.0.1:4310'
export const VITE = 'http://127.0.0.1:4311'
export const NEXT = 'http://127.0.0.1:4312'
export const NEXT_DEV = 'http://127.0.0.1:4313'

/** Every test fails on an uncaught error, a console error, or a React or hydration warning. */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`))
      page.on('console', (message) => {
        const text = message.text()
        if (message.type() === 'error' || /hydrat|did not match|Warning:/i.test(text)) problems.push(`${message.type()}: ${text}`)
      })
      await use()
      expect(problems, 'errors reported by the page').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

/** Puts text on the clipboard the way a person does, so it works in every engine without permissions. */
export async function copy(page: Page, text: string) {
  await page.evaluate((value) => {
    const area = document.createElement('textarea')
    area.id = 'e2e-clipboard'
    area.value = value
    document.body.append(area)
    area.focus()
    area.select()
  }, text)
  await page.keyboard.press('ControlOrMeta+C')
  await page.evaluate(() => document.getElementById('e2e-clipboard')!.remove())
}

export const caret = (input: Locator) => input.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])

/** The characters matching `keep` in the order they are drawn, left to right. */
export const drawn = (element: Locator, keep: string) =>
  element.evaluate((root, source) => {
    const pattern = new RegExp(source, 'u')
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const found: { char: string; x: number; y: number }[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? ''
      for (let i = 0; i < text.length; i++) {
        if (!pattern.test(text[i]!)) continue
        const range = document.createRange()
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const box = range.getBoundingClientRect()
        found.push({ char: text[i]!, x: box.x, y: Math.round(box.y) })
      }
    }
    return found.sort((a, b) => a.y - b.y || a.x - b.x).map((f) => f.char).join('')
  }, keep)
