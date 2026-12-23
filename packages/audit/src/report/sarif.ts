// SARIF 2.1.0 output for code-scanning dashboards and CI annotations.
import { RULES } from '../rules.ts'
import type { AuditResult, Finding, Lang, Severity } from '../types.ts'
import { TOOL_NAME, VERSION } from '../version.ts'

const LEVEL: Readonly<Record<Severity, 'error' | 'warning' | 'note'>> = { error: 'error', warning: 'warning', info: 'note' }

export interface SarifOptions {
  /** Language of `message.text`. Rule descriptions always carry both languages. Default `en`. */
  lang?: Lang
}

/** A relative URI reference: `#` and `?` in a file name must not start a fragment or a query. */
function fileUri(file: string): string {
  return encodeURI(file).replace(/#/g, '%23').replace(/\?/g, '%3F')
}

function resultOf(f: Finding, ruleIndex: Map<string, number>, lang: Lang, baselineState: 'new' | 'unchanged'): Record<string, unknown> {
  const parts = [f.message[lang]]
  if (f.suggestion) parts.push(`${f.match} → ${f.suggestion}`)
  else if (f.match) parts.push(f.match)
  if (f.note) parts.push(f.note[lang])
  const result: Record<string, unknown> = {
    ruleId: f.ruleId,
    ruleIndex: ruleIndex.get(f.ruleId),
    level: LEVEL[f.severity],
    message: { text: parts.join(' — ') },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: fileUri(f.file), uriBaseId: '%SRCROOT%' },
          region: {
            startLine: f.line,
            startColumn: f.column,
            endLine: f.endLine,
            endColumn: f.endColumn,
            snippet: { text: f.snippet },
          },
        },
      },
    ],
    partialFingerprints: { 'hayzoAudit/v1': f.fingerprint },
    baselineState,
    properties: { confidence: f.confidence },
  }
  if (f.fix) {
    result.fixes = [
      {
        description: { text: f.suggestion ?? 'logical property' },
        artifactChanges: [
          {
            artifactLocation: { uri: fileUri(f.file), uriBaseId: '%SRCROOT%' },
            replacements: [
              {
                deletedRegion: { charOffset: f.fix.start, charLength: f.fix.end - f.fix.start },
                insertedContent: { text: f.fix.text },
              },
            ],
          },
        ],
      },
    ]
  }
  return result
}

export function toSarif(result: AuditResult, options: SarifOptions = {}): Record<string, unknown> {
  const lang: Lang = options.lang ?? 'en'
  const ruleIndex = new Map(RULES.map((r, i) => [r.id, i]))
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: TOOL_NAME,
            version: VERSION,
            informationUri: 'https://github.com/KareemQabil/hayzoUI/tree/main/packages/audit',
            rules: RULES.map((r) => ({
              id: r.id,
              name: r.id.replace(/-/g, ''),
              shortDescription: { text: r.title.en },
              fullDescription: { text: r.reason.en },
              help: {
                text: `${r.title.en}\n${r.reason.en}\nFix: ${r.fix.en}\n\n${r.title.ar}\n${r.reason.ar}\nالحل: ${r.fix.ar}`,
              },
              defaultConfiguration: { level: LEVEL[r.severity] },
              properties: { confidence: r.confidence, fixable: r.fixable, tags: ['arabic', 'rtl', r.area.toLowerCase()] },
            })),
          },
        },
        columnKind: 'utf16CodeUnits',
        originalUriBaseIds: { '%SRCROOT%': { uri: 'file://' + encodeURI(result.root.replace(/\\/g, '/').replace(/^([A-Za-z]:)/, '/$1')) + '/' } },
        results: [
          ...result.findings.map((f) => resultOf(f, ruleIndex, lang, 'new')),
          ...result.baselined.map((f) => resultOf(f, ruleIndex, lang, 'unchanged')),
        ],
        properties: {
          jsAnalysis: result.js.mode,
          heuristicScore: result.summary.heuristicScore,
          heuristicScoreNote: 'A density of findings per scanned file; not a measure of Arabic quality.',
        },
      },
    ],
  }
}

export function formatSarif(result: AuditResult, options: SarifOptions = {}): string {
  return JSON.stringify(toSarif(result, options), null, 2) + '\n'
}
