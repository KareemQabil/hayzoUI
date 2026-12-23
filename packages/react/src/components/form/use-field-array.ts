/**
 * A list of rows of fields. Rows keep their identity when they are removed or moved, so what was typed in one never
 * shows up in another, and focus is never dropped: it goes to the new row after adding, and to the row that took
 * the place of a removed one.
 *
 *   const items = useFieldArray('items')
 *   items.rows.map((row) => <FormField key={row.key} name={`${row.name}.title`}>…</FormField>)
 */
import { useCallback, useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { FormApi, FormFieldEntry, FormRow, FormValidator } from './form-api'
import { describeFormIssue, type FormIssue } from './messages'
import { useFormContext, useFormLanguage } from './use-form'

export interface UseFieldArrayOptions {
  /** Default: the form of the nearest `<Form>`. */
  form?: FormApi<any> | undefined
  /** At least one row is needed. */
  required?: boolean | undefined
  /** Validates the list itself, on every change of its rows and on submit. Fields inside rows validate on their own. */
  validate?: FormValidator | readonly FormValidator[] | undefined
  /** What the error summary calls the list. */
  label?: string | undefined
}

export interface FieldArrayBinding {
  rows: readonly FormRow[]
  /** Adds a row at the end and moves focus to its first field. `{ focus: false }` leaves focus alone. */
  append(value?: unknown, options?: { focus?: boolean }): void
  /** By key or by index. */
  remove(row: string | number): void
  move(from: number, to: number): void
  error: string | undefined
  issue: FormIssue | null
  /** For the element around the rows: it is where focus goes when the last row is removed. */
  getGroupProps(): { id: string; role: 'group'; tabIndex: -1; 'aria-label': string | undefined; 'aria-describedby': string | undefined }
  getErrorProps(): { id: string }
}

export function useFieldArray(name: string, { form: given, required = false, validate, label }: UseFieldArrayOptions = {}): FieldArrayBinding {
  const form = useFormContext(given)
  const { internal } = form
  const language = useFormLanguage(form)
  const id = `hz-${useId().replace(/:/g, '')}`

  const read = useCallback(() => internal.rows(name), [internal, name])
  const rows = useSyncExternalStore(form.subscribe, read, read)
  const readIssue = useCallback(() => internal.getFieldState(name).issue, [internal, name])
  const issue = useSyncExternalStore(form.subscribe, readIssue, readIssue)
  const error = issue === null ? undefined : describeFormIssue(issue, language)

  const entry = useRef<FormFieldEntry | null>(null)
  const validators = typeof validate === 'function' ? [validate] : (validate ?? [])
  useLayoutEffect(() => {
    entry.current = Object.assign(entry.current ?? ({} as FormFieldEntry), { controlId: id, rootId: id, label, required, disabled: !!internal.behavior('disabled'), validators, showsError: error !== undefined })
  })
  useLayoutEffect(() => internal.register(name, entry.current!, { validateOn: 'change' }), [internal, name])

  const focusRow = useRef<{ index: number; always: boolean } | null>(null)
  useLayoutEffect(() => {
    const wanted = focusRow.current
    if (!wanted) return
    focusRow.current = null
    // After a removal focus moves only when it was lost with the row, so removing from elsewhere does not steal it.
    if (!wanted.always && document.activeElement !== null && document.activeElement !== document.body) return
    const at = Math.min(wanted.index, rows.length - 1)
    if (at < 0 || !internal.focusFirst(`${name}.${at}`)) document.getElementById(id)?.focus()
  }, [rows, internal, name, id])

  return {
    rows,
    append(value = {}, { focus = true } = {}) {
      if (focus) focusRow.current = { index: rows.length, always: true }
      internal.append(name, value)
    },
    remove(row) {
      const index = typeof row === 'number' ? row : rows.findIndex(({ key }) => key === row)
      if (index < 0 || index >= rows.length) return
      focusRow.current = { index, always: false }
      internal.remove(name, row)
    },
    move: (from, to) => internal.move(name, from, to),
    error,
    issue,
    getGroupProps: () => ({ id, role: 'group', tabIndex: -1, 'aria-label': label, 'aria-describedby': error === undefined ? undefined : `${id}-error` }),
    getErrorProps: () => ({ id: `${id}-error` }),
  }
}
