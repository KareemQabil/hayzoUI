import { describe, expect, test } from 'vitest'
import { checkExperience } from '../check'
import { ExperienceError } from '../errors'
import { defineTask, type TaskInput } from '../task'
import { erpCustomerLedger, posCheckout, posShiftClose } from '../tasks'
import { actSlot, editable, infoSlot, region, regionOfSlot } from '../test-support'
import {
  BALANCED_RESPONSIVE,
  GRAMMARS,
  GRAMMAR_IDS,
  OPERATOR_DENSE,
  VIEWPORTS,
  actionSlots,
  balancedResponsive,
  compose,
  composeWith,
  defineGrammar,
  findSlot,
  informationSlots,
  isInView,
  operatorDense,
  persistentRegions,
  physicalSide,
  regionsOf,
  resolveSituation,
  touchGuided,
  type ExperienceTree,
  type GrammarProfile,
  type LayoutNode,
} from './index'

const inViewActions = (tree: ExperienceTree): string[] => actionSlots(tree).filter(isInView).map((p) => p.slot.action)
const reachOf = (tree: ExperienceTree): Record<string, string> => Object.fromEntries(informationSlots(tree).map((p) => [p.slot.item, p.slot.reach]))
const thrown = (run: () => unknown): ExperienceError => {
  try {
    run()
  } catch (error) {
    if (error instanceof ExperienceError) return error
    throw error
  }
  throw new Error('expected an ExperienceError')
}

