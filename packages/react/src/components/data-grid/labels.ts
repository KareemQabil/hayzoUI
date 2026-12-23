import type { DisplayNumerals } from '@hayzo/arabic'
import { formatNumber } from '@hayzo/arabic/number'
import { counted, selectPlural } from '@hayzo/arabic/plural'

export interface DataGridLabels {
  /** Read with the grid's name: how to move, sort, resize and move columns. */
  hint: string
  search: string
  searchPlaceholder: string
  columns: string
  export: string
  copy: string
  exportCsv: string
  exportSelected: string
  exportDisplayed: string
  rows: (rows: number, numerals: DisplayNumerals) => string
  copied: (rows: number, numerals: DisplayNumerals) => string
  cellCopied: string
  copyFailed: string
  selected: (rows: number, numerals: DisplayNumerals) => string
  clearSelection: string
  /** Heading of the selection column when one row at most can be chosen. */
  selection: string
  selectAll: string
  selectRow: (name: string) => string
  sortAscending: (column: string) => string
  sortDescending: (column: string) => string
  sortNone: (column: string) => string
  show: string
  group: string
  fit: string
  pin: string
  pinNone: string
  pinStart: string
  pinEnd: string
  moveEarlier: string
  moveLater: string
  reset: string
  resized: (column: string, width: string) => string
  moved: (column: string, position: string, count: string) => string
  expand: (group: string) => string
  collapse: (group: string) => string
  blank: string
  empty: string
  noMatches: string
  clearSearch: string
  loading: string
  retry: string
  total: string
  aggregates: Readonly<Record<'avg' | 'min' | 'max' | 'count', string>>
  yes: string
  no: string
  printLimit: (shown: string, total: string) => string
}

const ROWS_AR = { zero: 'لا صفوف', one: 'صف واحد', two: 'صفّان', few: 'صفوف', many: 'صفًّا', other: 'صف' }
const SELECTED_AR = { zero: 'لا صفوف محددة', one: 'صف واحد محدد', two: 'صفّان محددان', few: 'صفوف محددة', many: 'صفًّا محددًا', other: 'صف محدد' }
const rowsEn = (count: number, numerals: DisplayNumerals) => `${formatNumber(count, { numerals })} ${selectPlural(count, { one: 'row', other: 'rows' }, 'en')}`

export const DATA_GRID_LABELS: { readonly ar: DataGridLabels; readonly en: DataGridLabels } = {
  ar: {
    hint: 'الأسهم للتنقل بين الخلايا. على رأس العمود: Enter للترتيب، و Shift مع سهم لتغيير العرض، و Ctrl و Shift مع سهم لنقل العمود.',
    search: 'بحث في الجدول',
    searchPlaceholder: 'بحث',
    columns: 'الأعمدة',
    export: 'تصدير',
    copy: 'نسخ الصفوف المحددة',
    exportCsv: 'ملف CSV',
    exportSelected: 'ملف CSV للصفوف المحددة',
    exportDisplayed: 'ملف CSV كما يظهر على الشاشة',
    rows: (rows, numerals) => counted(rows, ROWS_AR, { numerals, isolate: false }),
    copied: (rows, numerals) => `نُسخ ${counted(rows, ROWS_AR, { numerals, isolate: false })}`,
    cellCopied: 'نُسخت الخلية',
    copyFailed: 'تعذّر النسخ. اضغط Ctrl+C داخل الجدول.',
    selected: (rows, numerals) => counted(rows, SELECTED_AR, { numerals, isolate: false }),
    clearSelection: 'إلغاء التحديد',
    selection: 'التحديد',
    selectAll: 'تحديد كل الصفوف الظاهرة في النتائج',
    selectRow: (name) => `تحديد ${name}`,
    sortAscending: (column) => `ترتيب تصاعدي حسب ${column}`,
    sortDescending: (column) => `ترتيب تنازلي حسب ${column}`,
    sortNone: (column) => `أُلغي الترتيب حسب ${column}`,
    show: 'إظهار العمود',
    group: 'تجميع الصفوف حسبه',
    fit: 'عرض على قدر المحتوى',
    pin: 'التثبيت',
    pinNone: 'بلا تثبيت',
    pinStart: 'في أول الجدول',
    pinEnd: 'في آخر الجدول',
    moveEarlier: 'نقل نحو البداية',
    moveLater: 'نقل نحو النهاية',
    reset: 'إعادة الأعمدة كما كانت',
    resized: (column, width) => `عرض عمود ${column}: ${width}`,
    moved: (column, position, count) => `نُقل عمود ${column} إلى الموضع ${position} من ${count}`,
    expand: (group) => `توسيع ${group}`,
    collapse: (group) => `طي ${group}`,
    blank: 'بلا قيمة',
    empty: 'لا توجد بيانات بعد.',
    noMatches: 'لا نتائج مطابقة.',
    clearSearch: 'مسح البحث',
    loading: 'جارٍ التحميل…',
    retry: 'إعادة المحاولة',
    total: 'الإجمالي',
    aggregates: { avg: 'متوسط', min: 'أقل', max: 'أكبر', count: 'عدد' },
    yes: 'نعم',
    no: 'لا',
    printLimit: (shown, total) => `طُبع أول ${shown} من أصل ${total}. للقائمة كاملة استخدم التصدير.`,
  },
  en: {
    hint: 'Arrow keys move between cells. On a column header: Enter sorts, Shift with an arrow resizes, Ctrl and Shift with an arrow moves the column.',
    search: 'Search the table',
    searchPlaceholder: 'Search',
    columns: 'Columns',
    export: 'Export',
    copy: 'Copy selected rows',
    exportCsv: 'CSV file',
    exportSelected: 'CSV file of selected rows',
    exportDisplayed: 'CSV file as shown on screen',
    rows: rowsEn,
    copied: (rows, numerals) => `${rowsEn(rows, numerals)} copied`,
    cellCopied: 'Cell copied',
    copyFailed: 'Could not copy. Press Ctrl+C inside the table.',
    selected: (rows, numerals) => `${rowsEn(rows, numerals)} selected`,
    clearSelection: 'Clear selection',
    selection: 'Selection',
    selectAll: 'Select every row in the results',
    selectRow: (name) => `Select ${name}`,
    sortAscending: (column) => `Sorted by ${column}, ascending`,
    sortDescending: (column) => `Sorted by ${column}, descending`,
    sortNone: (column) => `No longer sorted by ${column}`,
    show: 'Show column',
    group: 'Group rows by it',
    fit: 'Fit width to content',
    pin: 'Pinning',
    pinNone: 'Not pinned',
    pinStart: 'At the start',
    pinEnd: 'At the end',
    moveEarlier: 'Move towards the start',
    moveLater: 'Move towards the end',
    reset: 'Restore the original columns',
    resized: (column, width) => `${column} column width: ${width}`,
    moved: (column, position, count) => `${column} column moved to position ${position} of ${count}`,
    expand: (group) => `Expand ${group}`,
    collapse: (group) => `Collapse ${group}`,
    blank: 'no value',
    empty: 'There is no data yet.',
    noMatches: 'Nothing matches.',
    clearSearch: 'Clear search',
    loading: 'Loading…',
    retry: 'Try again',
    total: 'Total',
    aggregates: { avg: 'Average', min: 'Lowest', max: 'Highest', count: 'Count' },
    yes: 'Yes',
    no: 'No',
    printLimit: (shown, total) => `The first ${shown} of ${total} rows were printed. Use Export for the full list.`,
  },
}
