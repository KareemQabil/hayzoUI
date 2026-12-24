import { money } from '@hayzo/arabic/money'
import { expect, test } from 'vitest'
import { alreadyThere, searchCustomers } from './customers'
import { CUSTOMERS, PRODUCTS } from './data'
import { createServer, NoAnswer, type Conditions } from './server'
import { changeOf, lockOf, obstacleOf, openTill, paidOf, reduceTill, remainingOf, reviveTill, totalsOf, totalsOfSale, type Till, type TillAction } from './till'

const MAP = new Map(PRODUCTS.map((p) => [p.id, p]))
const AT = '2026-12-24T12:00:00.000Z'
const egp = (minor: number) => money(minor, 'EGP')
const run = (till: Till, ...actions: TillAction[]): Till => actions.reduce((t, a) => reduceTill(t, a, MAP), till)
const open = (...actions: TillAction[]) => run(openTill(CUSTOMERS), ...actions)
/** p1 145.00 + 2 × p10 35.00 = 215.00 */
const basket: TillAction[] = [{ type: 'add', product: 'p1' }, { type: 'add', product: 'p10' }, { type: 'add', product: 'p10' }]
const cash = (minor: number): TillAction => ({ type: 'cash', amount: egp(minor), at: AT })
const answer = (key: string, result: 'approved' | 'declined' | 'unknown' | 'not-found'): TillAction => ({ type: 'card-result', key, result, at: AT })

test('POS-01 cash above the total sells the order, records the change, and opens a new order', () => {
  const till = open(...basket, cash(25000))
  expect(till.order.lines).toEqual([])
  expect(till.sales).toHaveLength(1)
  const [sale] = till.sales
  expect(sale).toMatchObject({ number: 'T1-000001', total: egp(21500), sent: false })
  expect(changeOf(sale!)).toEqual(egp(3500))
})

test('POS-02 the same payment pressed twice is one sale', () => {
  const till = open(...basket, cash(21500), cash(21500))
  expect(till.sales).toHaveLength(1)
  expect(till.nextReceipt).toBe(2)
})

test('POS-03 cash first and the rest by card, with no change invented', () => {
  let till = open(...basket, cash(10000))
  expect(till.sales).toHaveLength(0)
  expect(remainingOf(till.order, MAP)).toEqual(egp(11500))
  till = run(till, { type: 'card-start', amount: egp(11500) })
  till = run(till, answer(till.order.attempt!.key, 'approved'))
  expect(till.sales[0]!.tenders.map((t) => [t.kind, t.amount.minor])).toEqual([['cash', 10000], ['card', 11500]])
  expect(changeOf(till.sales[0]!)).toEqual(egp(0))
})

test('POS-04 a card is never charged more than what is left', () => {
  const till = open(...basket, cash(10000), { type: 'card-start', amount: egp(21500) })
  expect(till.order.attempt).toBeNull()
})

test('POS-05 while a card result is unknown nothing else can be charged, edited or voided', () => {
  let till = open(...basket, { type: 'card-start', amount: egp(21500) })
  const key = till.order.attempt!.key
  till = run(till, answer(key, 'unknown'))
  expect(lockOf(till.order)).toBe('card-unknown')
  for (const action of [{ type: 'card-start', amount: egp(21500) }, cash(21500), { type: 'add', product: 'p1' }, { type: 'quantity', product: 'p1', quantity: '9' }, { type: 'remove', product: 'p1' }, { type: 'discount', percent: '10' }, { type: 'void' }] as TillAction[])
    expect(run(till, action), action.type).toBe(till)
  expect(run(till, answer(key, 'approved')).sales).toHaveLength(1)
})

test('POS-06 an attempt the bank never saw is retried under the same key; a declined one gets a new key', () => {
  const start: TillAction = { type: 'card-start', amount: egp(21500) }
  const first = open(...basket, start)
  const key = first.order.attempt!.key
  expect(run(first, answer(key, 'unknown'), answer(key, 'not-found'), start).order.attempt!.key).toBe(key)
  expect(run(first, answer(key, 'declined'), start).order.attempt!.key).not.toBe(key)
})

