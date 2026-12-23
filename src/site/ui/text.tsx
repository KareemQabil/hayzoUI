import { Fragment, type ReactNode } from 'react'
import { scriptRuns } from '@hayzo/arabic'
import { useSite, type Bi } from '../prefs'

/** Marks that end the SENTENCE, not the foreign name before them: «…بلا DOM.» · «…دعم RTL»؟» */
const SENTENCE_END = /[.,،؛:؟?!…»”)\]]+$/

/**
 * Free text in a line of direction `base`: every run of the other direction is isolated by the library's own splitter.
 * The splitter keeps attached punctuation with the name (right for «Dr.»); site copy is ours and has no such
 * abbreviations, so a closing mark goes back to the sentence.
 */
export function Mixed({ text, base }: { text: string; base: 'rtl' | 'ltr' }) {
  const { dir, runs } = scriptRuns(text)
  const body = runs.map((run, i) => {
    if (!run.isolate) return <Fragment key={i}>{run.text}</Fragment>
    const end = SENTENCE_END.exec(run.text)?.[0] ?? ''
    return <Fragment key={i}><bdi dir={run.isolate}>{run.text.slice(0, run.text.length - end.length)}</bdi>{end}</Fragment>
  })
  return dir !== null && dir !== base ? <bdi dir={dir}>{body}</bdi> : <>{body}</>
}

/**
 * Site copy. Backticks mark code: always left-to-right and shown exactly as written. `verbatim` keeps the digits of
 * the prose too: a sentence ABOUT digits («٤٥٦ ليست ۴۵۶») means nothing once they follow a display preference.
 */
export function T({ text, verbatim = false }: { text: Bi; verbatim?: boolean }) {
  const { t, dir, prefs } = useSite()
  const source = text[prefs.language]
  const parts = (
    <>
      {source.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith('`') && part.length > 2 ? (
          <code key={i} dir="ltr" className="hzs-code" data-verbatim="">{part.slice(1, -1)}</code>
        ) : part === '' ? null : (
          <Mixed key={i} text={verbatim ? part : t({ ar: part, en: part })} base={dir} />
        ),
      )}
    </>
  )
  return verbatim ? <span data-verbatim="">{parts}</span> : parts
}

const INVISIBLE: Record<number, string> = {
  0x00a0: 'NBSP', 0x00ad: 'SHY', 0x061c: 'ALM', 0x2009: 'THSP', 0x200b: 'ZWSP', 0x200c: 'ZWNJ', 0x200d: 'ZWJ', 0x200e: 'LRM', 0x200f: 'RLM',
  0x202a: 'LRE', 0x202b: 'RLE', 0x202c: 'PDF', 0x202d: 'LRO', 0x202e: 'RLO', 0x202f: 'NNBSP', 0x2066: 'LRI', 0x2067: 'RLI', 0x2068: 'FSI', 0x2069: 'PDI', 0xfeff: 'BOM',
}

export function codePoints(text: string): string {
  return Array.from(text, (ch) => 'U+' + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ')
}

/** A value exactly as stored: invisible characters become labelled marks instead of acting on the line. */
export function Verbatim({ text, dir = 'auto' }: { text: string; dir?: 'auto' | 'ltr' | 'rtl' }) {
  const parts: ReactNode[] = []
  let buffer = ''
  if (text === ' ') return <span className="hzs-mark" title="U+0020">SP</span>
  const flush = () => {
    if (buffer) parts.push(<Fragment key={parts.length}>{buffer}</Fragment>)
    buffer = ''
  }
  for (const ch of text) {
    const name = INVISIBLE[ch.codePointAt(0)!]
    if (!name) {
      buffer += ch
      continue
    }
    flush()
    parts.push(<span key={parts.length} className="hzs-mark" title={codePoints(ch)}>{name}</span>)
  }
  flush()
  return <span data-verbatim="" dir={dir} className="hzs-verbatim">{parts.length ? parts : '\u2205'}</span>
}
