/**
 * What a till knows and what may change it: pure, so every rule below is a unit test.
 *
 *   - Money is integer minor units, and every total comes from `receiptTotals`, which also prints the receipt.
 *   - An order that has taken money, or whose card result is not known yet, cannot be edited or thrown away.
 *   - A card attempt has a key. Asking again about an attempt, or sending it again, uses the same key.
 *   - An order that is paid becomes a sale in the same step, so there is no moment when it can be paid twice.
 */
import { receiptTotals, settlement, type ReceiptDocument, type ReceiptLine, type ReceiptPayment, type ReceiptTotals } from '@hayzo/arabic/escpos'
import { compare, isZero, money, subtract, sum, type Money } from '@hayzo/arabic/money'
import { CURRENCY, SAMPLE_TAX_RATE, type Customer, type Product } from './data'

export interface Line {
  product: string
  /** An exact decimal in ASCII digits. Null: the field was emptied, which is not zero. */
  quantity: string | null
}
export type Tender = { kind: 'cash'; amount: Money } | { kind: 'card'; amount: Money; key: string }
export interface Attempt {
  key: string
  amount: Money
  /** `unknown`: the request left and no answer came back. The money may have been taken. */
  state: 'waiting' | 'declined' | 'unknown'
}
export interface Order {
  /** Names the order on the server too: sending it twice records it once. */
  id: string
  lines: readonly Line[]
  /** A percentage of the whole order. */
  discount: string | null
  customer: string | null
  tenders: readonly Tender[]
  attempt: Attempt | null
  /** Card attempts so far; the next key counts from here. */
  attempts: number
}
export interface Sale {
  id: string
  number: string
  /** ISO instant. */
  at: string
  /** As sold: a later change of price or name does not rewrite a receipt. */
  lines: readonly ReceiptLine[]
  discount: string | null
  customer: { name: string; phone: string | null } | null
  tenders: readonly Tender[]
  total: Money
  /** The server has confirmed it. */
  sent: boolean
}
export interface Till {
  version: 1
  order: Order
  held: readonly Order[]
  /** Newest first. */
  sales: readonly Sale[]
  customers: readonly Customer[]
  nextOrder: number
  nextReceipt: number
}

export type TillAction =
  | { type: 'add'; product: string }
  | { type: 'quantity'; product: string; quantity: string | null }
  | { type: 'remove'; product: string }
  | { type: 'discount'; percent: string | null }
  | { type: 'customer'; id: string | null }
  | { type: 'new-customer'; customer: Customer }
  | { type: 'hold' }
  | { type: 'resume'; id: string }
  | { type: 'void' }
  | { type: 'cash'; amount: Money; at: string }
  | { type: 'remove-cash'; index: number }
  | { type: 'card-start'; amount: Money }
  | { type: 'card-result'; key: string; result: 'approved' | 'declined' | 'unknown' | 'not-found'; at: string }
  | { type: 'card-reversed'; key: string }
  | { type: 'finish-free'; at: string }
  | { type: 'sent'; id: string }

const emptyOrder = (n: number): Order => ({ id: `order-${n}`, lines: [], discount: null, customer: null, tenders: [], attempt: null, attempts: 0 })

export const openTill = (customers: readonly Customer[]): Till => ({ version: 1, order: emptyOrder(1), held: [], sales: [], customers, nextOrder: 2, nextReceipt: 1 })

// ------------------------------------------------------------------------------------------------------ reading

const ZERO = money(0, CURRENCY)

/** The order as the document that is totalled, shown and printed. An emptied quantity counts as nothing. */
export function documentOf(order: Pick<Order, 'lines' | 'discount'>, products: ReadonlyMap<string, Product>): Pick<ReceiptDocument, 'lines' | 'discount' | 'tax' | 'currency'> {
  return {
    lines: order.lines.map((line) => {
      const product = products.get(line.product)!
      return { name: product.name, quantity: line.quantity ?? '0', unit: product.weighed ? 'كجم' : undefined, unitPrice: product.price, taxRate: product.taxed ? undefined : null }
    }),
    discount: order.discount ?? undefined,
    tax: { rate: SAMPLE_TAX_RATE, amountIs: 'gross' },
    currency: CURRENCY,
  }
}

