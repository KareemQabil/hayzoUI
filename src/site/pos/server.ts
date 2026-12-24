/**
 * The other side of the wire, simulated in this browser: a card terminal and a server that stores sales. Nothing here
 * reaches a bank. It exists to fail on request, the way a real one does: refuse, or do the work and lose the answer.
 */
import type { Money } from '@hayzo/arabic/money'
import type { Sale } from './till'

export type CardBehaviour = 'approve' | 'decline' | 'lose-answer'
export interface Conditions {
  online: boolean
  card: CardBehaviour
  /** The sale is stored and the confirmation never arrives, so the till sends it again. Once per sale. */
  loseReceiptOfSale: boolean
}

export interface ServerBook {
  charges: Record<string, { minor: number; currency: string; result: 'approved' | 'declined' | 'reversed' }>
  sales: Record<string, string>
  /** Requests that arrived, repeats included. */
  requests: { cards: number; sales: number }
}

const emptyBook = (): ServerBook => ({ charges: {}, sales: {}, requests: { cards: 0, sales: 0 } })

/** The request may have arrived. Not the same as a refusal. */
export class NoAnswer extends Error {}

export interface Server {
  charge(key: string, amount: Money): Promise<'approved' | 'declined'>
  /** What became of a charge. `not-found`: it never arrived. */
  look(key: string): Promise<'approved' | 'declined' | 'not-found'>
  reverse(key: string): Promise<void>
  store(sale: Sale): Promise<void>
  book(): ServerBook
  reset(): void
}

export interface ServerOptions {
  conditions: () => Conditions
  read?: () => string | null
  write?: (book: string) => void
  /** Milliseconds an answer takes, and how long the till waits for one. */
  delay?: { answer: number; giveUp: number }
  onChange?: () => void
}

export function createServer({ conditions, read, write, delay = { answer: 900, giveUp: 2500 }, onChange }: ServerOptions): Server {
  let book = emptyBook()
  try {
    book = { ...book, ...(JSON.parse(read?.() ?? '{}') as Partial<ServerBook>) }
  } catch {
    /* unreadable: start empty */
  }
  const save = () => {
    write?.(JSON.stringify(book))
    onChange?.()
  }
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  const reach = async () => {
    if (!conditions().online) {
      await wait(delay.answer / 3)
      throw new NoAnswer('offline')
    }
  }

  return {
    async charge(key, amount) {
      const { card } = conditions()
      await reach()
      book.requests.cards++
      // The key decides, not the request: a repeated one gets the first answer and takes nothing.
      const known = book.charges[key]
      if (!known) book.charges[key] = { minor: Number(amount.minor), currency: amount.currency, result: card === 'decline' ? 'declined' : 'approved' }
      save()
      if (card === 'lose-answer') {
        await wait(delay.giveUp)
        throw new NoAnswer('no answer')
      }
      await wait(delay.answer)
      return book.charges[key]!.result === 'declined' ? 'declined' : 'approved'
    },
    async look(key) {
      await reach()
      await wait(delay.answer / 2)
      const found = book.charges[key]?.result
      return found === undefined ? 'not-found' : found === 'approved' ? 'approved' : 'declined'
    },
    async reverse(key) {
      await reach()
      await wait(delay.answer / 2)
      if (book.charges[key]) book.charges[key].result = 'reversed'
      save()
    },
    async store(sale) {
      await reach()
      book.requests.sales++
      const first = !(sale.id in book.sales)
      if (first) book.sales[sale.id] = sale.number
      save()
      await wait(delay.answer / 3)
      if (first && conditions().loseReceiptOfSale) throw new NoAnswer('no answer')
    },
    book: () => book,
    reset() {
      book = emptyBook()
      save()
    },
  }
}
