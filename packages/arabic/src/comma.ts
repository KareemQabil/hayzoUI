/**
 * The one rule about when a comma is not a question (ADR 0011).
 *
 * "," and «،» can be a decimal mark or a thousands separator. A comma is settled as grouping only when it cannot be
 * the decimal mark: a decimal mark comes after it («1,250.50»), or there is more than one comma («1,234,567»), and
 * every group is exactly three digits. Everything else stays a question, including a single comma on its own: «1,25»
 * is what a person has typed halfway through «1,250», so reading it as 1.25 would store a wrong amount.
 *
 * `body` has ASCII digits and no sign, percent sign or outer spaces.
 */
const SETTLED = /^\d{1,3}(?:(?:[,\u060c]\d{3})+[.\u066b]\d*|(?:[,\u060c]\d{3}){2,})$/

export function isCommaGrouping(body: string): boolean {
  return SETTLED.test(body)
}
