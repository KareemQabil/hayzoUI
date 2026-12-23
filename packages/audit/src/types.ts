// Shared types for @hayzo/audit. Node only; no runtime dependencies.

export type Severity = 'error' | 'warning' | 'info'

/**
 * How sure the tool is.
 * - `certain`: the stated fact is proven by the text alone (the property is physical, the control character is there).
 * - `likely`:  usually a defect, but there are legitimate uses that a static tool cannot see.
 * - `review`:  a pattern that often hides an Arabic defect; a person has to look.
 */
export type Confidence = 'certain' | 'likely' | 'review'

export type Lang = 'ar' | 'en'

export interface Bilingual {
  readonly ar: string
  readonly en: string
}

export type RuleArea = 'CSS' | 'TW' | 'STY' | 'NUM' | 'FMT' | 'DATE' | 'TXT' | 'DIR' | 'ICO' | 'SRC'

export interface Rule {
  /** Stable id: `HZ-<AREA>-NNN`. Never reused for another meaning. */
  readonly id: string
  readonly area: RuleArea
  readonly severity: Severity
  readonly confidence: Confidence
  /** True when `--fix` may rewrite it: mechanical CSS physical→logical only. */
  readonly fixable: boolean
  /** One-line message. */
  readonly title: Bilingual
  /** The reason, in two sentences. */
  readonly reason: Bilingual
  /** What to do instead. */
  readonly fix: Bilingual
  readonly example: { readonly bad: string; readonly good: string }
}

export interface TextEdit {
  /** UTF-16 offsets into the file as it was read. */
  readonly start: number
  readonly end: number
  readonly text: string
}

export interface Finding {
  readonly ruleId: string
  readonly severity: Severity
  readonly confidence: Confidence
  /** Path relative to the audit root, with forward slashes. */
  readonly file: string
  /** 1-based. Columns count UTF-16 code units, like editors and SARIF's default. */
  readonly line: number
  readonly column: number
  readonly endLine: number
  readonly endColumn: number
  /** The rule's one-line message. */
  readonly message: Bilingual
  /** What exactly was matched, e.g. `margin-left`. */
  readonly match: string
  /** Language-neutral replacement, when there is one, e.g. `margin-inline-start`. */
  readonly suggestion?: string
  /** Extra context for this occurrence. */
  readonly note?: Bilingual
  /**
   * The source line the finding starts on (bidi controls made visible), at most about 240 characters. On a longer
   * line (minified code) the quote is a window around the finding that begins with `…`.
   */
  readonly snippet: string
  /** 1-based column of the first quoted character, present only when `snippet` does not start at column 1. */
  readonly snippetStart?: number
  /** Present only for mechanical CSS rewrites that `--fix` applies. */
  readonly fix?: TextEdit
  /** Stable across line moves: rule + file + trimmed line text + occurrence index. */
  readonly fingerprint: string
  /** True when the finding is listed in the baseline file. */
  readonly baselined: boolean
}

export type JsMode = 'typescript-ast' | 'regex-fallback'
export type JsModeOption = 'auto' | 'ast' | 'regex'

export interface AuditOptions {
  /** Directory that relative paths, `.gitignore`, the config file and the baseline are resolved from. Default: `process.cwd()`. */
  root?: string
  /** Only these rules. An entry may be a full id (`HZ-CSS-001`) or an area prefix (`HZ-CSS`, `CSS`). */
  rules?: readonly string[]
  /** Skip these rules (same forms as `rules`). */
  ignore?: readonly string[]
  /** Path to a config file. Default: `hayzo-audit.config.json` in the root, when it exists. `false` disables it. */
  config?: string | false
  /** Path to a baseline file. Default: `hayzo-audit-baseline.json` in the root, when it exists. `false` disables it. */
  baseline?: string | false
  /** `auto` uses the TypeScript compiler API when `typescript` can be resolved, else the regex fallback. */
  jsMode?: JsModeOption
  /** Test, story and mock files are skipped unless this is true. */
  includeTests?: boolean
  /** Extra glob patterns to skip, added to the config file's `exclude`. */
  exclude?: readonly string[]
  /** In-memory files (`relative path → content`) audited instead of reading the disk. Used by editors and tests. */
  files?: Readonly<Record<string, string>>
}

export interface AuditSummary {
  readonly filesScanned: number
  readonly filesWithFindings: number
  readonly filesByKind: { readonly css: number; readonly js: number; readonly markup: number }
  /** Counts of findings that are neither suppressed nor baselined. */
  readonly total: number
  readonly bySeverity: Readonly<Record<Severity, number>>
  readonly byConfidence: Readonly<Record<Confidence, number>>
  readonly byRule: Readonly<Record<string, number>>
  readonly fixable: number
  readonly suppressed: number
  readonly suppressedWithoutReason: number
  readonly baselined: number
  /** 0–100. A density heuristic, not a measure of Arabic quality. */
  readonly heuristicScore: number
  readonly durationMs: number
}

export interface AuditResult {
  /** New findings: not suppressed inline and not in the baseline. Sorted by file, line, column, rule. */
  readonly findings: readonly Finding[]
  /** Findings matched by the baseline (reported, never failing). */
  readonly baselined: readonly Finding[]
  readonly summary: AuditSummary
  readonly root: string
  /** Which JavaScript analysis ran, and why. */
  readonly js: { readonly mode: JsMode; readonly typescriptVersion: string | null; readonly resolvedFrom: 'project' | 'tool' | null }
  /** Files skipped with the reason (too large, unreadable, unsupported syntax). */
  readonly skipped: readonly { readonly file: string; readonly reason: string }[]
  readonly tailwindMajor: number | null
}

export interface AuditConfig {
  include?: string[]
  exclude?: string[]
  /** `"off"` or a severity override per rule id. */
  rules?: Record<string, 'off' | Severity>
  failOn?: Severity | 'never'
  lang?: Lang
  baseline?: string
  includeTests?: boolean
  thresholds?: {
    /** Unitless line-height below this is reported. Default 1.4. */
    minLineHeight?: number
    /** Files larger than this many bytes are skipped. Default 1 MiB. */
    maxFileBytes?: number
  }
  /** Extra font family names to treat as Arabic-capable. */
  arabicFonts?: string[]
}