test('POS-07 a late answer reaches the order it belongs to, also when that order is on hold', () => {
  let till = open(...basket, { type: 'card-start', amount: egp(21500) })
  const key = till.order.attempt!.key
  till = run(till, { type: 'hold' })
  expect(till.held, 'a running charge cannot be put aside').toHaveLength(0)
  till = run(till, answer(key, 'unknown'), { type: 'hold' }, { type: 'add', product: 'p3' }, answer(key, 'approved'))
  expect(till.held).toHaveLength(0)
  expect(till.sales).toHaveLength(1)
  expect(till.order.lines.map((l) => l.product)).toEqual(['p3'])
  expect(run(till, answer(key, 'approved'))).toBe(till)
})

test('POS-08 an empty weight is not zero and not one: it blocks the payment until it is written', () => {
  let till = open({ type: 'add', product: 'p5' })
  expect(obstacleOf(till.order)).toBe('no-quantity')
  expect(run(till, cash(100000))).toBe(till)
  till = run(till, { type: 'quantity', product: 'p5', quantity: '0.750' })
  expect(totalsOf(till.order, MAP).gross).toEqual(egp(17850))
  expect(obstacleOf(run(till, { type: 'quantity', product: 'p5', quantity: '0.000' }).order)).toBe('no-quantity')
})

test('POS-09 the tax is inside the price, only on taxed items, and the parts add up to the total', () => {
  const till = open(...basket, { type: 'add', product: 'p3' }, { type: 'discount', percent: '10' })
  const { net, tax, gross, taxes } = totalsOf(till.order, MAP)
  expect(gross).toEqual(egp(20430)) // (215.00 + 12.00) − 10 %
  expect(Number(net.minor) + Number(tax.minor)).toBe(20430)
  expect(taxes.find((t) => t.rate === null)!.tax).toEqual(egp(0))
})

test('POS-10 a page closed in the middle of a card payment comes back with an unknown result', () => {
  const till = open(...basket, { type: 'card-start', amount: egp(21500) })
  const back = reviveTill(JSON.stringify(till))!
  expect(back.order.attempt).toEqual({ ...till.order.attempt, state: 'unknown' })
  expect(reviveTill('{"version":1}')).toBeNull()
  expect(reviveTill('not json')).toBeNull()
})

test('POS-11 holding, resuming and voiding never lose another order', () => {
  let till = open(...basket, { type: 'hold' }, { type: 'add', product: 'p3' }, { type: 'resume', id: 'order-1' })
  expect(till.order.id).toBe('order-1')
  expect(till.held.map((o) => o.id)).toEqual(['order-2'])
  till = run(till, { type: 'void' })
  expect(till.order.lines).toEqual([])
  expect(till.held.map((o) => o.id)).toEqual(['order-2'])
})

test('POS-12 an order that costs nothing is finished without a payment', () => {
  const till = open(...basket, { type: 'discount', percent: '100' })
  expect(run(till, { type: 'finish-free', at: AT }).sales).toHaveLength(1)
  expect(run(open(...basket), { type: 'finish-free', at: AT }).sales).toHaveLength(0)
})

