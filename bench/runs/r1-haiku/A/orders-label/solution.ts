/**
 * Arabic plural forms for the noun «طلب» (order), following the CLDR `ar`
 * plural rules for integers:
 *   0          → zero   «0 طلب»
 *   1          → one    «1 طلب»
 *   2          → two    «2 طلبان»
 *   3–10 (mod 100) → few  «5 طلبات»
 *   11–99 (mod 100) → many «11 طلبًا»
 *   everything else → other «100 طلب»
 */
const ORDER_NOUN = {
  singular: 'طلب',
  dual: 'طلبان',
  plural: 'طلبات',
  accusative: 'طلبًا',
} as const;

/** `count` is an integer, zero or more. */
export function ordersLabel(count: number): string {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`ordersLabel expects a non-negative integer, got ${count}`);
  }

  const mod100 = count % 100;
  let noun: string;

  if (count === 2) {
    noun = ORDER_NOUN.dual;
  } else if (mod100 >= 3 && mod100 <= 10) {
    noun = ORDER_NOUN.plural;
  } else if (mod100 >= 11 && mod100 <= 99) {
    noun = ORDER_NOUN.accusative;
  } else {
    noun = ORDER_NOUN.singular;
  }

  return `${count} ${noun}`;
}
