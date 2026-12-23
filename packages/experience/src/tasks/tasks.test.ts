import { describe, expect, test } from 'vitest'
import { checkEquivalence, checkExperience, diffExperience } from '../check'
import { DIRECTIONS, GRAMMAR_IDS, VIEWPORTS, compose, findSlot, informationSlots, isInView, operatorDense, touchGuided } from '../grammar'
import { validateTask } from '../task'
import { ALL_SITUATIONS, ARABIC_LETTER, editable, regionOfSlot } from '../test-support'
import { TASKS, TASK_IDS, TASK_MESSAGES, erpCustomerLedger, labelOf, messageCodesOf, posCheckout, posShiftClose, posShiftCloseSample } from './index'

describe('the three shipped task specs', () => {
  test('EXP-71 each spec is valid, registered under its id, and describes one primary action that completes its intent', () => {
    expect(TASK_IDS).toEqual(['pos.checkout', 'pos.shift-close', 'erp.customer-ledger'])
    for (const id of TASK_IDS) {
      const task = TASKS[id]
      expect(task.id).toBe(id)
      expect(validateTask(editable(task))).toEqual([])
      expect(task.actions.filter((action) => action.importance === 'primary').map((action) => action.id)).toEqual([task.intent.completedBy])
      // The states the brief asks for are all described.
      expect(task.states.map((state) => state.kind)).toEqual(expect.arrayContaining(['empty', 'loading', 'error', 'offline', 'partial', 'ready']))
      expect(task.constraints.length).toBeGreaterThanOrEqual(7)
    }
    expect(posCheckout.information.map((item) => item.id)).toEqual(expect.arrayContaining(['catalogue', 'order-lines', 'tax', 'total', 'customer']))
    expect(posCheckout.actions.map((action) => action.id)).toEqual(expect.arrayContaining(['pay', 'hold', 'void-order']))
  })

  test('EXP-72 every message code a spec uses has Arabic and English text, the Arabic has no Latin letters, and the catalogue has no orphans', () => {
    const used = new Set<string>()
    for (const id of TASK_IDS) {
      for (const code of messageCodesOf(TASKS[id])) {
        used.add(code)
        const ar = labelOf(code)
        const en = labelOf(code, 'en')
        expect(ar, code).toMatch(ARABIC_LETTER)
        expect(ar, code).not.toMatch(/[A-Za-z]/)
        expect(en, code).toMatch(/[A-Za-z]/)
        expect(en, code).not.toMatch(ARABIC_LETTER)
        // Display text never ends up in a spec, and a code never ends up on screen.
        expect(code).toMatch(/^[a-z][a-z0-9.-]+$/)
      }
    }
    expect(Object.keys(TASK_MESSAGES).filter((code) => !used.has(code))).toEqual([])
    expect(used.size).toBe(143)
    expect(labelOf('pos.checkout.action.pay')).toBe('دفع')
    expect(labelOf('pos.checkout.nope')).toBeNull()
    expect(labelOf('constructor')).toBeNull()
  })

  test('EXP-73 every task, under every grammar, in all 270 situations, breaks no rule: generic, grammar or the task’s own (2430 trees)', () => {
    let trees = 0
    for (const id of TASK_IDS) {
      for (const grammar of GRAMMAR_IDS) {
        for (const situation of ALL_SITUATIONS) {
          const tree = compose(TASKS[id], { grammar, situation })
          const violations = checkExperience(TASKS[id], tree)
          expect(violations.map((v) => `${id}/${grammar}/${JSON.stringify(situation)}: ${v.code} ${v.message}`)).toEqual([])
          trees += 1
        }
      }
    }
    expect(trees).toBe(2430)
  })

  test('EXP-74 same meaning, different experience: any two grammars give equivalent trees for the same task, across viewports and directions', () => {
    let pairs = 0
    for (const id of TASK_IDS) {
      for (const a of GRAMMAR_IDS) {
        for (const b of GRAMMAR_IDS) {
          if (a === b) continue
          for (const viewportA of VIEWPORTS) {
            for (const viewportB of VIEWPORTS) {
              for (const direction of DIRECTIONS) {
                // The second tree is composed in the opposite direction on purpose.
                const first = compose(TASKS[id], { grammar: a, situation: { viewport: viewportA, direction } })
                const second = compose(TASKS[id], { grammar: b, situation: { viewport: viewportB, direction: direction === 'rtl' ? 'ltr' : 'rtl' } })
                expect(checkEquivalence(TASKS[id], first, second)).toEqual({ equivalent: true, differences: [] })
                pairs += 1
              }
            }
          }
          // Equivalent is not identical: the default trees of two grammars always differ somewhere.
          expect(diffExperience(compose(TASKS[id], { grammar: a }), compose(TASKS[id], { grammar: b })).length).toBeGreaterThan(0)
        }
      }
    }
    expect(pairs).toBe(3 * 6 * 9 * 2)
  })
})

