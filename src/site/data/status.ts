/** The recorded test run, produced by `node scripts/site-status.mjs`. A field that is missing is `null`: "no data". */
import raw from './status.json'

export interface ModuleStatus {
  package: string
  /** Folder under the package's `src`, or '' for files at its root. */
  module: string
  passed: number | null
  failed: number | null
  skipped: number | null
  /** Test files that could not be loaded at all, so their tests were not counted. */
  brokenFiles: number | null
}
export interface SiteStatus {
  generatedAt: string | null
  commit: string | null
  dirty: boolean | null
  modules: readonly ModuleStatus[]
  failures: readonly { file: string; title: string }[]
}

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : [])
const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null)
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

export function readStatus(value: unknown): SiteStatus {
  const s = record(value)
  return {
    generatedAt: text(s.generatedAt),
    commit: text(s.commit),
    dirty: typeof s.dirty === 'boolean' ? s.dirty : null,
    modules: list(s.modules).map(record).flatMap((m) => {
      const name = text(m.package)
      return name ? [{ package: name, module: text(m.module) ?? '', passed: count(m.passed), failed: count(m.failed), skipped: count(m.skipped), brokenFiles: count(m.brokenFiles) }] : []
    }),
    failures: list(s.failures).map(record).flatMap((f) => {
      const file = text(f.file)
      return file ? [{ file, title: text(f.title) ?? '' }] : []
    }),
  }
}

export const STATUS = readStatus(raw)
