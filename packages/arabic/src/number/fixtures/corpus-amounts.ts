/**
 * GENERATED — do not edit by hand. Test data only; not exported from the module and not a runtime table.
 *
 * Source: research corpus (branch knowledge-base, commit b833d48)
 *   - data/fixtures/amounts-harvested.json  (confidence: verified — copied faithfully from main, not independently proven)
 *   - data/fixtures/amounts.json            (confidence: needs-review; AM-080…AM-085 have no expected value)
 *   - data/currencies/{EGP,KWD,SAR}.json  (minorUnits only)
 * Generator: the script printed in ./../README.md, section "Corpus fixtures" (number-fixtures.mjs).
 * Non-ASCII characters are written as \u escapes so invisible characters survive editors and review.
 */
export interface CorpusAmountCase {
  id: string
  set: 'amounts-harvested' | 'amounts'
  confidence: 'verified' | 'needs-review' | 'unverified'
  text: string
  kind: 'amount' | 'percent'
  /** Minor-unit digits of the case's currency; null for percent cases. */
  minorDigits: number | null
  allowNegative: boolean
  /** null: the corpus has no expected value for this case (tag needs-expected). minor is a decimal string. */
  expected: { status: 'empty' | 'valid' | 'invalid'; canonical?: string; minor?: string | null; error?: string; suggestions?: string[] } | null
}

