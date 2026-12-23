// @hayzo/audit — static audit for the Arabic and RTL defects that remain after "RTL support".
//
//   import { audit } from '@hayzo/audit'
//   const { findings } = audit('.')
//
export { audit, heuristicScore } from './audit.ts'
export { fix, applyEdits, lineDiff, type FixOptions, type FixResult, type FixedFile } from './fix.ts'
export { formatText, type TextReportOptions } from './report/terminal.ts'
export { formatJson } from './report/json.ts'
export { formatSarif, toSarif, type SarifOptions } from './report/sarif.ts'
export { RULES, getRule, hasRule, expandRuleSelector } from './rules.ts'
export { renderRulesMarkdown, renderRulesText, renderRuleExplanation } from './docs.ts'
export { buildBaseline, writeBaseline, loadBaseline, type BaselineFile } from './baseline.ts'
export { AuditError, isAuditError, type AuditErrorCode } from './errors.ts'
export { main, type CliIo } from './cli.ts'
export { VERSION } from './version.ts'
export type {
  AuditConfig,
  AuditOptions,
  AuditResult,
  AuditSummary,
  Bilingual,
  Confidence,
  Finding,
  JsMode,
  JsModeOption,
  Lang,
  Rule,
  RuleArea,
  Severity,
  TextEdit,
} from './types.ts'
