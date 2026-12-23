/**
 * pos.checkout — sell the items in front of the cashier and take payment.
 *
 * The same spec becomes a scan-and-type till under `operator-dense` and a tile board under `touch-guided`.
 * Nothing here says which; the spec only states what matters, how often and how risky.
 */
import { defineTask, type TaskSpec } from '../task'

const m = (key: string): string => `pos.checkout.${key}`

export const posCheckout: TaskSpec = defineTask({
  id: 'pos.checkout',
  version: '0.1.0',
  intent: { goal: m('goal'), success: m('success'), completedBy: 'pay' },
  information: [
    { id: 'product-search', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: m('product-search'), capture: ['scan', 'type'] },
    {
      id: 'catalogue',
      kind: 'collection',
      dataType: 'record',
      importance: 'primary',
      volatility: 'static',
      label: m('catalogue'),
      dependsOn: ['product-search'],
      feeds: ['order-lines'],
      cardinality: { typical: 60, max: 5000 },
      fields: [
        { id: 'name', dataType: 'text', importance: 'critical', label: m('catalogue.name') },
        { id: 'price', dataType: 'money', importance: 'critical', label: m('catalogue.price') },
        { id: 'stock', dataType: 'quantity', importance: 'secondary', label: m('catalogue.stock') },
        { id: 'sku', dataType: 'identifier', importance: 'tertiary', label: m('catalogue.sku') },
      ],
    },
    {
      id: 'order-lines',
      kind: 'collection',
      dataType: 'record',
      importance: 'primary',
      volatility: 'session',
      label: m('order-lines'),
      cardinality: { typical: 4, max: 80 },
      fields: [
        { id: 'product', dataType: 'text', importance: 'critical', label: m('order-lines.product') },
        { id: 'quantity', dataType: 'quantity', importance: 'critical', label: m('order-lines.quantity'), editable: true },
        { id: 'unit-price', dataType: 'money', importance: 'secondary', label: m('order-lines.unit-price') },
        { id: 'line-total', dataType: 'money', importance: 'primary', label: m('order-lines.line-total') },
      ],
    },
    { id: 'subtotal', kind: 'value', dataType: 'money', importance: 'secondary', volatility: 'session', label: m('subtotal'), group: 'totals' },
    { id: 'discount', kind: 'value', dataType: 'money', importance: 'secondary', volatility: 'session', label: m('discount'), group: 'totals' },
    // The rate is a regional fact and is not part of the task; the spec only says a tax amount is shown.
    { id: 'tax', kind: 'value', dataType: 'money', importance: 'secondary', volatility: 'session', label: m('tax'), group: 'totals' },
    { id: 'total', kind: 'summary', dataType: 'money', importance: 'critical', volatility: 'session', label: m('total'), group: 'totals', summarises: ['subtotal', 'discount', 'tax'] },
    { id: 'customer', kind: 'value', dataType: 'text', importance: 'secondary', volatility: 'session', label: m('customer'), group: 'customer' },
    { id: 'customer-phone', kind: 'value', dataType: 'phone', importance: 'tertiary', volatility: 'session', label: m('customer-phone'), group: 'customer' },
    { id: 'connection', kind: 'status', dataType: 'choice', importance: 'primary', volatility: 'live', label: m('connection') },
    { id: 'pending-sync', kind: 'status', dataType: 'quantity', importance: 'tertiary', volatility: 'live', label: m('pending-sync') },
  ],
  actions: [
    { id: 'pay', label: m('action.pay'), importance: 'primary', frequency: 'every-time', risk: 'reversible', needs: ['total', 'order-lines'], shortcut: 'confirm' },
    { id: 'hold', label: m('action.hold'), importance: 'secondary', frequency: 'often', risk: 'reversible', needs: ['order-lines'], shortcut: 'hold' },
    { id: 'void-order', label: m('action.void-order'), importance: 'secondary', frequency: 'rare', risk: 'destructive', needs: ['order-lines'], shortcut: 'delete', confirmation: 'explicit' },
    { id: 'set-customer', label: m('action.set-customer'), importance: 'secondary', frequency: 'often', risk: 'safe', shortcut: 'assign' },
    { id: 'apply-discount', label: m('action.apply-discount'), importance: 'tertiary', frequency: 'often', risk: 'reversible', needs: ['subtotal'], shortcut: 'adjust' },
    { id: 'reprint-receipt', label: m('action.reprint-receipt'), importance: 'tertiary', frequency: 'rare', risk: 'safe', shortcut: 'print' },
    // No shortcut intent on purpose: a dense grammar numbers it, the others leave it without an accelerator.
    { id: 'open-drawer', label: m('action.open-drawer'), importance: 'tertiary', frequency: 'rare', risk: 'safe' },
  ],
  states: [
    { id: 'loading', kind: 'loading', label: m('state.loading'), unavailableActions: ['pay', 'hold', 'void-order', 'apply-discount'] },
    { id: 'partial', kind: 'partial', label: m('state.partial'), staleInformation: ['catalogue'], unavailableActions: ['pay', 'hold', 'void-order', 'apply-discount'] },
    { id: 'empty', kind: 'empty', label: m('state.empty'), unavailableActions: ['pay', 'hold', 'void-order', 'apply-discount'] },
    { id: 'building', kind: 'ready', label: m('state.building') },
    { id: 'error', kind: 'error', label: m('state.error') },
    // Selling goes on without a connection: cash is taken and the sale waits in the sync queue.
    { id: 'offline', kind: 'offline', label: m('state.offline'), staleInformation: ['catalogue'] },
  ],
  initial: 'loading',
  transitions: [
    { from: 'loading', to: 'empty', on: { event: m('event.catalogue-loaded') } },
    { from: 'loading', to: 'partial', on: { event: m('event.catalogue-partly-loaded') } },
    { from: 'partial', to: 'empty', on: { event: m('event.catalogue-loaded') } },
    { from: 'empty', to: 'building', on: { event: m('event.line-added') } },
    { from: 'building', to: 'empty', on: { action: 'pay' } },
    { from: 'building', to: 'empty', on: { action: 'hold' } },
    { from: 'building', to: 'empty', on: { action: 'void-order' } },
    { from: 'building', to: 'error', on: { event: m('event.payment-failed') } },
    { from: 'error', to: 'building', on: { event: m('event.error-dismissed') } },
    { from: 'building', to: 'offline', on: { event: m('event.connection-lost') } },
    { from: 'offline', to: 'building', on: { event: m('event.connection-restored') } },
    { from: 'offline', to: 'empty', on: { action: 'pay' } },
  ],
  constraints: [
    { kind: 'always-visible', id: 'total-visible', label: m('rule.total-visible'), item: 'total', while: ['building', 'error', 'offline'] },
    { kind: 'min-emphasis', id: 'total-prominent', label: m('rule.total-prominent'), item: 'total', level: 4 },
    { kind: 'action-reach', id: 'pay-in-view', label: m('rule.pay-in-view'), action: 'pay', atMost: 'always' },
    { kind: 'before', id: 'lines-before-total', label: m('rule.lines-before-total'), first: 'order-lines', then: 'total' },
    { kind: 'not-adjacent', id: 'void-away-from-pay', label: m('rule.void-away-from-pay'), actions: ['void-order', 'pay'] },
    { kind: 'action-availability', id: 'sell-offline', label: m('rule.sell-offline'), action: 'pay', state: 'offline', available: true },
    { kind: 'action-availability', id: 'no-empty-payment', label: m('rule.no-empty-payment'), action: 'pay', state: 'empty', available: false },
  ],
})
