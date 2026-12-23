import { formatCount, type DisplayNumerals } from '@hayzo/arabic'

/** Internal strings of Pagination. Override any of them through `labels`. Numbers arrive already formatted. */
export interface PaginationLabels {
  /** Accessible name of the landmark. Give each one its own when a page has several. */
  navigation: string
  previous: string
  next: string
  /** Accessible name of a page button. */
  page: (page: string) => string
  /** The rows on screen. Replace it to add a noun: `({ text }) => `${text} طلبًا``. */
  range: (range: { text: string; from: number | null; to: number | null; total: number | null }) => string
  pageSize: string
  jump: string
  /** `last` is null when the number of pages is unknown. */
  jumpError: (first: string, last: string | null) => string
}

export const PAGINATION_LABELS: { ar: PaginationLabels; en: PaginationLabels } = {
  ar: {
    navigation: 'التنقل بين الصفحات',
    previous: 'الصفحة السابقة',
    next: 'الصفحة التالية',
    page: (page) => `صفحة ${page}`,
    range: ({ text }) => text,
    pageSize: 'عدد الصفوف في الصفحة',
    jump: 'الانتقال إلى صفحة',
    jumpError: (first, last) => (last === null ? `اكتب رقم صفحة يبدأ من ${first}.` : first === last ? 'لا توجد إلا صفحة واحدة.' : `اكتب رقم صفحة من ${first} إلى ${last}.`),
  },
  en: {
    navigation: 'Pagination',
    previous: 'Previous page',
    next: 'Next page',
    page: (page) => `Page ${page}`,
    range: ({ text }) => text,
    pageSize: 'Rows per page',
    jump: 'Go to page',
    jumpError: (first, last) => (last === null ? `Enter a page number from ${first}.` : first === last ? 'There is only one page.' : `Enter a page number from ${first} to ${last}.`),
  },
}

export const displayCount = (value: number, numerals: DisplayNumerals): string => formatCount(value, numerals)
