/**
 * F3 atom: Dialog — atomic.dialog@0.2.0. Contract: ./overlay-contracts.ts (DIALOG_CONTRACT).
 * Also home of the modal core (ModalOverlay) shared with Drawer. The scope-carrying portal lives in
 * ../platform/portal.tsx.
 *
 * Behavior from F2 primitives: useFocusScope (trap, initial focus, restore), useLayer (Escape / outside press for the
 * top layer only, scroll lock counter, inert outside). Style from overlay.css through data-* hooks only.
 *
 * Portals: the panel renders into document.body through ScopedPortal, which re-creates the experience scope read at
 * the render point (a hidden marker) when the dialog opens.
 *
 * Root passthrough: `ref` goes to the panel (the element with role="dialog"); `className`, `style`, `id`, `data-*`
 * and other DOM attributes go to the root [data-hz='dialog' | 'drawer'], which exists only while open.
 */
import { useId, useLayoutEffect, useRef, type ReactNode, type Ref, type RefObject } from 'react'
import { getTabbables, useFocusScope, useLayer } from '../behavior/overlay'
import { useMergedRefs, type RootDomProps } from '../internal/props'
import { useExperience } from '../platform/experience'
import { ScopedPortal, useScopeSnapshot } from '../platform/portal'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/recipes/overlay.css'
import { overlayLabelsFor, type OverlayLabels } from './overlay-contracts'

export type ModalCloseReason = 'escape' | 'outside' | 'close-button'

interface ModalOverlayOwnProps {
  open: boolean
  onOpenChange: (open: boolean, details: { reason: ModalCloseReason }) => void
  /** Required: the accessible name (aria-labelledby). */
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** When false, Escape, backdrop press and the close button do not close (e.g. during a busy submit). Default true. */
  dismissible?: boolean
  /** Element to focus on open; otherwise [data-autofocus] → the first tabbable in the body, then the footer → the panel (never the close button first). */
  initialFocus?: RefObject<HTMLElement | null>
  /** Restore target when the element focused before opening no longer exists. */
  returnFocus?: RefObject<HTMLElement | null>
  labels?: Partial<OverlayLabels>
  /** The panel: the element with role="dialog". */
  ref?: Ref<HTMLDivElement>
}

export type ModalOverlayProps = ModalOverlayOwnProps & RootDomProps<'div', ModalOverlayOwnProps>

export function ModalOverlay({ kind, variant, ...props }: ModalOverlayProps & { kind: 'dialog' | 'drawer'; variant: Record<string, string> }) {
  const marker = useRef<HTMLSpanElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  // Before the panel mounts (and before anything becomes inert): remember who opened it.
  useLayoutEffect(() => {
    if (props.open) opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  }, [props.open])
  const snapshot = useScopeSnapshot(marker, props.open)
  return (
    <>
      <span data-hz-portal-anchor="" hidden ref={marker} />
      {props.open && snapshot ? (
        <ScopedPortal snapshot={snapshot}>
          <ModalPanel kind={kind} variant={variant} opener={opener} {...props} />
        </ScopedPortal>
      ) : null}
    </>
  )
}

function ModalPanel({ kind, variant, opener, open: _open, onOpenChange, title, description, children, footer, dismissible = true, initialFocus, returnFocus, labels, ref, ...rest }: ModalOverlayProps & { kind: 'dialog' | 'drawer'; variant: Record<string, string>; opener: RefObject<HTMLElement | null> }) {
  const { locale } = useExperience()
  const text = { ...overlayLabelsFor(locale), ...labels }
  const panel = useRef<HTMLDivElement>(null)
  const panelRef = useMergedRefs(panel, ref)
  const base = useId().replace(/:/g, '')
  const titleId = `${base}-title`
  const descriptionId = `${base}-description`
  const close = (reason: ModalCloseReason) => onOpenChange(false, { reason })

  // Order matters: the focus scope activates before the layer makes the page inert, and restores focus (retrying
  // once in a microtask if the target is still inert) when both are released.
  useFocusScope(panel, true, { contain: true, initialFocus: () => initialFocus?.current ?? firstFocus(panel.current), returnFocus: () => returnFocus?.current ?? (opener.current?.isConnected ? opener.current : null) })
  useLayer(true, {
    modal: true,
    element: () => panel.current,
    onEscape: () => dismissible && close('escape'),
    onOutsidePress: () => dismissible && close('outside'),
  })

  return (
    <div {...rest} data-hz={kind} data-state="open" {...variant}>
      <div data-slot="backdrop" aria-hidden="true" />
      <div data-slot="panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} tabIndex={-1}>
        <div data-slot="header">
          <h2 data-slot="title" id={titleId}>
            {title}
          </h2>
          <button type="button" data-slot="close" aria-label={text.close} disabled={!dismissible} onClick={() => close('close-button')}>
            <svg data-slot="close-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {description ? (
          <p data-slot="description" id={descriptionId}>
            {description}
          </p>
        ) : null}
        <div data-slot="body">{children}</div>
        {footer ? <div data-slot="footer">{footer}</div> : null}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Dialog
// ---------------------------------------------------------------------------------------------------------------

export type DialogSize = 'sm' | 'md' | 'lg'

export type DialogProps = ModalOverlayProps & {
  size?: DialogSize
}

/** Modal dialog, centered. Controlled: `open` + `onOpenChange(false, { reason })`. */
export function Dialog({ size = 'md', ...props }: DialogProps) {
  return <ModalOverlay kind="dialog" variant={{ 'data-size': size }} {...props} />
}

function firstFocus(panel: HTMLElement | null): HTMLElement | null {
  if (!panel) return null
  const pick = (slot: string) => {
    const el = panel.querySelector<HTMLElement>(`[data-slot='${slot}']`)
    return el ? (getTabbables(el)[0] ?? null) : null
  }
  return panel.querySelector<HTMLElement>('[data-autofocus]') ?? pick('body') ?? pick('footer') ?? panel
}
