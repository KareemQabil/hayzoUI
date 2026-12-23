/**
 * The smallest correct usage, exactly as README.md shows it: one import from the public subpath, one call, no
 * configuration. The test fails when the README's first code block and the code run here drift apart, and it
 * pins the numbers the README's tables quote for its ten families.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { controlHeightFor, cssPercent, leadingFor, pairFonts, safeLineHeight } from '@hayzo/styles/typography'

const SNIPPET = `import { safeLineHeight } from '@hayzo/styles/typography'

safeLineHeight('Cairo') // 1.7
safeLineHeight('Cairo', { tashkeel: true }) // 2.34`

test('TYP-01 the README opens with the smallest usage and it runs as written: one import, one call, zero configuration', () => {
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8')
  const firstBlock = /```ts\n([\s\S]*?)\n```/.exec(readme)?.[1]
  expect(firstBlock).toBe(SNIPPET)
  expect(readme.indexOf('```ts')).toBeLessThan(readme.indexOf('\n## '))

  expect(safeLineHeight('Cairo')).toBe(1.7)
  expect(safeLineHeight('Cairo', { tashkeel: true })).toBe(2.34)
})

/** family: control, heading, body, vocalised, one line with full tashkeel, control height at 15px in a 1px border, size-adjust of Inter. */
const TEN: Readonly<Record<string, readonly [number, number, number, number, number, number, string]>> = {
  Cairo: [1.7, 1.55, 1.8, 2.27, 2.34, 30, '91.59%'],
  Tajawal: [1.93, 1.53, 1.94, 2.41, 2.87, 33, '83.17%'],
  'IBM Plex Sans Arabic': [1.72, 1.46, 1.86, 2.44, 2.52, 30, '94.52%'],
  'Noto Sans Arabic': [1.57, 1.48, 1.82, 2.18, 2.23, 28, '98.19%'],
  'Noto Kufi Arabic': [1.64, 1.49, 1.83, 2.2, 2.31, 29, '98.19%'],
  Almarai: [1.6, 1.57, 1.85, 2.34, 2.55, 28, '94.16%'],
  'Readex Pro': [1.75, 1.52, 1.91, 2.42, 2.44, 31, '96.17%'],
  Vazirmatn: [1.45, 1.43, 1.71, 2.14, 2.27, 26, '96.78%'],
  'Noto Naskh Arabic': [1.48, 1.39, 1.67, 1.87, 2.04, 27, '100%'],
  Amiri: [1.82, 1.78, 2.2, 2.67, 2.83, 32, '79.32%'],
}

test('TYP-09 the ten-family table of the README states the values the functions return, and both README files quote them', () => {
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8')
  const english = readFileSync(new URL('./README.en.md', import.meta.url), 'utf8')
  for (const [family, [control, heading, body, vocalised, oneLineVocalised, controlPx, interScale]] of Object.entries(TEN)) {
    expect(leadingFor(family), family).toEqual({ control, heading, body, vocalised })
    expect(safeLineHeight(family, { tashkeel: true }), family).toBe(oneLineVocalised)
    expect(controlHeightFor(family, 15, 1), family).toBe(controlPx)
    expect(cssPercent(pairFonts(family, 'Inter').sizeAdjust), family).toBe(interScale)
    const row = `| ${family} | ${control} | ${heading} | ${body} | ${vocalised} | ${oneLineVocalised} | ${controlPx} | ${interScale} |`
    expect(readme.includes(row), `README.md is missing the row: ${row}`).toBe(true)
    expect(english.includes(row), `README.en.md is missing the row: ${row}`).toBe(true)
  }
})
