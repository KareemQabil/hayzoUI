export function ordersLabel(count: number): string {
  return count === 1 ? 'طلب واحد' : `${count} طلبات`
}
