/**
 * pos.shift-close — count the drawer, compare it with what the system expects, explain any variance, close.
 *
 * Every amount is money in minor units (see `posShiftCloseSample`): the variance is an integer subtraction,
 * never a rounded float. The three reconciliation figures are all critical and share one group, so every
 * grammar keeps them together and in view.
 */
import { defineTask, type TaskSpec } from '../task'

const m = (key: string): string => `pos.shift-close.${key}`

export const posShiftClose: TaskSpec = defineTask({
  id: 'pos.shift-close',
  version: '0.1.0',
  intent: { goal: m('goal'), success: m('success'), completedBy: 'close-shift' },
  information: [
    { id: 'shift-id', kind: 'value', dataType: 'identifier', importance: 'tertiary', volatility: 'static', label: m('shift-id'), group: 'shift' },
    { id: 'cashier', kind: 'value', dataType: 'text', importance: 'tertiary', volatility: 'static', label: m('cashier'), group: 'shift' },
    { id: 'opened-at', kind: 'value', dataType: 'datetime', importance: 'tertiary', volatility: 'static', label: m('opened-at'), group: 'shift' },
    {
      id: 'denominations',
      kind: 'collection',
      dataType: 'record',
      importance: 'primary',
      volatility: 'session',
      label: m('denominations'),
      cardinality: { typical: 12, max: 24 },
      fields: [
        { id: 'denomination', dataType: 'money', importance: 'critical', label: m('denominations.denomination') },
        { id: 'count', dataType: 'quantity', importance: 'critical', label: m('denominations.count'), editable: true },
        { id: 'amount', dataType: 'money', importance: 'primary', label: m('denominations.amount') },
      ],
    },
    {
      id: 'payments-by-method',
      kind: 'collection',
      dataType: 'record',
      importance: 'secondary',
      volatility: 'static',
      label: m('payments-by-method'),
      cardinality: { typical: 4, max: 12 },
      fields: [
        { id: 'method', dataType: 'text', importance: 'critical', label: m('payments-by-method.method') },
        { id: 'amount', dataType: 'money', importance: 'critical', label: m('payments-by-method.amount') },
        { id: 'count', dataType: 'quantity', importance: 'tertiary', label: m('payments-by-method.count') },
      ],
    },
    { id: 'expected-cash', kind: 'value', dataType: 'money', importance: 'critical', volatility: 'static', label: m('expected-cash'), group: 'reconciliation' },
    { id: 'counted-cash', kind: 'summary', dataType: 'money', importance: 'critical', volatility: 'session', label: m('counted-cash'), group: 'reconciliation', summarises: ['denominations'] },
    { id: 'variance', kind: 'summary', dataType: 'money', importance: 'critical', volatility: 'session', label: m('variance'), group: 'reconciliation', summarises: ['expected-cash', 'counted-cash'] },
    { id: 'variance-reason', kind: 'input', dataType: 'text', importance: 'secondary', volatility: 'session', label: m('variance-reason'), dependsOn: ['variance'] },
    { id: 'connection', kind: 'status', dataType: 'choice', importance: 'primary', volatility: 'live', label: m('connection') },
  ],
  actions: [
    // A supervisor can reopen a closed shift, so closing is reversible; it still asks first.
    { id: 'close-shift', label: m('action.close-shift'), importance: 'primary', frequency: 'every-time', risk: 'reversible', needs: ['variance', 'counted-cash'], shortcut: 'confirm', confirmation: 'explicit' },
    { id: 'save-count', label: m('action.save-count'), importance: 'secondary', frequency: 'often', risk: 'safe', needs: ['denominations'], shortcut: 'save' },
    { id: 'recount', label: m('action.recount'), importance: 'secondary', frequency: 'rare', risk: 'destructive', needs: ['denominations'], shortcut: 'delete', confirmation: 'explicit' },
    { id: 'print-report', label: m('action.print-report'), importance: 'tertiary', frequency: 'often', risk: 'safe', shortcut: 'print' },
    { id: 'open-drawer', label: m('action.open-drawer'), importance: 'tertiary', frequency: 'rare', risk: 'safe', shortcut: 'open' },
  ],
  states: [
    { id: 'loading', kind: 'loading', label: m('state.loading'), unavailableActions: ['close-shift', 'recount'] },
    // Sales made offline have not all arrived: the expected figure, and so the variance, cannot be trusted yet.
    { id: 'partial', kind: 'partial', label: m('state.partial'), staleInformation: ['expected-cash', 'variance'], unavailableActions: ['close-shift'] },
    { id: 'not-counted', kind: 'empty', label: m('state.not-counted'), unavailableActions: ['close-shift', 'recount'] },
    { id: 'counting', kind: 'ready', label: m('state.counting') },
    { id: 'error', kind: 'error', label: m('state.error') },
    { id: 'offline', kind: 'offline', label: m('state.offline'), staleInformation: ['expected-cash', 'variance'], unavailableActions: ['close-shift'] },
    { id: 'closed', kind: 'ready', label: m('state.closed'), unavailableActions: ['close-shift', 'save-count', 'recount'] },
  ],
  initial: 'loading',
  transitions: [
    { from: 'loading', to: 'not-counted', on: { event: m('event.expected-ready') } },
    { from: 'loading', to: 'partial', on: { event: m('event.expected-incomplete') } },
    { from: 'partial', to: 'not-counted', on: { event: m('event.expected-ready') } },
    { from: 'not-counted', to: 'counting', on: { event: m('event.count-entered') } },
    { from: 'counting', to: 'not-counted', on: { action: 'recount' } },
    { from: 'counting', to: 'closed', on: { action: 'close-shift' } },
    { from: 'counting', to: 'error', on: { event: m('event.close-failed') } },
    { from: 'error', to: 'counting', on: { event: m('event.error-dismissed') } },
    { from: 'counting', to: 'offline', on: { event: m('event.connection-lost') } },
    { from: 'offline', to: 'counting', on: { event: m('event.connection-restored') } },
  ],
  constraints: [
    { kind: 'together', id: 'reconciliation-together', label: m('rule.reconciliation-together'), items: ['expected-cash', 'counted-cash', 'variance'] },
    { kind: 'before', id: 'expected-before-counted', label: m('rule.expected-before-counted'), first: 'expected-cash', then: 'counted-cash' },
    { kind: 'before', id: 'counted-before-variance', label: m('rule.counted-before-variance'), first: 'counted-cash', then: 'variance' },
    { kind: 'always-visible', id: 'variance-visible', label: m('rule.variance-visible'), item: 'variance', while: ['counting', 'error', 'offline'] },
    { kind: 'not-adjacent', id: 'recount-away-from-close', label: m('rule.recount-away-from-close'), actions: ['recount', 'close-shift'] },
    { kind: 'action-availability', id: 'no-close-on-partial', label: m('rule.no-close-on-partial'), action: 'close-shift', state: 'partial', available: false },
    { kind: 'action-availability', id: 'no-close-offline', label: m('rule.no-close-offline'), action: 'close-shift', state: 'offline', available: false },
    { kind: 'action-availability', id: 'save-offline', label: m('rule.save-offline'), action: 'save-count', state: 'offline', available: true },
  ],
})

