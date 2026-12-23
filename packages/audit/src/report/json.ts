import { getRule } from '../rules.ts'
import type { AuditResult } from '../types.ts'
import { TOOL_NAME, VERSION } from '../version.ts'

/** Machine-readable report. Messages are bilingual; nothing is localised away. */
export function formatJson(result: AuditResult): string {
  const ruleIds = [...new Set([...result.findings, ...result.baselined].map((f) => f.ruleId))].sort()
  const rules: Record<string, unknown> = {}
  for (const id of ruleIds) {
    const r = getRule(id)
    rules[id] = { severity: r.severity, confidence: r.confidence, fixable: r.fixable, title: r.title, reason: r.reason, fix: r.fix }
  }
  return (
    JSON.stringify(
      {
        tool: { name: TOOL_NAME, version: VERSION },
        root: result.root,
        js: result.js,
        tailwindMajor: result.tailwindMajor,
        summary: {
          ...result.summary,
          heuristicScoreNote:
            'A density of findings per scanned file. It is a heuristic, not a measure of Arabic quality; a clean report does not mean a correct Arabic experience.',
        },
        rules,
        findings: result.findings,
        baselined: result.baselined,
        skipped: result.skipped,
      },
      null,
      2,
    ) + '\n'
  )
}
