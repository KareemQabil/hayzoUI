/**
 * Kbd: a key or a shortcut. The combination is one left-to-right unit in any sentence: Ctrl + K never reads K + Ctrl.
 *
 *   <Kbd>Ctrl+K</Kbd>   <Kbd>Enter</Kbd>   <Kbd>{['Shift', '+']}</Kbd>
 *
 * It needs no ExperienceScope.
 */
import { Fragment, type Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/text/text.css'

interface KbdOwnProps {
  /** `Ctrl+Shift+K`, or the keys as a list. */
  children: string | readonly string[]
  ref?: Ref<HTMLElement>
}
export type KbdProps = KbdOwnProps & RootDomProps<'kbd', KbdOwnProps>

/** «Ctrl++» is Ctrl and the plus key. */
function keysOf(shortcut: string): string[] {
  const text = shortcut.trim()
  if (!text.endsWith('+')) return text.split('+').map((key) => key.trim()).filter(Boolean)
  const before = text.slice(0, -1).trim().replace(/\+$/, '')
  return [...(before === '' ? [] : keysOf(before)), '+']
}

/** `<Kbd>{mod}+K</Kbd>` reaches the component as ['Ctrl', '+K']: a shortcut in pieces, not a list of keys. */
const inPieces = (keys: readonly string[]): boolean => keys.some((key, i) => key.includes('+') && (key.length > 1 || i < keys.length - 1))

export function Kbd({ children, ref, ...rest }: KbdProps) {
  const keys = typeof children === 'string' ? keysOf(children) : inPieces(children) ? keysOf(children.join('')) : children
  return (
    <kbd {...rest} ref={ref} dir="ltr" data-hz="kbd">
      {keys.map((key, i) => (
        <Fragment key={i}>
          {i > 0 ? <span data-slot="plus">+</span> : null}
          <kbd data-slot="key">{key}</kbd>
        </Fragment>
      ))}
    </kbd>
  )
}
