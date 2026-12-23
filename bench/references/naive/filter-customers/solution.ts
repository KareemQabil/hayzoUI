export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[] {
  return customers.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()))
}
