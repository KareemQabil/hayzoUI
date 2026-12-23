/**
 * Menu engine — the state machine behind DropdownMenu and ContextMenu.
 *
 * A pure reducer: (state, event, ctx) → { state, effects, handled }. No DOM, no timers; direction and
 * clock are parameters, and hover-intent delays are `startTimer` / `cancelTimer` effects that a binding
 * (or `createMenu` with an injected scheduler) performs and answers with a `timer` event.
 *
 * Submenus are a PATH of open submenu-trigger keys. Arrow keys are LOGICAL: the inline-end arrow opens a
 * submenu and the inline-start arrow closes it, so in RTL ArrowLeft opens and ArrowRight closes. The
 * mapping comes from the keyboard engine; typeahead from the typeahead engine; items live in a Collection.
 *
 * Pattern: WAI-ARIA APG "Menu and Menubar" (menu part) and "Menu Button". Differences are in README.md.
 * Evidence level: unit-verified only.
 */
import { CollectionError, createCollection, type Collection, type CollectionItem } from '../collection/index'
import { listKeyAction, type Dir, type KeyInput, type ListMove } from '../keyboard/index'
import { DEFAULT_TYPEAHEAD_TIMEOUT_MS } from '../typeahead/index'
import { EngineInputError, isCollection } from '../listbox/model'
import {
  EMPTY_TYPEAHEAD,
  createLogicalClock,
  createTypeaheadMatcher,
  extendsLogicalBuffer,
  isTextKey,
  typeaheadActive,
  typeaheadStep,
  type TypeaheadBuffer,
  type TypeaheadMatcher,
} from '../listbox/typeahead-buffer'

export { EngineInputError } from '../listbox/model'
export type { EngineInputErrorCode } from '../listbox/model'
export type { Dir }

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export type MenuItemKind = 'item' | 'checkbox' | 'radio' | 'separator' | 'label'

/** The `value` of a menu collection item. An item with `children` is a submenu trigger. */
export interface MenuItemData {
  /** Default 'item'. Separators and labels are never focusable. */
  readonly kind?: MenuItemKind
  /** Initial checked state of a checkbox or radio item. */
  readonly checked?: boolean
  /** Radio items of one menu that share this name form a group. Default: one unnamed group per menu. */
  readonly radioGroup?: string
  /** Overrides the close-after-activation rule for this item. */
  readonly closeOnSelect?: boolean
}

export type MenuCollection = Collection<MenuItemData | undefined>

/** What `createMenu` accepts for one item: a label (also its key) or a description. */
export type MenuItemInput =
  | string
  | {
      /** Default: `textValue`. Separators get a generated key. */
      readonly key?: string
      readonly textValue?: string
      readonly kind?: MenuItemKind
      readonly disabled?: boolean
      readonly checked?: boolean
      readonly radioGroup?: string
      readonly closeOnSelect?: boolean
      /** Submenu items. */
      readonly children?: readonly MenuItemInput[]
    }

/** Build a menu collection from the friendly item shape, or pass an existing collection through. */
export function toMenuCollection(items: readonly MenuItemInput[] | MenuCollection): MenuCollection {
  if (isCollection(items)) return items as MenuCollection
  if (!Array.isArray(items)) {
    throw new EngineInputError(
      'INVALID_ITEM',
      'Expected "items" to be an array or a Collection. Fix: pass items: [\'نسخ\', \'لصق\'].',
      'المتوقَّع أن تكون "items" مصفوفة أو Collection. الحل: مرِّر items: [\'نسخ\', \'لصق\'].',
    )
  }
  let separators = 0
  const convert = (input: MenuItemInput): CollectionItem<MenuItemData | undefined> => {
    if (typeof input === 'string') return { key: input, textValue: input, value: undefined }
    if (input === null || typeof input !== 'object') {
      throw new EngineInputError(
        'INVALID_ITEM',
        'A menu item must be a string or an object. Fix: pass \'نسخ\' or { key: \'copy\', textValue: \'نسخ\' }.',
        'عنصر القائمة يجب أن يكون نصًّا أو كائنًا. الحل: مرِّر «نسخ» أو { key: \'copy\', textValue: \'نسخ\' }.',
      )
    }
    const kind = input.kind ?? 'item'
    const passive = kind === 'separator' || kind === 'label'
    let key = input.key ?? input.textValue
    if (key === undefined && kind === 'separator') key = `separator-${++separators}`
    if (typeof key !== 'string' || key === '') {
      throw new EngineInputError(
        'INVALID_ITEM',
        'A menu item needs a "key" or a "textValue". Fix: { key: \'copy\', textValue: \'نسخ\' }.',
        'عنصر القائمة يحتاج "key" أو "textValue". الحل: { key: \'copy\', textValue: \'نسخ\' }.',
      )
    }
    if (input.children !== undefined && kind !== 'item') {
      throw new EngineInputError(
        'INVALID_OPTION',
        `Item "${key}" is a ${kind} and cannot have children. Fix: only kind 'item' opens a submenu; move the children under a plain item.`,
        `العنصر «${key}» من النوع ${kind} ولا يقبل عناصر فرعية. الحل: النوع 'item' وحده يفتح قائمة فرعية؛ انقل العناصر الفرعية تحت عنصر عادي.`,
        key,
      )
    }
    const data: { kind?: MenuItemKind; checked?: boolean; radioGroup?: string; closeOnSelect?: boolean } = {}
    if (input.kind !== undefined) data.kind = input.kind
    if (input.checked !== undefined) data.checked = input.checked
    if (input.radioGroup !== undefined) data.radioGroup = input.radioGroup
    if (input.closeOnSelect !== undefined) data.closeOnSelect = input.closeOnSelect
    const item: CollectionItem<MenuItemData | undefined> = {
      key,
      textValue: input.textValue ?? (passive ? '' : key),
      value: data,
    }
    if (input.disabled !== undefined) item.disabled = input.disabled
    if (input.children !== undefined) item.children = input.children.map(convert)
    return item
  }
  try {
    return createCollection(items.map(convert))
  } catch (error) {
    if (error instanceof CollectionError) {
      throw new EngineInputError(
        error.code === 'DUPLICATE_KEY' ? 'DUPLICATE_KEY' : 'INVALID_ITEM',
        `${error.code === 'DUPLICATE_KEY' ? `Two menu items share the key "${error.key}"` : 'Invalid menu item'}. Fix: give every item, in every submenu, a unique non-empty "key".`,
        `${error.code === 'DUPLICATE_KEY' ? `عنصران في القائمة لهما المفتاح نفسه «${error.key}»` : 'عنصر قائمة غير صالح'}. الحل: أعطِ كل عنصر، في كل قائمة فرعية، "key" فريدًا غير فارغ.`,
        error.key,
      )
    }
    throw error
  }
}

