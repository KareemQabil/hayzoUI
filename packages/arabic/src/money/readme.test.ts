/**
 * The smallest correct usage, exactly as README.md shows it: one import from the public subpath, one call each,
 * no configuration. The test fails when the README's first code block and the code run here drift apart.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { amountInWords, formatMoney, money, parseMoney } from '@hayzo/arabic/money'

const SNIPPET = `import { amountInWords, formatMoney, money, parseMoney } from '@hayzo/arabic/money'

const total = money(150050, 'EGP') // 1,500.50 EGP, stored as 150050 piastres

formatMoney(total) // '1,500.50 ج.م'
amountInWords(total) // 'ألف وخمسمائة جنيه مصري وخمسون قرشًا'
parseMoney('١٬٥٠٠٫٥٠', 'EGP').money // { minor: 150050, currency: 'EGP' }`

test('MNY-90 the README opens with the smallest usage and it runs as written: one import, one call each, zero configuration', () => {
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8')
  const firstBlock = /```ts\n([\s\S]*?)\n```/.exec(readme)?.[1]
  expect(firstBlock).toBe(SNIPPET)
  expect(readme.indexOf('```ts')).toBeLessThan(readme.indexOf('\n## '))

  const total = money(150050, 'EGP')

  // The space before the symbol is U+00A0, so the amount never wraps away from its currency.
  expect(formatMoney(total)).toBe('1,500.50\u00a0ج.م')
  expect(amountInWords(total)).toBe('ألف وخمسمائة جنيه مصري وخمسون قرشًا')
  expect(parseMoney('١٬٥٠٠٫٥٠', 'EGP').money).toEqual({ minor: 150050, currency: 'EGP' })
})
