/**
 * useMenu — the behaviour of a menu as prop getters, for any markup: DropdownMenu and ContextMenu are thin shells
 * over it, and so is a menu drawn with somebody else's components.
 *
 *   const menu = useMenu({ label: 'إجراءات', items: ['نسخ', 'لصق'], onSelect })
 *   const { getTriggerProps } = useMenuTrigger(menu)          // or useContextMenuTrigger(menu)
 *   <button {...getTriggerProps()}>…</button>
 *   {menu.levels.map((level) => <div {...menu.getMenuProps(level)}> … <div {...menu.getItemProps(item)}> … )}
 *
 * All decisions — which arrow opens a submenu, typeahead, what closes what — are made by @hayzo/headless/menu. This
 * file translates DOM events into its events and its effects into focus, timers and callbacks. It needs no
 * ExperienceScope: direction comes from `dir`, else from the scope, else it is right-to-left.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefCallback, type RefObject } from 'react'
import { createMenu, type Menu, type MenuEffect, type MenuEvent, type MenuState } from '@hayzo/headless/menu'
import { useAnchoredPosition, useFocusScope, useLayer, type Placement } from '../../behavior/overlay'
import { mergeProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import { buildMenuModel, menuView, reconcileChecked, type MenuEntryGroup, type MenuEntryItem, type MenuItem, type MenuLevel, type MenuRadioItem } from './model'
import { isTravellingTo, type SafeAreaPoint } from './safe-area'

export type MenuOpenChangeReason = 'trigger' | 'context-menu' | 'escape' | 'select' | 'tab' | 'outside' | 'blur' | 'programmatic'

export interface UseMenuOptions {
  /** Accessible name of the menu, e.g. «إجراءات الفاتورة». */
  label: string
  items: readonly MenuItem[]
  /** A plain item was chosen. Runs after the item's own `onSelect` and before the menu closes. */
  onSelect?: (key: string) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: { reason: MenuOpenChangeReason }) => void
  /** Choosing an item closes the menu. Default true. Space on a checkbox or radio item never closes it. */
  closeOnSelect?: boolean
  /** Id of the root menu element. Generated when omitted. */
  id?: string
  /** Direction of the surface. Default: the ExperienceScope's, else `rtl`. Components never pass it. */
  dir?: 'rtl' | 'ltr'
}

type DivProps = HTMLAttributes<HTMLElement> & { [data: `data-${string}`]: string | number | undefined }

export interface MenuController {
  readonly open: boolean
  /** The open menus, root first; empty while closed. Key each rendered menu by `parentKey`. */
  readonly levels: readonly MenuLevel[]
  readonly dir: 'rtl' | 'ltr'
  setOpen(open: boolean): void
  /** For the element with `role="menu"`. Give the root menu's `ref` through if you merge refs. */
  getMenuProps(level: MenuLevel): DivProps & { ref?: RefCallback<HTMLElement> }
  getItemProps(item: MenuEntryItem): DivProps
  /** For the elements that show an item's description and shortcut: they become its accessible description. */
  getItemDescriptionProps(item: MenuEntryItem): DivProps
  getItemShortcutProps(item: MenuEntryItem): DivProps
  getGroupProps(group: MenuEntryGroup): DivProps
  getGroupLabelProps(group: MenuEntryGroup): DivProps
  getSeparatorProps(): DivProps
  /** What useMenuTrigger, useContextMenuTrigger and useMenuPosition work with. Not for application code. */
  readonly internals: MenuInternals
}

export interface MenuInternals {
  readonly state: MenuState
  readonly rootId: string
  readonly trigger: RefObject<HTMLElement | null>
  readonly setTrigger: RefCallback<HTMLElement>
  /** Where focus goes back to after a context menu; a menu button takes it back itself. */
  readonly opener: RefObject<HTMLElement | null>
  /** True when presses on `trigger` belong to it (a button), so they are not "outside". */
  readonly triggerOwnsPress: RefObject<boolean>
  send(event: MenuEvent, reason?: 'trigger' | 'context-menu'): boolean
  menuElement(parentKey: string | null): HTMLElement | null
  itemElement(key: string): HTMLElement | null
}

/** How long a pointer may rest on a sibling inside the safe area before the sibling takes over. */
const SAFE_AREA_REST_MS = 300

/** The scope's direction, or null outside an ExperienceScope. The hook order is the same either way. */
function useScopeDirection(): 'rtl' | 'ltr' | null {
  try {
    return useExperience().direction
  } catch {
    return null
  }
}