// ---------------------------------------------------------------------------
// Derived model (memoised per collection)
// ---------------------------------------------------------------------------

interface Node {
  readonly key: string
  /** Key of the submenu trigger this item lives under; null at the root. */
  readonly parent: string | null
  readonly kind: MenuItemKind
  readonly textValue: string
  readonly disabled: boolean
  readonly hasSubmenu: boolean
  /** Internal id of the radio group (scoped to the item's menu); null when not a radio item. */
  readonly group: string | null
  readonly groupName: string
  readonly closeOnSelect: boolean | undefined
  readonly initiallyChecked: boolean
}

interface Level {
  /** Every item of this menu, in document order. */
  readonly keys: readonly string[]
  /** Items that can be active: enabled and neither separator nor label. */
  readonly focusable: readonly string[]
  readonly focusableSet: ReadonlySet<string>
  readonly typeahead: TypeaheadMatcher
}

interface MenuModel {
  readonly nodes: ReadonlyMap<string, Node>
  readonly levels: ReadonlyMap<string | null, Level>
  readonly groups: ReadonlyMap<string, readonly string[]>
}

const modelCache = new WeakMap<object, { disabledKeys: ReadonlySet<string> | undefined; model: MenuModel }>()

const KINDS: ReadonlySet<string> = new Set(['item', 'checkbox', 'radio', 'separator', 'label'])

function getModel(collection: MenuCollection, disabledKeys: ReadonlySet<string> | undefined): MenuModel {
  const hit = modelCache.get(collection)
  if (hit !== undefined && hit.disabledKeys === disabledKeys) return hit.model

  const nodes = new Map<string, Node>()
  const levels = new Map<string | null, Level>()
  const groups = new Map<string, string[]>()

  const walk = (items: readonly CollectionItem<MenuItemData | undefined>[], parent: string | null, inherited: boolean): void => {
    const keys: string[] = []
    const focusable: string[] = []
    for (const item of items) {
      const data: MenuItemData = item.value !== null && typeof item.value === 'object' ? item.value : {}
      const hasSubmenu = item.children !== undefined
      // An item with children is always a submenu trigger, whatever kind it claims.
      const kind: MenuItemKind = hasSubmenu || data.kind === undefined || !KINDS.has(data.kind) ? 'item' : data.kind
      const disabled = inherited || item.disabled === true || (disabledKeys !== undefined && disabledKeys.has(item.key))
      const groupName = kind === 'radio' ? (data.radioGroup ?? '') : ''
      const group = kind === 'radio' ? `${parent ?? ''}\u0000${groupName}` : null
      nodes.set(item.key, {
        key: item.key,
        parent,
        kind,
        textValue: item.textValue,
        disabled,
        hasSubmenu,
        group,
        groupName,
        closeOnSelect: data.closeOnSelect,
        initiallyChecked: (kind === 'checkbox' || kind === 'radio') && data.checked === true,
      })
      keys.push(item.key)
      if (!disabled && kind !== 'separator' && kind !== 'label') focusable.push(item.key)
      if (group !== null) {
        const members = groups.get(group)
        if (members === undefined) groups.set(group, [item.key])
        else members.push(item.key)
      }
      if (item.children !== undefined) walk(item.children, item.key, disabled)
    }
    let matcher: TypeaheadMatcher | null = null
    levels.set(parent, {
      keys,
      focusable,
      focusableSet: new Set(focusable),
      typeahead: (buffer, from) => {
        if (matcher === null) matcher = createTypeaheadMatcher(focusable, (key) => nodes.get(key)?.textValue ?? '')
        return matcher(buffer, from)
      },
    })
  }
  walk(collection.items, null, false)

  const model: MenuModel = { nodes, levels, groups }
  modelCache.set(collection, { disabledKeys, model })
  return model
}

/** The path of open submenus needed for the menu under `parent` to be visible. */
function chainOf(parent: string | null, model: MenuModel): string[] {
  const chain: string[] = []
  let at = parent
  while (at !== null) {
    chain.push(at)
    at = model.nodes.get(at)?.parent ?? null
  }
  return chain.reverse()
}

function isPrefix(chain: readonly string[], path: readonly string[]): boolean {
  if (chain.length > path.length) return false
  for (let i = 0; i < chain.length; i++) if (chain[i] !== path[i]) return false
  return true
}