const totals = (doc: Pick<ReceiptDocument, 'lines' | 'discount' | 'tax' | 'currency'>): ReceiptTotals => receiptTotals({ store: { name: '' }, ...doc })
export const totalsOf = (order: Order, products: ReadonlyMap<string, Product>): ReceiptTotals => totals(documentOf(order, products))
export const totalsOfSale = (sale: Sale): ReceiptTotals => totals({ lines: sale.lines, discount: sale.discount ?? undefined, tax: { rate: SAMPLE_TAX_RATE, amountIs: 'gross' }, currency: CURRENCY })

export const paidOf = (order: Pick<Order, 'tenders'>): Money => (order.tenders.length === 0 ? ZERO : (sum(order.tenders.map((t) => t.amount)) as Money))

/** What is still to be paid; never below zero. */
export function remainingOf(order: Order, products: ReadonlyMap<string, Product>): Money {
  const rest = subtract(totalsOf(order, products).gross, paidOf(order))
  return compare(rest, ZERO) < 0 ? ZERO : rest
}

export const changeOf = (sale: Pick<Sale, 'tenders' | 'total'>): Money => settlement({ payments: sale.tenders.map((t): ReceiptPayment => ({ label: t.kind, amount: t.amount })) }, sale.total)?.change ?? ZERO

/** Why the order cannot be edited or thrown away; null when it can. */
export function lockOf(order: Order): 'card-unknown' | 'card-waiting' | 'paid-in-part' | null {
  if (order.attempt?.state === 'waiting') return 'card-waiting'
  if (order.attempt?.state === 'unknown') return 'card-unknown'
  return order.tenders.length > 0 ? 'paid-in-part' : null
}

/** Why it cannot be paid yet; null when it can. */
export function obstacleOf(order: Order): 'no-lines' | 'no-quantity' | null {
  if (order.lines.length === 0) return 'no-lines'
  return order.lines.some((line) => line.quantity === null || /^0*\.?0*$/.test(line.quantity)) ? 'no-quantity' : null
}

// ----------------------------------------------------------------------------------------------------- changing

