/**
 * Text for assistive technology only. Inline style, not a class: the atoms ship no class names and the text must
 * stay hidden even when a recipe has not loaded. Logical sizes; `clip-path` keeps it out of the visual flow without
 * removing it from the accessibility tree (never `display: none`, never `visibility: hidden`).
 */
import type { CSSProperties, ComponentPropsWithRef } from 'react'

export const visuallyHiddenStyle: CSSProperties = { position: 'absolute', inlineSize: 1, blockSize: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }

export function VisuallyHidden({ style, ...props }: ComponentPropsWithRef<'span'>) {
  return <span {...props} style={{ ...style, ...visuallyHiddenStyle }} />
}
