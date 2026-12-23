import type { Visit } from '../browser.ts'
import { countedPhrases, textIssues, type TextIssue } from '../counts.ts'
import { hasArabicLetters } from '../arabic.ts'
import type { Recorder } from '../recorder.ts'
import type { Localized } from '../types.ts'
import { quote } from '../quote.ts'

const DID: Localized = { en: 'Read the visible text.', ar: 'قُرئ النص الظاهر.' }

export function describeText(i: TextIssue): { expected: Localized; observed: Localized } {
  const shown: Localized = { en: `The page shows ${quote(i.found)}.`, ar: `تعرض الصفحة ${quote(i.found)}.` }
  switch (i.rule) {
    case 'HZP-NUM-001':
      return { expected: { en: `${quote(i.expected)}, by the agreement rule for this number.`, ar: `${quote(i.expected)}، بقاعدة العدد والمعدود لهذا العدد.` }, observed: shown }
    case 'HZP-NUM-002':
      return { expected: { en: `One digit set in the number, such as ${quote(i.expected)}.`, ar: `نظام أرقام واحد في الرقم، مثل ${quote(i.expected)}.` }, observed: shown }
    case 'HZP-NUM-003':
      return { expected: { en: 'A value, or words that say there is none.', ar: 'قيمة، أو كلام يقول إنها غير موجودة.' }, observed: shown }
    case 'HZP-NUM-004':
      return { expected: { en: 'A date in the language of the text around it.', ar: 'تاريخ بلغة النص الذي حوله.' }, observed: shown }
  }
}

export async function probeText(visit: Visit, rec: Recorder, wants: (id: string) => boolean): Promise<void> {
  const blocks = await visit.lib('blocks')
  const arabicPage = blocks.filter((b) => hasArabicLetters(b.text)).length > blocks.length / 3
  const unknown = new Map<string, number>()
  for (const b of blocks) {
    if (b.inField) continue
    for (const i of textIssues(b.text, arabicPage)) {
      if (!wants(i.rule)) continue
      await rec.add(visit, { id: i.rule, status: i.status, severity: i.severity, ref: b.ref, excerpt: b.text, group: i.found, did: DID, ...describeText(i) })
    }
    for (const p of countedPhrases(b.text)) if (!p.known && p.n >= 1 && unknown.size < 8 && !unknown.has(p.phrase)) unknown.set(p.phrase, b.ref)
  }
  if (unknown.size && wants('HZP-NUM-005')) {
    const list = [...unknown.keys()].map(quote)
    await rec.add(visit, {
      id: 'HZP-NUM-005', status: 'needs-a-person', severity: 'info', ref: [...unknown.values()][0]!, excerpt: [...unknown.keys()].join(' · '), group: 'page', did: DID,
      expected: { en: 'The noun changes with its number.', ar: 'يتغير المعدود مع عدده.' },
      observed: { en: `Nouns the probe has no forms for: ${list.join(', ')}.`, ar: `أسماء لا تعرف الأداة صيغها: ${list.join('، ')}.` },
    })
  }
}
