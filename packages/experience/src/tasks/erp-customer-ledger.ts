/**
 * erp.customer-ledger — find a customer, see what they owe and why, and collect a payment.
 *
 * A master–detail task: the customer list selects the subject, everything else depends on it. The customer's
 * name and balance are critical, so they stay in view even when their regions collapse on a small screen.
 */
import { defineTask, type TaskSpec } from '../task'

const m = (key: string): string => `erp.customer-ledger.${key}`

export const erpCustomerLedger: TaskSpec = defineTask({
  id: 'erp.customer-ledger',
  version: '0.1.0',
  intent: { goal: m('goal'), success: m('success'), completedBy: 'collect-payment' },
  information: [
    { id: 'customer-search', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: m('customer-search') },
    {
      id: 'customers',
      kind: 'collection',
      dataType: 'record',
      importance: 'primary',
      volatility: 'session',
      label: m('customers'),
      dependsOn: ['customer-search'],
      cardinality: { typical: 300, max: 50000 },
      fields: [
        { id: 'name', dataType: 'text', importance: 'critical', label: m('customers.name') },
        { id: 'code', dataType: 'identifier', importance: 'secondary', label: m('customers.code') },
        { id: 'balance', dataType: 'money', importance: 'primary', label: m('customers.balance') },
        { id: 'phone', dataType: 'phone', importance: 'tertiary', label: m('customers.phone') },
      ],
    },
    { id: 'customer-name', kind: 'value', dataType: 'text', importance: 'critical', volatility: 'session', label: m('customer-name'), group: 'customer', dependsOn: ['customers'] },
    { id: 'customer-code', kind: 'value', dataType: 'identifier', importance: 'secondary', volatility: 'session', label: m('customer-code'), group: 'customer', dependsOn: ['customers'] },
    { id: 'customer-phone', kind: 'value', dataType: 'phone', importance: 'tertiary', volatility: 'session', label: m('customer-phone'), group: 'customer', dependsOn: ['customers'] },
    { id: 'credit-limit', kind: 'value', dataType: 'money', importance: 'secondary', volatility: 'session', label: m('credit-limit'), group: 'customer', dependsOn: ['customers'] },
    { id: 'balance', kind: 'summary', dataType: 'money', importance: 'critical', volatility: 'session', label: m('balance'), group: 'balance', summarises: ['invoices'], dependsOn: ['customers'] },
    { id: 'overdue', kind: 'summary', dataType: 'money', importance: 'primary', volatility: 'session', label: m('overdue'), group: 'balance', summarises: ['invoices'] },
    { id: 'last-payment', kind: 'value', dataType: 'date', importance: 'tertiary', volatility: 'session', label: m('last-payment'), group: 'balance' },
    {
      id: 'invoices',
      kind: 'collection',
      dataType: 'record',
      importance: 'primary',
      volatility: 'session',
      label: m('invoices'),
      dependsOn: ['customers'],
      cardinality: { typical: 25, max: 2000 },
      fields: [
        { id: 'number', dataType: 'identifier', importance: 'critical', label: m('invoices.number') },
        { id: 'date', dataType: 'date', importance: 'primary', label: m('invoices.date') },
        { id: 'due-date', dataType: 'date', importance: 'secondary', label: m('invoices.due-date') },
        { id: 'amount', dataType: 'money', importance: 'primary', label: m('invoices.amount') },
        { id: 'paid', dataType: 'money', importance: 'secondary', label: m('invoices.paid') },
        { id: 'remaining', dataType: 'money', importance: 'critical', label: m('invoices.remaining') },
        { id: 'status', dataType: 'choice', importance: 'primary', label: m('invoices.status') },
      ],
    },
    { id: 'connection', kind: 'status', dataType: 'choice', importance: 'secondary', volatility: 'live', label: m('connection') },
  ],
  actions: [
    { id: 'collect-payment', label: m('action.collect-payment'), importance: 'primary', frequency: 'often', risk: 'reversible', needs: ['balance', 'invoices'], shortcut: 'confirm' },
    { id: 'new-invoice', label: m('action.new-invoice'), importance: 'secondary', frequency: 'often', risk: 'safe', shortcut: 'new' },
    { id: 'print-statement', label: m('action.print-statement'), importance: 'secondary', frequency: 'often', risk: 'safe', needs: ['invoices'], shortcut: 'print' },
    { id: 'send-reminder', label: m('action.send-reminder'), importance: 'tertiary', frequency: 'often', risk: 'safe', needs: ['overdue'] },
    { id: 'export-statement', label: m('action.export-statement'), importance: 'tertiary', frequency: 'rare', risk: 'safe', shortcut: 'export' },
    { id: 'write-off', label: m('action.write-off'), importance: 'tertiary', frequency: 'rare', risk: 'destructive', needs: ['balance'], confirmation: 'explicit' },
  ],
  states: [
    { id: 'no-customer', kind: 'empty', label: m('state.no-customer'), unavailableActions: ['collect-payment', 'print-statement', 'send-reminder', 'export-statement', 'write-off'] },
    { id: 'loading', kind: 'loading', label: m('state.loading'), unavailableActions: ['collect-payment', 'write-off'] },
    { id: 'partial', kind: 'partial', label: m('state.partial'), staleInformation: ['balance', 'overdue'], unavailableActions: ['write-off'] },
    { id: 'viewing', kind: 'ready', label: m('state.viewing') },
    { id: 'error', kind: 'error', label: m('state.error'), unavailableActions: ['collect-payment', 'write-off'] },
    { id: 'offline', kind: 'offline', label: m('state.offline'), staleInformation: ['balance', 'overdue', 'invoices'], unavailableActions: ['send-reminder', 'export-statement', 'write-off'] },
  ],
  initial: 'no-customer',
  transitions: [
    { from: 'no-customer', to: 'loading', on: { event: m('event.customer-chosen') } },
    { from: 'loading', to: 'viewing', on: { event: m('event.ledger-loaded') } },
    { from: 'loading', to: 'partial', on: { event: m('event.ledger-partly-loaded') } },
    { from: 'partial', to: 'viewing', on: { event: m('event.ledger-loaded') } },
    { from: 'loading', to: 'error', on: { event: m('event.load-failed') } },
    { from: 'error', to: 'loading', on: { event: m('event.retry-requested') } },
    { from: 'viewing', to: 'loading', on: { action: 'collect-payment' } },
    { from: 'viewing', to: 'offline', on: { event: m('event.connection-lost') } },
    { from: 'offline', to: 'viewing', on: { event: m('event.connection-restored') } },
  ],
  constraints: [
    { kind: 'always-visible', id: 'balance-visible', label: m('rule.balance-visible'), item: 'balance', while: ['viewing', 'partial', 'offline'] },
    { kind: 'always-visible', id: 'customer-visible', label: m('rule.customer-visible'), item: 'customer-name', while: ['loading', 'viewing', 'partial', 'offline'] },
    { kind: 'action-reach', id: 'collect-in-view', label: m('rule.collect-in-view'), action: 'collect-payment', atMost: 'always' },
    { kind: 'before', id: 'search-before-customers', label: m('rule.search-before-customers'), first: 'customer-search', then: 'customers' },
    { kind: 'not-adjacent', id: 'write-off-away-from-collect', label: m('rule.write-off-away-from-collect'), actions: ['write-off', 'collect-payment'] },
    { kind: 'action-availability', id: 'no-collect-without-customer', label: m('rule.no-collect-without-customer'), action: 'collect-payment', state: 'no-customer', available: false },
    { kind: 'action-availability', id: 'collect-offline', label: m('rule.collect-offline'), action: 'collect-payment', state: 'offline', available: true },
  ],
})
