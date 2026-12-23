// How text from the page enters a sentence of the report. Two marks are the report's own: FSI…PDI around a quotation and
// LRM…LRM around code. Everything invisible that arrives from the page is spelled out, so it can neither reorder the
// report nor close a quotation early.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00a0\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g

export const reveal = (s: string): string => s.replace(INVISIBLE, (c) => `<U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}>`)

/** A quotation: isolated, and short enough to read. */
export const quote = (s: string): string => `\u2068${reveal(s.replace(/[ \t\r\n\u00a0]+/g, (w) => (w.includes('\u00a0') ? w : ' ')).slice(0, 90))}${s.length > 90 ? '…' : ''}\u2069`

/** Splits a sentence of the report into plain text, quotations and code. */
export function parts(s: string): { kind: 'text' | 'quote' | 'code'; text: string }[] {
  const out: { kind: 'text' | 'quote' | 'code'; text: string }[] = []
  let last = 0
  for (const m of s.matchAll(/\u2068([^\u2069]*)\u2069|\u200e([^\u200e\u2068]*)(?:\u200e|$)/g)) {
    if (m.index > last) out.push({ kind: 'text', text: s.slice(last, m.index) })
    if (m[1] !== undefined) out.push({ kind: 'quote', text: m[1] })
    else if (m[2]) out.push({ kind: 'code', text: m[2] })
    last = m.index + m[0].length
  }
  if (last < s.length) out.push({ kind: 'text', text: s.slice(last) })
  return out
}

/** A phone, a grouped number or `C++` inside a quotation keeps its order; the picture beside it shows how the page drew it. */
export const keepOrder = (text: string, isolate: (token: string) => string, plain: (s: string) => string = (s) => s): string => {
  let out = ''
  let last = 0
  for (const m of text.matchAll(/\+?[0-9\u0660-\u0669\u06f0-\u06f9]+(?: +[0-9\u0660-\u0669\u06f0-\u06f9]+)+|\+[0-9\u0660-\u0669\u06f0-\u06f9]+|[A-Za-z]\w*(?:\+\+|#)/g)) {
    out += plain(text.slice(last, m.index)) + isolate(m[0].replace(/ +/g, '\u00a0'))
    last = m.index + m[0].length
  }
  return out + plain(text.slice(last))
}
