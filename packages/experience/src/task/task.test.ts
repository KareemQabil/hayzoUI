import { describe, expect, test } from 'vitest'
import { ExperienceError } from '../errors'
import { ARABIC_LETTER, editable } from '../test-support'
import { erpCustomerLedger, posCheckout, posShiftClose } from '../tasks'
import { TASK_ISSUE_TEXT, analyseTask, defineTask, isDefinedTask, validateTask, type TaskInput } from './index'

/** The smallest valid task: one value, one action, one state. */
const minimal = (): TaskInput => ({
  id: 'demo.minimal',
  version: '1.0.0',
  intent: { goal: 'demo.goal', success: 'demo.success', completedBy: 'save' },
  information: [{ id: 'name', kind: 'value', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.name' }],
  actions: [{ id: 'save', label: 'demo.save', importance: 'primary', frequency: 'every-time', risk: 'safe' }],
  states: [{ id: 'ready', kind: 'ready', label: 'demo.ready' }],
  initial: 'ready',
})

const codes = (input: unknown): string[] => validateTask(input).map((issue) => issue.code)
const thrown = (run: () => unknown): ExperienceError => {
  try {
    run()
  } catch (error) {
    if (error instanceof ExperienceError) return error
    throw error
  }
  throw new Error('expected an ExperienceError')
}

describe('task spec', () => {
  test('EXP-02 defineTask returns a normalised, deeply frozen copy and leaves the author’s object untouched', () => {
    const input = minimal()
    const before = JSON.stringify(input)
    const task = defineTask(input)

    expect(JSON.stringify(input)).toBe(before)
    expect(Object.isFrozen(input)).toBe(false)
    expect(Object.isFrozen(task)).toBe(true)
    expect(Object.isFrozen(task.information[0]?.dependsOn)).toBe(true)
    // Every optional list is present and every empty value is null, never undefined or ''.
    expect(task.information[0]).toEqual({ id: 'name', kind: 'value', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.name', group: null, dependsOn: [], summarises: [], feeds: [], cardinality: null, fields: [], capture: [] })
    expect(task.actions[0]).toEqual({ id: 'save', label: 'demo.save', importance: 'primary', frequency: 'every-time', risk: 'safe', needs: [], shortcut: null, confirmation: 'none' })
    expect(task.states[0]).toEqual({ id: 'ready', kind: 'ready', label: 'demo.ready', unavailableActions: [], hiddenInformation: [], staleInformation: [] })
    expect(task.transitions).toEqual([])
    expect(task.constraints).toEqual([])
  })

  test('EXP-03 defineTask is idempotent: a defined task passes through by identity and an input defaults to typed capture', () => {
    const task = defineTask(minimal())
    expect(defineTask(task)).toBe(task)
    expect(isDefinedTask(task)).toBe(true)
    expect(isDefinedTask(minimal())).toBe(false)

    const withInput = defineTask({ ...minimal(), information: [{ id: 'note', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.note' }] })
    expect(withInput.information[0]?.capture).toEqual(['type'])
  })

  test('EXP-04 a task with no primary action, or with two, is rejected: the primary action is unique', () => {
    const none = editable(minimal())
    none.actions[0]!.importance = 'secondary'
    expect(codes(none)).toContain('task.primary-action')

    const two = editable(minimal())
    two.actions.push({ id: 'send', label: 'demo.send', importance: 'primary', frequency: 'often', risk: 'safe' })
    const error = thrown(() => defineTask(two))
    expect(error.code).toBe('invalid-task')
    expect(error.issues.map((issue) => issue.code)).toContain('task.primary-action')
    expect(error.fix).toMatch(/exactly one action as primary/)
    expect(error.ar.fix).toMatch(ARABIC_LETTER)
  })

  test('EXP-05 a label that is display text, Arabic or English, is rejected: labels are message codes', () => {
    for (const prose of ['الإجمالي المستحق', 'Total due', 'pos.checkout.Total', '']) {
      const input = editable(minimal())
      input.information[0]!.label = prose
      const issues = validateTask(input)
      expect(issues.map((issue) => issue.code)).toEqual(['task.label'])
      expect(issues[0]?.path).toBe('information[0].label')
      expect(issues[0]?.fix).toMatch(/message catalogue/)
    }
  })

  test('EXP-06 an unknown reference is reported with its exact path, wherever it is', () => {
    const input = editable(minimal()) as Record<string, any>
    input.information.push({ id: 'sum', kind: 'summary', dataType: 'money', importance: 'critical', volatility: 'session', label: 'demo.sum', summarises: ['ghost-a'], dependsOn: ['ghost-b'] })
    input.information.push({ id: 'list', kind: 'collection', dataType: 'record', importance: 'primary', volatility: 'session', label: 'demo.list', feeds: ['ghost-c'] })
    input.actions[0].needs = ['ghost-d']
    input.states[0].unavailableActions = ['ghost-e']
    input.states[0].staleInformation = ['ghost-f']
    input.transitions = [{ from: 'ready', to: 'ghost-g', on: { action: 'ghost-h' } }]
    input.constraints = [{ kind: 'always-visible', id: 'c1', label: 'demo.c1', item: 'ghost-i', while: ['ghost-j'] }]
    input.intent.completedBy = 'ghost-k'

    const unknown = validateTask(input).filter((issue) => issue.code === 'task.unknown-reference')
    expect(unknown.map((issue) => issue.path).sort()).toEqual(
      [
        'actions[0].needs[0]',
        'constraints[0].item',
        'constraints[0].while[0]',
        'information[1].dependsOn[0]',
        'information[1].summarises[0]',
        'information[2].feeds[0]',
        'intent.completedBy',
        'states[0].staleInformation[0]',
        'states[0].unavailableActions[0]',
        'transitions[0].on.action',
        'transitions[0].to',
      ].sort(),
    )
  })

  test('EXP-07 a destructive action without confirmation is rejected, and the fix names the alternative', () => {
    const input = editable(minimal())
    input.actions.push({ id: 'wipe', label: 'demo.wipe', importance: 'secondary', frequency: 'rare', risk: 'destructive' })
    const issue = validateTask(input).find((i) => i.code === 'task.destructive-unconfirmed')
    expect(issue?.path).toBe('actions[1]')
    expect(issue?.fix).toMatch(/inline or explicit.*reversible/)

    input.actions[1]!.confirmation = 'explicit'
    expect(validateTask(input)).toEqual([])
  })

  test('EXP-08 a dependsOn cycle is reported once, with the path of the cycle', () => {
    const input = editable(minimal()) as Record<string, any>
    input.information = [
      { id: 'a', kind: 'value', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.a', dependsOn: ['b'] },
      { id: 'b', kind: 'value', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.b', dependsOn: ['c'] },
      { id: 'c', kind: 'value', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.c', dependsOn: ['a'] },
    ]
    const cycles = validateTask(input).filter((issue) => issue.code === 'task.dependency-cycle')
    expect(cycles).toHaveLength(1)
    expect(cycles[0]?.message).toContain('a → b → c → a')

    input.information[0].dependsOn = ['a']
    expect(codes(input)).toContain('task.self-reference')
  })

  test('EXP-09 a state no transition leads to, and a missing initial state, are reported', () => {
    const input = editable(minimal())
    input.states.push({ id: 'offline', kind: 'offline', label: 'demo.offline' })
    expect(validateTask(input).find((issue) => issue.code === 'task.unreachable-state')?.message).toContain('offline')

    input.transitions = [{ from: 'ready', to: 'offline', on: { event: 'demo.connection-lost' } }]
    expect(validateTask(input)).toEqual([])

    input.initial = 'nowhere'
    expect(codes(input)).toEqual(['task.initial-state'])
  })

  test('EXP-10 validateTask never throws on garbage and says what shape it expected', () => {
    for (const garbage of [null, undefined, 42, 'pos.checkout', [], () => 1]) {
      expect(codes(garbage)).toEqual(['task.shape'])
    }
    const hollow = validateTask({ id: 7, information: 'none', actions: [null], states: [{}] })
    expect(hollow.length).toBeGreaterThan(5)
    expect(hollow.map((issue) => issue.code)).toEqual(expect.arrayContaining(['task.id', 'task.version', 'task.shape', 'task.value', 'task.label']))
    expect(codes({ ...minimal(), information: [], actions: [], states: [] })).toEqual(expect.arrayContaining(['task.empty']))
  })

  test('EXP-11 collection-only and input-only fields are rejected elsewhere, and a summary must name its sources', () => {
    const input = editable(minimal()) as Record<string, any>
    input.information[0].cardinality = { typical: 5 }
    input.information[0].fields = [{ id: 'f', dataType: 'text', importance: 'primary', label: 'demo.f' }]
    input.information[0].capture = ['scan']
    input.information.push({ id: 'sum', kind: 'summary', dataType: 'money', importance: 'critical', volatility: 'session', label: 'demo.sum' })
    input.information.push({ id: 'list', kind: 'collection', dataType: 'record', importance: 'primary', volatility: 'session', label: 'demo.list', feeds: ['name'], cardinality: { typical: 0, max: -1 } })
    const found = codes(input)
    expect(found.filter((c) => c === 'task.collection-only')).toHaveLength(3)
    expect(found).toEqual(expect.arrayContaining(['task.input-only', 'task.summary-sources', 'task.cardinality']))
  })

  test('EXP-12 every issue carries a code, a path, a message, a fix and Arabic text; one error collects them all', () => {
    const input = editable(minimal()) as Record<string, any>
    input.id = 'Not An Id'
    input.version = 'one'
    input.information[0].importance = 'huge'
    input.actions[0].frequency = 'sometimes'
    const error = thrown(() => defineTask(input as TaskInput))
    expect(error.issues).toHaveLength(4)
    for (const issue of error.issues) {
      expect(issue.code).toMatch(/^task\./)
      expect(issue.path.length).toBeGreaterThan(0)
      expect(issue.message.length).toBeGreaterThan(0)
      expect(issue.fix.length).toBeGreaterThan(0)
      expect(issue.ar.message).toMatch(ARABIC_LETTER)
      expect(issue.ar.fix).toMatch(ARABIC_LETTER)
    }
    expect(error.message).toContain('[@hayzo/experience:invalid-task]')
    expect(error.message).toContain('and 3 more')
    // The catalogue of issue texts is complete in both languages.
    for (const text of Object.values(TASK_ISSUE_TEXT)) {
      expect(text.ar[0]).toMatch(ARABIC_LETTER)
      expect(text.ar[1]).toMatch(ARABIC_LETTER)
    }
  })

  test('EXP-13 analyseTask derives the facets of pos.checkout from kinds and relationships alone', () => {
    const facets = Object.fromEntries(analyseTask(posCheckout).items.map((item) => [item.id, item.facet]))
    expect(facets).toEqual({
      'product-search': 'filter',
      catalogue: 'source',
      'order-lines': 'working-set',
      subtotal: 'outcome',
      discount: 'outcome',
      tax: 'outcome',
      total: 'outcome',
      customer: 'detail',
      'customer-phone': 'detail',
      connection: 'status',
      'pending-sync': 'status',
    })
    const subtotal = analyseTask(posCheckout).items.find((item) => item.id === 'subtotal')
    expect(subtotal).toMatchObject({ reason: 'follows-group-lead', via: 'total' })
    expect(analyseTask(posCheckout).primaryAction).toBe('pay')
  })

  test('EXP-14 analyseTask finds the selector of a master–detail task and keeps a plain value out of the summary', () => {
    const ledger = Object.fromEntries(analyseTask(erpCustomerLedger).items.map((item) => [item.id, item.facet]))
    expect(ledger['customer-search']).toBe('filter')
    expect(ledger.customers).toBe('selector')
    expect(ledger.invoices).toBe('subject')
    expect(ledger.balance).toBe('outcome')
    expect(ledger['last-payment']).toBe('outcome')
    expect(ledger['customer-name']).toBe('detail')

    const shift = Object.fromEntries(analyseTask(posShiftClose).items.map((item) => [item.id, item.facet]))
    expect(shift['expected-cash']).toBe('outcome')
    expect(shift.denominations).toBe('subject')
    expect(shift['variance-reason']).toBe('subject')
  })

  test('EXP-15 ids are unique across items and actions, and two actions cannot share a shortcut intent', () => {
    const input = editable(minimal())
    input.actions.push({ id: 'name', label: 'demo.again', importance: 'secondary', frequency: 'often', risk: 'safe', shortcut: 'save' })
    input.actions.push({ id: 'store', label: 'demo.store', importance: 'secondary', frequency: 'often', risk: 'safe', shortcut: 'save' })
    const found = validateTask(input)
    expect(found.find((issue) => issue.code === 'task.duplicate-id')?.path).toBe('actions[1].id')
    expect(found.find((issue) => issue.code === 'task.shortcut-duplicate')?.path).toBe('actions[2].shortcut')
  })

  test('EXP-16 intent.completedBy must be the primary action, and malformed constraints are named', () => {
    const input = editable(minimal()) as Record<string, any>
    input.actions.push({ id: 'export', label: 'demo.export', importance: 'secondary', frequency: 'rare', risk: 'safe' })
    input.intent.completedBy = 'export'
    expect(codes(input)).toEqual(['task.intent-action'])

    input.intent.completedBy = 'save'
    input.constraints = [
      { kind: 'together', id: 'c1', label: 'demo.c1', items: ['name'] },
      { kind: 'not-adjacent', id: 'c2', label: 'demo.c2', actions: ['save', 'save'] },
      { kind: 'min-emphasis', id: 'c3', label: 'demo.c3', item: 'name', level: 9 },
      { kind: 'teleport', id: 'c4', label: 'demo.c4' },
    ]
    expect(codes(input)).toEqual(['task.constraint', 'task.constraint', 'task.constraint', 'task.value'])
  })
})