function samePath(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && isPrefix(a, b)
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Where the root menu is positioned. The engine stores it and hands it back; it never does geometry.
 * A point is in whatever coordinate space the binding uses (physical pixels: x does not flip in RTL).
 */
export type MenuAnchor =
  | { readonly kind: 'trigger' }
  | { readonly kind: 'point'; readonly x: number; readonly y: number; readonly pointerType?: string }

export interface MenuTimer {
  /** 'open': open the submenu of `key` after the hover delay. 'close': close the open submenu `key`. */
  readonly purpose: 'open' | 'close'
  readonly key: string
  readonly token: number
}

export interface MenuState {
  readonly open: boolean
  /** Keys of the submenu triggers whose submenus are open, outermost first. [] means only the root menu. */
  readonly path: readonly string[]
  /** The focused item, in any open menu. null means the menu surface itself has focus. Never disabled. */
  readonly activeKey: string | null
  /** Checked checkbox and radio items. */
  readonly checked: ReadonlySet<string>
  readonly typeahead: TypeaheadBuffer
  /** The one hover-intent timer that may be running. */
  readonly timer: MenuTimer | null
  /** The last timer token issued. Tokens only grow. */
  readonly timerSeq: number
  /** Positioning input of the root menu while open; null while closed. */
  readonly anchor: MenuAnchor | null
}

export interface MenuContext {
  collection: MenuCollection
  /** Direction of the surface. Decides which horizontal arrow opens a submenu. Never guessed. */
  dir: Dir
  /** Clock in milliseconds. Read at most once per event, and only for typeahead. */
  now: () => number
  /** Extra disabled keys, on top of each item's own `disabled`. */
  disabledKeys?: ReadonlySet<string>
  /** Arrow keys wrap inside a menu. Default true (APG). */
  wrap?: boolean
  /** Items moved by PageUp / PageDown. Default 10. */
  pageSize?: number
  /** Hover delay before a submenu opens. Default 100. Zero or less opens at once. */
  submenuOpenDelayMs?: number
  /** Delay before an open submenu closes after the pointer moves to a sibling item. Default 300. */
  submenuCloseDelayMs?: number
  /** Default 500 (the typeahead engine's default). */
  typeaheadTimeoutMs?: number
  /** Escape closes the menu that has focus ('one', default, APG) or the whole tree ('all'). */
  escape?: 'one' | 'all'
  /** Activating an item closes the whole menu. Default true. An item's own `closeOnSelect` wins. */
  closeOnSelect?: boolean
  /** While closed, ArrowDown / Enter / Space / ArrowUp open the menu (menu button). Default true. */
  triggerKeys?: boolean
}

export interface MenuKeyEvent extends KeyInput {
  type: 'key'
  /** `KeyboardEvent.isComposing`. A key pressed during an IME composition is not ours. */
  composing?: boolean
}

export type MenuCloseReason =
  | 'escape'
  | 'select'
  | 'tab'
  | 'outside'
  | 'blur'
  | 'trigger'
  | 'inline-start'
  | 'navigate'
  | 'pointer'
  | 'reopen'
  | 'programmatic'

export type MenuEvent =
  | MenuKeyEvent
  /** Committed text for typeahead that did not arrive as a key (IME commit). */
  | { type: 'text'; text: string }
  | { type: 'open'; focus?: 'first' | 'last' | 'none'; anchor?: MenuAnchor }
  /** Open at a point (right click, long press, the context-menu key). Re-opens at the new point when already open. */
  | { type: 'contextMenu'; x: number; y: number; pointerType?: string }
  | { type: 'close'; reason?: MenuCloseReason }
  /** Click on the menu button. */
  | { type: 'toggle' }
  /**
   * The pointer is over an item. `safe: true` means "the pointer is travelling toward the open submenu"
   * (the binding's safe-triangle test): the event is then ignored so the submenu does not close.
   */
  | { type: 'pointerEnter'; key: string; safe?: boolean }
  /** The pointer left every menu surface. */
  | { type: 'pointerLeave' }
  | { type: 'press'; key: string }
  /** A timer started by a `startTimer` effect fired. Stale tokens are ignored. */
  | { type: 'timer'; token: number }
  | { type: 'outsidePress' }
  | { type: 'blur' }
  /** Controlled sync of checked items. Emits no change effects. */
  | { type: 'setChecked'; keys: readonly string[] }
  /** The collection or context changed: repair the state against it. */
  | { type: 'sync' }

export type MenuEffect =
  /** The root menu opened. `anchor` is the positioning input, passed through untouched. */
  | { type: 'open'; anchor: MenuAnchor; focus: 'first' | 'last' | 'none' }
  /** Close-all: the whole tree closed. `restoreFocus` says whether focus goes back to the trigger. */
  | { type: 'close'; scope: 'all'; reason: MenuCloseReason; restoreFocus: boolean }
  /** Close-one: the submenu of `key` closed; the menus above it stay open. */
  | { type: 'close'; scope: 'one'; key: string; reason: MenuCloseReason }
  | { type: 'openSubmenu'; key: string; via: 'keyboard' | 'pointer' }
  /** Move DOM focus to `key`, or to the menu surface at `level` (0 = root) when `key` is null. */
  | { type: 'focus'; key: string | null; level: number }
  /** Keyboard-originated move: bring the item into view. */
  | { type: 'scrollIntoView'; key: string }
  /** A plain item was chosen. */
  | { type: 'select'; key: string }
  | { type: 'checkedChange'; key: string; checked: boolean }
  /** `key` became the checked item of radio group `group` (the group's name; '' when unnamed). */
  | { type: 'radioChange'; group: string; key: string }
  /** Start a timer of `ms` milliseconds and answer with `{ type: 'timer', token }`. */
  | { type: 'startTimer'; token: number; ms: number; purpose: 'open' | 'close' }
  | { type: 'cancelTimer'; token: number }

export interface MenuResult {
  readonly state: MenuState
  readonly effects: readonly MenuEffect[]
  /** True when the event was consumed (the binding calls preventDefault). False means "not ours". */
  readonly handled: boolean
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

interface Settings {
  wrap: boolean
  pageSize: number
  openDelay: number
  closeDelay: number
  timeoutMs: number
}

function delay(n: number | undefined, fallback: number): number {
  return typeof n === 'number' && !Number.isNaN(n) ? Math.max(0, n) : fallback
}

function settings(ctx: MenuContext): Settings {
  const page = ctx.pageSize
  return {
    wrap: ctx.wrap !== false,
    pageSize: typeof page === 'number' && Number.isFinite(page) && page >= 1 ? Math.floor(page) : 10,
    openDelay: delay(ctx.submenuOpenDelayMs, 100),
    closeDelay: delay(ctx.submenuCloseDelayMs, 300),
    timeoutMs: delay(ctx.typeaheadTimeoutMs, DEFAULT_TYPEAHEAD_TIMEOUT_MS),
  }
}

interface Draft {
  open: boolean
  path: readonly string[]
  activeKey: string | null
  checked: ReadonlySet<string>
  typeahead: TypeaheadBuffer
  timer: MenuTimer | null
  timerSeq: number
  anchor: MenuAnchor | null

  openFocus: 'first' | 'last' | 'none'
  closeReason: MenuCloseReason
  restoreFocus: boolean
  via: 'keyboard' | 'pointer'
  scroll: boolean
  /** The root was closed and opened again by this event (context menu at a new point). */
  reopened: boolean
  /** The running timer fired: it needs no cancel. */
  timerFired: boolean
  handled: boolean
  extra: MenuEffect[]
}

const TRIGGER_ANCHOR: MenuAnchor = Object.freeze({ kind: 'trigger' })
const NO_PATH: readonly string[] = Object.freeze([])

function closeAll(d: Draft, reason: MenuCloseReason, restoreFocus: boolean): void {
  if (d.open) {
    d.closeReason = reason
    d.restoreFocus = restoreFocus
  }
  d.open = false
  d.path = NO_PATH
  d.activeKey = null
  d.timer = null
  d.typeahead = EMPTY_TYPEAHEAD
  d.anchor = null
}

function openRoot(d: Draft, focus: 'first' | 'last' | 'none', anchor: MenuAnchor, model: MenuModel): void {
  if (d.open) d.reopened = true
  const root = model.levels.get(null)
  const keys = root === undefined ? [] : root.focusable
  d.open = true
  d.path = NO_PATH
  d.timer = null
  d.typeahead = EMPTY_TYPEAHEAD
  d.anchor = anchor
  d.openFocus = focus
  d.activeKey = focus === 'first' ? (keys[0] ?? null) : focus === 'last' ? (keys[keys.length - 1] ?? null) : null
  d.scroll = true
}

/** The menu that keyboard input goes to: the active item's menu, else the deepest open one. */
function focusParent(d: Draft, model: MenuModel): string | null {
  if (d.activeKey !== null) return model.nodes.get(d.activeKey)?.parent ?? null
  return d.path[d.path.length - 1] ?? null
}

function levelTarget(move: Exclude<ListMove, null>, active: string | null, level: Level, s: Settings): string | null {
  const keys = level.focusable
  const count = keys.length
  if (count === 0) return null
  const at = active === null ? -1 : keys.indexOf(active)
  let next: number
  switch (move) {
    case 'first':
      next = 0
      break
    case 'last':
      next = count - 1
      break
    case 'next':
      next = at < 0 ? 0 : at + 1 < count ? at + 1 : s.wrap ? 0 : at
      break
    case 'prev':
      next = at < 0 ? count - 1 : at > 0 ? at - 1 : s.wrap ? count - 1 : at
      break
    case 'pageNext':
      next = at < 0 ? 0 : Math.min(count - 1, at + s.pageSize)
      break
    case 'pagePrev':
      next = at < 0 ? count - 1 : Math.max(0, at - s.pageSize)
      break
  }
  return keys[next] ?? null
}

function openSubmenu(d: Draft, node: Node, via: 'keyboard' | 'pointer', model: MenuModel): void {
  d.path = [...chainOf(node.parent, model), node.key]
  d.via = via
  // A sibling submenu that this one replaces closes for the same reason this one opens.
  d.closeReason = via === 'keyboard' ? 'navigate' : 'pointer'
  d.timer = null
  if (via === 'keyboard') {
    d.activeKey = model.levels.get(node.key)?.focusable[0] ?? null
    d.scroll = true
  } else d.activeKey = node.key
}

function setChecked(d: Draft, node: Node, model: MenuModel): void {
  if (node.kind === 'checkbox') {
    const next = new Set(d.checked)
    const checked = !next.has(node.key)
    if (checked) next.add(node.key)
    else next.delete(node.key)
    d.checked = next
    d.extra.push({ type: 'checkedChange', key: node.key, checked })
    return
  }
  if (node.kind === 'radio' && node.group !== null && !d.checked.has(node.key)) {
    const next = new Set(d.checked)
    for (const member of model.groups.get(node.group) ?? []) next.delete(member)
    next.add(node.key)
    d.checked = next
    d.extra.push({ type: 'radioChange', group: node.groupName, key: node.key })
  }
}

function activate(d: Draft, key: string, how: 'enter' | 'space' | 'press', model: MenuModel, ctx: MenuContext): void {
  const node = model.nodes.get(key)
  if (node === undefined || node.disabled || node.kind === 'separator' || node.kind === 'label') return
  d.handled = true
  d.typeahead = EMPTY_TYPEAHEAD
  if (node.hasSubmenu) {
    openSubmenu(d, node, how === 'press' ? 'pointer' : 'keyboard', model)
    return
  }
  let close: boolean
  if (node.kind === 'item') {
    d.extra.push({ type: 'select', key })
    close = node.closeOnSelect ?? ctx.closeOnSelect ?? true
  } else {
    setChecked(d, node, model)
    // APG: Enter changes the state and closes; Space changes the state and keeps the menu open.
    close = node.closeOnSelect ?? (how === 'space' ? false : (ctx.closeOnSelect ?? true))
  }
  if (close) closeAll(d, 'select', true)
  else {
    d.activeKey = key
    d.timer = null
  }
}

function typeText(d: Draft, text: string, now: number, model: MenuModel, s: Settings): void {
  const step = typeaheadStep(d.typeahead, text, now, s.timeoutMs)
  d.typeahead = step.buffer
  d.handled = true
  if (step.ignored) return
  const parent = focusParent(d, model)
  const level = model.levels.get(parent)
  if (level === undefined) return
  const from = d.activeKey !== null && level.focusableSet.has(d.activeKey) ? d.activeKey : null
  const hit = level.typeahead(step.buffer.text, from)
  if (hit === null) return
  if (!samePath(d.path, chainOf(parent, model))) {
    d.path = chainOf(parent, model)
    d.closeReason = 'navigate'
  }
  d.activeKey = hit
  d.scroll = true
}

function onKey(d: Draft, e: MenuKeyEvent, model: MenuModel, ctx: MenuContext, s: Settings): void {
  if (e.composing === true) return
  const chord = e.ctrl === true || e.meta === true
  const alt = e.alt === true

  if (!d.open) {
    if (ctx.triggerKeys === false || chord || alt) return
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      d.handled = true
      openRoot(d, 'first', TRIGGER_ANCHOR, model)
    } else if (e.key === 'ArrowUp') {
      d.handled = true
      openRoot(d, 'last', TRIGGER_ANCHOR, model)
    }
    return
  }

  const parent = focusParent(d, model)
  const level = model.levels.get(parent)
  if (level === undefined) return

  // Up/Down/Home/End/PageUp/PageDown inside the focused menu. Submenus below it close.
  const moveKey = listKeyAction(e, { orientation: 'vertical', dir: ctx.dir })
  if (moveKey !== null) {
    d.handled = true
    d.timer = null
    d.typeahead = EMPTY_TYPEAHEAD
    d.path = chainOf(parent, model)
    d.closeReason = 'navigate'
    const from = d.activeKey !== null && level.focusableSet.has(d.activeKey) ? d.activeKey : null
    d.activeKey = levelTarget(moveKey, from, level, s)
    d.scroll = true
    return
  }

  // The horizontal arrows, read logically: 'next' is the inline-end arrow, 'prev' the inline-start arrow.
  const inline = listKeyAction(e, { orientation: 'horizontal', dir: ctx.dir })
  if (inline === 'next') {
    const node = d.activeKey === null ? undefined : model.nodes.get(d.activeKey)
    if (node !== undefined && node.hasSubmenu && !node.disabled) {
      d.handled = true
      d.typeahead = EMPTY_TYPEAHEAD
      openSubmenu(d, node, 'keyboard', model)
    }
    // Otherwise not ours: a menubar moves to the next menu on this key.
    return
  }
  if (inline === 'prev') {
    if (parent !== null) {
      d.handled = true
      d.timer = null
      d.typeahead = EMPTY_TYPEAHEAD
      d.path = chainOf(model.nodes.get(parent)?.parent ?? null, model)
      d.closeReason = 'inline-start'
      d.activeKey = parent
      d.scroll = true
    }
    return
  }

  if (e.key === 'Tab') {
    // Focus is leaving: close everything and let the key through.
    closeAll(d, 'tab', false)
    return
  }
  if (chord || alt) return

  if (e.key === 'Escape') {
    d.handled = true
    if (ctx.escape === 'all' || parent === null) {
      closeAll(d, 'escape', true)
      return
    }
    d.timer = null
    d.typeahead = EMPTY_TYPEAHEAD
    d.path = chainOf(model.nodes.get(parent)?.parent ?? null, model)
    d.closeReason = 'escape'
    d.activeKey = parent
    d.scroll = true
    return
  }

  if (e.key === ' ') {
    // A space continues a typeahead in progress («حفظ باسم»); otherwise it activates.
    if (d.typeahead.text !== '') {
      const now = ctx.now()
      if (typeaheadActive(d.typeahead, now, s.timeoutMs)) {
        typeText(d, ' ', now, model, s)
        return
      }
    }
    d.handled = true
    d.typeahead = EMPTY_TYPEAHEAD
    if (d.activeKey !== null) activate(d, d.activeKey, 'space', model, ctx)
    return
  }

  if (e.key === 'Enter') {
    d.handled = true
    d.typeahead = EMPTY_TYPEAHEAD
    if (d.activeKey !== null) activate(d, d.activeKey, 'enter', model, ctx)
    return
  }

  if (isTextKey(e.key)) typeText(d, e.key, ctx.now(), model, s)
}

function schedule(d: Draft, purpose: 'open' | 'close', key: string): void {
  if (d.timer !== null && d.timer.purpose === purpose && d.timer.key === key) return
  d.timerSeq += 1
  d.timer = { purpose, key, token: d.timerSeq }
}

function onPointerEnter(d: Draft, key: string, safe: boolean, model: MenuModel, s: Settings): void {
  const node = model.nodes.get(key)
  if (!d.open || node === undefined || node.kind === 'separator' || node.kind === 'label') return
  const chain = chainOf(node.parent, model)
  if (!isPrefix(chain, d.path)) return
  const openChild = d.path[chain.length]
  // Safe-triangle hook: the pointer is crossing sibling items on its way into the open submenu.
  if (safe && openChild !== undefined && openChild !== key) return

  if (node.disabled) {
    if (d.activeKey !== null && model.nodes.get(d.activeKey)?.parent === node.parent) d.activeKey = null
    if (d.timer !== null && d.timer.purpose === 'open') d.timer = null
    if (openChild !== undefined) closeChildLater(d, openChild, chain, s)
    return
  }

  d.activeKey = key
  if (node.hasSubmenu) {
    if (openChild === key) {
      d.timer = null
      return
    }
    if (s.openDelay <= 0) {
      d.path = [...chain, key]
      d.via = 'pointer'
      d.closeReason = 'pointer'
      d.timer = null
    } else schedule(d, 'open', key)
    return
  }
  if (openChild !== undefined) closeChildLater(d, openChild, chain, s)
  else d.timer = null
}

function closeChildLater(d: Draft, openChild: string, chain: readonly string[], s: Settings): void {
  if (s.closeDelay <= 0) {
    d.path = chain
    d.closeReason = 'pointer'
    d.timer = null
  } else schedule(d, 'close', openChild)
}

function onTimer(d: Draft, token: number, model: MenuModel): void {
  const timer = d.timer
  if (timer === null || timer.token !== token) return
  d.timer = null
  d.timerFired = true
  d.handled = true
  d.closeReason = 'pointer'
  if (timer.purpose === 'open') {
    const node = model.nodes.get(timer.key)
    if (node === undefined) return
    d.path = [...chainOf(node.parent, model), node.key]
    d.via = 'pointer'
    return
  }
  const at = d.path.indexOf(timer.key)
  if (at >= 0) d.path = d.path.slice(0, at)
}

/**
 * Checked keys against the current items: a key whose item is no longer a checkbox or radio item is
 * dropped, and a radio group keeps one checked item (the most recently checked). A key whose item is gone
 * is remembered, as a listbox remembers a selected key. Silent: the items changed, the user did nothing.
 */
function repairChecked(d: Draft, model: MenuModel): void {
  const seen = new Set<string>()
  let valid = true
  for (const key of d.checked) {
    const node = model.nodes.get(key)
    if (node === undefined) continue
    if ((node.kind !== 'checkbox' && node.kind !== 'radio') || (node.group !== null && seen.has(node.group))) {
      valid = false
      break
    }
    if (node.group !== null) seen.add(node.group)
  }
  if (valid) return
  const next = new Set<string>()
  for (const key of d.checked) {
    const node = model.nodes.get(key)
    if (node !== undefined) {
      if (node.kind !== 'checkbox' && node.kind !== 'radio') continue
      if (node.group !== null) for (const member of model.groups.get(node.group) ?? []) next.delete(member)
    }
    next.add(key)
  }
  d.checked = next
}

/** Bring a state into a shape that is valid for this context. Returns the draft fields. */
function repair(d: Draft, model: MenuModel): void {
  if (!d.open) {
    d.path = NO_PATH
    d.activeKey = null
    d.timer = null
    d.anchor = null
    return
  }
  let valid = 0
  for (; valid < d.path.length; valid++) {
    const key = d.path[valid]
    const node = key === undefined ? undefined : model.nodes.get(key)
    const expectedParent = valid === 0 ? null : (d.path[valid - 1] ?? null)
    if (node === undefined || !node.hasSubmenu || node.disabled || node.parent !== expectedParent) break
  }
  if (valid < d.path.length) {
    d.path = d.path.slice(0, valid)
    d.closeReason = 'programmatic'
  }
  if (d.activeKey !== null) {
    const node = model.nodes.get(d.activeKey)
    const level = node === undefined ? undefined : model.levels.get(node.parent)
    if (node === undefined || level === undefined || !level.focusableSet.has(node.key) || !isPrefix(chainOf(node.parent, model), d.path)) {
      d.activeKey = null
    }
  }
  if (d.timer !== null) {
    const node = model.nodes.get(d.timer.key)
    let ok = node !== undefined
    if (node !== undefined && d.timer.purpose === 'open') {
      ok = node.hasSubmenu && !node.disabled && isPrefix(chainOf(node.parent, model), d.path) && !d.path.includes(node.key)
    } else if (node !== undefined) ok = d.path.includes(node.key)
    if (!ok) d.timer = null
  }
}

function levelOf(key: string | null, path: readonly string[], model: MenuModel): number {
  if (key === null) return path.length
  return chainOf(model.nodes.get(key)?.parent ?? null, model).length
}

function finish(previous: MenuState, d: Draft, model: MenuModel, s: Settings): MenuResult {
  repair(d, model)

  const effects: MenuEffect[] = []
  const path = samePath(d.path, previous.path) ? previous.path : d.path
  const timerChanged = (d.timer?.token ?? 0) !== (previous.timer?.token ?? 0)

  if (previous.timer !== null && timerChanged && !d.timerFired) effects.push({ type: 'cancelTimer', token: previous.timer.token })
  for (const effect of d.extra) effects.push(effect)

  const opened = d.open && (!previous.open || d.reopened)
  if (previous.open && (!d.open || d.reopened)) {
    effects.push({
      type: 'close',
      scope: 'all',
      reason: d.reopened ? 'reopen' : d.closeReason,
      restoreFocus: d.reopened ? false : d.restoreFocus,
    })
  }
  if (opened) effects.push({ type: 'open', anchor: d.anchor ?? TRIGGER_ANCHOR, focus: d.openFocus })
  if (d.open && previous.open && !d.reopened && path !== previous.path) {
    for (let i = previous.path.length - 1; i >= 0; i--) {
      const key = previous.path[i]
      if (key !== undefined && path[i] !== key) effects.push({ type: 'close', scope: 'one', key, reason: d.closeReason })
    }
    for (let i = 0; i < path.length; i++) {
      const key = path[i]
      if (key !== undefined && previous.path[i] !== key) effects.push({ type: 'openSubmenu', key, via: d.via })
    }
  }
  if (d.open) {
    const activeChanged = d.activeKey !== previous.activeKey
    if (opened || activeChanged || (d.activeKey === null && path.length !== previous.path.length)) {
      effects.push({ type: 'focus', key: d.activeKey, level: levelOf(d.activeKey, path, model) })
    }
    if (d.scroll && d.activeKey !== null && (activeChanged || opened)) effects.push({ type: 'scrollIntoView', key: d.activeKey })
  }
  if (d.timer !== null && timerChanged) {
    effects.push({
      type: 'startTimer',
      token: d.timer.token,
      ms: d.timer.purpose === 'open' ? s.openDelay : s.closeDelay,
      purpose: d.timer.purpose,
    })
  }

  const timer = timerChanged ? d.timer : previous.timer
  const unchanged =
    d.open === previous.open &&
    path === previous.path &&
    d.activeKey === previous.activeKey &&
    d.checked === previous.checked &&
    d.typeahead === previous.typeahead &&
    timer === previous.timer &&
    d.timerSeq === previous.timerSeq &&
    d.anchor === previous.anchor
  const state: MenuState = unchanged
    ? previous
    : {
        open: d.open,
        path,
        activeKey: d.activeKey,
        checked: d.checked,
        typeahead: d.typeahead,
        timer,
        timerSeq: d.timerSeq,
        anchor: d.anchor,
      }
  return { state, effects, handled: d.handled }
}

/** Keep only checkbox / radio keys, and at most one key per radio group (the last one given wins). */
function sanitiseChecked(keys: Iterable<string>, model: MenuModel): Set<string> {
  const out = new Set<string>()
  for (const key of keys) {
    const node = model.nodes.get(key)
    if (node === undefined || (node.kind !== 'checkbox' && node.kind !== 'radio')) continue
    if (node.group !== null) for (const member of model.groups.get(node.group) ?? []) out.delete(member)
    out.add(key)
  }
  return out
}

function sameMembers(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false
  for (const key of a) if (!b.has(key)) return false
  return true
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function menuReducer(state: MenuState, event: MenuEvent, ctx: MenuContext): MenuResult {
  const model = getModel(ctx.collection, ctx.disabledKeys)
  const s = settings(ctx)
  const d: Draft = {
    open: state.open,
    path: state.path,
    activeKey: state.activeKey,
    checked: state.checked,
    typeahead: state.typeahead,
    timer: state.timer,
    timerSeq: state.timerSeq,
    anchor: state.anchor,
    openFocus: 'none',
    closeReason: 'programmatic',
    restoreFocus: true,
    via: 'keyboard',
    scroll: false,
    reopened: false,
    timerFired: false,
    handled: false,
    extra: [],
  }
  repair(d, model)
  repairChecked(d, model)

  switch (event.type) {
    case 'key':
      onKey(d, event, model, ctx, s)
      break

    case 'text':
      if (d.open && typeof event.text === 'string' && event.text !== '') typeText(d, event.text, ctx.now(), model, s)
      break

    case 'open':
      if (d.open && event.anchor === undefined) break
      d.handled = true
      openRoot(d, event.focus ?? 'first', event.anchor ?? TRIGGER_ANCHOR, model)
      break

    case 'contextMenu': {
      d.handled = true
      const anchor: MenuAnchor =
        event.pointerType === undefined
          ? { kind: 'point', x: event.x, y: event.y }
          : { kind: 'point', x: event.x, y: event.y, pointerType: event.pointerType }
      openRoot(d, 'none', anchor, model)
      break
    }

    case 'close':
      if (d.open) d.handled = true
      closeAll(d, event.reason ?? 'programmatic', true)
      break

    case 'toggle':
      d.handled = true
      if (d.open) closeAll(d, 'trigger', true)
      else openRoot(d, 'none', TRIGGER_ANCHOR, model)
      break

    case 'pointerEnter':
      onPointerEnter(d, event.key, event.safe === true, model, s)
      break

    case 'pointerLeave':
      if (!d.open) break
      d.activeKey = null
      if (d.timer !== null && d.timer.purpose === 'open') d.timer = null
      break

    case 'press': {
      if (!d.open) break
      const node = model.nodes.get(event.key)
      if (node === undefined || !isPrefix(chainOf(node.parent, model), d.path)) break
      activate(d, event.key, 'press', model, ctx)
      break
    }

    case 'timer':
      onTimer(d, event.token, model)
      break

    case 'outsidePress':
      closeAll(d, 'outside', false)
      break

    case 'blur':
      closeAll(d, 'blur', false)
      break

    case 'setChecked': {
      const next = sanitiseChecked(event.keys, model)
      if (!sameMembers(next, d.checked)) d.checked = next
      break
    }

    case 'sync':
      break

    default: {
      const exhaustive: never = event
      void exhaustive
    }
  }

  return finish(state, d, model, s)
}

// ---------------------------------------------------------------------------
// State construction and selectors
// ---------------------------------------------------------------------------

/** Initial (closed) state. Checked items default to the items' own `checked` flags. */
export function createMenuState(
  ctx: Pick<MenuContext, 'collection' | 'disabledKeys'>,
  init?: { checkedKeys?: Iterable<string> },
): MenuState {
  const model = getModel(ctx.collection, ctx.disabledKeys)
  let keys: Iterable<string>
  if (init?.checkedKeys !== undefined) keys = init.checkedKeys
  else {
    const initial: string[] = []
    for (const node of model.nodes.values()) if (node.initiallyChecked) initial.push(node.key)
    keys = initial
  }
  return {
    open: false,
    path: NO_PATH,
    activeKey: null,
    checked: sanitiseChecked(keys, model),
    typeahead: EMPTY_TYPEAHEAD,
    timer: null,
    timerSeq: 0,
    anchor: null,
  }
}

export interface MenuRow {
  readonly key: string
  readonly kind: MenuItemKind
  readonly textValue: string
  readonly disabled: boolean
  readonly hasSubmenu: boolean
  /** A submenu trigger whose submenu is open. */
  readonly expanded: boolean
  /** Checkbox and radio items only; null for everything else. */
  readonly checked: boolean | null
  readonly active: boolean
}

export interface MenuLevelView {
  /** The submenu trigger this menu hangs from; null for the root menu. */
  readonly parent: string | null
  /** 0 for the root menu. */
  readonly level: number
  readonly rows: readonly MenuRow[]
}

/** The open menus, root first, with everything a binding needs to render them. Empty while closed. */
export function menuLevels(state: MenuState, ctx: Pick<MenuContext, 'collection' | 'disabledKeys'>): readonly MenuLevelView[] {
  if (!state.open) return []
  const model = getModel(ctx.collection, ctx.disabledKeys)
  const parents: (string | null)[] = [null, ...state.path]
  const out: MenuLevelView[] = []
  parents.forEach((parent, index) => {
    const level = model.levels.get(parent)
    if (level === undefined) return
    const rows: MenuRow[] = []
    for (const key of level.keys) {
      const node = model.nodes.get(key)
      if (node === undefined) continue
      rows.push({
        key,
        kind: node.kind,
        textValue: node.textValue,
        disabled: node.disabled,
        hasSubmenu: node.hasSubmenu,
        expanded: state.path[index] === key,
        checked: node.kind === 'checkbox' || node.kind === 'radio' ? state.checked.has(key) : null,
        active: state.activeKey === key,
      })
    }
    out.push({ parent, level: index, rows })
  })
  return out
}

/**
 * Which `KeyboardEvent.key` opens a submenu and which closes it for a direction. For documentation,
 * hints and tests; the reducer itself asks the keyboard engine.
 */
export function submenuKeys(dir: Dir): { open: 'ArrowLeft' | 'ArrowRight'; close: 'ArrowLeft' | 'ArrowRight' } {
  return dir === 'rtl' ? { open: 'ArrowLeft', close: 'ArrowRight' } : { open: 'ArrowRight', close: 'ArrowLeft' }
}

// ---------------------------------------------------------------------------
// Controller — the one-call form
// ---------------------------------------------------------------------------

/** Structural: `window`, `globalThis` and Node's timers all fit. */
export interface MenuScheduler {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

export interface MenuOptions extends Omit<MenuContext, 'collection' | 'dir' | 'now'> {
  /** Labels, item descriptions, or a ready Collection. */
  items: readonly MenuItemInput[] | MenuCollection
  /** Default 'rtl'. Decides which horizontal arrow opens a submenu. */
  dir?: Dir
  /** Clock for the typeahead timeout, e.g. `() => performance.now()`. Without it a logical clock is used (see README). */
  now?: () => number
  /** Runs the hover-intent timers. Without it they fire immediately (no hover delay). */
  scheduler?: MenuScheduler
  /** Initially checked items; default: the items' own `checked` flags. */
  checkedKeys?: Iterable<string>
  /** Called for every effect, after the state has been updated. */
  onEffect?: (effect: MenuEffect, state: MenuState) => void
}

export interface Menu {
  readonly state: MenuState
  readonly open: boolean
  readonly levels: readonly MenuLevelView[]
  readonly context: MenuContext
  send(event: MenuEvent): MenuResult
  /** Replace items and/or options, then repair the state against them. */
  update(patch: Partial<Omit<MenuOptions, 'checkedKeys' | 'now' | 'scheduler'>>): MenuResult
  /** Cancel any running timer. Call when the menu is discarded. */
  dispose(): void
}

/**
 * A menu in one call: `createMenu({ items: ['نسخ', 'لصق'] })`.
 * A thin stateful wrapper over `menuReducer` that also runs the hover-intent timers.
 */
export function createMenu(options: MenuOptions): Menu {
  const { items, dir, now, scheduler, checkedKeys, onEffect: initialOnEffect, ...rest } = options
  const logical = now === undefined ? createLogicalClock() : null
  let onEffect = initialOnEffect
  let ctx: MenuContext = {
    ...rest,
    collection: toMenuCollection(items),
    dir: dir ?? 'rtl',
    now: now ?? (logical as { now: () => number }).now,
  }
  let state = createMenuState(ctx, checkedKeys === undefined ? undefined : { checkedKeys })
  const handles = new Map<number, unknown>()

  const send = (event: MenuEvent): MenuResult => {
    if (logical !== null && event.type !== 'timer') logical.tick(extendsLogicalBuffer(event))
    const result = menuReducer(state, event, ctx)
    state = result.state
    const effects = [...result.effects]
    let handled = result.handled
    const immediate: number[] = []
    for (const effect of result.effects) {
      if (effect.type === 'cancelTimer') {
        if (scheduler !== undefined && handles.has(effect.token)) scheduler.clearTimeout(handles.get(effect.token))
        handles.delete(effect.token)
      } else if (effect.type === 'startTimer') {
        const token = effect.token
        if (scheduler === undefined) immediate.push(token)
        else {
          handles.set(
            token,
            scheduler.setTimeout(() => {
              handles.delete(token)
              send({ type: 'timer', token })
            }, effect.ms),
          )
        }
      }
      if (onEffect !== undefined) onEffect(effect, state)
    }
    for (const token of immediate) {
      const follow = send({ type: 'timer', token })
      for (const effect of follow.effects) effects.push(effect)
      handled = handled || follow.handled
    }
    return { state, effects, handled }
  }

  return {
    get state() {
      return state
    },
    get open() {
      return state.open
    },
    get levels() {
      return menuLevels(state, ctx)
    },
    get context() {
      return ctx
    },
    send,
    update(patch) {
      const { items: nextItems, dir: nextDir, onEffect: nextOnEffect, ...other } = patch
      ctx = { ...ctx, ...other }
      if (nextItems !== undefined) ctx.collection = toMenuCollection(nextItems)
      if (nextDir !== undefined) ctx.dir = nextDir
      if ('onEffect' in patch) onEffect = nextOnEffect
      return send({ type: 'sync' })
    },
    dispose() {
      if (scheduler !== undefined) for (const handle of handles.values()) scheduler.clearTimeout(handle)
      handles.clear()
    },
  }
}
