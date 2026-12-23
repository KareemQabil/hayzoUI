// Gathers findings, groups repeats of the same thing and writes the fix brief of each.
import type { Visit } from './browser.ts'
import { getRule } from './rules.ts'
import type { Crop, Finding, Localized, Severity, Skipped, Status } from './types.ts'

export interface FindingInput {
  id: string
  status: Status
  severity: Severity
  ref: number
  excerpt: string
  did: Localized
  expected: Localized
  observed: Localized
  /** When the measurement tells the cause apart; otherwise the remedy of the rule. */
  fix?: Localized
  measured?: Record<string, unknown>
  /** Findings with the same rule and group on one page are one finding with a count. */
  group?: string
  crops?: (Crop | null)[]
  /** Steps for a person or an agent, in English. */
  reproduce?: string[]
}

const RANK: Record<Status, number> = { proven: 0, likely: 1, 'needs-a-person': 2 }
const SEVERITY: Record<Severity, number> = { error: 0, warning: 1, info: 2 }

export class Recorder {
  readonly findings: Finding[] = []
  readonly skipped: Skipped[] = []
  private readonly groups = new Map<string, Finding>()

  /** True when this group was already reported, so its proof need not be repeated. */
  seen(visit: Visit, id: string, group: string): boolean {
    return this.groups.has(`${visit.url}|${id}|${group}`)
  }

  async add(visit: Visit, input: FindingInput): Promise<void> {
    const locator = await visit.lib('locator', input.ref)
    const view = visit.page.viewportSize()!
    const viewport = `${view.width}×${view.height}`
    const key = `${visit.url}|${input.id}|${input.group ?? locator}`
    const known = this.groups.get(key)
    if (known) {
      if (!known.viewports.includes(viewport)) known.viewports.push(viewport)
      if (known.locator !== locator && !known.others.includes(locator)) {
        known.count++
        if (known.others.length < 8) known.others.push(locator)
      }
      return
    }
    const rule = getRule(input.id)
    const crops = input.crops ?? [await visit.crop(input.ref, { en: 'On the page', ar: 'على الصفحة' })]
    const finding: Finding = {
      id: input.id,
      status: input.status,
      severity: input.severity,
      title: rule.title,
      url: visit.url,
      viewports: [viewport],
      locator,
      excerpt: input.excerpt.slice(0, 200),
      did: input.did,
      expected: input.expected,
      observed: input.observed,
      fix: input.fix ?? rule.fix,
      measured: input.measured ?? {},
      count: 1,
      others: [],
      crops: crops.filter((c) => c !== null),
      brief: {
        rule: input.id,
        status: input.status,
        severity: input.severity,
        url: visit.url,
        viewport,
        locator,
        problem: rule.title.en,
        reproduce: input.reproduce ?? [`Open ${visit.url} at ${viewport}.`, input.did.en],
        expected: input.expected.en,
        observed: input.observed.en,
        fix: (input.fix ?? rule.fix).en,
        measured: input.measured ?? {},
        verify: `npx @hayzo/probe ${JSON.stringify(visit.url)} --only ${input.id} --viewport ${view.width}x${view.height}`,
      },
    }
    this.groups.set(key, finding)
    this.findings.push(finding)
  }

  skip(what: string, en: string, ar: string): void {
    if (!this.skipped.some((s) => s.what === what && s.why.en === en)) this.skipped.push({ what, why: { en, ar } })
  }

  sorted(): Finding[] {
    return [...this.findings].sort((a, b) => RANK[a.status] - RANK[b.status] || SEVERITY[a.severity] - SEVERITY[b.severity] || a.id.localeCompare(b.id))
  }
}
