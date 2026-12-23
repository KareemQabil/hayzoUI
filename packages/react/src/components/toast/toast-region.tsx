/**
 * The visible stack. Mounted only while at least one toast is on screen; everything here is wiring between DOM events
 * and the queue (pause, resume, dismiss), plus where focus goes when a toast with focus inside disappears.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type FocusEvent, type PointerEvent, type Ref } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { formatNumber } from '@hayzo/arabic/number'
import { toastSwipe, type Toaster, type ToastItem, type ToastState } from '@hayzo/headless/toast'
import { activateFocusScope, pushLayer, type FocusScopeHandle, type LayerHandle } from '../../behavior/overlay'
import { hasMessage } from '../../behavior/field'
import { mergeProps, useMergedRefs } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import { messageText } from '../../internal/message-text'
import { CloseIcon, ToneIcon } from '../alert/tone-icon'
import { Button } from '../button'
import { Spinner } from '../spinner'
import type { ToastLabels } from './labels'
import type { ToastPayload } from './use-toast'

export type ToastSide = 'block-start' | 'block-end'
export type ToastAlign = 'start' | 'center' | 'end'
export type Announce = (politeness: 'polite' | 'assertive', parts: readonly string[]) => void

export interface ToastRegionProps {
  toaster: Toaster<ToastPayload>
  state: ToastState<ToastPayload>
  labels: ToastLabels
  numerals: DisplayNumerals
  side: ToastSide
  align: ToastAlign
  hotkey: string | null
  announce: Announce
  /** Where focus was before it entered the region. Owned by the provider, which handles the hotkey. */
  origin: { current: HTMLElement | null }
  rootRef: { current: HTMLElement | null }
  forwardedRef?: Ref<HTMLElement>
  rest: ComponentPropsWithoutRef<'section'>
}

/** The toasts to draw, oldest first, each in the place it first took. */
function onScreen(state: ToastState<ToastPayload>, places: { current: ReadonlyMap<string, number> }): ToastItem<ToastPayload>[] {
  const held = places.current
  const shown = state.toasts
    .filter((toast) => toast.visible || toast.tone === 'danger' || held.has(toast.id))
    .sort((a, b) => (held.get(a.id) ?? Infinity) - (held.get(b.id) ?? Infinity) || (a.shownOrder ?? a.seq) - (b.shownOrder ?? b.seq))
  let next = Math.max(0, ...held.values())
  places.current = new Map(shown.map((toast) => [toast.id, held.get(toast.id) ?? ++next]))
  return shown
}

const toastOf = (node: Element | null | undefined) => node?.closest<HTMLElement>("[data-hz='toast']") ?? null

