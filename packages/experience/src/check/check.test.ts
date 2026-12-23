import { describe, expect, test } from 'vitest'
import {
  balancedResponsive,
  operatorDense,
  touchGuided,
  type ActionSlot,
  type ExperienceTree,
  type InformationSlot,
  type RegionNode,
  type Slot,
} from '../grammar'
import { defineTask } from '../task'
import { erpCustomerLedger, posCheckout, posShiftClose } from '../tasks'
import { ARABIC_LETTER, actSlot, editable, infoSlot, region } from '../test-support'
import { checkEquivalence, checkExperience, diffExperience, primaryActionOf, type Violation } from './index'

/** A writable copy of a tree the composer made, to break one rule at a time. */
const broken = (tree: ExperienceTree, edit: (copy: ExperienceTree) => void): ExperienceTree => {
  const copy = editable(tree) as ExperienceTree
  edit(copy)
  return copy
}
const codes = (violations: readonly Violation[]): string[] => [...new Set(violations.map((v) => v.code))]
const slots = (r: RegionNode): Slot[] => r.slots as Slot[]
const take = (tree: ExperienceTree, regionId: string, match: (slot: Slot) => boolean): Slot => {
  const list = slots(region(tree, regionId) as RegionNode)
  const index = list.findIndex(match)
  if (index < 0) throw new Error('slot not found')
  return list.splice(index, 1)[0] as Slot
}
const isAction = (id: string) => (slot: Slot): boolean => slot.type === 'action' && slot.action === id
const isItem = (id: string) => (slot: Slot): boolean => slot.type === 'information' && slot.item === id

const till = operatorDense(posCheckout)
const board = touchGuided(posCheckout)
const desk = balancedResponsive(posCheckout)

