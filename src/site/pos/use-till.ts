/** The till as the screen uses it: the reducer, its storage, the connection, the card terminal, and the sending of sales. */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { CUSTOMERS, PRODUCTS } from './data'
import { createServer, type Conditions, type Server, type ServerOptions } from './server'
import { openTill, reduceTill, remainingOf, reviveTill, type Till, type TillAction } from './till'

export const TILL_KEY = 'hz.pos.till.v1'
export const SERVER_KEY = 'hz.pos.server.v1'
export const PRODUCT_MAP = new Map(PRODUCTS.map((p) => [p.id, p]))

/** Private mode and a full disk must not stop a sale: the till then lives in memory. */
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string): boolean => {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

const loadTill = (): Till => reviveTill(read(TILL_KEY)) ?? openTill(CUSTOMERS)
type Step = TillAction | { type: 'replace'; till: Till }
const step = (till: Till, action: Step): Till => (action.type === 'replace' ? action.till : reduceTill(till, action, PRODUCT_MAP))

const now = () => new Date().toISOString()

export interface TillHook {
  till: Till
  dispatch: (action: TillAction) => void
  conditions: Conditions
  setConditions: (change: Partial<Conditions>) => void
  online: boolean
  server: Server
  /** False when the browser refuses to store: a reload would lose the order. */
  stored: boolean
  chargeRest: () => Promise<void>
  /** Asks the bank what became of the attempt. Resolves to false when there was no answer. */
  askBank: () => Promise<boolean>
  asking: boolean
  reverse: (key: string) => Promise<boolean>
  reset: () => void
}

export function useTill(options: Pick<ServerOptions, 'delay'> = {}): TillHook {
  const [till, send] = useReducer(step, null, loadTill)
  const [conditions, change] = useState<Conditions>({ online: true, card: 'approve', loseReceiptOfSale: false })
  const [browserOnline, setBrowserOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false)
  const [stored, setStored] = useState(true)
  const [asking, setAsking] = useState(false)
  const [, redraw] = useState(0)
  const online = conditions.online && browserOnline

  const live = useRef<Conditions>(conditions)
  live.current = { ...conditions, online }
  const [server] = useState(() => createServer({ conditions: () => live.current, read: () => read(SERVER_KEY), write: (book) => void write(SERVER_KEY, book), delay: options.delay, onChange: () => redraw((n) => n + 1) }))

  useEffect(() => {
    const text = JSON.stringify(till)
    // Equal when this change came from the other tab: writing it back would send it round again.
    if (text !== read(TILL_KEY)) setStored(write(TILL_KEY, text))
  }, [till])

  // A second tab is the same till, not another one with the same receipt numbers.
  useEffect(() => {
    const on = (event: StorageEvent) => {
      if (event.key !== TILL_KEY || event.newValue === null) return
      try {
        send({ type: 'replace', till: JSON.parse(event.newValue) as Till })
      } catch {
        /* not ours */
      }
    }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])

  useEffect(() => {
    const on = () => setBrowserOnline(navigator.onLine !== false)
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', on)
    }
  }, [])

  // Sales leave one at a time, oldest first. The id is the key: a sale sent twice is stored once.
  const waiting = [...till.sales].reverse().find((sale) => !sale.sent)
  const [attempt, again] = useState(0)
  useEffect(() => {
    if (!waiting || !online) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    server.store(waiting).then(
      () => current && send({ type: 'sent', id: waiting.id }),
      () => {
        if (current) timer = setTimeout(() => again((n) => n + 1), options.delay?.giveUp ?? 1500)
      },
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [waiting?.id, online, attempt, server])

  const { order } = till
  const chargeRest = useCallback(async () => {
    const amount = remainingOf(order, PRODUCT_MAP)
    const action: TillAction = { type: 'card-start', amount }
    // The key the reducer gives this attempt: written down before the request leaves.
    const key = reduceTill({ ...till, order }, action, PRODUCT_MAP).order.attempt?.key
    if (key === undefined || key === order.attempt?.key) return
    send(action)
    try {
      send({ type: 'card-result', key, result: await server.charge(key, amount), at: now() })
    } catch {
      send({ type: 'card-result', key, result: 'unknown', at: now() })
    }
  }, [till, order, server])

  const attemptKey = order.attempt?.key
  const askBank = useCallback(async () => {
    if (attemptKey === undefined) return false
    setAsking(true)
    try {
      send({ type: 'card-result', key: attemptKey, result: await server.look(attemptKey), at: now() })
      return true
    } catch {
      return false
    } finally {
      setAsking(false)
    }
  }, [attemptKey, server])

  const reverse = useCallback(async (key: string) => {
    setAsking(true)
    try {
      await server.reverse(key)
      send({ type: 'card-reversed', key })
      return true
    } catch {
      return false
    } finally {
      setAsking(false)
    }
  }, [server])

  const reset = useCallback(() => {
    server.reset()
    send({ type: 'replace', till: openTill(CUSTOMERS) })
    change({ online: true, card: 'approve', loseReceiptOfSale: false })
  }, [server])

  const setConditions = useCallback((next: Partial<Conditions>) => change((old) => ({ ...old, ...next })), [])
  return useMemo(() => ({ till, dispatch: send, conditions, setConditions, online, server, stored, chargeRest, askBank, asking, reverse, reset }), [till, conditions, setConditions, online, server, stored, chargeRest, askBank, asking, reverse, reset])
}
