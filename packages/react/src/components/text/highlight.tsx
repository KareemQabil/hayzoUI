/**
 * Highlight: matched parts of a text in <mark>, on the ORIGINAL characters.
 *
 *   <Highlight text="مُحمّد عبد الله" query="محمد" />          // folds tashkeel, hamza and digits; marks «مُحمّد» whole
 *   <Highlight text={item.name} ranges={hit.ranges} />     // ranges from @hayzo/arabic/search or your server
 *
 * Bidi as in AutoText. It needs no ExperienceScope.
 */
import { isValidElement, type ReactNode, type Ref } from 'react'
import { matchAll, matchTokens } from '@hayzo/arabic'
import type { RootDomProps } from '../../internal/props'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/text/text.css'
import { bidiContent, normalizeRanges, type TextRange } from './bidi-content'

interface HighlightOwnProps {
  text: string
  /** What to mark, matched the way Arabic is searched. A phrase that is not there is matched word by word. */
  query?: string | readonly string[]
  /** [start, end) offsets in `text`. They win over `query`, and grow to whole characters. */
  ranges?: readonly TextRange[]
  ref?: Ref<HTMLElement>
}
export type HighlightProps = HighlightOwnProps & RootDomProps<'bdi', HighlightOwnProps>

function find(text: string, query: string | readonly string[]): TextRange[] {
  return (typeof query === 'string' ? [query] : query).flatMap((one) => {
    const phrase = matchAll(one, text)
    return phrase.ranges.length > 0 ? phrase.ranges : matchTokens(one, text).ranges
  })
}

export function Highlight({ text, query, ranges, ref, ...rest }: HighlightProps) {
  const { dir, content } = bidiContent(text, normalizeRanges(text, ranges ?? (query === undefined ? [] : find(text, query))))
  return (
    <bdi {...rest} ref={ref} dir={dir ?? undefined} data-hz="highlight">
      {content}
    </bdi>
  )
}

/** The text of a lone <Highlight> child, so its container can take the same line direction; null for anything else. */
export function highlightOf(children: ReactNode): string | null {
  return isValidElement<HighlightProps>(children) && children.type === Highlight ? children.props.text : null
}