describe('situation and entry points', () => {
  test('EXP-23 each grammar has a default situation, all right-to-left, and any part of it can be replaced', () => {
    expect(operatorDense(posCheckout).situation).toEqual({ density: 'compact', inputModality: 'keyboard', viewport: 'wide', direction: 'rtl', expertise: 'expert' })
    expect(touchGuided(posCheckout).situation).toEqual({ density: 'touch', inputModality: 'touch', viewport: 'medium', direction: 'rtl', expertise: 'novice' })
    expect(balancedResponsive(posCheckout).situation).toEqual({ density: 'default', inputModality: 'pointer', viewport: 'wide', direction: 'rtl', expertise: 'intermediate' })
    expect(touchGuided(posCheckout, { viewport: 'narrow' }).situation).toMatchObject({ viewport: 'narrow', density: 'touch' })
    expect(resolveSituation(BALANCED_RESPONSIVE, { direction: 'ltr', expertise: undefined })).toMatchObject({ direction: 'ltr', expertise: 'intermediate' })
    // compose(task, { grammar }) and the named function are the same thing.
    expect(compose(posCheckout, { grammar: 'operator-dense' })).toEqual(operatorDense(posCheckout))
  })

  test('EXP-33 a situation value outside the vocabulary and an unknown grammar are errors with a code, a fix and Arabic text', () => {
    const bad = thrown(() => compose(posCheckout, { situation: { viewport: 'huge' as never, colour: 'red' } as never }))
    expect(bad.code).toBe('invalid-situation')
    expect(bad.issues.map((issue) => issue.code)).toEqual(['situation.value', 'situation.field'])
    expect(bad.fix).toBe('Use one of: narrow, medium, wide.')
    expect(bad.ar.message).toMatch(/[\u0621-\u064A]/)

    const unknown = thrown(() => compose(posCheckout, { grammar: 'kiosk' as never }))
    expect(unknown.code).toBe('unknown-grammar')
    expect(unknown.fix).toContain('operator-dense, touch-guided, balanced-responsive')
    expect(thrown(() => compose(posCheckout, { grammar: 'constructor' as never })).code).toBe('unknown-grammar')
  })

  test('EXP-34 a tree is deeply frozen plain data that survives a JSON round trip unchanged', () => {
    const tree = compose(posCheckout)
    expect(Object.isFrozen(tree)).toBe(true)
    expect(Object.isFrozen(persistentRegions(tree)[0]?.slots)).toBe(true)
    expect(Object.isFrozen(tree.situation)).toBe(true)
    expect(JSON.parse(JSON.stringify(tree))).toEqual(tree)
    expect(tree.schema).toBe('hayzo.experience.tree/1')
    // Same input, same output: composing is a pure function.
    expect(compose(posCheckout)).toEqual(tree)
  })

  test('EXP-41 compose accepts a raw task object and validates it on the way in', () => {
    const raw: TaskInput = {
      id: 'demo.note',
      version: '1.0.0',
      intent: { goal: 'demo.goal', success: 'demo.success', completedBy: 'save' },
      information: [{ id: 'note', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.note' }],
      actions: [{ id: 'save', label: 'demo.save', importance: 'primary', frequency: 'every-time', risk: 'safe' }],
      states: [{ id: 'ready', kind: 'ready', label: 'demo.ready' }],
      initial: 'ready',
    }
    const tree = compose(raw)
    expect(checkExperience(raw, tree)).toEqual([])
    expect(tree.initialFocus).toEqual({ type: 'information', id: 'note' })
    expect(thrown(() => compose({ ...raw, actions: [] })).code).toBe('invalid-task')
  })
})

describe('operator-dense', () => {
  const till = operatorDense(posCheckout)

  test('EXP-24 everything is in view: no information is disclosed, every action is in the bar, and no collection is a grid', () => {
    for (const viewport of ['wide', 'medium'] as const) {
      const tree = operatorDense(posCheckout, { viewport })
      expect(inViewActions(tree)).toHaveLength(posCheckout.actions.length)
      // The one thing not in view is the source the operator looks up instead of browsing.
      expect(Object.entries(reachOf(tree)).filter(([, reach]) => reach !== 'always')).toEqual([['catalogue', 'one-step']])
    }
    for (const task of [posCheckout, posShiftClose, erpCustomerLedger]) {
      const arrangements = informationSlots(operatorDense(task)).map((p) => p.slot.arrangement).filter((a) => a !== null)
      expect(arrangements).not.toContain('grid')
      expect(arrangements).toContain('table')
    }
  })

  test('EXP-25 the order is the workspace as a table, the catalogue is a lookup one step away, and focus starts in the scan field', () => {
    expect(regionOfSlot(till, 'information', 'order-lines')).toBe('workspace')
    expect(infoSlot(till, 'order-lines').arrangement).toBe('table')
    expect(infoSlot(till, 'order-lines').fields.every((field) => field.visibility === 'shown')).toBe(true)
    expect(regionOfSlot(till, 'information', 'catalogue')).toBe('navigator.lookup')
    expect(region(till, 'navigator.lookup').presence).toBe('on-demand')
    expect(infoSlot(till, 'catalogue').reach).toBe('one-step')
    expect(regionOfSlot(till, 'information', 'product-search')).toBe('command-bar')
    expect(till.initialFocus).toEqual({ type: 'information', id: 'product-search' })
    // With touch input nothing takes focus, so no on-screen keyboard opens over the till.
    expect(operatorDense(posCheckout, { inputModality: 'touch' }).initialFocus).toBeNull()
    // No filter to focus: the first thing that can be edited takes it.
    expect(operatorDense(posShiftClose).initialFocus).toEqual({ type: 'information', id: 'denominations' })
    // A generic rule outranks the grammar: a critical source cannot be a lookup, so it stays in the workspace, in view.
    const criticalCatalogue = defineTask({ ...editable(posCheckout), id: 'pos.checkout-browse', information: posCheckout.information.map((item) => (item.id === 'catalogue' ? { ...item, importance: 'critical' as const } : item)) })
    const browse = operatorDense(criticalCatalogue)
    expect(regionOfSlot(browse, 'information', 'catalogue')).toBe('workspace')
    expect(infoSlot(browse, 'catalogue')).toMatchObject({ reach: 'always', emphasis: 4 })
    expect(infoSlot(browse, 'catalogue').trace.map((t) => t.rule)).toContain('G-CRITICAL-VISIBLE')
    expect(checkExperience(criticalCatalogue, browse)).toEqual([])
  })

  test('EXP-26 every action has an accelerator, shown: the declared intent, or a numbered position for those that declared none', () => {
    const accelerators = Object.fromEntries(actionSlots(till).map((p) => [p.slot.action, p.slot.accelerator]))
    expect(accelerators.pay).toEqual({ kind: 'intent', intent: 'confirm', shown: true })
    expect(accelerators['void-order']).toEqual({ kind: 'intent', intent: 'delete', shown: true })
    expect(accelerators['open-drawer']).toEqual({ kind: 'position', index: 1, shown: true })
    const ledger = operatorDense(erpCustomerLedger)
    expect(actSlot(ledger, 'send-reminder').accelerator).toEqual({ kind: 'position', index: 1, shown: true })
    expect(actSlot(ledger, 'write-off').accelerator).toEqual({ kind: 'position', index: 2, shown: true })
    expect(actionSlots(operatorDense(posCheckout, { inputModality: 'touch' })).every((p) => p.slot.accelerator?.shown === false)).toBe(true)
  })

  test('EXP-27 on a narrow viewport only four actions stay in view, most important first, and the rest keep their importance order', () => {
    const narrow = operatorDense(posCheckout, { viewport: 'narrow' })
    expect(inViewActions(narrow).sort()).toEqual(['hold', 'pay', 'set-customer', 'void-order'])
    expect(actSlot(narrow, 'apply-discount').reach).toBe('overflow')
    expect(region(narrow, 'inspector').presence).toBe('on-demand')
    expect(region(narrow, 'summary').presence).toBe('persistent')
  })
})

describe('touch-guided', () => {
  const board = touchGuided(posCheckout)

  test('EXP-28 the catalogue is a grid of tiles in the workspace with its search directly before it, and nothing is a table', () => {
    expect(region(board, 'workspace').slots.map((slot) => (slot.type === 'information' ? slot.item : slot.type))).toEqual(['product-search', 'catalogue'])
    expect(infoSlot(board, 'catalogue').arrangement).toBe('grid')
    // A tile shows the name and the price; stock and SKU are one step into the tile.
    expect(infoSlot(board, 'catalogue').fields.map((f) => [f.field, f.visibility])).toEqual([['name', 'shown'], ['price', 'shown'], ['stock', 'detail'], ['sku', 'detail']])
    expect(infoSlot(board, 'order-lines').arrangement).toBe('list')
    expect(regionOfSlot(board, 'information', 'order-lines')).toBe('summary')
    for (const task of [posCheckout, posShiftClose, erpCustomerLedger]) {
      for (const viewport of VIEWPORTS) expect(informationSlots(touchGuided(task, { viewport })).map((p) => p.slot.arrangement)).not.toContain('table')
    }
    expect(board.initialFocus).toBeNull()
  })

  test('EXP-29 the primary action is the last thing at the logical end and bottom of the layout, in every viewport', () => {
    for (const task of [posCheckout, posShiftClose, erpCustomerLedger]) {
      for (const viewport of VIEWPORTS) {
        const tree = touchGuided(task, { viewport })
        // Walk to the closing region: last child of a stack, logical end of a split.
        let node: LayoutNode = tree.root
        while (node.type !== 'region') node = node.type === 'split' ? node.end : (node.children[node.children.length - 1] as LayoutNode)
        expect(node.id).toBe('command-bar')
        expect(node.axis).toBe('block')
        const inView = node.slots.filter((slot) => slot.type !== 'action' || slot.reach === 'always')
        const last = inView[inView.length - 1]
        expect(last?.type === 'action' && last.action).toBe(task.intent.completedBy)
        expect(last?.type === 'action' && last.emphasis).toBe(4)
      }
    }
  })

  test('EXP-30 destructive actions are one step away, tertiary ones go to overflow, and shortcuts stay bound but hidden', () => {
    expect(inViewActions(board)).toEqual(['set-customer', 'hold', 'pay'])
    expect(actSlot(board, 'void-order')).toMatchObject({ reach: 'one-step', confirmation: 'explicit' })
    for (const id of ['apply-discount', 'reprint-receipt', 'open-drawer']) expect(actSlot(board, id).reach).toBe('overflow')
    expect(actSlot(board, 'pay').accelerator).toEqual({ kind: 'intent', intent: 'confirm', shown: false })
    expect(actSlot(board, 'open-drawer').accelerator).toBeNull()
    // Even with room to spare, a destructive action never sits in view under this grammar.
    expect(actSlot(touchGuided(posShiftClose, { viewport: 'wide' }), 'recount').reach).toBe('one-step')
  })

  test('EXP-31 progressive disclosure follows expertise: a novice sees critical and primary information, others also see secondary', () => {
    const novice = reachOf(touchGuided(posCheckout, { expertise: 'novice', viewport: 'wide' }))
    expect(novice).toMatchObject({ total: 'always', 'order-lines': 'always', subtotal: 'one-step', tax: 'one-step', 'pending-sync': 'overflow' })
    const expert = reachOf(touchGuided(posCheckout, { expertise: 'expert', viewport: 'wide' }))
    expect(expert).toMatchObject({ total: 'always', subtotal: 'always', tax: 'always', 'pending-sync': 'one-step' })
    // The inspector is one step away for everyone.
    expect(expert.customer).toBe('one-step')
    expect(reachOf(touchGuided(posCheckout, { expertise: 'expert', viewport: 'narrow' })).subtotal).toBe('one-step')
  })
})

describe('balanced-responsive', () => {
  test('EXP-32 regions collapse by importance as the viewport narrows, and critical information stays pinned in view', () => {
    const onDemand = (tree: ExperienceTree): string[] => tree.onDemand.map((r) => r.id)
    const wide = balancedResponsive(erpCustomerLedger, { viewport: 'wide' })
    const medium = balancedResponsive(erpCustomerLedger, { viewport: 'medium' })
    const narrow = balancedResponsive(erpCustomerLedger, { viewport: 'narrow' })
    expect(onDemand(wide)).toEqual([])
    // Summary and inspector both hold critical information; the summary wins the tie by the grammar's keep order.
    expect(onDemand(medium)).toEqual(['navigator', 'inspector'])
    expect(onDemand(narrow)).toEqual(['navigator', 'summary', 'inspector'])
    expect(region(medium, 'summary.pinned').slots.map((s) => s.type === 'information' && s.item)).toEqual(['customer-name'])
    expect(region(narrow, 'summary.pinned').slots.map((s) => s.type === 'information' && s.item)).toEqual(['customer-name', 'balance'])
    for (const tree of [wide, medium, narrow]) {
      for (const id of ['customer-name', 'balance']) expect(isInView(findSlot(tree, { type: 'information', id })!)).toBe(true)
      expect(region(tree, 'workspace').presence).toBe('persistent')
    }
    expect(infoSlot(narrow, 'overdue').reach).toBe('one-step')
  })

  test('EXP-35 a large collection is a table on wide and medium viewports and a list on a narrow one; actions in view go 6, 4, 2', () => {
    expect(VIEWPORTS.map((viewport) => infoSlot(balancedResponsive(posCheckout, { viewport }), 'catalogue').arrangement)).toEqual(['list', 'table', 'table'])
    expect(infoSlot(balancedResponsive(posCheckout), 'order-lines').arrangement).toBe('list')
    expect(VIEWPORTS.map((viewport) => inViewActions(balancedResponsive(posCheckout, { viewport })).length)).toEqual([2, 4, 6])
    const narrow = balancedResponsive(posCheckout, { viewport: 'narrow' })
    expect(inViewActions(narrow)).toEqual(['hold', 'pay'])
    expect(actSlot(narrow, 'set-customer').reach).toBe('one-step')
    expect(actSlot(narrow, 'open-drawer').reach).toBe('overflow')
    // On a narrow viewport the command bar moves to the bottom, under the pinned total.
    expect(persistentRegions(narrow).map((r) => r.id)).toEqual(['status', 'workspace', 'summary.pinned', 'command-bar'])
  })

  test('EXP-40 accelerators are shown to keyboard users and to experts away from touch; focus follows modality and viewport', () => {
    const shown = (situation: Parameters<typeof balancedResponsive>[1]): boolean | undefined => actSlot(balancedResponsive(posCheckout, situation), 'pay').accelerator?.shown
    expect(shown({})).toBe(false)
    expect(shown({ inputModality: 'keyboard' })).toBe(true)
    expect(shown({ expertise: 'expert' })).toBe(true)
    expect(shown({ expertise: 'expert', inputModality: 'touch' })).toBe(false)
    expect(actSlot(balancedResponsive(posCheckout, { inputModality: 'keyboard' }), 'open-drawer').accelerator).toBeNull()
    expect(balancedResponsive(posCheckout).initialFocus).toEqual({ type: 'information', id: 'product-search' })
    expect(balancedResponsive(posCheckout, { inputModality: 'touch' }).initialFocus).toBeNull()
    expect(balancedResponsive(posCheckout, { viewport: 'narrow' }).initialFocus).toBeNull()
  })
})

describe('rules every grammar shares', () => {
  test('EXP-36 direction never changes structure: RTL and LTR trees are identical apart from situation.direction, and no physical side appears', () => {
    for (const task of [posCheckout, posShiftClose, erpCustomerLedger]) {
      for (const grammar of GRAMMAR_IDS) {
        for (const viewport of VIEWPORTS) {
          const rtl = compose(task, { grammar, situation: { viewport, direction: 'rtl' } })
          const ltr = compose(task, { grammar, situation: { viewport, direction: 'ltr' } })
          expect({ ...ltr, situation: { ...ltr.situation, direction: 'rtl' } }).toEqual(rtl)
          const text = JSON.stringify({ ...rtl, situation: null })
          expect(text).not.toMatch(/left|right/i)
          expect(text).not.toMatch(/"(rtl|top|bottom)"/)
        }
      }
    }
    // Splits name their sides logically.
    const split = operatorDense(erpCustomerLedger).root
    expect(split.type === 'stack' && split.children[1]?.type).toBe('split')
  })

  test('EXP-37 physicalSide turns a logical side into a physical one outside the tree: start is the right in RTL', () => {
    expect(physicalSide('start', 'rtl')).toBe('right')
    expect(physicalSide('end', 'rtl')).toBe('left')
    expect(physicalSide('start', 'ltr')).toBe('left')
    expect(physicalSide('end', 'ltr')).toBe('right')
  })

  test('EXP-38 content keeps its own direction: identifiers and phones are LTR, free text is auto, numbers align to the logical end in tables only', () => {
    const ledger = operatorDense(erpCustomerLedger)
    expect(infoSlot(ledger, 'customer-code').content).toEqual({ direction: 'ltr', align: 'start' })
    expect(infoSlot(ledger, 'customer-phone').content.direction).toBe('ltr')
    expect(infoSlot(ledger, 'customer-name').content.direction).toBe('auto')
    expect(infoSlot(ledger, 'balance').content).toEqual({ direction: 'inherit', align: 'start' })
    const columns = Object.fromEntries(infoSlot(ledger, 'invoices').fields.map((f) => [f.field, f.content]))
    expect(columns.number).toEqual({ direction: 'ltr', align: 'start' })
    expect(columns.remaining).toEqual({ direction: 'inherit', align: 'end' })
    expect(columns.date?.align).toBe('start')
    // The same money field in a list of tiles is not column-aligned.
    const tiles = Object.fromEntries(infoSlot(touchGuided(erpCustomerLedger), 'invoices').fields.map((f) => [f.field, f.content]))
    expect(tiles.remaining?.align).toBe('start')
  })

  test('EXP-39 emphasis: importance sets the base, static tertiary details are muted, frequency shifts actions, destructive is capped, and the primary action stands alone', () => {
    const till = operatorDense(posCheckout)
    expect(infoSlot(till, 'total').emphasis).toBe(4)
    expect(infoSlot(till, 'order-lines').emphasis).toBe(3)
    expect(infoSlot(till, 'subtotal').emphasis).toBe(2)
    expect(infoSlot(till, 'pending-sync').emphasis).toBe(1)
    expect(infoSlot(operatorDense(posShiftClose), 'shift-id').emphasis).toBe(0)
    expect(actSlot(till, 'pay').emphasis).toBe(4)
    expect(actSlot(till, 'hold').emphasis).toBe(2)
    expect(actSlot(till, 'void-order').emphasis).toBe(1)
    expect(actSlot(till, 'reprint-receipt').emphasis).toBe(0)

    const task = defineTask({
      id: 'demo.emphasis',
      version: '1.0.0',
      intent: { goal: 'demo.goal', success: 'demo.success', completedBy: 'go' },
      information: [
        { id: 'query', kind: 'input', dataType: 'text', importance: 'critical', volatility: 'session', label: 'demo.query' },
        { id: 'rows', kind: 'collection', dataType: 'record', importance: 'primary', volatility: 'session', label: 'demo.rows', dependsOn: ['query'] },
      ],
      actions: [
        { id: 'go', label: 'demo.go', importance: 'primary', frequency: 'every-time', risk: 'safe' },
        { id: 'again', label: 'demo.again', importance: 'secondary', frequency: 'every-time', risk: 'safe' },
        { id: 'purge', label: 'demo.purge', importance: 'secondary', frequency: 'every-time', risk: 'destructive', confirmation: 'explicit' },
      ],
      states: [{ id: 'ready', kind: 'ready', label: 'demo.ready' }],
      initial: 'ready',
    })
    const dense = operatorDense(task)
    // A critical filter shares the command bar with the primary action: it is capped at 3, never below.
    expect(infoSlot(dense, 'query').emphasis).toBe(3)
    expect(actSlot(dense, 'again').emphasis).toBe(3)
    expect(actSlot(dense, 'purge').emphasis).toBe(2)
    expect(checkExperience(task, dense)).toEqual([])
  })

  test('EXP-42 action order: destructive at the logical start, primary at the logical end, and a separator when nothing else can stand between them', () => {
    const order = (tree: ExperienceTree): string[] => region(tree, 'command-bar').slots.map((slot) => (slot.type === 'action' ? slot.action : slot.type === 'separator' ? '|' : `(${slot.item})`))
    expect(order(operatorDense(posCheckout))).toEqual(['(product-search)', 'void-order', 'open-drawer', 'reprint-receipt', 'apply-discount', 'set-customer', 'hold', 'pay'])

    const twoActions = defineTask({
      id: 'demo.two',
      version: '1.0.0',
      intent: { goal: 'demo.goal', success: 'demo.success', completedBy: 'send' },
      information: [{ id: 'draft', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.draft' }],
      actions: [
        { id: 'send', label: 'demo.send', importance: 'primary', frequency: 'every-time', risk: 'safe' },
        { id: 'discard', label: 'demo.discard', importance: 'secondary', frequency: 'often', risk: 'destructive', confirmation: 'inline' },
      ],
      states: [{ id: 'ready', kind: 'ready', label: 'demo.ready' }],
      initial: 'ready',
    })
    expect(order(balancedResponsive(twoActions))).toEqual(['discard', '|', 'send'])
    expect(checkExperience(twoActions, balancedResponsive(twoActions))).toEqual([])
    // Under the touch grammar the destructive action is one step away, so no separator is needed.
    expect(order(touchGuided(twoActions))).toEqual(['send', 'discard'])
  })

  test('EXP-43 states are presented per grammar: an error takes over on touch and is a banner elsewhere; with no workspace it falls back to status', () => {
    const presentation = (tree: ExperienceTree, state: string): string => {
      const placed = tree.states.find((s) => s.state === state)
      return `${placed?.presentation}@${placed?.region}`
    }
    expect(presentation(touchGuided(posCheckout), 'error')).toBe('blocking@workspace')
    expect(presentation(operatorDense(posCheckout), 'error')).toBe('banner@status')
    expect(presentation(operatorDense(posCheckout), 'loading')).toBe('inline@workspace')
    expect(presentation(balancedResponsive(posCheckout), 'loading')).toBe('placeholder@workspace')
    for (const grammar of GRAMMAR_IDS) expect(presentation(compose(posCheckout, { grammar }), 'offline')).toBe('banner@status')
    // `ready` states are the normal view and get no placement.
    expect(touchGuided(posCheckout).states.map((s) => s.state)).toEqual(['loading', 'partial', 'empty', 'error', 'offline'])

    const statusOnly = defineTask({
      id: 'demo.status',
      version: '1.0.0',
      intent: { goal: 'demo.goal', success: 'demo.success', completedBy: 'retry' },
      information: [{ id: 'sum', kind: 'value', dataType: 'money', importance: 'primary', volatility: 'live', label: 'demo.sum' }],
      actions: [{ id: 'retry', label: 'demo.retry', importance: 'primary', frequency: 'often', risk: 'safe' }],
      states: [
        { id: 'ready', kind: 'ready', label: 'demo.ready' },
        { id: 'loading', kind: 'loading', label: 'demo.loading' },
      ],
      initial: 'ready',
      transitions: [{ from: 'ready', to: 'loading', on: { action: 'retry' } }],
    })
    const tree = balancedResponsive(statusOnly)
    // The only item is a detail, so there is no workspace; the state is shown in a status region made for it.
    expect(regionsOf(tree).map((r) => r.id)).toEqual(['status', 'command-bar', 'inspector'])
    expect(presentation(tree, 'loading')).toBe('placeholder@status')
    expect(region(tree, 'status').slots).toEqual([])
    expect(checkExperience(statusOnly, tree)).toEqual([])
  })

  test('EXP-44 rules are data: a grammar derived from a shipped one with one number changed composes differently, and a broken profile is rejected', () => {
    const mine: GrammarProfile = defineGrammar({ ...BALANCED_RESPONSIVE, id: 'my-erp', prefix: 'M', collections: { ...BALANCED_RESPONSIVE.collections, threshold: 3 } })
    const tree = composeWith(mine, posCheckout)
    expect(infoSlot(tree, 'order-lines').arrangement).toBe('table')
    expect(infoSlot(balancedResponsive(posCheckout), 'order-lines').arrangement).toBe('list')
    expect(tree.grammar).toEqual({ id: 'my-erp', version: '0.1.0' })
    expect(infoSlot(tree, 'order-lines').trace.map((t) => t.rule)).toContain('M-COLLECTIONS')
    expect(checkExperience(posCheckout, tree, { grammars: [mine] })).toEqual([])

    const reserved = thrown(() => defineGrammar({ ...BALANCED_RESPONSIVE, id: 'bad', prefix: 'G' }))
    expect(reserved.code).toBe('invalid-grammar')
    expect(reserved.issues[0]?.code).toBe('grammar.prefix')
    const missing = thrown(() => defineGrammar({ ...BALANCED_RESPONSIVE, id: 'bad', prefix: 'X', layout: { ...BALANCED_RESPONSIVE.layout, narrow: { stack: ['workspace', 'command-bar'] } } }))
    expect(missing.issues.map((issue) => issue.code)).toEqual(Array(5).fill('grammar.template'))
    expect(missing.issues[0]?.fix).toMatch(/exactly once/)
    // The shipped profiles are themselves frozen data.
    expect(Object.isFrozen(GRAMMARS['operator-dense'].collections)).toBe(true)
    expect(OPERATOR_DENSE.collections.threshold).toBe(5)
  })
})
