/**
 * The smallest correct usage, exactly as README.md shows it: one import, one call, no configuration.
 * The test fails when the README's first code block and the code run here drift apart. The README imports
 * from the package name; inside the package the same entry point is `./index`.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { checkExperience, compose, posCheckout } from './index'

const SNIPPET = `import { checkExperience, compose, posCheckout } from '@hayzo/experience'

const tree = compose(posCheckout) // the checkout task as a layout tree: regions, slots, emphasis, reach

checkExperience(posCheckout, tree) // [] — no rule is broken`

test('EXP-01 the README opens with the smallest usage and it runs as written: one import, one call, zero configuration', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const firstBlock = /```ts\n([\s\S]*?)\n```/.exec(readme)?.[1]
  expect(firstBlock).toBe(SNIPPET)
  expect(readme.indexOf('```ts')).toBeLessThan(readme.indexOf('\n## '))

  const tree = compose(posCheckout)

  expect(checkExperience(posCheckout, tree)).toEqual([])
  // Zero configuration means the Arabic-first defaults: right-to-left, the balanced grammar, a wide viewport.
  expect(tree.grammar.id).toBe('balanced-responsive')
  expect(tree.situation).toEqual({ density: 'default', inputModality: 'pointer', viewport: 'wide', direction: 'rtl', expertise: 'intermediate' })
  expect(tree.task).toEqual({ id: 'pos.checkout', version: '0.1.0' })
})
