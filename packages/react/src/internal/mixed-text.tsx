/**
 * Free text that may mix scripts (a name like «أحمد Khaled», «Dr. سامي», an address with a Latin street name).
 *
 * The line direction comes from the dominant script by words, and every foreign-script run is isolated in its own
 * <bdi dir>, so a Latin word inside an Arabic line cannot reorder its neighbours and trailing punctuation or digits
 * stay attached to the right run. Groups of Arabic-Indic digits («٠١٠ ١٢٣٤») are isolated too: the bidi algorithm
 * draws them in reverse order. The splitting is `bidiContent`, shared with Text.
 * A text with no letters gets no `dir` on its root; a number in it is isolated left to right inside.
 */
import type { ComponentPropsWithRef } from 'react'
import { bidiContent } from './bidi-content'

export interface MixedTextProps extends Omit<ComponentPropsWithRef<'bdi'>, 'children' | 'dir'> {
  /** The text to render. `null`, `undefined` and `''` render nothing. */
  text: string | null | undefined
}

export function MixedText({ text, ...props }: MixedTextProps) {
  if (text === null || text === undefined || text === '') return null
  const { dir, content } = bidiContent(text)
  return (
    <bdi {...props} dir={dir ?? undefined}>
      {content}
    </bdi>
  )
}
