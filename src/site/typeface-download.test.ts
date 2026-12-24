import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'

const root = path.resolve(import.meta.dirname, '../..')
const file = (name: string) => readFileSync(path.join(root, name))

test('ST-40 the font offered for download is the font of the site, with its licence', () => {
  const zip = file('public/downloads/hayzo-display.zip')
  // Stored without compression (design/typeface/package.py), so each file is found as it is.
  for (const name of ['OFL.txt', 'README.md', 'dist/HayzoDisplay-Black.ttf', 'dist/HayzoDisplay-Bold.ttf', 'dist/hayzo-display.css', 'dist/HayzoDisplay-Black-arabic.woff2', 'dist/HayzoDisplay-Bold-latin.woff2'])
    expect(zip.includes(file(`design/typeface/${name}`)), `${name} is out of date: run python3 design/typeface/package.py`).toBe(true)
})