/** Money as the repository stores it: an integer number of minor units and an ISO 4217 code. */
export interface MoneySample {
  readonly minor: number
  readonly currency: string
}

export interface ShiftCloseSample {
  readonly task: 'pos.shift-close'
  /** Illustrative rows for a Studio page; not a statement about any currency's notes and coins. */
  readonly denominations: readonly { readonly denomination: MoneySample; readonly count: number; readonly amount: MoneySample }[]
  readonly expectedCash: MoneySample
  readonly countedCash: MoneySample
  /** Counted minus expected: negative is a shortage, positive a surplus. */
  readonly variance: MoneySample
}

const egp = (minor: number): MoneySample => ({ minor, currency: 'EGP' })

/** Sample values for the spec above, so a page can show the task with real-looking data. */
export const posShiftCloseSample: ShiftCloseSample = Object.freeze({
  task: 'pos.shift-close',
  denominations: [
    { denomination: egp(20000), count: 14, amount: egp(280000) },
    { denomination: egp(10000), count: 9, amount: egp(90000) },
    { denomination: egp(5000), count: 11, amount: egp(55000) },
    { denomination: egp(2000), count: 7, amount: egp(14000) },
    { denomination: egp(1000), count: 12, amount: egp(12000) },
    { denomination: egp(500), count: 6, amount: egp(3000) },
    { denomination: egp(100), count: 23, amount: egp(2300) },
    { denomination: egp(50), count: 9, amount: egp(450) },
  ],
  expectedCash: egp(458250),
  countedCash: egp(456750),
  variance: egp(-1500),
})
