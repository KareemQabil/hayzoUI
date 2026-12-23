// The planted defects, one line each: the page, the rule that must report it, and the element that carries it.
import type { Finding, Status } from '../src/types.ts'

export interface Defect {
  page: string
  rule: string
  /** End of the locator the finding must name. */
  at: string
  status?: Status
  note: string
}

const d = (page: string, rule: string, at: string, note: string, status: Status = 'proven'): Defect => ({ page, rule: `HZP-${rule}`, at, note, status })

export const DEFECTS: readonly Defect[] = [
  d('broken-shop', 'REN-001', '#clipped', 'a 20px button around 24px text'),
  d('broken-shop', 'REN-002', '#gradient', 'gradient heading with line-height 1'),
  d('broken-shop', 'REN-003', '#spaced', 'letter-spacing 2px; this Chromium ignores it, so it can only be likely', 'likely'),
  d('broken-shop', 'REN-004', '#letters', 'one inline-block per letter'),
  d('broken-shop', 'REN-005', '#badge', 'fixed 70px badge'),
  d('broken-shop', 'REN-006', '#latin-font', 'web font without Arabic'),
  d('broken-shop', 'BID-001', '#phone', 'Arabic digits in groups with plain spaces'),
  d('broken-shop', 'BID-001', '#tel', 'the same in a placeholder'),
  d('broken-shop', 'BID-002', '#intl', '+20… after an Arabic word'),
  d('broken-shop', 'BID-003', '#english', 'English sentence inheriting rtl'),
  d('broken-shop', 'NUM-001', '#count', '3 منتج'),
  d('broken-shop', 'NUM-002', '#mixed-digits', '10٢٥'),
  d('broken-shop', 'NUM-003', '#nan', 'NaN shown'),
  d('broken-shop', 'NUM-004', '#date', 'English date in an Arabic sentence', 'likely'),
  d('broken-shop', 'LAY-001', '#promo', '520px wide at 390'),
  d('broken-shop', 'LAY-002', '#offer', 'pushed past the right edge'),
  d('broken-shop', 'INP-001', '#amount', 'type=number drops ١'),
  d('broken-shop', 'INP-002', '#amount', 'type=number drops a pasted number'),
  d('broken-shop', 'INP-001', '#qty', 'keydown filter on [0-9]'),
  d('broken-shop', 'INP-003', '#offer-price', 'parseFloat on blur empties the field'),
  d('broken-shop', 'INP-005', '#budget', 'parseFloat in a total'),
  d('broken-shop', 'INP-006', '#salary', 'reformats on each key, caret to the end'),
  d('broken-shop', 'INP-004', '#tel', 'pattern [0-9]{11}'),
  d('broken-shop', 'INP-002', '#tel', 'maxlength counts invisible marks and spaces'),
  d('broken-shop', 'INP-010', '#tel', 'maxlength 11 cuts +20…'),
  d('broken-shop', 'INP-004', '#tax', '\\d validation'),
  d('broken-shop', 'INP-002', '#tax', 'maxlength counts an invisible mark'),
  d('broken-shop', 'INP-007', '#tax-error', 'English error in an Arabic page'),
  d('broken-shop', 'INP-009', '#name', 'name limited to A-Z'),
  d('broken-shop', 'SEA-001', '#q', 'أحمر / احمر'),
  d('broken-shop', 'SEA-002', '#q', 'ليلى / ليلي'),
  d('broken-shop', 'SEA-003', '#q', 'حقيبة / حقيبه'),
  d('broken-shop', 'SEA-004', '#q', 'عَسَل / عسل'),
  d('broken-shop', 'SEA-005', '#q', 'tatweel'),
  d('broken-shop', 'SEA-006', '#q', '20 / ٢٠'),
  d('broken-shop', 'KBD-001', 'div[aria-label="تفاصيل المنتج"]', 'tab arrows of a left-to-right page'),
  d('broken-shop', 'KBD-001', '#thumb', 'slider arrows of a left-to-right page'),
  d('broken-shop', 'KBD-003', '#actions', 'row-reverse'),
  d('broken-ltr', 'DOC-001', 'h1', 'no dir'),
  d('broken-ltr', 'DOC-002', 'h1', 'no lang'),
  d('broken-ltr', 'BID-003', '#dot', 'full stop at the right'),
  d('broken-ltr', 'BID-004', '#mixed', 'Latin word splits the sentence'),
  d('broken-ltr', 'BID-004', '#lang', 'C++ splits the sentence'),
  d('broken-ltr', 'BID-004', '#lead', 'starts with a number', 'likely'),
  d('divs', 'INP-001', '#bad', 'contenteditable that filters beforeinput'),
  d('divs', 'INP-002', '#bad', 'the same for a paste'),
  d('divs', 'INP-001', '#keys', 'div that reads keydown itself'),
  d('divs', 'INP-002', '#keys', 'a div that ignores paste'),
  d('shadow', 'INP-001', '#guests >> label > input', 'input two shadow roots deep'),
  d('shadow', 'INP-002', '#guests >> label > input', 'the same for a paste'),
  d('shadow', 'REN-001', '#cut', 'clipped button in a shadow root'),
  d('react', 'INP-001', '#naive', 'React controlled input, ASCII only'),
  d('react', 'INP-002', '#naive', 'the same for a paste'),
  d('react', 'INP-006', '#naive', 'React controlled input, caret to the end'),
  d('cashier', 'INP-010', '#mobile', 'the + is dropped, 20 stays, the last digits go'),
  d('cashier', 'INP-002', '#cash', 'every comma read as a decimal point'),
  d('cashier', 'INP-006', '#off', 'the caret jumps with Arabic digits only'),
]

/** Pages with nothing planted: every finding there above needs-a-person is a mistake of the probe. */
export const CLEAN_PAGES = ['correct-shop', 'correct-cashier'] as const

export interface Score {
  planted: number
  found: number
  missed: Defect[]
  /** Findings the manifest does not list, `needs-a-person` left out: those make no claim. */
  extra: Finding[]
  claims: number
}

export function score(page: string, findings: readonly Finding[]): Score {
  const planted = DEFECTS.filter((x) => x.page === page)
  const carries = (x: Defect, f: Finding): boolean => f.id === x.rule && f.status === x.status && [f.locator, ...f.others].some((l) => l.endsWith(x.at))
  const missed = planted.filter((x) => !findings.some((f) => carries(x, f)))
  const claims = findings.filter((f) => f.status !== 'needs-a-person')
  return { planted: planted.length, found: planted.length - missed.length, missed, extra: claims.filter((f) => !planted.some((x) => carries(x, f))), claims: claims.length }
}