export function reduceTill(till: Till, action: TillAction, products: ReadonlyMap<string, Product>): Till {
  const { order } = till
  const withOrder = (change: Partial<Order>): Till => ({ ...till, order: { ...order, ...change } })
  const fresh = (rest: Partial<Till> = {}): Till => ({ ...till, order: emptyOrder(till.nextOrder), nextOrder: till.nextOrder + 1, ...rest })
  const editable = lockOf(order) === null

  switch (action.type) {
    case 'add': {
      if (!editable || !products.has(action.product)) return till
      const { weighed } = products.get(action.product)!
      const line = order.lines.find((l) => l.product === action.product)
      // Nobody has weighed it yet: the quantity is empty, and an order with an empty quantity cannot be paid.
      if (!line) return withOrder({ lines: [...order.lines, { product: action.product, quantity: weighed ? null : '1' }] })
      if (weighed) return till
      return withOrder({ lines: order.lines.map((l) => (l === line ? { ...l, quantity: String(Number(l.quantity ?? 0) + 1) } : l)) })
    }
    case 'quantity':
      return editable ? withOrder({ lines: order.lines.map((l) => (l.product === action.product ? { ...l, quantity: action.quantity } : l)) }) : till
    case 'remove':
      return editable ? withOrder({ lines: order.lines.filter((l) => l.product !== action.product) }) : till
    case 'discount':
      return editable ? withOrder({ discount: action.percent }) : till
    case 'customer':
      return withOrder({ customer: action.id })
    case 'new-customer':
      return { ...till, customers: [...till.customers, action.customer], order: { ...order, customer: action.customer.id } }
    case 'hold':
      // An unknown card result may wait beside the till while the next customer is served; a running one may not.
      return order.lines.length === 0 || order.attempt?.state === 'waiting' ? till : fresh({ held: [...till.held, order] })
    case 'resume': {
      const wanted = till.held.find((o) => o.id === action.id)
      if (!wanted || order.attempt?.state === 'waiting') return till
      const held = till.held.filter((o) => o !== wanted)
      return { ...till, order: wanted, held: order.lines.length > 0 ? [...held, order] : held }
    }
    case 'void':
      return editable ? fresh() : till
    case 'cash': {
      const running = order.attempt !== null && order.attempt.state !== 'declined'
      if (running || obstacleOf(order) !== null || compare(action.amount, ZERO) <= 0 || isZero(remainingOf(order, products))) return till
      return settle(till, { ...order, attempt: null, tenders: [...order.tenders, { kind: 'cash', amount: action.amount }] }, action.at, products)
    }
    case 'remove-cash':
      return withOrder({ tenders: order.tenders.filter((t, i) => i !== action.index || t.kind !== 'cash') })
    case 'card-start': {
      const running = order.attempt !== null && order.attempt.state !== 'declined'
      if (running || obstacleOf(order) !== null || compare(action.amount, ZERO) <= 0 || compare(action.amount, remainingOf(order, products)) > 0) return till
      return withOrder({ attempts: order.attempts + 1, attempt: { key: `${order.id}/card-${order.attempts + 1}`, amount: action.amount, state: 'waiting' } })
    }
    case 'card-result': {
      const owner = [order, ...till.held].find((o) => o.attempt?.key === action.key)
      if (!owner) return till
      const attempt = owner.attempt!
      if (action.result === 'approved') return settle(till, { ...owner, attempt: null, tenders: [...owner.tenders, { kind: 'card', amount: attempt.amount, key: attempt.key }] }, action.at, products)
      // The bank never saw it: the key is free, and trying again uses the same one in case it is still on its way.
      const next: Order = action.result === 'not-found' ? { ...owner, attempt: null, attempts: owner.attempts - 1 } : { ...owner, attempt: { ...attempt, state: action.result } }
      return replace(till, next)
    }
    case 'card-reversed':
      return withOrder({ tenders: order.tenders.filter((t) => t.kind !== 'card' || t.key !== action.key) })
    case 'finish-free':
      return obstacleOf(order) === null && order.attempt === null && isZero(remainingOf(order, products)) ? settle(till, order, action.at, products) : till
    case 'sent':
      return { ...till, sales: till.sales.map((s) => (s.id === action.id ? { ...s, sent: true } : s)) }
  }
}

const replace = (till: Till, order: Order): Till => (till.order.id === order.id ? { ...till, order } : { ...till, held: till.held.map((o) => (o.id === order.id ? order : o)) })

/** Records the payment, and turns the order into a sale once nothing is left to pay. */
function settle(till: Till, order: Order, at: string, products: ReadonlyMap<string, Product>): Till {
  if (!isZero(remainingOf(order, products))) return replace(till, order)
  const customer = till.customers.find((c) => c.id === order.customer)
  const sale: Sale = {
    id: order.id,
    number: `T1-${String(till.nextReceipt).padStart(6, '0')}`,
    at,
    lines: documentOf(order, products).lines,
    discount: order.discount,
    customer: customer ? { name: customer.name, phone: customer.phone } : null,
    tenders: order.tenders,
    total: totalsOf(order, products).gross,
    sent: false,
  }
  const current = till.order.id === order.id
  return {
    ...till,
    sales: [sale, ...till.sales],
    nextReceipt: till.nextReceipt + 1,
    held: till.held.filter((o) => o.id !== order.id),
    ...(current ? { order: emptyOrder(till.nextOrder), nextOrder: till.nextOrder + 1 } : {}),
  }
}

// ------------------------------------------------------------------------------------------------------- storage

const interrupted = (order: Order): Order => (order.attempt?.state === 'waiting' ? { ...order, attempt: { ...order.attempt, state: 'unknown' } } : order)

/** A till read back from storage. A card attempt that was running when the page closed is unknown now, not forgotten. */
export function reviveTill(stored: string | null): Till | null {
  if (stored === null) return null
  try {
    const till = JSON.parse(stored) as Till
    if (till?.version !== 1 || !Array.isArray(till.order?.lines) || !Array.isArray(till.held) || !Array.isArray(till.sales) || !Array.isArray(till.customers)) return null
    return { ...till, order: interrupted(till.order), held: till.held.map(interrupted) }
  } catch {
    return null
  }
}
