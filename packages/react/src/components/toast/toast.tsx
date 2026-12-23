/**
 * ToastProvider — atomic.toast@0.1.0. Contracts: ./contract.ts (TOAST_CONTRACT, TOAST_REGION_CONTRACT).
 *
 *   <ExperienceScope><ToastProvider>…</ToastProvider></ExperienceScope>
 *   const toast = useToast();  toast('تم الحفظ')
 *
 * The queue is @hayzo/headless/toast; this file lends it the clock and renders it. A toast never takes focus: it is
 * announced through two live regions that exist before any toast does, and reached with F8. The stack is portaled with
 * a copy of the experience scope, so it keeps the direction, numerals, colours and sizes of where the provider is.
 *
 * Root passthrough: the visible region (<section data-hz="toast-region">, present while a toast is shown).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react'
import { createToaster, type ToastConfig, type ToastTone } from '@hayzo/headless/toast'
import { displayNumerals } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { visuallyHiddenStyle } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import { ScopedPortal, useScopeSnapshot } from '../../platform/portal'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/toast/toast.css'
import { toastLabels, type ToastLabels } from './labels'
import { ToastRegion, type Announce, type ToastAlign, type ToastSide } from './toast-region'
import { createToastApi, ToastContext, type ToastPayload } from './use-toast'

/** Logical corners: `block-end-end` is bottom-left in Arabic and bottom-right in English. */
export type ToastPlacement = 'block-start-start' | 'block-start' | 'block-start-end' | 'block-end-start' | 'block-end' | 'block-end-end'

interface ToastProviderOwnProps {
  children?: ReactNode
  /** Default `block-end-end`. A swipe dismisses toward the nearest inline edge. */
  placement?: ToastPlacement
  /** How many are shown at once; the rest wait their turn. Default 3. */
  maxVisible?: number
  /** Milliseconds per tone; `null` = until closed. `danger` never times out. */
  durations?: Partial<Record<ToastTone, number | null>>
  /** Key that moves focus to the notifications from anywhere. Default `F8`; `null` turns it off. */
  hotkey?: string | null
  labels?: Partial<ToastLabels>
  ref?: Ref<HTMLElement>
}
export type ToastProviderProps = ToastProviderOwnProps & RootDomProps<'section', ToastProviderOwnProps>

const PLACES: Record<ToastPlacement, [ToastSide, ToastAlign]> = {
  'block-start-start': ['block-start', 'start'],
  'block-start': ['block-start', 'center'],
  'block-start-end': ['block-start', 'end'],
  'block-end-start': ['block-end', 'start'],
  'block-end': ['block-end', 'center'],
  'block-end-end': ['block-end', 'end'],
}

/** Announced text leaves the page after this long, so it is not met again when reading the page. */
const ANNOUNCEMENT_MS = 7000

interface Announcement {
  key: number
  politeness: 'polite' | 'assertive'
  parts: readonly string[]
}

