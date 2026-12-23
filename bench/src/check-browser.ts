/**
 * Does the judge see what a browser draws? Takes the markup of all three reference solutions of `order-note` and the
 * text of all three `format-money` references, lays them out in Chromium, reads the characters by their position on
 * screen, and compares with the judge's own line.
 *
 *   CHROMIUM=/path/to/chrome node bench/src/check-browser.ts
 *
 * Not part of the tests or of a run: it needs a browser. Exit code 1 on any difference.
 */
import path from 'node:path'
import { chromium } from 'playwright-core'
import { taskById } from '../tasks/index.ts'
import { bundleSolution, loadDraw } from './bundle.ts'
import { BENCH, REPO } from './fairness.ts'
import { paragraphs } from './markup.ts'
import { runInSandbox } from './sandbox.ts'
import { visible } from './text.ts'

const { chromiumPath } = (await import(path.join(REPO, 'scripts/chromium.mjs'))) as { chromiumPath: () => string }
const { visualOrder } = await loadDraw()

// Arabic letters join and share boxes, and brackets are drawn mirrored: compare the rest one by one.
const comparable = (line: string): string => line.replace(/[()]/g, '|').replace(/(?:(?=\p{L})\p{Script=Arabic})+/gu, 'ع').replace(/[\s\u00a0\u202f]/g, '')

const samples: string[] = []
for (const id of ['order-note', 'format-money']) {
  const task = taskById(id)
  for (const kind of ['naive', 'platform', 'hayzo']) {
    const { code } = await bundleSolution({ solution: path.join(BENCH, 'references', kind, id, task.file), hayzo: kind === 'hayzo' })
    for (const outcome of (await runInSandbox(code, task.runtime, task.cases)).values()) {
      if (outcome.status !== 'returned' || typeof outcome.value !== 'string') continue
      samples.push(id === 'order-note' ? outcome.value : `<p>الإجمالي: ${outcome.value}</p>`)
    }
  }
}

const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] })
let different = 0
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  for (const html of new Set(samples)) {
    await page.setContent(`<!doctype html><html lang="ar" dir="rtl"><body style="font: 20px sans-serif; white-space: nowrap">${html}</body></html>`)
    const drawn = await page.evaluate(() => {
      const seen: { x: number; c: string }[] = []
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? ''
        for (let i = 0; i < text.length; i++) {
          const range = document.createRange()
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          const box = range.getBoundingClientRect()
          if (box.width > 0) seen.push({ x: box.left + box.width / 2, c: text[i] as string })
        }
      }
      return seen.sort((a, b) => a.x - b.x).map((s) => s.c).join('')
    })
    const judged = paragraphs(html).map((p) => visualOrder(p.text, p.base)).join('')
    if (comparable(drawn) !== comparable(judged)) {
      different++
      console.log(`DIFFERENT ${visible(html)}\n  browser ${visible(drawn)}\n  judge   ${visible(judged)}`)
    }
  }
  console.log(`${browser.version()}: ${new Set(samples).size} lines, ${different} different`)
} finally {
  await browser.close()
}
process.exit(different > 0 ? 1 : 0)
