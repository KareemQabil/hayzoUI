/**
 * Text and Heading. Contracts: ./contract.ts (TEXT_CONTRACT, HEADING_CONTRACT).
 *
 *   <Text>اشتراك Pro ينتهي غدًا.</Text>
 *   <Heading level={1}>الفواتير</Heading>
 *   <Text truncate>…</Text>  <Text lines={2}>…</Text>  <Text truncate={24}>…</Text>
 *
 * String children are handled like all free text: the line takes the direction of its dominant script, foreign words
 * are isolated, and the line stays on the interface's side unless the scope asks for `content` alignment. Element
 * children are rendered as given, in the interface's direction.
 *
 * Cutting. `truncate` and `lines` are CSS: the browser cuts between glyphs and the whole text stays in the DOM, so
 * assistive technology, search and copy see all of it. `truncate={n}` cuts in JavaScript after n characters as a reader
 * counts them (a letter with its tashkeel is one, «لا» is never split) and keeps the full text for assistive
 * technology. In all three the full text appears as the native tooltip while something is hidden.
 */
import { useState, type CSSProperties, type PointerEvent, type ReactNode, type Ref } from 'react'
import { localizeNumbers as withNumerals } from '@hayzo/arabic'
import { truncate as cutText } from '@hayzo/arabic/text'
import { displayNumerals } from '../../internal/locale'
import { composeEventHandlers, type RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/text/text.css'
import { bidiContent, gapOf, plainText, tashkeelOf } from './bidi-content'
import { highlightOf } from './highlight'

export type TextTone = 'neutral' | 'muted' | 'accent' | 'info' | 'success' | 'warning' | 'danger'
export type TextWeight = 'regular' | 'medium' | 'strong'

interface SharedOwnProps {
  children?: ReactNode
  /** `neutral` (default), `muted` for secondary text, `accent`, or a status: `info`, `success`, `warning`, `danger`. Say the state in words too. */
  tone?: TextTone
  /**
   * `true`: one line, with an ellipsis where it stops fitting. A number: at most that many characters, ellipsis
   * included, whatever the width (string children only).
   */
  truncate?: boolean | number
  /** Which part a numeric `truncate` drops. `middle` keeps the ending of a file name. Default `end`. */
  truncatePosition?: 'end' | 'middle' | 'start'
  /** At most this many lines, then an ellipsis. */
  lines?: number
  /**
   * Writes the numbers inside string children in the scope's numerals. Default false: copy is shown as written.
   * Codes, versions and numbers attached to Latin words keep their digits.
   */
  localizeNumbers?: boolean
}

interface TextOwnProps extends SharedOwnProps {
  /** The element. Default `p`; `span` for text inside a line. */
  as?: 'p' | 'span' | 'div' | 'strong' | 'em' | 'small' | 'label' | 'li' | 'dt' | 'dd' | 'figcaption' | 'blockquote'
  size?: 'sm' | 'md' | 'lg'
  /** Default `regular`. */
  weight?: TextWeight
  /** With `as="label"`: the id of the control it names. */
  htmlFor?: string
  ref?: Ref<HTMLElement>
}
export type TextProps = TextOwnProps & RootDomProps<'p', TextOwnProps>

interface HeadingOwnProps extends SharedOwnProps {
  /** Its place in the outline of the page. Default 2. */
  level?: 1 | 2 | 3 | 4 | 5 | 6
  /** How big it looks, independent of `level`. Default: `lg` for 1, `md` for 2, `sm` below. */
  size?: 'sm' | 'md' | 'lg'
  /** Default `strong`. */
  weight?: TextWeight
  ref?: Ref<HTMLHeadingElement>
}
export type HeadingProps = HeadingOwnProps & RootDomProps<'h2', HeadingOwnProps>

/** True when the box shows less than its content. Marks may stand a pixel out of a line that is whole. */
const hidesContent = (box: HTMLElement): boolean => box.scrollWidth > box.clientWidth || (box.dataset.truncate === 'lines' && box.scrollHeight > box.clientHeight + 1)

type StyledProps = SharedOwnProps & { hz: 'text' | 'heading'; tag: string; size: string; weight: TextWeight; ref?: Ref<never> } & RootDomProps<'p'>

function StyledText({ hz, tag, size, weight, tone = 'neutral', truncate = false, truncatePosition = 'end', lines, localizeNumbers = false, children, title, style, onPointerEnter, ref, ...rest }: StyledProps) {
  const context = useExperience()
  const [clipped, setClipped] = useState(false)
  const Tag = tag as 'p'

  const highlighted = highlightOf(children)
  const written = highlighted ?? plainText(children)
  const text = written !== null && localizeNumbers && highlighted === null ? withNumerals(written, displayNumerals(context)) : written

  const byCharacters = typeof truncate === 'number' && text !== null && highlighted === null
  const short = byCharacters ? cutText(text, truncate as number, { position: truncatePosition }) : text
  const cut = byCharacters && short !== text
  const gap = cut ? gapOf(text, short!) : null
  const mode = cut ? 'characters' : lines !== undefined ? 'lines' : truncate !== false && !byCharacters ? 'line' : undefined

  const bidi = text === null ? null : bidiContent(text)
  const byWidth = mode === 'line' || mode === 'lines'
  // A foreign paragraph on the interface's side ends flush with it, and its ellipsis is drawn past that edge.
  const overhang = context.mixedScriptAlignment === 'ui' && bidi?.dir && bidi.dir !== context.direction ? { '--_overhang': '1em' } : undefined
  return (
    <Tag
      {...rest}
      ref={ref}
      dir={bidi?.dir ?? undefined}
      title={title ?? (byWidth && clipped && text !== null ? text : undefined)}
      style={mode === 'lines' ? ({ ...style, '--_lines': lines, ...overhang } as CSSProperties) : style}
      onPointerEnter={byWidth ? composeEventHandlers(onPointerEnter, (event: PointerEvent<HTMLElement>) => setClipped(hidesContent(event.currentTarget))) : onPointerEnter}
      data-hz={hz}
      data-size={size}
      data-weight={weight}
      data-tone={tone}
      data-truncate={mode}
      data-tashkeel={text === null ? undefined : tashkeelOf(text)}
      data-align={context.mixedScriptAlignment}
    >
      {cut ? (
        <>
          {/* The tooltip sits on the hidden part: on the root it would be a description that repeats the name. */}
          <span data-slot="short" aria-hidden="true" title={title === undefined ? text : undefined}>{gap ? bidiContent(text, [], gap).content : bidiContent(short!).content}</span>
          <VisuallyHidden data-slot="full">{bidi!.content}</VisuallyHidden>
        </>
      ) : highlighted !== null || !bidi ? (
        children
      ) : (
        bidi.content
      )}
    </Tag>
  )
}

export function Text({ as = 'p', size = 'md', weight = 'regular', ref, ...props }: TextProps) {
  return <StyledText {...(props as RootDomProps<'p'>)} hz="text" tag={as} size={size} weight={weight} ref={ref as Ref<never>} />
}

export function Heading({ level = 2, size = level === 1 ? 'lg' : level === 2 ? 'md' : 'sm', weight = 'strong', ref, ...props }: HeadingProps) {
  return <StyledText {...(props as RootDomProps<'p'>)} hz="heading" tag={`h${level}`} size={size} weight={weight} ref={ref as Ref<never>} />
}
