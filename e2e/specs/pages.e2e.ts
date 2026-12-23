import AxeBuilder from '@axe-core/playwright'
import { expect, NEXT, SITE, test, VITE } from './support'

const PAGES = {
  'site home': `${SITE}/#/site?mount=all`,
  'site status': `${SITE}/#/site/evidence/status`,
  'vite quickstart': `${VITE}/`,
  'vite checks': `${VITE}/checks`,
  'next server page': `${NEXT}/`,
  'next form': `${NEXT}/form`,
}

/**
 * Violations that exist today, each with its owner. A new one fails the run; so does one that has been fixed and is
 * still listed here, so this list can only get shorter.
 */
const KNOWN: Partial<Record<keyof typeof PAGES, string[]>> = {
  'site home': [
    'aria-allowed-attr', // @hayzo/react Table: aria-multiselectable is not allowed on role=table
    'definition-list', // src/site/sections/Hero.tsx: a <dl> with other children
  ],
}

for (const [name, url] of Object.entries(PAGES)) {
  test(`E2E-40 ${name}: nothing scrolls sideways at 390 px`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(url)
    await expect(page.locator('h1').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    const wide = await page.evaluate(() => {
      const root = document.documentElement
      if (root.scrollWidth <= root.clientWidth) return []
      return [...document.querySelectorAll('body *')]
        .filter((el) => { const box = el.getBoundingClientRect(); return box.width > 0 && (box.right > root.clientWidth + 1 || box.left < -1) })
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${JSON.stringify(el.getBoundingClientRect())}`)
        .concat(`page is ${root.scrollWidth} px wide`)
    })
    expect(wide).toEqual([])
  })

  test(`E2E-41 ${name}: axe finds no new WCAG A or AA violation`, async ({ page }) => {
    await page.goto(url)
    await expect(page.locator('h1').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    const known = KNOWN[name as keyof typeof PAGES] ?? []
    expect(violations.filter((v) => !known.includes(v.id)).map((v) => `${v.id} (${v.impact}): ${v.nodes.length} × ${v.nodes[0]?.target}`)).toEqual([])
    expect(known.filter((id) => !violations.some((v) => v.id === id)), 'fixed: remove from KNOWN').toEqual([])
  })
}
