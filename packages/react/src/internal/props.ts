/**
 * Root passthrough typing and the two helpers every component uses to honour it.
 *
 * Convention (AGENTS.md): `ref` goes to the primary element; `className`, `style`, `id`, `data-*` and every DOM
 * attribute the component does not declare go to the root (the element carrying `data-hz`). The component's own
 * `data-*` hooks and ARIA are written after the spread, so a caller can add attributes but never clobber them.
 */
import { useMemo, type ComponentPropsWithoutRef, type ElementType, type Ref, type RefCallback } from 'react'

/**
 * DOM attributes of element `E` that a component with own props `Own` passes through to its root.
 * Own props win over same-named DOM attributes. `dir` is never accepted (direction comes from the experience scope),
 * and `children` only exists when the component declares it.
 */
export type RootDomProps<E extends ElementType, Own = object> = Omit<ComponentPropsWithoutRef<E>, keyof Own | 'dir' | 'children'>

type Cleanup = void | (() => void)

/** One ref callback that feeds several refs (React 19 ref-as-prop plus the component's own ref). Cleanup-aware. */
export function mergeRefs<T>(...refs: Array<Ref<T> | undefined | null>): RefCallback<T> {
  return (node) => {
    const cleanups: Array<() => void> = []
    for (const ref of refs) {
      if (!ref) continue
      if (typeof ref === 'function') {
        const cleanup = ref(node) as Cleanup
        cleanups.push(typeof cleanup === 'function' ? cleanup : () => void ref(null))
      } else {
        ;(ref as { current: T | null }).current = node
        cleanups.push(() => void ((ref as { current: T | null }).current = null))
      }
    }
    return () => {
      for (const cleanup of cleanups) cleanup()
    }
  }
}

/** mergeRefs with a stable identity while the refs are the same, so a caller's callback ref is not re-run every render. */
export function useMergedRefs<T>(...refs: Array<Ref<T> | undefined | null>): RefCallback<T> {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => mergeRefs(...refs), refs)
}

type AnyProps = Record<string, unknown>
type Handler = (event: { defaultPrevented?: boolean }, ...rest: unknown[]) => void

/**
 * Calls the caller's handler first, then the component's — unless the caller's handler called
 * `event.preventDefault()`. This is how a caller opts out of one internal behaviour without forking the component.
 */
export function composeEventHandlers<E extends { defaultPrevented?: boolean }>(
  theirs: ((event: E) => void) | undefined | null,
  ours: ((event: E) => void) | undefined | null,
  { checkDefaultPrevented = true }: { checkDefaultPrevented?: boolean } = {},
): (event: E) => void {
  return (event) => {
    theirs?.(event)
    if (!checkDefaultPrevented || !event.defaultPrevented) ours?.(event)
  }
}

const isHandler = (key: string, value: unknown): value is Handler => /^on[A-Z]/.test(key) && typeof value === 'function'

/**
 * Merges the caller's passthrough props with the component's own props for one element.
 *   - event handlers (`on*`): composed with composeEventHandlers (caller first; preventDefault skips ours)
 *   - `className`: joined; `style`: caller's first, the component's keys win
 *   - `data-*`: the component's value always wins, even `undefined` (an absent state attribute is a state)
 *   - everything else: the component's value wins when it is defined; otherwise the caller's is kept
 */
export function mergeProps<T extends AnyProps, O extends AnyProps>(theirs: T | undefined, ours: O): T & O {
  const out: AnyProps = { ...theirs }
  for (const [key, value] of Object.entries(ours)) {
    const prev = theirs?.[key]
    if (isHandler(key, value) && isHandler(key, prev)) out[key] = composeEventHandlers(prev, value)
    else if (key === 'className') out[key] = [prev, value].filter(Boolean).join(' ') || undefined
    else if (key === 'style') out[key] = prev || value ? { ...(prev as object), ...(value as object) } : undefined
    else if (value !== undefined || key.startsWith('data-')) out[key] = value
  }
  return out as T & O
}
