/** What stopped the last submission, in page order, ready to render. `<FormSummary>` is this hook with markup. */
import type { ReactNode } from 'react'
import type { FormApi } from './form-api'
import { describeFormIssue, formSentence } from './messages'
import { useFormContext, useFormLanguage, useFormState, type FormLabels } from './use-form'

export interface FormSummaryEntry {
  /** Null for an issue that belongs to no field. */
  path: string | null
  label: ReactNode
  /** «السطر 2» for a field inside a list, where every row uses the same label. */
  row: string | null
  message: string
  href: string
  /** Moves focus to the field. */
  focus(): void
}
export interface FormSummaryBinding {
  /** The count worded for the language, with its six plural forms in Arabic: «حقلان يحتاجان إلى تصحيح.» */
  title: string
  entries: readonly FormSummaryEntry[]
}

export function useFormSummary(form?: FormApi<any>, labels?: Partial<FormLabels>): FormSummaryBinding {
  const found = useFormContext(form)
  const { internal } = found
  const { invalidPaths, formIssues } = useFormState(found)
  const language = useFormLanguage(found, labels)
  const entries = invalidPaths.flatMap((path): FormSummaryEntry[] => {
    const { issue } = internal.getFieldState(path)
    if (issue === null) return []
    const rows = path.split('.').filter((part) => /^\d+$/.test(part))
    return [
      {
        path,
        label: internal.labelOf(path),
        row: rows.length === 0 ? null : formSentence('form.row', { row: Number(rows.at(-1)) + 1 }, language),
        message: describeFormIssue(issue, language),
        href: `#${internal.entry(path)?.controlId ?? ''}`,
        focus: () => void found.focus(path),
      },
    ]
  })
  const count = entries.length
  const title = count === 0 ? formSentence('form.not-submitted', undefined, language)! : (language.labels.summary?.(count) ?? formSentence('form.summary', { count }, language)!)
  return {
    title,
    entries: [...entries, ...formIssues.map((issue): FormSummaryEntry => ({ path: null, label: null, row: null, message: describeFormIssue(issue, language), href: '', focus: () => {} }))],
  }
}
