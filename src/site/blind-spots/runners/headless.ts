import { compareArabic } from '@hayzo/arabic'
import { isTextKey } from '@hayzo/headless/listbox'
import { createTableModel, DEFAULT_TABLE_STATE } from '@hayzo/headless/table'
import { createNumericInput } from '@hayzo/headless/numeric-input'
import { sameValue, type RunnerTable } from '../run'

/** Sorts strings the way the table engine sorts a text column. */
function tableSort(values: readonly string[]): string[] {
  const rows = values.map((text, i) => ({ id: String(i), text }))
  const model = createTableModel({
    rows,
    rowKey: (r) => r.id,
    columns: [{ key: 'text', header: 'text', accessor: (r) => r.text, type: 'text' }],
    state: { ...DEFAULT_TABLE_STATE, sort: [{ column: 'text', dir: 'asc' }] },
    locale: 'ar',
    availableWidth: 320,
  })
  return model.rows.map((r) => r.row.text)
}
// Two places in the library sort Arabic. A case passes only when both give the expected order.
const sort = {
  calls: "items.sort(compareArabic) · createTableModel({ …, locale: 'ar' }).rows",
  module: '@hayzo/headless/table',
  run: (input: unknown, expected: unknown) => {
    const plain = [...(input as string[])].sort(compareArabic)
    return sameValue(plain, expected) ? tableSort(input as string[]) : plain
  },
}
const digits = createNumericInput({ kind: 'digits' })

export const runners: RunnerTable = {
  sortAr: sort,
  sortNumericAr: sort,
  keyToText: { calls: 'isTextKey(key) ? key : null', module: '@hayzo/headless/listbox', run: (input) => (isTextKey(input as string) ? input : null) },
  acceptsNumericInput: {
    calls: "createNumericInput({ kind: 'digits' }).insert(state, text).rejected === null",
    module: '@hayzo/headless/numeric-input',
    run: (input) => digits.insert(digits.focus(digits.initial()).state, input as string).rejected === null,
  },
  nextValue: {
    calls: 'field.input(state, raw)',
    module: '@hayzo/headless/numeric-input',
    // While an IME is composing the field shows the draft; the value is read when composition ends.
    run: (input) => {
      const { raw, composing } = input as { raw: string; composing: boolean }
      const { state } = digits.input(digits.focus(digits.initial()).state, raw)
      return composing ? state.text : state.value
    },
  },
}
