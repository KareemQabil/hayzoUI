/** Finding a customer, and noticing that a "new" one is already there. The judgement is @hayzo/arabic/identity. */
import { LENIENT_SEARCH, matchTokens, normalizeDigits } from '@hayzo/arabic'
import { createIdentityIndex, findSimilar, type IdentityRecord } from '@hayzo/arabic/identity'
import type { Customer } from './data'

const record = (c: Pick<Customer, 'name' | 'phone'>): IdentityRecord => ({ name: c.name, phones: c.phone })

/** A query of digits, spaces and + is a phone number; anything else is a name. */
export function readQuery(query: string): { name: string; phone: string | null } {
  const text = query.trim()
  const ascii = normalizeDigits(text).text
  return /^\+?[\d\s()-]{3,}$/.test(ascii) ? { name: '', phone: ascii } : { name: text, phone: null }
}

export function searchCustomers(query: string, customers: readonly Customer[], limit = 6): Customer[] {
  const { name, phone } = readQuery(query)
  if (name === '' && phone === null) return customers.slice(0, limit)
  const byText = phone === null ? customers.filter((c) => matchTokens(name, c.name, LENIENT_SEARCH).match) : []
  // Another spelling, an unfinished phone number, or the same name in the other script.
  const alike = findSimilar({ name, phones: phone }, createIdentityIndex(customers.map(record)), { limit }).map((r) => customers[r.index]!)
  // The engine ranks («علا» before «علاء»); plain matching adds what it leaves out, such as one word of a company.
  return [...new Set([...alike, ...byText])].slice(0, limit)
}

export interface Likely {
  customer: Customer
  /** The first reason, in both languages. */
  why: { ar: string; en: string }
}

/** Stored customers that are probably this person: the same number, or the evidence says so. */
export function alreadyThere(entry: Pick<Customer, 'name' | 'phone'>, customers: readonly Customer[]): Likely[] {
  const found = findSimilar(record(entry), createIdentityIndex(customers.map(record)), { typing: false }).filter((r) => r.verdict === 'same' || r.verdict === 'likely')
  const likely = found.map((r): Likely => ({ customer: customers[r.index]!, why: r.evidence[0]!.message }))
  const known = new Set(likely.map((l) => l.customer))
  const samePhone = entry.phone === null ? [] : customers.filter((c) => c.phone === entry.phone && !known.has(c))
  return [...likely, ...samePhone.map((customer): Likely => ({ customer, why: { ar: 'رقم الهاتف نفسه مسجّل لهذا العميل.', en: 'The same phone number is stored for this customer.' } }))]
}
