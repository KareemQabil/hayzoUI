// Headless table — defects found by the blind-spot catalogue. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { compareArabic } from '@hayzo/arabic'
import { createTableModel, DEFAULT_TABLE_STATE, type Filter, type TableState } from './index'

interface Row {
  id: string
  name: string
  n: number
}
const COLUMNS = [
  { key: 'name', header: 'الاسم', accessor: (r: Row) => r.name },
  { key: 'n', header: 'العدد', accessor: (r: Row) => r.n, type: 'number' as const },
]
const rowsOf = (names: readonly string[]): Row[] => names.map((name, i) => ({ id: String(i), name, n: names.length - i }))
function run(names: readonly string[], state: Partial<TableState>): string[] {
  const model = createTableModel({ rows: rowsOf(names), rowKey: (r) => r.id, columns: COLUMNS, state: { ...DEFAULT_TABLE_STATE, ...state }, locale: 'ar', availableWidth: 400 })
  return model.rows.map((r) => r.row.name)
}
const asc = { sort: [{ column: 'name', dir: 'asc' as const }] }
const desc = { sort: [{ column: 'name', dir: 'desc' as const }] }
const find = (names: readonly string[], filter: Filter) => run(names, { filters: [filter] })

describe('table — blind-spot regressions', () => {
  test('FIX-50 S1: alef forms and teh marbuta are not ties: the order is the one compareArabic gives, whatever order the rows came in', () => {
    expect(run(['بدر', 'احمد', 'أمل', 'أحمد'], asc)).toEqual(['أحمد', 'احمد', 'أمل', 'بدر'])
    expect(run(['ت', 'ة', 'ب'], asc)).toEqual(['ب', 'ة', 'ت'])
    expect(run(['ي', 'ک', 'ل'], asc)).toEqual(['ک', 'ل', 'ي'])
    const names = ['أحمد', 'احمد', 'أَحمد', 'هبة', 'هبت', 'فاطمة', 'ملف ١٠', 'ملف 10', 'ملف 9', 'Sara', 'sara']
    const expected = [...names].sort(compareArabic)
    for (let turn = 0; turn < names.length; turn++) {
      const rotated = [...names.slice(turn), ...names.slice(0, turn)]
      expect(run(rotated, asc)).toEqual(expected)
      expect(run(rotated, desc)).toEqual([...expected].reverse())
    }
  })

  test('FIX-51 S1: with several sort columns the spelling decides last: rows of «الإسكندرية» and «الاسكندرية» are ordered together by the next column first', () => {
    const rows = [
      { id: 'a', name: 'الاسكندرية', n: 1 },
      { id: 'b', name: 'الإسكندرية', n: 3 },
      { id: 'c', name: 'الاسكندرية', n: 2 },
      { id: 'd', name: 'أسوان', n: 9 },
      { id: 'e', name: 'الإسكندرية', n: 1 },
    ]
    const model = createTableModel({ rows, rowKey: (r) => r.id, columns: COLUMNS, state: { ...DEFAULT_TABLE_STATE, sort: [{ column: 'name', dir: 'asc' }, { column: 'n', dir: 'asc' }] }, locale: 'ar', availableWidth: 400 })
    expect(model.rows.map((r) => r.key)).toEqual(['d', 'e', 'a', 'c', 'b'])
  })

  test('FIX-52 text and global filters find names stored with invisible marks, Quranic marks, Persian letters or the other hamza seat', () => {
    const names = ['مح\u200fمد', 'علی\u200cرضا', 'کریم', 'ٱلۡحَمۡدُ لله', 'شئون الطلاب', 'سعاد']
    for (const [query, expected] of [['محمد', names[0]], ['عليرضا', names[1]], ['كريم', names[2]], ['الحمد', names[3]], ['شؤون', names[4]]] as const) {
      expect(find(names, { type: 'text', column: 'name', query }), query).toEqual([expected])
      expect(find(names, { type: 'global', query }), query).toEqual([expected])
    }
  })

  test('FIX-53 a filter of only «ء» or only tatweel keeps the rows that contain it, and an empty or blank filter is still no filter', () => {
    const names = ['علاء', 'علا', 'محـمد']
    expect(find(names, { type: 'text', column: 'name', query: 'ء' })).toEqual(['علاء'])
    expect(find(names, { type: 'global', query: 'ـ' })).toEqual(['محـمد'])
    for (const query of ['', '  ', '\u200f', '\u064e']) expect(find(names, { type: 'text', column: 'name', query }), JSON.stringify(query)).toEqual(names)
  })
})