export function ToastProvider({ children, placement = 'block-end-end', maxVisible, durations, hotkey = 'F8', labels, ref, ...rest }: ToastProviderProps) {
  const experience = useExperience()
  const text = useMemo(() => toastLabels(experience.locale, labels), [experience.locale, labels])
  const latest = useRef({ maxVisible, durations, text })
  latest.current = { maxVisible, durations, text }

  // The queue reads its configuration at every step, so changing a prop applies to the next step without a new queue.
  const [toaster] = useState(() => {
    const config: ToastConfig = {
      get maxVisible() { return latest.current.maxVisible },
      get durations() { return latest.current.durations },
    }
    return createToaster<ToastPayload>({ now: () => Date.now(), setTimeout: (callback, ms) => setTimeout(callback, ms), clearTimeout: (handle) => clearTimeout(handle) }, config)
  })
  const api = useMemo(() => createToastApi(toaster, () => latest.current.text), [toaster])
  const state = useSyncExternalStore(toaster.subscribe, toaster.getState, toaster.getState)
  const showing = state.toasts.length > 0

  useEffect(() => {
    const stop = toaster.subscribe((_, effects) => {
      for (const effect of effects) if (effect.type === 'dismissed') effect.toast.payload.onDismiss?.(effect.reason)
    })
    return () => {
      stop()
      toaster.destroy()
    }
  }, [toaster])

  // Nobody is looking: the window lost focus or the tab is hidden. A focused iframe inside the page still counts as looking.
  useEffect(() => {
    let blurred = false
    const sync = () => (blurred || document.visibilityState === 'hidden' ? toaster.pause('window-blur') : toaster.resume('window-blur'))
    const onBlur = () => { blurred = !document.hasFocus(); sync() }
    const onFocus = () => { blurred = false; sync() }
    sync()
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [toaster])

  const region = useRef<HTMLElement | null>(null)
  const origin = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (hotkey === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      const root = region.current
      if (event.key !== hotkey || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !root) return
      event.preventDefault()
      if (root.contains(document.activeElement)) return
      origin.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
      root.focus() // the region's own onFocus then tells an open dialog to let go
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [hotkey])

  const [announcements, setAnnouncements] = useState<readonly Announcement[]>([])
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const nextKey = useRef(0)
  const announce = useCallback<Announce>((politeness, parts) => {
    const key = ++nextKey.current
    setAnnouncements((all) => [...all, { key, politeness, parts }])
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      setAnnouncements((all) => all.filter((entry) => entry.key !== key))
    }, ANNOUNCEMENT_MS)
    timers.current.add(timer)
  }, [])
  useEffect(() => {
    const { current: pending } = timers
    return () => {
      for (const timer of pending) clearTimeout(timer)
      pending.clear()
    }
  }, [])

  // A new ref object for every experience and every new stack makes the portal read its scope again, so toasts follow a
  // change of theme or language while they are on screen.
  const anchor = useRef<HTMLSpanElement>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scope = useMemo(() => ({ get current() { return anchor.current } }), [experience, showing])
  const snapshot = useScopeSnapshot(scope, true)
  const live = useRef<HTMLDivElement>(null)
  useNeverInert(live, snapshot !== null)

  const [side, align] = PLACES[placement] ?? PLACES['block-end-end']
  const spoken = (politeness: Announcement['politeness']) => announcements.filter((entry) => entry.politeness === politeness).map((entry) => <div key={entry.key}>{entry.parts.map((part, i) => <p key={i}>{part}</p>)}</div>)
  return (
    <ToastContext.Provider value={api}>
      {children}
      <span ref={anchor} data-hz-anchor="toast" hidden />
      {snapshot ? (
        <ScopedPortal snapshot={snapshot}>
          <div ref={live} data-hz="toast-announcer" style={visuallyHiddenStyle}>
            <div data-slot="polite" role="status" aria-live="polite" aria-atomic="false">{spoken('polite')}</div>
            <div data-slot="assertive" role="alert" aria-live="assertive" aria-atomic="false">{spoken('assertive')}</div>
          </div>
          {showing ? (
            <ToastRegion toaster={toaster} state={state} labels={text} numerals={displayNumerals(experience)} side={side} align={align} hotkey={hotkey} announce={announce} origin={origin} rootRef={region} forwardedRef={ref} rest={rest} />
          ) : null}
        </ScopedPortal>
      ) : null}
    </ToastContext.Provider>
  )
}

/**
 * An open dialog makes the rest of the page inert, including this portal, and inert live regions are silent. "Could
 * not save" is said exactly while a dialog is open, so the toasts leave the inert part of the page as soon as they are
 * put in it.
 */
function useNeverInert(ref: { current: HTMLElement | null }, mounted: boolean): void {
  useLayoutEffect(() => {
    const portal = mounted ? ref.current?.parentElement : null
    if (!portal) return
    const release = () => {
      if (portal.hasAttribute('inert')) portal.removeAttribute('inert')
    }
    release()
    const observer = new MutationObserver(release)
    observer.observe(portal, { attributes: true, attributeFilter: ['inert'] })
    return () => observer.disconnect()
  }, [ref, mounted])
}