test('POS-13 200 random walks: no money is lost or invented, and receipt numbers have no gap', () => {
  let seed = 7
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  for (let walk = 0; walk < 200; walk++) {
    let till = openTill(CUSTOMERS)
    for (let i = 0; i < 40; i++) {
      const product = `p${1 + next(12)}`
      const key = [till.order, ...till.held].find((o) => o.attempt)?.attempt?.key ?? 'none'
      const rest = Number(remainingOf(till.order, MAP).minor)
      const action = ([
        { type: 'add', product }, { type: 'add', product }, { type: 'quantity', product, quantity: `${next(4)}.${100 + next(900)}` }, { type: 'remove', product }, { type: 'hold' }, { type: 'void' },
        { type: 'discount', percent: String(next(30)) }, cash(1 + next(20000)), cash(Math.max(1, rest)), { type: 'card-start', amount: egp(rest) }, answer(key, 'approved'), answer(key, 'unknown'), answer(key, 'not-found'), answer(key, 'declined'),
        { type: 'resume', id: till.held[0]?.id ?? 'none' }, { type: 'remove-cash', index: 0 },
      ] as TillAction[])[next(16)]!
      till = run(till, action)
    }
    for (const sale of till.sales) {
      expect(totalsOfSale(sale).gross).toEqual(sale.total)
      expect(Number(paidOf(sale).minor) - Number(changeOf(sale).minor)).toBe(Number(sale.total.minor))
    }
    expect(till.sales.map((s) => Number(s.number.slice(3))).reverse()).toEqual(till.sales.map((_, i) => i + 1))
    expect(new Set([till.order, ...till.held, ...till.sales].map((o) => o.id)).size).toBe(1 + till.held.length + till.sales.length)
  }
})

const world = (change: Partial<Conditions> = {}) => {
  const conditions: Conditions = { online: true, card: 'approve', loseReceiptOfSale: false, ...change }
  return { conditions, server: createServer({ conditions: () => conditions, delay: { answer: 0, giveUp: 0 } }) }
}

test('POS-20 a charge whose answer is lost was taken once, and asking about it says so', async () => {
  const { conditions, server } = world({ card: 'lose-answer' })
  await expect(server.charge('k', egp(100))).rejects.toBeInstanceOf(NoAnswer)
  expect(await server.look('k')).toBe('approved')
  conditions.card = 'approve'
  expect(await server.charge('k', egp(100))).toBe('approved')
  expect(Object.keys(server.book().charges)).toEqual(['k'])
  expect(server.book().requests.cards).toBe(2)
})

test('POS-21 without a connection nothing is charged and the bank never saw it', async () => {
  const { conditions, server } = world({ online: false })
  await expect(server.charge('k', egp(100))).rejects.toBeInstanceOf(NoAnswer)
  conditions.online = true
  expect(await server.look('k')).toBe('not-found')
})

test('POS-22 a sale sent again after a lost confirmation is stored once', async () => {
  const { server } = world({ loseReceiptOfSale: true })
  const [sale] = open(...basket, cash(21500)).sales
  await expect(server.store(sale!)).rejects.toBeInstanceOf(NoAnswer)
  await server.store(sale!)
  expect(server.book()).toMatchObject({ sales: { [sale!.id]: 'T1-000001' }, requests: { sales: 2 } })
})

test('POS-30 a customer is found without the hamza, in the other script, and by a phone number in Arabic digits', () => {
  const names = (query: string) => searchCustomers(query, CUSTOMERS).map((c) => c.name)
  expect(names('احمد')).toEqual(['أحمد السيد'])
  expect(names('محمد عبدالله')).toEqual(['Mohamed Abdallah'])
  expect(names('النور')).toEqual(['شركة النور للتوريدات'])
  expect(names('٠١٢٠٠٠٠٠٠٠٣')).toEqual(['علاء حسن'])
  expect(names('علا')[0]).toBe('علا حسن')
})

test('POS-31 a customer who is already there is noticed; two people with similar names are not one', () => {
  expect(alreadyThere({ name: 'محمد عبدالله', phone: '+201500000005' }, CUSTOMERS).map((l) => l.customer.id)).toEqual(['c5'])
  expect(alreadyThere({ name: 'سارة محمود', phone: '+201500000005' }, CUSTOMERS).map((l) => l.customer.id)).toEqual(['c5'])
  expect(alreadyThere({ name: 'علاء حسن', phone: '+201200000009' }, CUSTOMERS).filter((l) => l.customer.id === 'c4')).toEqual([])
})
