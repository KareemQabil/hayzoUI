/**
 * Skeleton — atomic.skeleton@0.1.0. Contract: ./contract.ts (SKELETON_CONTRACT).
 *
 *   <Skeleton />                          // one line of text
 *   <Skeleton lines={3} label />          // a paragraph; assistive technology hears «جارٍ التحميل»
 *   <Skeleton shape="circle" />           // an avatar
 *
 * A placeholder with the shape of the content that is coming. The highlight travels in the reading direction; with
 * reduced motion nothing moves. The drawing says nothing to assistive technology: set `label` on ONE skeleton of a
 * loading area, and `aria-busy` on the area itself.
 *
 * Root passthrough: the <div data-hz="skeleton"> is root and primary element; `width` and `height` size the shape.
 */
import type { CSSProperties, Ref } from 'react'
import { pickLabels } from '../../internal/locale'
import { mergeProps, type RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/skeleton/skeleton.css'

export const SKELETON_LABELS = { ar: { loading: 'جارٍ التحميل' }, en: { loading: 'Loading' } } as const
export type SkeletonLabels = { loading: string }
export type SkeletonShape = 'text' | 'block' | 'circle'

interface SkeletonOwnProps {
  /** `text` (default): lines as tall as the text they stand for. `block`: an image, a card. `circle`: an avatar. */
  shape?: SkeletonShape
  /** Number of text lines. Default 1. With more than one, the last line is shorter, at the start of the line. */
  lines?: number
  /** CSS length, or a number of pixels. Default: the full width, or the shape's own size. */
  width?: number | string
  height?: number | string
  /** Announce that something is loading: `true` for the built-in text, or your own. */
  label?: string | boolean
  labels?: Partial<SkeletonLabels>
  ref?: Ref<HTMLDivElement>
}
export type SkeletonProps = SkeletonOwnProps & RootDomProps<'div', SkeletonOwnProps>

export function Skeleton({ shape = 'text', lines = 1, width, height, label, labels, ref, ...rest }: SkeletonProps) {
  const { locale } = useExperience()
  const copy = label === true ? { ...pickLabels<SkeletonLabels>(locale, SKELETON_LABELS), ...labels }.loading : label || null
  const count = shape === 'text' && Number.isFinite(lines) ? Math.max(1, Math.floor(lines)) : 1
  // One size given to a circle is its diameter; the recipe's own other size would make it an ellipse.
  const inline = width ?? (shape === 'circle' ? height : undefined)
  const block = shape === 'text' ? undefined : (height ?? (shape === 'circle' ? width : undefined))
  const size: CSSProperties | undefined = inline === undefined && block === undefined ? undefined : { ...(inline === undefined ? null : { inlineSize: inline }), ...(block === undefined ? null : { blockSize: block }) }
  const lineSize: CSSProperties | undefined = shape === 'text' && height !== undefined ? { blockSize: height } : undefined
  return (
    <div {...mergeProps(rest, { style: size })} ref={ref} data-hz="skeleton" data-shape={shape} role={copy ? 'status' : undefined} aria-hidden={copy ? undefined : true}>
      {copy ? <VisuallyHidden data-slot="label">{copy}</VisuallyHidden> : null}
      {Array.from({ length: count }, (_, i) => (
        <span key={i} data-slot="bone" data-last={count > 1 && i === count - 1 ? '' : undefined} aria-hidden="true" style={lineSize} />
      ))}
    </div>
  )
}