export function ToastRegion({ toaster, state, labels, numerals, side, align, hotkey, announce, origin, rootRef, forwardedRef, rest }: ToastRegionProps) {
  const ref = useMergedRefs(rootRef, forwardedRef)
  // The queue fills free places in turn and never pushes a toast out, so an error would wait behind three messages that
  // someone has to close. Danger is shown as soon as it exists, beyond the limit, and what is on screen stays there.
  const places = useRef(new Map<string, number>())
  const visible = onScreen(state, places)
  const waiting = state.toasts.length - visible.length
  const hovered = useRef<string | null>(null)
  const inside = useRef({ hover: false, focus: false, pointer: false, index: 0 })
  const engaged = useRef<{ layer: LayerHandle; scope: FocusScopeHandle } | null>(null)

  // While the pointer or focus is inside, the region is the top overlay layer: a press in it is not "outside" for an
  // open dialog, the dialog does not pull focus back, and Escape closes the toast rather than what is below it.
  const engage = useCallback(() => {
    const root = rootRef.current
    if (!root || engaged.current?.layer.isTop()) return
    // Already engaged but no longer on top: a dialog opened while the pointer rested here. Go above it again.
    engaged.current?.scope.release(false)
    engaged.current?.layer.remove()
    engaged.current = {
      layer: pushLayer({
        transient: true,
        element: () => rootRef.current,
        onEscape: () => {
          const active = document.activeElement
          const focused = rootRef.current?.contains(active) ? toastOf(active)?.dataset.toastId : undefined
          if (focused !== undefined) toaster.dismiss(focused, 'user')
          else if (active && active === rootRef.current) {
            if (origin.current?.isConnected) origin.current.focus()
            else rootRef.current.blur()
          }
          else if (hovered.current !== null) toaster.dismiss(hovered.current, 'user')
        },
      }),
      scope: activateFocusScope(root, { contain: false, autoFocus: false, restoreFocus: false }),
    }
  }, [origin, rootRef, toaster])
  const disengage = useCallback(() => {
    if (inside.current.hover || inside.current.focus) return
    engaged.current?.scope.release(false)
    engaged.current?.layer.remove()
    engaged.current = null
  }, [])

  const enter = useCallback((reason: 'hover' | 'focus') => {
    inside.current[reason] = true
    toaster.pause(reason)
    engage()
  }, [engage, toaster])
  const leave = useCallback((reason: 'hover' | 'focus') => {
    if (!inside.current[reason]) return
    inside.current[reason] = false
    if (reason === 'hover') hovered.current = null
    toaster.resume(reason)
    disengage()
  }, [disengage, toaster])

  // A toast that disappears under a still pointer sends no "leave", which would stop every timer for good. While
  // hovered, any pointer event outside the region ends the hover, and one inside keeps the region on top. On the window:
  // the overlay layers decide on the document whether a press is "outside", and that must come after this.
  useEffect(() => {
    const track = (event: globalThis.PointerEvent) => {
      if (!inside.current.hover) return
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) engage()
      else leave('hover')
    }
    window.addEventListener('pointermove', track, true)
    window.addEventListener('pointerdown', track, true)
    return () => {
      window.removeEventListener('pointermove', track, true)
      window.removeEventListener('pointerdown', track, true)
    }
  }, [engage, leave, rootRef])

  // The last toast is gone: give focus back and forget every pause, because no further event will come from here.
  useLayoutEffect(() => {
    const { current: flags } = inside
    return () => {
      const target = origin.current
      if (rootRef.current?.contains(document.activeElement) && target?.isConnected) target.focus()
      flags.hover = false
      flags.focus = false
      toaster.resume('hover')
      toaster.resume('focus')
      engaged.current?.scope.release(false)
      engaged.current?.layer.remove()
      engaged.current = null
    }
  }, [origin, rootRef, toaster])

  // One of several toasts is gone and focus went with it. Keyboard: the toast that took its place. Pointer: back to
  // where the person was working, or the remaining timers would stay paused.
  const order = [...visible].reverse()
  const ids = order.map((item) => item.id).join(' ')
  useLayoutEffect(() => {
    const active = document.activeElement
    if (!inside.current.focus || (active && active !== document.body)) return
    const toasts = rootRef.current?.querySelectorAll<HTMLElement>("[data-hz='toast']") ?? []
    const target = inside.current.pointer && origin.current?.isConnected ? origin.current : toasts[Math.min(inside.current.index, toasts.length - 1)]?.querySelector<HTMLElement>("[data-slot='close']")
    target?.focus()
    if (!target || !rootRef.current?.contains(target)) leave('focus')
  }, [ids, leave, origin, rootRef])

  const touchEnd = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') leave('hover')
  }
  return (
    <section
      {...mergeProps(rest, {
        onPointerEnter: () => enter('hover'),
        onPointerLeave: () => leave('hover'),
        onPointerUp: touchEnd,
        onPointerCancel: touchEnd,
        onPointerDown: () => void (inside.current.pointer = true),
        onKeyDown: () => void (inside.current.pointer = false),
        onFocus: (event: FocusEvent<HTMLElement>) => {
          const from = event.relatedTarget
          if (from instanceof HTMLElement && !event.currentTarget.contains(from)) origin.current = from
          const item = toastOf(event.target)
          if (item) inside.current.index = [...event.currentTarget.querySelectorAll("[data-hz='toast']")].indexOf(item)
          enter('focus')
        },
        onBlur: (event: FocusEvent<HTMLElement>) => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) leave('focus')
        },
      })}
      ref={ref}
      data-hz="toast-region"
      data-side={side}
      data-align={align}
      aria-label={hotkey ? `${labels.region} (${hotkey})` : labels.region}
      tabIndex={-1}
    >
      <ol data-slot="list">
        {order.map((item) => (
          <ToastView key={item.id} item={item} toaster={toaster} labels={labels} numerals={numerals} toward={align === 'start' ? 'inline-start' : 'inline-end'} hotkey={hotkey} announce={announce} onHover={(id) => void (hovered.current = id)} />
        ))}
      </ol>
      {waiting > 0 ? <p data-slot="queued">{labels.queued(waiting, numerals)}</p> : null}
    </section>
  )
}

interface ToastViewProps {
  item: ToastItem<ToastPayload>
  toaster: Toaster<ToastPayload>
  labels: ToastLabels
  numerals: DisplayNumerals
  toward: 'inline-start' | 'inline-end'
  hotkey: string | null
  announce: Announce
  onHover: (id: string) => void
}

