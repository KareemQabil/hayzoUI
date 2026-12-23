const rules = new Intl.PluralRules('ar')
const numbers = new Intl.NumberFormat('ar-u-nu-latn')

export function ordersLabel(count: number): string {
  const n = numbers.format(count)
  const forms = { zero: 'لا توجد طلبات', one: 'طلب واحد', two: 'طلبان', few: `${n} طلبات`, many: `${n} طلبًا`, other: `${n} طلب` }
  return forms[rules.select(count)]
}