export const CORPUS_AMOUNT_CASES: readonly CorpusAmountCase[] = [
  { id: "CI-F01", set: "amounts-harvested", confidence: "verified", text: "1234.50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50" } },
  { id: "CI-F02", set: "amounts-harvested", confidence: "verified", text: "\u0661\u0662\u0663\u0664\u066b\u0665\u0660", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50" } },
  { id: "CI-F03", set: "amounts-harvested", confidence: "verified", text: "\u06f1\u06f2\u06f3\u06f4\u066b\u06f5\u06f0", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50" } },
  { id: "CI-F04", set: "amounts-harvested", confidence: "verified", text: "1234,50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["1234.50"] } },
  { id: "CI-F05", set: "amounts-harvested", confidence: "verified", text: "1.2.3", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "multiple-decimal" } },
  { id: "CI-F06", set: "amounts-harvested", confidence: "verified", text: "", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "empty", minor: null } },
  { id: "CI-F07", set: "amounts-harvested", confidence: "verified", text: "12.345", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "too-many-fraction-digits" } },
  { id: "CI-F08", set: "amounts-harvested", confidence: "verified", text: "12.345", kind: "amount", minorDigits: 3, allowNegative: false, expected: { status: "valid", canonical: "12.345" } },
  { id: "CI-F09", set: "amounts-harvested", confidence: "verified", text: "1,234.50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["1234.50"] } },
  { id: "CI-F10", set: "amounts-harvested", confidence: "verified", text: "\u0661\u066c\u0662\u0663\u0664\u066b\u0665\u0660", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50" } },
  { id: "CI-F11", set: "amounts-harvested", confidence: "verified", text: "12\u066c34", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-grouping" } },
  { id: "CI-F12", set: "amounts-harvested", confidence: "verified", text: "-50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "negative-not-allowed" } },
  { id: "CI-F13", set: "amounts-harvested", confidence: "verified", text: "50 \u062c.\u0645", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "CI-F14", set: "amounts-harvested", confidence: "verified", text: "\u200f1234.50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50" } },
  { id: "CI-F15", set: "amounts-harvested", confidence: "verified", text: "19.99", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "19.99" } },
  { id: "CI-F16", set: "amounts-harvested", confidence: "verified", text: ".5", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "0.50" } },
  { id: "CI-F17", set: "amounts-harvested", confidence: "verified", text: "1234567890123", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "too-large" } },
  { id: "CI-F18", set: "amounts-harvested", confidence: "verified", text: "50-", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "sign-position" } },
  { id: "AM-001", set: "amounts", confidence: "needs-review", text: "0", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "0.00", minor: "0" } },
  { id: "AM-002", set: "amounts", confidence: "needs-review", text: "000123", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "123.00", minor: "12300" } },
  { id: "AM-003", set: "amounts", confidence: "needs-review", text: "007.50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "7.50", minor: "750" } },
  { id: "AM-004", set: "amounts", confidence: "needs-review", text: "0000000000000001", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1.00", minor: "100" } },
  { id: "AM-005", set: "amounts", confidence: "needs-review", text: "1234.", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.00", minor: "123400" } },
  { id: "AM-006", set: "amounts", confidence: "needs-review", text: "\u066b\u0665", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "0.50", minor: "50" } },
  { id: "AM-007", set: "amounts", confidence: "needs-review", text: "\u0661\u0662\u0663\u0664\u066b\u0665", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-008", set: "amounts", confidence: "needs-review", text: "\u06f1\u06f2\u06f3\u06f4.\u06f5\u06f0", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-009", set: "amounts", confidence: "needs-review", text: "\u0661\u066234.\u06650", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-010", set: "amounts", confidence: "needs-review", text: "\u0661\u0662\u0663\u0664.\u0665\u0660", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-011", set: "amounts", confidence: "needs-review", text: "1234\u066b50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-012", set: "amounts", confidence: "needs-review", text: "0.01", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "0.01", minor: "1" } },
  { id: "AM-013", set: "amounts", confidence: "needs-review", text: "0.1", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "0.10", minor: "10" } },
  { id: "AM-014", set: "amounts", confidence: "needs-review", text: "0.001", kind: "amount", minorDigits: 3, allowNegative: false, expected: { status: "valid", canonical: "0.001", minor: "1" } },
  { id: "AM-015", set: "amounts", confidence: "needs-review", text: "50.0", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "50.00", minor: "5000" } },
  { id: "AM-016", set: "amounts", confidence: "needs-review", text: "50.000", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "too-many-fraction-digits" } },
  { id: "AM-017", set: "amounts", confidence: "needs-review", text: "12.345", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "too-many-fraction-digits" } },
  { id: "AM-018", set: "amounts", confidence: "needs-review", text: "12.3456", kind: "amount", minorDigits: 3, allowNegative: false, expected: { status: "invalid", error: "too-many-fraction-digits" } },
  { id: "AM-019", set: "amounts", confidence: "needs-review", text: "999999999999.99", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "999999999999.99", minor: "99999999999999" } },
  { id: "AM-020", set: "amounts", confidence: "needs-review", text: "1000000000000", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "too-large" } },
  { id: "AM-021", set: "amounts", confidence: "needs-review", text: " 50 ", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "50.00", minor: "5000" } },
  { id: "AM-030", set: "amounts", confidence: "needs-review", text: "\u0661\u066c\u0662\u0663\u0664\u066c\u0665\u0666\u0667\u066b\u0668\u0669", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234567.89", minor: "123456789" } },
  { id: "AM-031", set: "amounts", confidence: "needs-review", text: "1 234 567.89", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234567.89", minor: "123456789" } },
  { id: "AM-032", set: "amounts", confidence: "needs-review", text: "1\u00a0234.50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-033", set: "amounts", confidence: "needs-review", text: "\u0661\u202f\u0662\u0663\u0664\u066b\u0665\u0660", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-034", set: "amounts", confidence: "needs-review", text: "1\u2009234", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.00", minor: "123400" } },
  { id: "AM-035", set: "amounts", confidence: "needs-review", text: "12 34", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-grouping" } },
  { id: "AM-036", set: "amounts", confidence: "needs-review", text: "1 2345", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-grouping" } },
  { id: "AM-037", set: "amounts", confidence: "needs-review", text: "1234 567", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-grouping" } },
  { id: "AM-038", set: "amounts", confidence: "needs-review", text: "1.234 5", kind: "amount", minorDigits: 3, allowNegative: false, expected: { status: "invalid", error: "invalid-grouping" } },
  { id: "AM-039", set: "amounts", confidence: "needs-review", text: "1\u066c234 567", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234567.00", minor: "123456700" } },
  { id: "AM-040", set: "amounts", confidence: "needs-review", text: "\u0661\u0662\u0663\u0664\u060c\u0665\u0660", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["1234.50"] } },
  { id: "AM-041", set: "amounts", confidence: "needs-review", text: "1,234", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["1234.00"] } },
  { id: "AM-042", set: "amounts", confidence: "needs-review", text: "1,234", kind: "amount", minorDigits: 3, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["1.234", "1234.000"] } },
  { id: "AM-043", set: "amounts", confidence: "needs-review", text: "1,234,567", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["1234567.00"] } },
  { id: "AM-044", set: "amounts", confidence: "needs-review", text: "1.234,56", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma" } },
  { id: "AM-045", set: "amounts", confidence: "needs-review", text: "12,5", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["12.50"] } },
  { id: "AM-046", set: "amounts", confidence: "needs-review", text: "1\u066b2.3", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "multiple-decimal" } },
  { id: "AM-050", set: "amounts", confidence: "needs-review", text: "-50", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "valid", canonical: "-50.00", minor: "-5000" } },
  { id: "AM-051", set: "amounts", confidence: "needs-review", text: "\u221250", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "valid", canonical: "-50.00", minor: "-5000" } },
  { id: "AM-052", set: "amounts", confidence: "needs-review", text: "-0", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "valid", canonical: "0.00", minor: "0" } },
  { id: "AM-053", set: "amounts", confidence: "needs-review", text: "-0", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "negative-not-allowed" } },
  { id: "AM-054", set: "amounts", confidence: "needs-review", text: "+50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "50.00", minor: "5000" } },
  { id: "AM-055", set: "amounts", confidence: "needs-review", text: "\u0665\u0660-", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "invalid", error: "sign-position" } },
  { id: "AM-056", set: "amounts", confidence: "needs-review", text: "- 50", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "valid", canonical: "-50.00", minor: "-5000" } },
  { id: "AM-057", set: "amounts", confidence: "needs-review", text: "--50", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-058", set: "amounts", confidence: "needs-review", text: "(50)", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-059", set: "amounts", confidence: "needs-review", text: "-", kind: "amount", minorDigits: 2, allowNegative: true, expected: { status: "invalid", error: "no-digits" } },
  { id: "AM-060", set: "amounts", confidence: "needs-review", text: "\u0661\u0662\u0663\u0664\u066b\u0665\u0660 \u062c.\u0645", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-061", set: "amounts", confidence: "needs-review", text: "EGP 50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-062", set: "amounts", confidence: "needs-review", text: "$50", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-063", set: "amounts", confidence: "needs-review", text: "1e3", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-064", set: "amounts", confidence: "needs-review", text: "\u066b", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "no-digits" } },
  { id: "AM-065", set: "amounts", confidence: "needs-review", text: "   ", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "empty", minor: null } },
  { id: "AM-066", set: "amounts", confidence: "needs-review", text: "\u200f", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "empty", minor: null } },
  { id: "AM-067", set: "amounts", confidence: "needs-review", text: "1\u200b234", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-068", set: "amounts", confidence: "needs-review", text: "\uff11\uff12\uff13", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-069", set: "amounts", confidence: "needs-review", text: "\u0967\u0968\u0969", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "invalid-character" } },
  { id: "AM-070", set: "amounts", confidence: "needs-review", text: "\u200f\u0661\u0662\u0663\u0664\u066b\u0665\u0660\u200e", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-071", set: "amounts", confidence: "needs-review", text: "\u20661234.50\u2069", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.50", minor: "123450" } },
  { id: "AM-072", set: "amounts", confidence: "needs-review", text: "\u202b1,234.50\u202c", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "invalid", error: "ambiguous-comma", suggestions: ["1234.50"] } },
  { id: "AM-073", set: "amounts", confidence: "needs-review", text: "\u061c\u0665\u0660", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "50.00", minor: "5000" } },
  { id: "AM-074", set: "amounts", confidence: "needs-review", text: "12\u200f34", kind: "amount", minorDigits: 2, allowNegative: false, expected: { status: "valid", canonical: "1234.00", minor: "123400" } },
  { id: "AM-080", set: "amounts", confidence: "needs-review", text: "50%", kind: "percent", minorDigits: null, allowNegative: false, expected: null },
  { id: "AM-081", set: "amounts", confidence: "needs-review", text: "\u0665\u0660\u066a", kind: "percent", minorDigits: null, allowNegative: false, expected: null },
  { id: "AM-082", set: "amounts", confidence: "needs-review", text: "%50", kind: "percent", minorDigits: null, allowNegative: false, expected: null },
  { id: "AM-083", set: "amounts", confidence: "needs-review", text: "50 %", kind: "percent", minorDigits: null, allowNegative: false, expected: null },
  { id: "AM-084", set: "amounts", confidence: "needs-review", text: "-5%", kind: "percent", minorDigits: null, allowNegative: true, expected: null },
  { id: "AM-085", set: "amounts", confidence: "needs-review", text: "12\u066b5\u066a", kind: "percent", minorDigits: null, allowNegative: false, expected: null },
]