const byId = (id: string) => (typeof document === 'undefined' ? null : document.getElementById(id))
const pointOf = (event: { clientX: number; clientY: number }): SafeAreaPoint => ({ x: event.clientX, y: event.clientY })
const keyEvent = (event: KeyboardEvent): MenuEvent => ({ type: 'key', key: event.key, shift: event.shiftKey, ctrl: event.ctrlKey, alt: event.altKey, meta: event.metaKey, composing: event.nativeEvent.isComposing })

export function useMenu(options: UseMenuOptions): MenuController {
  const { label, items, open: openProp, defaultOpen = false, closeOnSelect = true, id } = options
  const scopeDirection = useScopeDirection()
  const dir = options.dir ?? scopeDirection ?? 'rtl'
  const base = `hz-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
  const rootId = id ?? `${base}-menu`
  const model = useMemo(() => buildMenuModel(items), [items])

  // ---- The engine: created once, fed with the latest options, mirrored into React state after every event. ----
  const latest = useRef({ options, model })
  latest.current = { options, model }
  const onEffect = useRef<(effect: MenuEffect) => void>(() => {})
  const publish = useRef<() => void>(() => {})
  const [engine] = useState<Menu>(() =>
    createMenu({
      items: model.collection,
      dir,
      closeOnSelect,
      checkedKeys: reconcileChecked(model, new Set(), new Set()),
      now: () => performance.now(),
      scheduler: {
        setTimeout: (callback, ms) => window.setTimeout(() => { callback(); publish.current() }, ms),
        clearTimeout: (handle) => window.clearTimeout(handle as number),
      },
      onEffect: (effect) => onEffect.current(effect),
    }),
  )
  const [state, setState] = useState(engine.state)
  publish.current = () => setState(engine.state)

  const [rootPanel, setRootPanel] = useState<HTMLElement | null>(null)
  const rootPanelRef = useRef<HTMLElement | null>(null)
  rootPanelRef.current = rootPanel
  const trigger = useRef<HTMLElement | null>(null)
  const setTrigger = useCallback((element: HTMLElement | null) => void (trigger.current = element), [])
  const opener = useRef<HTMLElement | null>(null)
  const triggerOwnsPress = useRef(true)
  const pendingFocus = useRef<{ key: string | null; level: number } | null>(null)
  /** An item's own callback moved focus («إعادة تسمية» focuses a field): closing must not take it back. */
  const movedFocus = useRef(false)
  const returnedTo = useRef<HTMLElement | null>(null)
  const openReason = useRef<'trigger' | 'context-menu' | 'programmatic'>('programmatic')
  /** True while the engine is being brought in line with a prop: the owner already knows. */
  const silent = useRef(false)
  const pointer = useRef<{ apex: { key: string; point: SafeAreaPoint } | null; last: SafeAreaPoint | null; rest: number }>({ apex: null, last: null, rest: 0 })

  const itemId = (key: string) => `${base}-item-${latest.current.model.nodes.get(key)?.index ?? 'none'}`
  const menuId = (parentKey: string | null) => (parentKey === null ? rootId : `${itemId(parentKey)}-menu`)
  const menuElement = (parentKey: string | null) => byId(menuId(parentKey))
  const itemElement = (key: string) => byId(itemId(key))
  const isInside = (node: EventTarget | null) => node instanceof Node && [null, ...engine.state.path].some((parent) => menuElement(parent)?.contains(node))

  const stopResting = () => {
    window.clearTimeout(pointer.current.rest)
    pointer.current.rest = 0
  }

  const report = (callbacks: () => void) => {
    const before = document.activeElement
    callbacks()
    const after = document.activeElement
    if (after !== before && after !== null && after !== document.body) movedFocus.current = true
  }

  onEffect.current = (effect) => {
    const { options: current, model: now } = latest.current
    switch (effect.type) {
      case 'open':
        movedFocus.current = false
        if (!silent.current) current.onOpenChange?.(true, { reason: openReason.current })
        break
      case 'close':
        if (effect.scope === 'one') break
        stopResting()
        pointer.current.apex = pointer.current.last = null
        pendingFocus.current = null
        if (effect.reason === 'reopen') break
        // Tab: focus is put back on the opener and the key is let through, so the browser moves on from there — not
        // from the end of <body>, where the portal is. Outside press: a focusable target takes focus right after.
        if (effect.restoreFocus || effect.reason === 'tab' || effect.reason === 'outside') {
          const target = (triggerOwnsPress.current ? trigger : opener).current
          if (!(effect.reason === 'select' && movedFocus.current)) target?.focus({ preventScroll: true })
          returnedTo.current = target
        }
        if (!silent.current) current.onOpenChange?.(false, { reason: effect.reason as MenuOpenChangeReason })
        break
      case 'focus':
        pendingFocus.current = { key: effect.key, level: effect.level }
        break
      case 'select': {
        const source = now.nodes.get(effect.key)?.source
        report(() => {
          if (source && 'onSelect' in source) source.onSelect?.()
          current.onSelect?.(effect.key)
        })
        break
      }
      case 'checkedChange': {
        const source = now.nodes.get(effect.key)?.source
        if (source && 'onCheckedChange' in source) report(() => source.onCheckedChange?.(effect.checked))
        break
      }
      case 'radioChange': {
        const node = now.nodes.get(effect.key)
        if (node?.group) report(() => node.group?.onValueChange?.((node.source as MenuRadioItem).value))
        break
      }
    }
  }

  const send = useCallback(
    (event: MenuEvent, reason?: 'trigger' | 'context-menu') => {
      openReason.current = reason ?? 'programmatic'
      const { handled } = engine.send(event)
      setState(engine.state)
      return handled
    },
    [engine],
  )

  // ---- Props → engine. Before paint, and without reporting back what the owner just said. ----
  const known = useRef<ReadonlySet<string>>(new Set())
  const mounted = useRef(false)
  useLayoutEffect(() => {
    silent.current = true
    engine.update({ items: model.collection, dir, closeOnSelect })
    engine.send({ type: 'setChecked', keys: reconcileChecked(model, engine.state.checked, mounted.current ? known.current : new Set()) })
    known.current = new Set(model.nodes.keys())
    const want = openProp ?? (mounted.current ? engine.open : defaultOpen)
    mounted.current = true
    if (want !== engine.open) engine.send(want ? { type: 'open' } : { type: 'close' })
    silent.current = false
    setState(engine.state)
  }, [engine, model, dir, closeOnSelect, openProp, defaultOpen, state])

  useEffect(
    () => () => {
      engine.dispose()
      window.clearTimeout(pointer.current.rest)
    },
    [engine],
  )

  // ---- Focus and layers. The scope only takes the top place in the stack (a dialog below must not pull focus back). ----
  const active = state.open && rootPanel !== null
  useFocusScope(rootPanelRef, active, { contain: false, autoFocus: false, restoreFocus: false })
  useLayer(active, {
    element: () => rootPanelRef.current,
    ignore: () => [...engine.state.path.map(menuElement), triggerOwnsPress.current ? trigger.current : null],
    onEscape: () => void send({ type: 'key', key: 'Escape' }),
    onOutsidePress: () => void send({ type: 'outsidePress' }),
  })
  useEffect(() => {
    // The chosen action deleted the element focus had just gone back to: the trigger (or the area) is what is left.
    const returned = returnedTo.current
    returnedTo.current = null
    if (returned && !returned.isConnected && document.activeElement === document.body) trigger.current?.focus({ preventScroll: true })

    const target = pendingFocus.current
    if (!active || target === null) return
    const element = target.key === null ? menuElement([null, ...engine.state.path][target.level] ?? null) : itemElement(target.key)
    if (!element) return // its menu is not in the document yet: the commit that adds it runs this again
    pendingFocus.current = null
    if (document.activeElement !== element) element.focus({ preventScroll: true })
    if (target.key !== null) element.scrollIntoView?.({ block: 'nearest' })
  })

  // ---- Pointer ----
  const travelling = (level: number, point: SafeAreaPoint): boolean => {
    const { apex, last } = pointer.current
    const child = engine.state.path[level]
    if (child === undefined || apex === null || apex.key !== child) return false
    const submenu = menuElement(child)?.getBoundingClientRect()
    return submenu !== undefined && isTravellingTo(submenu, apex.point, last ?? apex.point, point)
  }
  const levelOf = (key: string) => {
    const layouts = latest.current.model.layouts
    return [null, ...engine.state.path].findIndex((parent) => layouts.get(parent)?.some((entry) => (entry.type === 'group' ? entry.keys.includes(key) : entry.type === 'item' && entry.key === key)))
  }
  const onItemPointerMove = (key: string, event: PointerEvent) => {
    if (event.pointerType === 'touch') return // a finger has no hover; its press opens a submenu at once
    const point = pointOf(event)
    const level = levelOf(key)
    const safe = engine.state.path[level] !== key && travelling(level, point)
    pointer.current.last = point
    stopResting()
    if (safe) {
      pointer.current.rest = window.setTimeout(() => void send({ type: 'pointerEnter', key }), SAFE_AREA_REST_MS)
      return
    }
    pointer.current.apex = { key, point }
    send({ type: 'pointerEnter', key })
  }

  const levels = useMemo(() => menuView(model, state, label), [model, state, label])

  const getMenuProps = (level: MenuLevel): ReturnType<MenuController['getMenuProps']> => ({
    ...(level.level === 0 ? { ref: setRootPanel } : {}),
    id: menuId(level.parentKey),
    role: 'menu',
    'aria-label': level.label,
    tabIndex: -1,
    onKeyDown: (event) => {
      if (event.defaultPrevented) return
      stopResting() // the keyboard has taken over: a pointer that rested on a sibling must not answer later
      // The key that opened the menu may still be held down: its repeat must not choose the first item.
      const held = event.repeat && (event.key === 'Enter' || event.key === ' ')
      if (!held && !send(keyEvent(event))) return
      event.preventDefault()
      event.stopPropagation()
    },
    onPointerLeave: (event) => {
      if (event.pointerType === 'touch' || isInside(event.relatedTarget) || travelling(level.level, pointOf(event))) return
      stopResting()
      send({ type: 'pointerLeave' })
    },
    onBlur: (event: FocusEvent) => {
      const to = event.relatedTarget
      if (to === null || isInside(to) || trigger.current?.contains(to as Node)) return
      send({ type: 'blur' })
    },
    // Also keeps the browser's own menu away when the key that opened this one reports `contextmenu` afterwards.
    onContextMenu: (event) => {
      event.preventDefault()
      event.stopPropagation()
    },
  })

  const getItemProps = (item: MenuEntryItem): DivProps => {
    const itemElementId = itemId(item.key)
    const described = [item.description ? `${itemElementId}-description` : '', item.shortcut ? `${itemElementId}-shortcut` : ''].filter(Boolean).join(' ')
    return {
      id: itemElementId,
      role: item.kind === 'checkbox' ? 'menuitemcheckbox' : item.kind === 'radio' ? 'menuitemradio' : 'menuitem',
      'aria-label': item.label,
      'aria-describedby': described || undefined,
      'aria-checked': item.checked ?? undefined,
      'aria-disabled': item.disabled || undefined,
      'aria-haspopup': item.hasSubmenu ? 'menu' : undefined,
      'aria-expanded': item.hasSubmenu ? item.expanded : undefined,
      'aria-controls': item.expanded ? menuId(item.key) : undefined,
      tabIndex: item.disabled ? undefined : -1,
      'data-active': item.active ? '' : undefined,
      'data-checked': item.checked ? '' : undefined,
      'data-disabled': item.disabled ? '' : undefined,
      'data-state': item.hasSubmenu ? (item.expanded ? 'open' : 'closed') : undefined,
      'data-tone': item.tone,
      onClick: (event: MouseEvent) => {
        if (event.defaultPrevented) return
        // A click without a pointer (a screen reader's "activate") must land inside the submenu it opens.
        if (event.detail === 0 && item.hasSubmenu && !item.disabled) {
          send({ type: 'pointerEnter', key: item.key })
          send({ type: 'key', key: 'Enter' })
        } else send({ type: 'press', key: item.key })
      },
      onPointerMove: (event: PointerEvent) => onItemPointerMove(item.key, event),
    }
  }

  return {
    open: state.open,
    levels,
    dir,
    setOpen: (next) => void (next !== engine.open && send(next ? { type: 'open' } : { type: 'close' })),
    getMenuProps,
    getItemProps,
    getItemDescriptionProps: (item) => ({ id: `${itemId(item.key)}-description` }),
    getItemShortcutProps: (item) => ({ id: `${itemId(item.key)}-shortcut`, dir: 'ltr' }),
    getGroupProps: (group) => ({ role: 'group', 'aria-labelledby': `${base}-group-${group.index}` }),
    getGroupLabelProps: (group) => ({ id: `${base}-group-${group.index}`, role: 'presentation' }),
    getSeparatorProps: () => ({ role: 'separator' }),
    internals: { state, rootId, trigger, setTrigger, opener, triggerOwnsPress, send, menuElement, itemElement },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Triggers
// ---------------------------------------------------------------------------------------------------------------

type TriggerProps = DivProps & { ref: RefCallback<HTMLElement> }

/** Menu button: click, Enter, Space and ArrowDown open on the first item, ArrowUp on the last. */
export function useMenuTrigger(menu: MenuController, { disabled = false }: { disabled?: boolean } = {}): { getTriggerProps(theirs?: HTMLAttributes<HTMLElement>): TriggerProps } {
  const { trigger, triggerOwnsPress, send, rootId } = menu.internals
  useLayoutEffect(() => {
    triggerOwnsPress.current = true
  })
  const blocked = (event: { currentTarget: EventTarget; target: EventTarget }) =>
    disabled || !trigger.current?.contains(event.target as Node) || trigger.current.getAttribute('aria-disabled') === 'true'
  return {
    getTriggerProps: (theirs) => ({
      ...mergeProps(theirs as Record<string, unknown> | undefined, {
        'aria-haspopup': 'menu' as const,
        'aria-expanded': menu.open,
        'aria-controls': menu.open ? rootId : undefined,
        'data-state': menu.open ? 'open' : 'closed',
        onClick: (event: MouseEvent) => {
          if (blocked(event)) return
          // detail 0: no pointer was involved (a screen reader, element.click()), so focus goes to the first item.
          send(event.detail === 0 && !menu.open ? { type: 'open' } : { type: 'toggle' }, 'trigger')
        },
        onKeyDown: (event: KeyboardEvent) => {
          if (blocked(event)) return
          if (event.repeat) {
            // Enter held on an item closes the menu; its repeats land here and would click the button open again.
            if (event.key === 'Enter' || event.key === ' ') event.preventDefault()
            return
          }
          if (send(keyEvent(event), 'trigger')) event.preventDefault()
        },
      }),
      ref: menu.internals.setTrigger,
    }),
  }
}

const LONG_PRESS_MS = 500
const LONG_PRESS_SLOP = 10
/** Text fields only: a row's checkbox belongs to the row's menu. */
const EDITABLE = `input${['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file', 'range', 'color'].map((type) => `:not([type="${type}" i])`).join('')}, textarea, [contenteditable]:not([contenteditable="false"])`
/** Presses an area is already timing: an area around it leaves them alone. */
const claimedPresses = new WeakSet<Event>()

/**
 * Context-menu area: right click and long press open at the pointer; Shift+F10 and the Menu key open at the focused
 * element, on the first item. Text fields inside the area keep the browser's own menu (paste, spelling).
 */
export function useContextMenuTrigger(menu: MenuController, { disabled = false }: { disabled?: boolean } = {}): { getAreaProps(theirs?: HTMLAttributes<HTMLElement>): TriggerProps } {
  const { trigger, opener, triggerOwnsPress, send } = menu.internals
  const press = useRef<{ timer: number; at: SafeAreaPoint; opened: boolean }>({ timer: 0, at: { x: 0, y: 0 }, opened: false })
  useLayoutEffect(() => {
    triggerOwnsPress.current = false
    opener.current ??= trigger.current
  })
  useEffect(() => () => window.clearTimeout(press.current.timer), [])

  // `contains`: events of a menu rendered inside the area arrive here through the React tree.
  const ignores = (event: { target: EventTarget; defaultPrevented: boolean }) => {
    const target = event.target as Element
    return disabled || event.defaultPrevented || !trigger.current?.contains(target) || target.closest(EDITABLE) !== null
  }
  const remember = () => {
    const focused = document.activeElement
    opener.current = focused instanceof HTMLElement && focused !== document.body && !focused.closest('[role="menu"]') ? focused : trigger.current
  }
  const atPointer = (point: SafeAreaPoint, pointerType?: string) => {
    remember()
    send({ type: 'contextMenu', ...point, ...(pointerType ? { pointerType } : {}) }, 'context-menu')
  }
  const atElement = (element: Element) => {
    remember()
    const box = element.getBoundingClientRect()
    // The reading-start corner under the element, kept inside the viewport when the element is larger than it.
    const x = Math.min(Math.max(menu.dir === 'rtl' ? box.right : box.left, 0), window.innerWidth)
    const y = Math.min(Math.max(box.bottom, 0), window.innerHeight)
    send({ type: 'open', focus: 'first', anchor: { kind: 'point', x, y } }, 'context-menu')
  }
  const cancel = () => window.clearTimeout(press.current.timer)

  return {
    getAreaProps: (theirs) => ({
      ...mergeProps(theirs as Record<string, unknown> | undefined, {
        'data-state': menu.open ? 'open' : 'closed',
        onContextMenu: (event: MouseEvent) => {
          if (ignores(event)) return
          cancel()
          event.preventDefault()
          if (press.current.opened) return // Android reports the same long press a second time
          const { pointerType } = event.nativeEvent as globalThis.PointerEvent
          const byKeyboard = event.button !== 2 && !event.ctrlKey && !pointerType
          if (byKeyboard) atElement(event.target as Element)
          else atPointer(pointOf(event), pointerType)
        },
        onKeyDown: (event: KeyboardEvent) => {
          if (ignores(event) || !(event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) return
          event.preventDefault()
          atElement(event.target as Element)
        },
        // iOS has no `contextmenu` event: the long press is timed here for every touch screen.
        onPointerDown: (event: PointerEvent) => {
          cancel()
          press.current.opened = false
          if (event.pointerType !== 'touch' || !event.isPrimary || claimedPresses.has(event.nativeEvent) || ignores(event)) return
          claimedPresses.add(event.nativeEvent)
          const at = pointOf(event)
          press.current.at = at
          press.current.timer = window.setTimeout(() => {
            press.current.opened = true
            atPointer(at, 'touch')
          }, LONG_PRESS_MS)
        },
        onPointerMove: (event: PointerEvent) => {
          if (Math.hypot(event.clientX - press.current.at.x, event.clientY - press.current.at.y) > LONG_PRESS_SLOP) cancel()
        },
        onPointerUp: cancel,
        onPointerCancel: cancel,
        // The click a touch screen may send when the finger lifts belongs to the long press, not to what is under it.
        onClickCapture: (event: MouseEvent) => {
          if (!press.current.opened || event.detail === 0 || !trigger.current?.contains(event.target as Node)) return
          press.current.opened = false
          event.preventDefault()
          event.stopPropagation()
        },
      }),
      ref: menu.internals.setTrigger,
    }),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Position
// ---------------------------------------------------------------------------------------------------------------

/** A zero-size element standing at a point, for the anchored-position primitive, which measures an element. */
function pointAnchor(x: number, y: number): Element {
  const element = document.createElement('span')
  element.getBoundingClientRect = () => ({ x, y, left: x, right: x, top: y, bottom: y, width: 0, height: 0 }) as DOMRect
  return element
}

export interface MenuPosition {
  /** Fixed position and maximum height, for the element with `role="menu"`. */
  readonly style: CSSProperties
  readonly placement: Placement
  /** False for the first commit, before anything was measured: keep the menu invisible until then. */
  readonly positioned: boolean
}

/**
 * Places one open menu: the root under its trigger or at the pointer, a submenu on the reading-end side of its item
 * (left in RTL), flipped when there is no room, and under its item when neither side has room (a phone).
 * Call it in the component that renders the menu, keyed by `level.parentKey`.
 */
export function useMenuPosition(menu: MenuController, level: MenuLevel, { placement = 'block-end-start', offset = 4 }: { placement?: Placement; offset?: number } = {}): MenuPosition {
  const { state, trigger, menuElement, itemElement } = menu.internals
  const { parentKey } = level
  const point = parentKey === null && state.anchor?.kind === 'point' ? state.anchor : null
  const virtual = useMemo(() => (point ? pointAnchor(point.x, point.y) : null), [point])
  const [stacked, setStacked] = useState(false)

  const lookup = useRef<() => Element | null>(() => null)
  lookup.current = () => virtual ?? (parentKey === null ? trigger.current : itemElement(parentKey))
  const panel = useRef<() => HTMLElement | null>(() => null)
  panel.current = () => menuElement(parentKey)
  const [refs] = useState(() => ({
    anchor: { get current() { return lookup.current() } } as RefObject<Element | null>,
    floating: { get current() { return panel.current() } } as RefObject<HTMLElement | null>,
  }))

  const wanted: Placement = parentKey === null ? placement : stacked ? 'block-end-end' : 'inline-end-start'
  const { position, style, update } = useAnchoredPosition(refs.anchor, refs.floating, { placement: wanted, dir: menu.dir, offset: point ? 0 : parentKey === null ? offset : 2, maxHeight: Infinity })
  useLayoutEffect(() => update(), [virtual, update])
  useLayoutEffect(() => {
    if (parentKey === null || stacked || !position) return
    const width = panel.current()?.getBoundingClientRect().width ?? 0
    if (width > position.availableWidth) setStacked(true)
  }, [parentKey, stacked, position])

  return { style: { position: 'fixed', ...style }, placement: position?.placement ?? wanted, positioned: position !== null }
}
