// @vitest-environment jsdom
/** The two lab pages of this family, driven the way a visitor uses them. */
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { explain, operatorDense, posCheckout, touchGuided } from '@hayzo/experience'
import { EVERY_SELECTION_TIMEOUT, inScope } from '../testing'
import { lab as grid } from '../../../../src/pages/labs/experience.lab'
import { lab as studio } from '../../../../src/pages/labs/layers-studio.lab'

afterEach(cleanup)

test('XR-26 the studio shows, in both languages, the rules behind a clicked item, and follows the grammar', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  const Lab = studio.component
  inScope(<Lab />)
  const why = screen.getByRole('region', { name: 'لماذا هنا؟' })
  const rules = () => [...why.querySelectorAll('[data-rule]')].map((el) => el.getAttribute('data-rule'))
  const of = (tree: ReturnType<typeof operatorDense>, id: string) => explain(tree).find((e) => e.subject.type !== 'state' && e.subject.id === id)!.steps
  const shown = () => document.querySelector('[data-studio]')!
  fireEvent.click(shown().querySelector('[data-item="order-lines"]')!)
  const dense = of(operatorDense(posCheckout), 'order-lines')
  expect(rules()).toEqual(dense.map((s) => s.rule))
  expect(within(why).getAllByText(dense[0]!.statement.ar).length).toBeGreaterThan(0)
  expect(within(why).getAllByText(dense[0]!.statement.en).length).toBeGreaterThan(0)
  fireEvent.click(shown().querySelector('[data-action="pay"] button')!)
  expect(rules()).toEqual(of(operatorDense(posCheckout), 'pay').map((s) => s.rule))
  fireEvent.click(screen.getByRole('radio', { name: 'لمس موجَّه' }))
  expect(rules()).toEqual(of(touchGuided(posCheckout), 'pay').map((s) => s.rule))
  expect(shown().querySelector('[data-grammar="touch-guided"]')).toBeTruthy()
})

test('XR-27 the comparison lab draws the three tasks in the three grammars with no broken landmark name', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  const Lab = grid.component
  inScope(<Lab />)
  expect(document.querySelectorAll('[data-hz="experience"]')).toHaveLength(9)
  const names = [...document.querySelectorAll('section[aria-label]')].map((el) => el.getAttribute('aria-label'))
  expect(new Set(names).size).toBe(names.length)
})
