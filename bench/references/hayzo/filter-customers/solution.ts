import { matchAll } from '@hayzo/arabic'

export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[] {
  return customers.filter((c) => matchAll(query, c.name).match)
}
