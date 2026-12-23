import { counted } from '@hayzo/arabic/plural'

const order = { zero: 'لا طلبات', one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }

export function ordersLabel(count: number): string {
  return counted(count, order)
}