function ToastView({ item, toaster, labels, numerals, toward, hotkey, announce, onHover }: ToastViewProps) {
  const { direction } = useExperience()
  const { id, payload, tone, loading, count } = item
  const { title, description, action } = payload
  const root = useRef<HTMLLIElement>(null)
  const swipe = useSwipe({ direction, toward, onSwipe: () => toaster.dismiss(id, 'swipe') })
  const titleId = `${id.replace(/\s+/g, '-')}-title`
  const word = loading ? '' : labels[tone]

  // Said once per change of what the toast says. The text is read from the rendered toast, so a node works like a string.
  const said = useRef<readonly unknown[]>([])
  useEffect(() => {
    const now = [title, description, action?.label, tone, loading, count]
    if (said.current.length > 0 && now.every((value, i) => value === said.current[i])) return
    said.current = now
    const part = (slot: string) => root.current?.querySelector(`[data-slot='${slot}']`)?.textContent?.trim() ?? ''
    const offer = action ? labels.action.replace('{action}', () => action.label) + (hotkey ? ` (${hotkey})` : '') : ''
    announce(item.politeness, [`${part('tone')} ${part('title')}`.trim(), part('repeated'), part('description'), offer].filter(Boolean))
  }, [title, description, action, tone, loading, count, item.politeness, labels, hotkey, announce])

  const act = () => {
    // The action may write in this very toast (a retry that fails again under the same key). That is news: it stays.
    const current = () => toaster.getState().toasts.find((toast) => toast.id === id)
    const close = () => {
      const now = current()
      const unchanged = now?.payload === payload && now.tone === tone && now.loading === loading && now.count === count
      if (!unchanged || action?.dismissOnPress === false) return false
      toaster.dismiss(id, 'user')
      return true
    }
    // Gives back the time that was taken while waiting, unless the toast was given a new time meanwhile.
    const giveTimeBack = () => {
      const now = current()
      if (now && !now.loading && now.durationMs === null && now.count === count) toaster.update(id, { durationMs: item.durationMs })
    }
    const result = action?.onPress()
    if (!result || typeof result.then !== 'function') return void close()
    if (current()?.payload === payload) toaster.update(id, { durationMs: null })
    return result.then(
      () => void (close() || giveTimeBack()),
      (error: unknown) => {
        giveTimeBack()
        throw error // the button settles; the caller's own promise still reports the failure
      },
    )
  }

  return (
    <li ref={root} data-hz="toast" data-toast-id={id} data-tone={tone} data-loading={loading ? '' : undefined} {...swipe} onPointerEnter={() => onHover(id)}>
      <span data-slot="icon" aria-hidden="true">
        {loading ? <Spinner decorative /> : <ToneIcon tone={tone} />}
      </span>
      <div data-slot="content">
        <div data-slot="heading">
          {word ? <VisuallyHidden data-slot="tone">{`${word} `}</VisuallyHidden> : null}
          <span data-slot="title" id={titleId}>
            {messageText(title)}
          </span>
          {count > 1 ? (
            <span data-slot="count">
              <bdi dir="ltr" aria-hidden="true">{`×${formatNumber(count, { numerals })}`}</bdi>
              <VisuallyHidden data-slot="repeated">{labels.repeated(count, numerals)}</VisuallyHidden>
            </span>
          ) : null}
        </div>
        {hasMessage(description) ? <div data-slot="description">{messageText(description)}</div> : null}
        {action ? (
          <div data-slot="action">
            <Button size="sm" variant="outline" tone="neutral" aria-describedby={titleId} onPress={act}>
              {action.label}
            </Button>
          </div>
        ) : null}
      </div>
      <button type="button" data-slot="close" aria-label={labels.close} aria-describedby={titleId} onClick={() => toaster.dismiss(id, 'user')}>
        <CloseIcon />
      </button>
    </li>
  )
}

/** Movement before a touch counts as a swipe and not as a press or a vertical scroll. */
const SLOP_PX = 8

/** A finger that rested this long before it lifted was placed, not flicked: only the distance counts. */
const FLICK_MS = 100

/** Touch and pen only: with a mouse, dragging selects the text of the message. */
function useSwipe({ direction, toward, onSwipe }: { direction: 'ltr' | 'rtl'; toward: 'inline-start' | 'inline-end'; onSwipe: () => void }) {
  const drag = useRef<{ pointer: number; x: number; y: number; width: number; moving: boolean; lastX: number; lastAt: number; velocity: number } | null>(null)
  const [shift, setShift] = useState<number | null>(null)
  const decide = (deltaX: number, width: number, velocityX?: number) => toastSwipe({ deltaX, width, velocityX }, { dir: direction, toward })
  const stop = () => {
    drag.current = null
    setShift(null)
  }
  return {
    'data-swiping': shift === null ? undefined : '',
    style: shift === null ? undefined : { transform: `translateX(${shift}px)` },
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' || drag.current || (event.target as Element).closest('button,a,input,select,textarea')) return
      drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, width: event.currentTarget.offsetWidth, moving: false, lastX: event.clientX, lastAt: event.timeStamp, velocity: 0 }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const d = drag.current
      if (!d || d.pointer !== event.pointerId) return
      const deltaX = event.clientX - d.x
      if (!d.moving) {
        const deltaY = event.clientY - d.y
        if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SLOP_PX) return
        if (Math.abs(deltaY) > Math.abs(deltaX)) return stop()
        d.moving = true
        event.currentTarget.setPointerCapture?.(event.pointerId)
      }
      const elapsed = event.timeStamp - d.lastAt
      if (elapsed > 0) d.velocity = (event.clientX - d.lastX) / elapsed
      d.lastX = event.clientX
      d.lastAt = event.timeStamp
      setShift(decide(deltaX, d.width).translateX)
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const d = drag.current
      if (!d || d.pointer !== event.pointerId) return
      const velocity = event.timeStamp - d.lastAt > FLICK_MS ? 0 : d.velocity
      const { dismiss } = d.moving ? decide(event.clientX - d.x, d.width, velocity) : { dismiss: false }
      stop()
      if (dismiss) onSwipe()
    },
    onPointerCancel: stop,
  }
}