describe('generic invariants', () => {
  test('EXP-45 G-COMPLETE: a missing item, a duplicated action and a slot for something outside the task are each reported', () => {
    expect(checkExperience(posCheckout, till)).toEqual([])

    const missing = checkExperience(posCheckout, broken(till, (t) => void take(t, 'summary', isItem('tax'))))
    expect(missing.map((v) => [v.code, v.subjects])).toEqual([['G-COMPLETE', ['tax']]])
    expect(missing[0]?.message).toContain('"tax" is not placed')

    const twice = checkExperience(posCheckout, broken(desk, (t) => void slots(region(t, 'command-bar') as RegionNode).unshift(editable(actSlot(t, 'hold')) as ActionSlot)))
    expect(twice.filter((v) => v.code === 'G-COMPLETE').map((v) => v.message)).toEqual([expect.stringContaining('"hold" is placed 2 times')])

    const foreign = checkExperience(posCheckout, broken(till, (t) => void (infoSlot(t, 'tax').item = 'tip')))
    expect(foreign.filter((v) => v.code === 'G-COMPLETE').map((v) => v.subjects[0]).sort()).toEqual(['tax', 'tip'])

    // A tree is only valid for the task and version it was composed from.
    expect(codes(checkExperience(posShiftClose, till))).toContain('G-COMPLETE')
  })

  test('EXP-46 G-CRITICAL-EMPHASIS: critical information below emphasis 3 is a violation; 3 is still allowed', () => {
    expect(codes(checkExperience(posCheckout, broken(till, (t) => void (infoSlot(t, 'total').emphasis = 2))))).toEqual(['G-CRITICAL-EMPHASIS', 'K-MIN-EMPHASIS'])
    // The generic floor is 3; this task also asks for 4 through its own constraint.
    expect(codes(checkExperience(posCheckout, broken(till, (t) => void (infoSlot(t, 'total').emphasis = 3))))).toEqual(['K-MIN-EMPHASIS'])
  })

  test('EXP-47 G-CRITICAL-VISIBLE: critical information one step away, in overflow, or in an on-demand region is a violation', () => {
    for (const reach of ['one-step', 'overflow'] as const) {
      expect(codes(checkExperience(posCheckout, broken(till, (t) => void (infoSlot(t, 'total').reach = reach))))).toEqual(['G-CRITICAL-VISIBLE', 'K-ALWAYS-VISIBLE'])
    }
    const narrow = balancedResponsive(posCheckout, { viewport: 'narrow' })
    const hidden = broken(narrow, (t) => {
      const total = take(t, 'summary.pinned', isItem('total')) as InformationSlot
      slots(region(t, 'summary') as RegionNode).push({ ...total, reach: 'one-step' })
      // The pinned region is now empty; remove it from the layout so only one rule is broken.
      const root = t.root as unknown as { children: unknown[] }
      root.children = root.children.filter((child) => (child as RegionNode).id !== 'summary.pinned')
    })
    expect(codes(checkExperience(posCheckout, hidden))).toEqual(['G-CRITICAL-VISIBLE', 'K-ALWAYS-VISIBLE'])
  })

  test('EXP-48 G-PRIMARY-UNIQUE: the primary action must be in view, and no other action may match its emphasis', () => {
    expect(codes(checkExperience(posCheckout, broken(till, (t) => void (actSlot(t, 'pay').reach = 'one-step'))))).toEqual(expect.arrayContaining(['G-PRIMARY-UNIQUE', 'K-ACTION-REACH']))
    const rival = checkExperience(posCheckout, broken(till, (t) => void (actSlot(t, 'hold').emphasis = 4)))
    expect(codes(rival)).toEqual(['G-PRIMARY-UNIQUE'])
    expect(rival[0]?.subjects).toEqual(['pay', 'hold'])
  })

  test('EXP-49 G-PRIMARY-HIGHEST: information in the primary action’s region may not match its emphasis', () => {
    const loud = checkExperience(posCheckout, broken(till, (t) => void (infoSlot(t, 'product-search').emphasis = 4)))
    expect(loud.map((v) => v.code)).toEqual(['G-PRIMARY-HIGHEST'])
    expect(loud[0]?.fix).toBe('Give the primary action emphasis 4 and cap its neighbours at 3.')
    // The same emphasis in another region is fine: the total is 4 in the summary.
    expect(infoSlot(till, 'total').emphasis).toBe(4)
  })

  test('EXP-50 G-DESTRUCTIVE-APART: a destructive action next to the primary one is a violation unless something stands between them', () => {
    const adjacent = broken(till, (t) => {
      const bar = slots(region(t, 'command-bar') as RegionNode)
      const voidOrder = take(t, 'command-bar', isAction('void-order'))
      bar.splice(bar.findIndex(isAction('pay')), 0, voidOrder)
    })
    expect(codes(checkExperience(posCheckout, adjacent))).toEqual(['G-DESTRUCTIVE-APART', 'K-NOT-ADJACENT'])

    const separated = broken(adjacent, (t) => {
      const bar = slots(region(t, 'command-bar') as RegionNode)
      bar.splice(bar.findIndex(isAction('pay')), 0, { type: 'separator', trace: [] })
    })
    expect(checkExperience(posCheckout, separated)).toEqual([])

    // After the primary counts too, and an action that is not in view neither touches nor separates.
    const after = broken(till, (t) => void slots(region(t, 'command-bar') as RegionNode).push(take(t, 'command-bar', isAction('void-order'))))
    expect(codes(checkExperience(posCheckout, after))).toEqual(['G-DESTRUCTIVE-APART', 'K-NOT-ADJACENT'])
    expect(checkExperience(posCheckout, broken(after, (t) => void (actSlot(t, 'void-order').reach = 'one-step')))).toEqual([])
  })

  test('EXP-51 G-REACH-MONOTONE: a secondary action further away than a tertiary one is a violation; destructive actions are exempt', () => {
    const inverted = checkExperience(posCheckout, broken(till, (t) => void (actSlot(t, 'hold').reach = 'overflow')))
    expect(codes(inverted)).toEqual(['G-REACH-MONOTONE'])
    expect(inverted.map((v) => v.subjects)).toEqual(expect.arrayContaining([['hold', 'apply-discount']]))
    // Guarding a destructive secondary action behind a step, with tertiary actions in view, breaks nothing.
    expect(checkExperience(posCheckout, broken(till, (t) => void (actSlot(t, 'void-order').reach = 'one-step')))).toEqual([])
  })

  test('EXP-52 G-LOGICAL-ONLY: a physical side as a key or as a layout value is a violation; item ids and content direction are not', () => {
    const key = broken(till, (t) => void ((region(t, 'workspace') as unknown as Record<string, unknown>).left = true))
    expect(codes(checkExperience(posCheckout, key))).toEqual(['G-LOGICAL-ONLY'])
    const value = broken(till, (t) => void ((region(t, 'summary') as unknown as Record<string, unknown>).anchor = 'inline-right'))
    const found = checkExperience(posCheckout, value)
    expect(found.map((v) => v.code)).toEqual(['G-LOGICAL-ONLY'])
    expect(found[0]?.fix).toContain('physicalSide()')

    // An item legitimately called "items-left" is content, not layout.
    const task = defineTask({
      id: 'demo.stock',
      version: '1.0.0',
      intent: { goal: 'demo.goal', success: 'demo.success', completedBy: 'copy-right' },
      information: [{ id: 'items-left', kind: 'value', dataType: 'identifier', importance: 'primary', volatility: 'live', label: 'demo.items-left' }],
      actions: [{ id: 'copy-right', label: 'demo.copy', importance: 'primary', frequency: 'often', risk: 'safe' }],
      states: [{ id: 'right', kind: 'ready', label: 'demo.ready' }],
      initial: 'right',
    })
    expect(checkExperience(task, balancedResponsive(task))).toEqual([])
    expect(infoSlot(balancedResponsive(task), 'items-left').content.direction).toBe('ltr')
  })

  test('EXP-53 G-WELL-FORMED: emphasis outside 0–4, an unknown reach, a zero ratio, a repeated region and a misplaced region are each reported', () => {
    const run = (edit: (copy: ExperienceTree) => void): string[] => codes(checkExperience(posCheckout, broken(till, edit)).filter((v) => v.code === 'G-WELL-FORMED'))
    expect(run((t) => void (infoSlot(t, 'tax').emphasis = 7 as never))).toEqual(['G-WELL-FORMED'])
    expect(run((t) => void (infoSlot(t, 'tax').emphasis = 1.5 as never))).toEqual(['G-WELL-FORMED'])
    expect(run((t) => void (actSlot(t, 'hold').reach = 'nearby' as never))).toEqual(['G-WELL-FORMED'])
    expect(run((t) => void ((t.root as unknown as { children: { ratio?: { start: number } }[] }).children[1]!.ratio!.start = 0))).toEqual(['G-WELL-FORMED'])
    expect(run((t) => void (t.onDemand as RegionNode[]).push(editable(region(t, 'summary')) as RegionNode))).toEqual(['G-WELL-FORMED'])
    expect(run((t) => void ((region(t, 'navigator.lookup') as { presence: string }).presence = 'persistent'))).toEqual(['G-WELL-FORMED'])
    expect(run((t) => void (infoSlot(t, 'catalogue').reach = 'always'))).toEqual(['G-WELL-FORMED'])
    expect(run((t) => void ((t as { schema: string }).schema = 'something/9'))).toEqual(['G-WELL-FORMED'])
  })

  test('EXP-54 G-STATES-PRESENTED: a state that is not presented, or presented in a region that is not persistent, is a violation', () => {
    const dropped = checkExperience(posCheckout, broken(till, (t) => void (t.states as unknown[]).pop()))
    expect(dropped.map((v) => [v.code, v.subjects])).toEqual([['G-STATES-PRESENTED', ['offline']]])
    const misplaced = checkExperience(posCheckout, broken(till, (t) => void ((t.states[0] as { region: string }).region = 'navigator.lookup')))
    expect(codes(misplaced)).toEqual(['G-STATES-PRESENTED'])
    const invented = checkExperience(posCheckout, broken(till, (t) => void (t.states as unknown[]).push({ state: 'building', kind: 'ready', presentation: 'banner', region: 'status', trace: [] })))
    expect(invented.map((v) => v.subjects)).toEqual([['building']])
  })

  test('EXP-55 G-ACCELERATOR-UNIQUE: two actions with the same accelerator are a violation', () => {
    const clash = checkExperience(posCheckout, broken(till, (t) => void (actSlot(t, 'hold').accelerator = { kind: 'intent', intent: 'confirm', shown: true })))
    expect(clash.map((v) => v.code)).toEqual(['G-ACCELERATOR-UNIQUE'])
    expect([...(clash[0]?.subjects ?? [])].sort()).toEqual(['hold', 'pay'])
  })
})

