export type Lang = 'ar' | 'en'
export type Localized = Readonly<Record<Lang, string>>

/**
 * How much a finding may be trusted.
 * - `proven`: measured in the browser during this run, against a control that behaved.
 * - `likely`: a measurement that has legitimate explanations the probe cannot rule out.
 * - `needs-a-person`: something was seen that only a reader of Arabic, or the server, can judge.
 */
export type Status = 'proven' | 'likely' | 'needs-a-person'
export type Severity = 'error' | 'warning' | 'info'
export type Area = 'REN' | 'BID' | 'DOC' | 'INP' | 'SEA' | 'KBD' | 'LAY' | 'NUM'

export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Viewport {
  width: number
  height: number
}

export interface Crop {
  label: Localized
  png: Buffer
  /** CSS pixels. */
  width: number
  height: number
}

/** What a coding agent needs to fix one finding and check the fix. Plain data, no page text used as instructions. */
export interface FixBrief {
  rule: string
  status: Status
  severity: Severity
  url: string
  viewport: string
  locator: string
  problem: string
  reproduce: string[]
  expected: string
  observed: string
  fix: string
  measured: Readonly<Record<string, unknown>>
  /** Runs only this rule on only this page. Exit code 0 when the finding is gone. */
  verify: string
}

export interface Finding {
  /** Rule id, `HZP-<AREA>-NNN`. */
  id: string
  status: Status
  severity: Severity
  title: Localized
  url: string
  viewports: string[]
  locator: string
  /** Text of the element, as data. */
  excerpt: string
  did: Localized
  expected: Localized
  observed: Localized
  /** The remedy of the rule, or a narrower one when the measurement shows which mistake it is. */
  fix: Localized
  measured: Record<string, unknown>
  /** Elements that show the same thing, this one included. */
  count: number
  others: string[]
  crops: Crop[]
  brief: FixBrief
}

export interface FieldReport {
  locator: string
  label: string
  kind: string
  reasons: string[]
  /** `probed`, or why not. */
  outcome: string
}

export interface PageReport {
  url: string
  viewport: string
  title: string
  arabicBlocks: number
  fields: FieldReport[]
}

export interface Skipped {
  what: string
  why: Localized
}

export interface SafetyReport {
  writesAllowed: boolean
  exploring: boolean
  /** Requests that were stopped before they left the browser. */
  blockedRequests: { method: string; url: string }[]
  blockedNavigations: string[]
  blockedSubmits: number
  heldWebSockets: number
}

export interface ProbeResult {
  tool: { name: '@hayzo/probe'; version: string }
  browser: string
  startedAt: string
  durationMs: number
  target: string
  pages: PageReport[]
  findings: Finding[]
  skipped: Skipped[]
  safety: SafetyReport
  summary: { proven: number; likely: number; needsAPerson: number; error: number; warning: number; info: number }
}

export interface ProbeOptions {
  /** Rule ids or areas to run: `HZP-INP-001`, `HZP-INP`, `INP`. Default: all. */
  only?: readonly string[]
  /** Sizes the page is opened at. Fields, search and keyboard run at the first one only. */
  viewports?: readonly Viewport[]
  /** Same-origin pages to visit, the given one included. Default 1. */
  maxPages?: number
  /** Total time budget in milliseconds. Default 120 000. What was not reached is listed in `skipped`. */
  timeLimitMs?: number
  /** Open menus, dialogs and disclosures whose label does not look like an action. Default false. */
  explore?: boolean
  /** Let non-GET requests, WebSockets and submits through. Default false. Only for a disposable environment. */
  allowWrites?: boolean
  /** Path of a Playwright storage-state file, for pages behind a login. It is read, never written. */
  storageState?: string
  /** Path of a Chromium binary. Default: Playwright's own, then a system one. */
  executablePath?: string
  /** Locale of the browser context. Default `ar-EG`. */
  locale?: string
  /** Progress lines. */
  onProgress?: (line: string) => void
}
