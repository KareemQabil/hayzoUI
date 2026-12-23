// Source hygiene on the raw text of every file: explicit bidi controls and digit runs that mix numbering systems.
import type { FileContext } from './context.ts'
import { BIDI_CONTROLS_G, bidiName, codePointLabel } from './text.ts'

// One numeric token: digit runs joined by number punctuation (no spaces).
const D = '0-9\u0660-\u0669\u06F0-\u06F9'
const NUMBER_TOKEN = new RegExp(`[${D}]+(?:[.,:/\u066B\u066C-]?[${D}]+)*`, 'g')
const MIXED_RUN = new RegExp(`[0-9][\u0660-\u0669\u06F0-\u06F9]|[\u0660-\u0669][0-9\u06F0-\u06F9]|[\u06F0-\u06F9][0-9\u0660-\u0669]`)

export function analyzeHygiene(ctx: FileContext, text: string): void {
  if (ctx.enabled('HZ-SRC-001')) {
    BIDI_CONTROLS_G.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = BIDI_CONTROLS_G.exec(text))) {
      const code = text.charCodeAt(m.index)
      const label = `${codePointLabel(code)} ${bidiName(code)}`
      const override = code >= 0x202a && code <= 0x202e
      ctx.report({
        ruleId: 'HZ-SRC-001',
        start: m.index,
        end: m.index + 1,
        match: `<${label}>`,
        suggestion: `\\u${code.toString(16).toUpperCase()}`,
        severity: override ? 'error' : 'warning',
        note: override
          ? { ar: `${label}: تضمين أو تجاوز للاتجاه.`, en: `${label}: a direction embedding or override.` }
          : { ar: `${label}: عزل اتجاه. سليم في المعنى، لكن اكتبه كتسلسل هروب.`, en: `${label}: a direction isolate. Sound in meaning, but write it as an escape.` },
      })
    }
  }

  if (ctx.enabled('HZ-SRC-002') && /[\u0660-\u0669\u06F0-\u06F9]/.test(text)) {
    NUMBER_TOKEN.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = NUMBER_TOKEN.exec(text))) {
      const run = m[0]
      if (run.length < 2 || run.length >= 15) continue // a single digit, or a digit table rather than a number
      let latin = false
      let arab = false
      let ext = false
      for (let i = 0; i < run.length; i++) {
        const c = run.charCodeAt(i)
        if (c >= 0x30 && c <= 0x39) latin = true
        else if (c >= 0x0660 && c <= 0x0669) arab = true
        else if (c >= 0x06f0 && c <= 0x06f9) ext = true
      }
      if (Number(latin) + Number(arab) + Number(ext) < 2) continue
      // Character-class ranges such as [0-9٠-٩] are not numbers.
      // A date or a phone number written with hyphens (a four-digit year, then a month in another numbering system)
      // is one literal and is reported; a run of one- or two-digit pieces, such as the ranges of a character class
      // written without brackets, is a range table.
      const before = text[m.index - 1]
      const after = text[m.index + run.length]
      if (before === '-' || after === '-') continue
      if (run.includes('-') && run.split('-').every((piece) => piece.length <= 2)) continue
      const lineStart = text.lastIndexOf('\n', m.index) + 1
      const open = text.lastIndexOf('[', m.index)
      const close = text.lastIndexOf(']', m.index)
      if (open >= lineStart && open > close) continue
      const contiguous = MIXED_RUN.test(run)
      ctx.report({
        ruleId: 'HZ-SRC-002',
        start: m.index,
        end: m.index + run.length,
        match: run,
        confidence: contiguous ? 'likely' : 'review',
        note: {
          ar: `رقم واحد يخلط ${[latin ? 'أرقامًا لاتينية (0-9)' : '', arab ? 'أرقامًا عربية (٠-٩)' : '', ext ? 'أرقامًا فارسية/أردية (۰-۹)' : ''].filter(Boolean).join(' و')}.`,
          en: `One number mixes ${[latin ? 'Latin digits (0-9)' : '', arab ? 'Arabic-Indic digits (٠-٩)' : '', ext ? 'Extended Arabic-Indic digits (۰-۹)' : ''].filter(Boolean).join(' and ')}.`,
        },
      })
    }
  }
}