describe('grammar claims and task constraints', () => {
  test('EXP-56 a grammar’s own claims are checked on its trees: a table on touch, a missing accelerator on dense, a primary action off its anchor', () => {
    const table = checkExperience(posCheckout, broken(board, (t) => void (infoSlot(t, 'catalogue').arrangement = 'table')))
    expect(table.map((v) => [v.code, v.scope])).toEqual([['T-COLLECTIONS', 'grammar']])
    expect(codes(checkExperience(posCheckout, broken(till, (t) => void (infoSlot(t, 'order-lines').arrangement = 'grid'))))).toEqual(['D-COLLECTIONS'])
    expect(codes(checkExperience(posCheckout, broken(till, (t) => void (actSlot(t, 'open-drawer').accelerator = null))))).toEqual(['D-ACCELERATORS'])
    // The balanced grammar does not claim accelerators for every action.
    expect(actSlot(desk, 'open-drawer').accelerator).toBeNull()

    const offAnchor = broken(board, (t) => {
      const bar = slots(region(t, 'command-bar') as RegionNode)
      bar.splice(bar.findIndex(isAction('pay')) + 1, 0, take(t, 'command-bar', isAction('hold')))
    })
    expect(codes(checkExperience(posCheckout, offAnchor))).toEqual(['T-LAYOUT'])
    const shown = broken(board, (t) => {
      actSlot(t, 'void-order').reach = 'always'
      slots(region(t, 'command-bar') as RegionNode).unshift(take(t, 'command-bar', isAction('void-order')))
    })
    expect(codes(checkExperience(posCheckout, shown))).toEqual(['T-ACTIONS'])
    // Take the workspace out of the layout and offer it on demand instead.
    const drawer = broken(desk, (t) => {
      const root = t.root as unknown as { children: unknown[] }
      const split = root.children[2] as { start: RegionNode; end: unknown }
      const workspace = split.start as RegionNode & { presence: string }
      root.children[2] = split.end
      workspace.presence = 'on-demand'
      for (const slot of workspace.slots as InformationSlot[]) (slot as { reach: string }).reach = 'one-step'
      ;(t.onDemand as RegionNode[]).push(workspace)
    })
    // The states that were presented in the workspace lose their persistent home as well.
    expect(codes(checkExperience(posCheckout, drawer))).toEqual(['G-STATES-PRESENTED', 'C-WORKSPACE-STAYS'])
  })

  test('EXP-57 always-visible and action-reach: the shipped trees satisfy them, and a state that hides the item breaks the first', () => {
    const hiding = defineTask({
      ...editable(posCheckout),
      id: 'pos.checkout-variant',
      states: posCheckout.states.map((state) => (state.id === 'error' ? { ...state, hiddenInformation: ['total'] } : state)),
    })
    const found = checkExperience(hiding, operatorDense(hiding))
    expect(found.map((v) => [v.code, v.constraint, v.subjects])).toEqual([['K-ALWAYS-VISIBLE', 'total-visible', ['total', 'error']]])
    expect(found[0]?.scope).toBe('task')

    const far = checkExperience(posShiftClose, broken(operatorDense(posShiftClose), (t) => void (actSlot(t, 'close-shift').reach = 'one-step')))
    // Two rules see it: the primary action left the view, and it is now further away than less important actions.
    expect(codes(far)).toEqual(['G-PRIMARY-UNIQUE', 'G-REACH-MONOTONE'])
    const reach = defineTask({ ...editable(posShiftClose), id: 'pos.shift-close-variant', constraints: [{ kind: 'action-reach', id: 'print-close', label: 'demo.print-close', action: 'print-report', atMost: 'one-step' }] })
    // Under the touch grammar tertiary actions go to overflow, which this variant of the task does not accept.
    expect(checkExperience(reach, touchGuided(reach)).map((v) => [v.code, v.constraint])).toEqual([['K-ACTION-REACH', 'print-close']])
    expect(checkExperience(reach, operatorDense(reach))).toEqual([])
  })

  test('EXP-58 together, before and min-emphasis are checked against where things actually are', () => {
    const shift = operatorDense(posShiftClose)
    const split = broken(shift, (t) => void slots(region(t, 'workspace') as RegionNode).push(take(t, 'summary', isItem('expected-cash'))))
    expect(checkExperience(posShiftClose, split).map((v) => [v.code, v.constraint])).toEqual([['K-TOGETHER', 'reconciliation-together']])

    const reordered = broken(shift, (t) => void slots(region(t, 'summary') as RegionNode).reverse())
    expect(checkExperience(posShiftClose, reordered).map((v) => v.constraint)).toEqual(['expected-before-counted', 'counted-before-variance'])

    // `before` speaks about what is seen together: when one of the two is disclosed, it does not apply.
    const narrow = touchGuided(posCheckout, { viewport: 'narrow' })
    expect(infoSlot(narrow, 'order-lines').reach).toBe('one-step')
    expect(checkExperience(posCheckout, narrow)).toEqual([])
  })

  test('EXP-59 action-availability compares the constraint with the state’s own list, whatever the tree looks like', () => {
    const contradiction = defineTask({
      ...editable(posCheckout),
      id: 'pos.checkout-online-only',
      states: posCheckout.states.map((state) => (state.id === 'offline' ? { ...state, unavailableActions: ['pay'] } : state)),
    })
    for (const tree of [operatorDense(contradiction), touchGuided(contradiction), balancedResponsive(contradiction)]) {
      const found = checkExperience(contradiction, tree)
      expect(found.map((v) => [v.code, v.constraint])).toEqual([['K-ACTION-AVAILABILITY', 'sell-offline']])
      expect(found[0]?.message).toContain('"pay" is unavailable in "offline"')
    }
  })

  test('EXP-60 a violation is self-explanatory: rule id, scope, subjects, what was seen plus the rule, the fix, and Arabic for both', () => {
    const [violation] = checkExperience(posCheckout, broken(till, (t) => void (infoSlot(t, 'total').reach = 'one-step')))
    expect(violation).toMatchObject({
      code: 'G-CRITICAL-VISIBLE',
      scope: 'generic',
      subjects: ['total', 'summary'],
      constraint: null,
      message: '"total" is critical and has reach one-step in the persistent region "summary". Critical information is always in view: in a persistent region, never one step away and never in overflow.',
      fix: 'Move it to a persistent region with reach always; the pinned summary exists for this.',
    })
    expect(violation?.ar.message).toMatch(ARABIC_LETTER)
    expect(violation?.ar.fix).toMatch(ARABIC_LETTER)
    // Identifiers inside the Arabic sentence are isolated so they cannot reorder it.
    expect(violation?.ar.message).toContain('\u2068total\u2069')
  })
})

