/**
 * LtrIsland: an identifier, code, email, URL, path or phone number inside any text.
 *
 *   <LtrIsland>INV-2026-0148</LtrIsland>   <LtrIsland>+20 10 1234 5678</LtrIsland>   <LtrIsland>/home/صور/ملف.txt</LtrIsland>
 *
 * The island is left to right as a whole. Inside it every Arabic part of a path and every group of Arabic-Indic digits
 * is isolated on its own, because one isolate around «/home/صور/ملف.txt» still swaps the two folders, and
 * «٠١٠ ١٢٣٤» still swaps its groups. Only elements are added, so what is copied is what was stored.
 * It needs no ExperienceScope.
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/text/text.css'
import { ARABIC_INDIC_GROUP, plainText } from './bidi-content'

interface LtrIslandOwnProps {
  children?: ReactNode
  /** A monospaced face, for code and keys that people compare character by character. */
  mono?: boolean
  /** Whether it may continue on the next line. Default: only when it is longer than 24 characters. */
  wrap?: boolean
  ref?: Ref<HTMLElement>
}
export type LtrIslandProps = LtrIslandOwnProps & RootDomProps<'bdi', LtrIslandOwnProps>

/** Characters that separate the parts of a path, a URL or an address. A hyphen or a space belongs to the name. */
const STRUCTURE = /([/\\:?&=#@|]+)/
const RTL_LETTER = /\p{Script=Arabic}/u
/** From the first Arabic letter to the last one, with the marks and digits that touch them: «صور2» is one name. */
const RTL_SPAN = /(?:^\p{Nd}+|[\u0660-\u0669]*)(?=\p{Script=Arabic})\p{L}(?:.*\p{Script=Arabic})?[\p{M}\p{Nd}]*/u
const BRACKETS = ['()', '[]', '{}'] as const

/** [start, end) of the Arabic name in a segment. «صورة (نسخة).jpg»: a pair is never split, one half would flip alone. */
function nameIn(segment: string): readonly [number, number] | null {
  // Arabic-Indic digits are Script=Common and Extended ones Script=Arabic: neither makes a segment Arabic.
  const span = RTL_LETTER.test(segment.replace(/\p{Nd}/gu, '')) ? RTL_SPAN.exec(segment) : null
  if (!span) return null
  let [start, end] = [span.index, span.index + span[0].length]
  for (const [open, close] of BRACKETS) {
    const balance = segment.slice(start, end).split(open).length - segment.slice(start, end).split(close).length
    if (balance > 0 && segment.charAt(end) === close) end++
    if (balance < 0 && segment.charAt(start - 1) === open) start--
  }
  return [start, end]
}

function island(text: string): ReactNode {
  if (!/[\u0600-\u06ff\u0750-\u077f\u0870-\u08ff]/.test(text)) return text
  const out: ReactNode[] = []
  let key = 0
  const isolate = (part: string) => out.push(<bdi key={key++}>{part}</bdi>)
  for (const segment of text.split(STRUCTURE)) {
    const name = nameIn(segment)
    if (name) {
      if (name[0] > 0) out.push(segment.slice(0, name[0]))
      isolate(segment.slice(...name))
      out.push(segment.slice(name[1]))
    } else segment.split(ARABIC_INDIC_GROUP).forEach((part, i) => (i % 2 === 1 ? isolate(part) : out.push(part)))
  }
  return out
}

export function LtrIsland({ children, mono = false, wrap, ref, ...rest }: LtrIslandProps) {
  const text = plainText(children)
  return (
    <bdi
      translate="no"
      {...rest}
      ref={ref}
      dir="ltr"
      data-hz="ltr-island"
      data-mono={mono ? '' : undefined}
      data-wrap={(wrap ?? (text !== null && text.length > 24)) ? '' : undefined}
    >
      {text === null ? children : island(text)}
    </bdi>
  )
}