describe('pos.checkout', () => {
  test('EXP-75 one spec, two tills: scan-first with the order as a table, or tile-first with the order as a ticket beside it', () => {
    const till = operatorDense(posCheckout)
    const board = touchGuided(posCheckout)
    expect([regionOfSlot(till, 'information', 'order-lines'), regionOfSlot(board, 'information', 'order-lines')]).toEqual(['workspace', 'summary'])
    expect([regionOfSlot(till, 'information', 'catalogue'), regionOfSlot(board, 'information', 'catalogue')]).toEqual(['navigator.lookup', 'workspace'])
    expect([till.initialFocus?.id ?? null, board.initialFocus?.id ?? null]).toEqual(['product-search', null])
    // What must not change: the total is in view at full emphasis and pay is the primary action, everywhere.
    for (const grammar of GRAMMAR_IDS) {
      for (const viewport of VIEWPORTS) {
        const tree = compose(posCheckout, { grammar, situation: { viewport } })
        const total = findSlot(tree, { type: 'information', id: 'total' })!
        const pay = findSlot(tree, { type: 'action', id: 'pay' })!
        expect(isInView(total) && total.slot.emphasis === 4).toBe(true)
        expect(isInView(pay) && pay.slot.emphasis === 4).toBe(true)
      }
    }
  })

  test('EXP-76 offline is a state, not a dead end: pay stays available, the catalogue is marked stale, and every grammar shows a banner', () => {
    const offline = posCheckout.states.find((state) => state.kind === 'offline')!
    expect(offline.unavailableActions).toEqual([])
    expect(offline.staleInformation).toEqual(['catalogue'])
    expect(posCheckout.transitions.filter((t) => t.from === 'offline').map((t) => t.to).sort()).toEqual(['building', 'empty'])
    expect(posCheckout.states.find((state) => state.kind === 'empty')?.unavailableActions).toContain('pay')
    for (const grammar of GRAMMAR_IDS) {
      const placed = compose(posCheckout, { grammar }).states.find((s) => s.kind === 'offline')
      expect(placed).toMatchObject({ presentation: 'banner', region: 'status' })
    }
    // The tax rate is a regional fact and is not in the spec: the item is an amount, nothing more.
    expect(JSON.stringify(posCheckout)).not.toMatch(/14|15|rate|percent/)
  })
})

describe('pos.shift-close', () => {
  test('EXP-77 money is integer minor units: the counted total is the sum of the rows and the variance is counted minus expected, exactly', () => {
    const { denominations, expectedCash, countedCash, variance } = posShiftCloseSample
    for (const money of [expectedCash, countedCash, variance, ...denominations.flatMap((row) => [row.denomination, row.amount])]) {
      expect(Number.isSafeInteger(money.minor)).toBe(true)
      expect(money.currency).toBe('EGP')
    }
    for (const row of denominations) expect(row.amount.minor).toBe(row.denomination.minor * row.count)
    expect(denominations.reduce((sum, row) => sum + row.amount.minor, 0)).toBe(countedCash.minor)
    expect(variance.minor).toBe(countedCash.minor - expectedCash.minor)
    expect(variance.minor).toBe(-1500)
    for (const id of ['expected-cash', 'counted-cash', 'variance']) expect(posShiftClose.information.find((item) => item.id === id)?.dataType).toBe('money')
  })

  test('EXP-78 expected, counted and variance stay together, in that order and in view, in every grammar and viewport', () => {
    for (const grammar of GRAMMAR_IDS) {
      for (const viewport of VIEWPORTS) {
        const tree = compose(posShiftClose, { grammar, situation: { viewport } })
        const trio = informationSlots(tree).filter((p) => ['expected-cash', 'counted-cash', 'variance'].includes(p.slot.item))
        expect(trio.map((p) => p.slot.item)).toEqual(['expected-cash', 'counted-cash', 'variance'])
        expect(new Set(trio.map((p) => p.region.id)).size).toBe(1)
        expect(trio.every((p) => isInView(p) && p.slot.emphasis === 4)).toBe(true)
      }
    }
    // Closing is blocked while the expected figure cannot be trusted.
    expect(posShiftClose.states.filter((s) => s.unavailableActions.includes('close-shift')).map((s) => s.id)).toEqual(['loading', 'partial', 'not-counted', 'offline', 'closed'])
  })
})

describe('erp.customer-ledger', () => {
  test('EXP-79 whose ledger and how much they owe are in view in every one of the 810 compositions, even when the customer list is one step away', () => {
    let collapsedNavigator = 0
    for (const grammar of GRAMMAR_IDS) {
      for (const situation of ALL_SITUATIONS) {
        const tree = compose(erpCustomerLedger, { grammar, situation })
        for (const id of ['customer-name', 'balance']) expect(isInView(findSlot(tree, { type: 'information', id })!)).toBe(true)
        expect(isInView(findSlot(tree, { type: 'action', id: 'collect-payment' })!)).toBe(true)
        if (tree.onDemand.some((region) => region.id === 'navigator')) collapsedNavigator += 1
      }
    }
    expect(collapsedNavigator).toBeGreaterThan(0)
    const invoices = (grammar: (typeof GRAMMAR_IDS)[number]): string | null => informationSlots(compose(erpCustomerLedger, { grammar })).find((p) => p.slot.item === 'invoices')?.slot.arrangement ?? null
    expect(GRAMMAR_IDS.map(invoices)).toEqual(['table', 'grid', 'table'])
  })
})