describe('equivalence: same meaning, different experience', () => {
  test('EXP-61 the till and the tile board are equivalent for checkout, and they differ in region, arrangement, reach, emphasis and accelerators', () => {
    const report = checkEquivalence(posCheckout, till, board)
    expect(report).toEqual({ equivalent: true, differences: [] })

    const diff = diffExperience(till, board)
    const of = (id: string): Record<string, [string, string]> => Object.fromEntries(diff.filter((d) => d.subject.id === id).map((d) => [d.aspect, [d.a, d.b]]))
    expect(of('order-lines')).toEqual({ region: ['workspace', 'summary'], arrangement: ['table', 'list'] })
    expect(of('catalogue')).toEqual({ region: ['navigator', 'workspace'], presence: ['on-demand', 'persistent'], reach: ['one-step', 'always'], arrangement: ['table', 'grid'] })
    expect(of('product-search')).toEqual({ region: ['command-bar', 'workspace'] })
    expect(of('void-order')).toEqual({ reach: ['always', 'one-step'], accelerator: ['delete (shown)', 'delete (not shown)'] })
    expect(of('open-drawer')).toEqual({ reach: ['always', 'overflow'], accelerator: ['position 1 (shown)', 'none'] })
    expect(of('error')).toEqual({ presentation: ['banner', 'blocking'], region: ['status', 'workspace'] })
    // Meaning that must not differ: the total and the primary action.
    expect(of('total')).toEqual({})
    expect(of('pay').reach).toBeUndefined()
    expect(diffExperience(till, till)).toEqual([])
  })

  test('EXP-62 equivalence fails, with the rule that failed, when information, an action, the primary action or a critical item is lost', () => {
    const run = (edit: (copy: ExperienceTree) => void): string[] => checkEquivalence(posCheckout, till, broken(board, edit)).differences.map((d) => d.code)
    expect(run((t) => void take(t, 'inspector', isItem('customer-phone')))).toEqual(['Q-INFORMATION'])
    expect(run((t) => void take(t, 'command-bar', isAction('reprint-receipt')))).toEqual(['Q-ACTIONS'])
    expect(run((t) => void (actSlot(t, 'pay').emphasis = 2))).toEqual(['Q-PRIMARY'])
    expect(run((t) => void (infoSlot(t, 'total').reach = 'one-step'))).toEqual(['Q-CRITICAL'])

    const other = checkEquivalence(posCheckout, till, operatorDense(erpCustomerLedger))
    expect(other.equivalent).toBe(false)
    expect(other.differences.map((d) => d.code)).toContain('Q-SAME-TASK')
    expect(other.differences[0]?.ar.message).toMatch(ARABIC_LETTER)
  })

  test('EXP-63 primaryActionOf reads the primary action off the tree alone: the single most emphatic action in view', () => {
    expect(primaryActionOf(till)).toBe('pay')
    expect(primaryActionOf(touchGuided(posShiftClose))).toBe('close-shift')
    expect(primaryActionOf(balancedResponsive(erpCustomerLedger, { viewport: 'narrow' }))).toBe('collect-payment')
    expect(primaryActionOf(broken(till, (t) => void (actSlot(t, 'hold').emphasis = 4)))).toBeNull()
    expect(primaryActionOf(broken(till, (t) => void (actSlot(t, 'pay').reach = 'overflow')))).not.toBe('pay')
  })
})
