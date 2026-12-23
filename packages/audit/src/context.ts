import type { Bilingual, Confidence, Severity, TextEdit } from './types.ts'

/** What an analyser reports; the orchestrator turns it into a `Finding`. Offsets are UTF-16, into the file text. */
export interface RawFinding {
  ruleId: string
  start: number
  end: number
  match?: string
  suggestion?: string
  note?: Bilingual
  confidence?: Confidence
  severity?: Severity
  fix?: TextEdit
}

export interface Thresholds {
  readonly minLineHeight: number
  readonly maxFileBytes: number
}

export interface FileContext {
  /** Relative path with forward slashes. */
  readonly file: string
  readonly text: string
  readonly thresholds: Thresholds
  /** Lower-cased extra font names treated as Arabic-capable. */
  readonly arabicFonts: ReadonlySet<string>
  /** Major version of Tailwind in the audited project, when it could be read from package.json. */
  readonly tailwindMajor: number | null
  enabled(ruleId: string): boolean
  report(f: RawFinding): void
}

export const DEFAULT_THRESHOLDS: Thresholds = { minLineHeight: 1.4, maxFileBytes: 1024 * 1024 }
