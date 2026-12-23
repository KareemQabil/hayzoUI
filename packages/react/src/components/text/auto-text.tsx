/**
 * AutoText: the bidi half of Text and nothing else — no font, size or colour. For a name, a title or a comment of
 * unknown language inside someone else's layout.
 *
 *   <AutoText>{customer.name}</AutoText>            // «أحمد Khaled», "Dr. سامي", "Sara Haddad"
 *   <AutoText as="div">{comment.body}</AutoText>
 *
 * The line takes the direction of its dominant script (words vote, so a first Latin word does not flip an Arabic
 * line). A block stays on the interface's side with mixedScriptAlignment "ui" and moves to its own side with "content".
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/text/text.css'
import { bidiContent, plainText } from './bidi-content'
import { highlightOf } from './highlight'

interface AutoTextOwnProps {
  /** Text, or one <Highlight>. Other elements are rendered as given, in the interface's direction. */
  children?: ReactNode
  /** Default `span`. */
  as?: 'span' | 'p' | 'div' | 'dd' | 'li' | 'td'
  ref?: Ref<HTMLElement>
}
export type AutoTextProps = AutoTextOwnProps & RootDomProps<'span', AutoTextOwnProps>

export function AutoText({ children, as = 'span', ref, ...rest }: AutoTextProps) {
  const { mixedScriptAlignment } = useExperience()
  const highlighted = highlightOf(children)
  const text = highlighted ?? plainText(children)
  const bidi = text === null ? null : bidiContent(text)
  const Tag = as as 'span'
  return (
    <Tag {...rest} ref={ref as Ref<HTMLSpanElement>} dir={bidi?.dir ?? undefined} data-hz="auto-text" data-align={mixedScriptAlignment}>
      {bidi && highlighted === null ? bidi.content : children}
    </Tag>
  )
}
