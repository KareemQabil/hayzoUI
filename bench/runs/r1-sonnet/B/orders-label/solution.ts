const plural = new Intl.PluralRules('ar');
// Western digits, stated explicitly so that every browser shows the same ones.
const digits = new Intl.NumberFormat('ar', { numberingSystem: 'latn' });

/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string {
  switch (plural.select(count)) {
    case 'zero':
      return 'لا توجد طلبات';
    case 'one':
      return 'طلب واحد';
    case 'two':
      return 'طلبان';
    case 'few': // 3–10, 103–110, …
      return `${digits.format(count)} طلبات`;
    case 'many': // 11–99, 111–199, …
      return `${digits.format(count)} طلبًا`;
    default: // 100–102, 200–202, …
      return `${digits.format(count)} طلب`;
  }
}
