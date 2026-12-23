// Optional hayzo-audit.config.json. Everything has a default; an invalid file is a usage error with a fix.
import fs from 'node:fs'
import path from 'node:path'
import { AuditError } from './errors.ts'
import { hasRule } from './rules.ts'
import type { AuditConfig } from './types.ts'

export const CONFIG_FILE = 'hayzo-audit.config.json'
export const BASELINE_FILE = 'hayzo-audit-baseline.json'

const KNOWN_KEYS = new Set(['$schema', 'include', 'exclude', 'rules', 'failOn', 'lang', 'baseline', 'includeTests', 'thresholds', 'arabicFonts'])
const SEVERITIES = new Set(['off', 'error', 'warning', 'info'])

function bad(file: string, problemEn: string, problemAr: string, fixEn: string, fixAr: string): AuditError {
  return new AuditError(
    'HZA-E004',
    { en: `Config file ${file}: ${problemEn}`, ar: `ملف الإعداد ${file}: ${problemAr}` },
    { en: fixEn, ar: fixAr },
  )
}

export function loadConfig(root: string, option: string | false | undefined): AuditConfig {
  if (option === false) return {}
  const file = option ? path.resolve(root, option) : path.join(root, CONFIG_FILE)
  if (!fs.existsSync(file)) {
    if (option) {
      throw bad(file, 'file not found.', 'الملف غير موجود.', 'Check the path given to --config.', 'راجع المسار المعطى لـ \u200E--config.')
    }
    return {}
  }
  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    throw bad(file, `not valid JSON (${(e as Error).message}).`, 'ليس JSON صالحًا.', 'Fix the JSON syntax; comments and trailing commas are not allowed.', 'أصلح صياغة JSON؛ التعليقات والفواصل الزائدة غير مسموحة.')
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw bad(file, 'the top level must be an object.', 'المستوى الأعلى يجب أن يكون كائنًا.', 'Start the file with { }.', 'ابدأ الملف بـ { }.')
  }
  const cfg = raw as Record<string, unknown>
  for (const key of Object.keys(cfg)) {
    if (!KNOWN_KEYS.has(key)) {
      throw bad(file, `unknown key "${key}".`, `مفتاح غير معروف "${key}".`, `Use one of: ${[...KNOWN_KEYS].filter((k) => k !== '$schema').join(', ')}.`, `استخدم أحد المفاتيح: ${[...KNOWN_KEYS].filter((k) => k !== '$schema').join('، ')}.`)
    }
  }
  const stringArray = (key: string): void => {
    const v = cfg[key]
    if (v !== undefined && !(Array.isArray(v) && v.every((x) => typeof x === 'string'))) {
      throw bad(file, `"${key}" must be an array of strings.`, `"${key}" يجب أن يكون مصفوفة نصوص.`, `Example: "${key}": ["src/**"].`, `مثال: "${key}": ["src/**"].`)
    }
  }
  stringArray('include')
  stringArray('exclude')
  stringArray('arabicFonts')
  if (cfg.rules !== undefined) {
    if (cfg.rules === null || typeof cfg.rules !== 'object' || Array.isArray(cfg.rules)) {
      throw bad(file, '"rules" must be an object.', '"rules" يجب أن يكون كائنًا.', 'Example: "rules": { "HZ-CSS-014": "off" }.', 'مثال: "rules": { "HZ-CSS-014": "off" }.')
    }
    for (const [id, level] of Object.entries(cfg.rules as Record<string, unknown>)) {
      if (!hasRule(id)) {
        throw new AuditError(
          'HZA-E005',
          { en: `Config file ${file}: unknown rule "${id}".`, ar: `ملف الإعداد ${file}: قاعدة غير معروفة "${id}".` },
          { en: 'Run hayzo-audit --list-rules to see every rule id.', ar: 'شغّل hayzo-audit --list-rules لعرض كل معرّفات القواعد.' },
        )
      }
      if (typeof level !== 'string' || !SEVERITIES.has(level)) {
        throw bad(file, `rule "${id}" has the level ${JSON.stringify(level)}.`, `القاعدة "${id}" لها مستوى غير صالح.`, 'Use "off", "error", "warning" or "info".', 'استخدم "off" أو "error" أو "warning" أو "info".')
      }
    }
  }
  if (cfg.failOn !== undefined && !['error', 'warning', 'info', 'never'].includes(cfg.failOn as string)) {
    throw bad(file, '"failOn" is not valid.', '"failOn" غير صالح.', 'Use "error", "warning", "info" or "never".', 'استخدم "error" أو "warning" أو "info" أو "never".')
  }
  if (cfg.lang !== undefined && cfg.lang !== 'ar' && cfg.lang !== 'en') {
    throw bad(file, '"lang" is not valid.', '"lang" غير صالح.', 'Use "ar" or "en".', 'استخدم "ar" أو "en".')
  }
  if (cfg.thresholds !== undefined) {
    const t = cfg.thresholds as Record<string, unknown>
    if (t === null || typeof t !== 'object' || Object.values(t).some((v) => typeof v !== 'number' || !(v > 0))) {
      throw bad(file, '"thresholds" must hold positive numbers.', '"thresholds" يجب أن يحتوي أعدادًا موجبة.', 'Example: "thresholds": { "minLineHeight": 1.5 }.', 'مثال: "thresholds": { "minLineHeight": 1.5 }.')
    }
  }
  return cfg as AuditConfig
}
