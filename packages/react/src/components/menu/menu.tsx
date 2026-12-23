/**
 * DropdownMenu and ContextMenu — atomic.menu@0.1.0 and atomic.context-menu@0.1.0. Contracts: ./contract.ts.
 * Thin shells over useMenu + useMenuTrigger / useContextMenuTrigger: this file only draws.
 *
 * Root passthrough
 *   DropdownMenu  the root menu panel [data-hz='menu'] (it exists only while open), like Popover: `ref`, `className`,
 *                 `style`, `id`, `data-*` reach it. The trigger is your own element, or a Button made from `label`.
 *   ContextMenu   the area [data-hz='context-menu'] around `children`.
 *
 * All open menus are siblings in ONE portal, so a dialog under them makes none of them inert.
 */
import { cloneElement, isValidElement, useLayoutEffect, useRef, type ReactElement, type ReactNode, type Ref } from 'react'
import { useMergedRefs, mergeProps, type RootDomProps } from '../../internal/props'
import { pickLabels } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import { ScopedPortal, useScopeSnapshot } from '../../platform/portal'
import type { Placement } from '../../behavior/overlay'
import { Button, type ButtonSize } from '../button'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/menu/menu.css'
import { MENU_LABELS, type MenuLabels } from './labels'
import type { MenuEntry, MenuEntryItem, MenuLevel } from './model'
import { useContextMenuTrigger, useMenu, useMenuPosition, useMenuTrigger, type MenuController, type UseMenuOptions } from './use-menu'

type MenuBehaviorProps = Omit<UseMenuOptions, 'id' | 'dir'>

interface DropdownMenuOwnProps extends MenuBehaviorProps {
  /** One focusable element that opens the menu. Default: a neutral outline Button showing `label`. */
  trigger?: ReactElement
  /** Size of the default trigger. */
  size?: ButtonSize
  /** The trigger does not open the menu. */
  disabled?: boolean
  /** Logical placement; flips and shifts to stay in the viewport. Default `block-end-start`. */
  placement?: Placement
  id?: string
  labels?: Partial<MenuLabels>
  ref?: Ref<HTMLDivElement>
}
export type DropdownMenuProps = DropdownMenuOwnProps & RootDomProps<'div', DropdownMenuOwnProps>

export function DropdownMenu({ label, items, onSelect, open, defaultOpen, onOpenChange, closeOnSelect, trigger, size = 'md', disabled = false, placement = 'block-end-start', id, labels, ref, ...rest }: DropdownMenuProps) {
  const menu = useMenu({ label, items, onSelect, open, defaultOpen, onOpenChange, closeOnSelect, id })
  const { ref: setTrigger, onClick, onKeyDown, ...aria } = useMenuTrigger(menu, { disabled }).getTriggerProps()
  const wrapper = useRef<HTMLSpanElement>(null)
  // The wrapper owns the handlers, so the trigger's own are never replaced; the trigger itself gets the ARIA.
  useLayoutEffect(() => void setTrigger((wrapper.current?.firstElementChild as HTMLElement | null) ?? null))
  const element =
    trigger === undefined ? (
      <Button tone="neutral" variant="outline" size={size} disabled={disabled} iconEnd={<Glyph name="down" />} {...aria}>
        {label}
      </Button>
    ) : isValidElement(trigger) ? (
      cloneElement(trigger as ReactElement<Record<string, unknown>>, { ...aria, ...(disabled ? { disabled } : {}) })
    ) : (
      trigger
    )
  return (
    <>
      <span data-hz-anchor="menu" data-slot="trigger" ref={wrapper} onClick={onClick} onKeyDown={onKeyDown}>
        {element}
      </span>
      <MenuLayer menu={menu} from={wrapper} placement={placement} labels={labels} rootProps={rest} rootRef={ref} />
    </>
  )
}

interface ContextMenuOwnProps extends MenuBehaviorProps {
  /** The area the menu belongs to. Everything in it opens the menu, except text fields. */
  children: ReactNode
  /**
   * The area is a Tab stop, so the keyboard can open the menu. Default true. Turn it off when the area already holds
   * something focusable, such as a table row with a link.
   */
  focusable?: boolean
  disabled?: boolean
  labels?: Partial<MenuLabels>
  ref?: Ref<HTMLDivElement>
}
export type ContextMenuProps = ContextMenuOwnProps & RootDomProps<'div', ContextMenuOwnProps>

export function ContextMenu({ label, items, onSelect, open, defaultOpen, onOpenChange, closeOnSelect, children, focusable = true, disabled = false, labels, ref, ...rest }: ContextMenuProps) {
  const { locale } = useExperience()
  const text = { ...pickLabels<MenuLabels>(locale, MENU_LABELS), ...labels }
  const menu = useMenu({ label, items, onSelect, open, defaultOpen, onOpenChange, closeOnSelect })
  const { ref: setArea, ...area } = useContextMenuTrigger(menu, { disabled }).getAreaProps(rest)
  const own = useRef<HTMLDivElement>(null)
  const areaRef = useMergedRefs<HTMLDivElement>(own, setArea, ref)
  const hintId = `${menu.internals.rootId}-hint`
  const reachable = focusable && !disabled
  return (
    <>
      <div
        {...area}
        ref={areaRef}
        data-hz="context-menu"
        data-disabled={disabled ? '' : undefined}
        role="group"
        aria-label={label}
        aria-describedby={disabled ? rest['aria-describedby'] : [rest['aria-describedby'], hintId].filter(Boolean).join(' ')}
        tabIndex={reachable ? 0 : rest.tabIndex}
      >
        {children}
        {disabled ? null : (
          <VisuallyHidden data-slot="hint" id={hintId}>
            {text.contextHint}
          </VisuallyHidden>
        )}
      </div>
      <MenuLayer menu={menu} from={own} labels={labels} />
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------

interface MenuLayerProps {
  menu: MenuController
  /** Element whose experience scope the menu keeps. */
  from: { current: Element | null }
  placement?: Placement
  labels?: Partial<MenuLabels>
  rootProps?: Record<string, unknown>
  rootRef?: Ref<HTMLDivElement>
}

function MenuLayer({ menu, from, placement, labels, rootProps, rootRef }: MenuLayerProps) {
  const { locale } = useExperience()
  const snapshot = useScopeSnapshot(from, menu.open)
  if (!snapshot) return null
  const { empty } = { ...pickLabels<MenuLabels>(locale, MENU_LABELS), ...labels }
  return (
    <ScopedPortal snapshot={snapshot}>
      {menu.levels.map((level) => (
        <MenuPanel key={level.parentKey === null ? 'root' : `sub:${level.parentKey}`} menu={menu} level={level} placement={placement} empty={empty} {...(level.level === 0 ? { rootProps, rootRef } : {})} />
      ))}
    </ScopedPortal>
  )
}

interface MenuPanelProps {
  menu: MenuController
  level: MenuLevel
  placement?: Placement
  empty: string
  rootProps?: Record<string, unknown>
  rootRef?: Ref<HTMLDivElement>
}

function MenuPanel({ menu, level, placement, empty, rootProps, rootRef }: MenuPanelProps) {
  const position = useMenuPosition(menu, level, { placement })
  const { ref: menuRef, ...own } = menu.getMenuProps(level)
  const panelRef = useMergedRefs<HTMLDivElement>(menuRef, rootRef)
  return (
    <div
      {...mergeProps(rootProps, { ...own, style: position.style, 'data-hz': 'menu', 'data-state': 'open', 'data-level': level.level, 'data-placement': position.placement, 'data-positioned': position.positioned ? '' : undefined })}
      ref={panelRef}
    >
      {level.entries.length === 0 ? (
        <div role="menuitem" aria-disabled="true" data-slot="empty">
          {empty}
        </div>
      ) : (
        level.entries.map((entry) => <Entry key={`${entry.type}:${entry.key}`} menu={menu} level={level} entry={entry} />)
      )}
    </div>
  )
}

function Entry({ menu, level, entry }: { menu: MenuController; level: MenuLevel; entry: MenuEntry }) {
  if (entry.type === 'separator') return <div {...menu.getSeparatorProps()} data-slot="separator" />
  if (entry.type === 'item') return <Item menu={menu} level={level} item={entry} />
  return (
    <div {...menu.getGroupProps(entry)} data-slot="group">
      <div {...menu.getGroupLabelProps(entry)} data-slot="group-label">
        <MixedText text={entry.label} />
      </div>
      {entry.items.map((item) => (
        <Item key={item.key} menu={menu} level={level} item={item} />
      ))}
    </div>
  )
}

function Item({ menu, level, item }: { menu: MenuController; level: MenuLevel; item: MenuEntryItem }) {
  return (
    <div {...menu.getItemProps(item)} data-slot="item">
      {level.hasIndicators ? (
        <span data-slot="indicator" aria-hidden="true">
          {item.checked ? <Glyph name={item.kind === 'radio' ? 'dot' : 'check'} /> : null}
        </span>
      ) : null}
      {level.hasIcons ? (
        <span data-slot="icon" aria-hidden="true">
          {item.icon}
        </span>
      ) : null}
      <span data-slot="text">
        <span data-slot="label">
          <MixedText text={item.label} />
        </span>
        {item.description ? (
          <span data-slot="description" {...menu.getItemDescriptionProps(item)}>
            <MixedText text={item.description} />
          </span>
        ) : null}
      </span>
      {item.shortcut ? (
        // dir="ltr" isolates the hint: «Ctrl+S» keeps its order inside a right-to-left row.
        <kbd data-slot="shortcut" {...menu.getItemShortcutProps(item)}>
          {item.shortcut}
        </kbd>
      ) : null}
      {item.hasSubmenu ? (
        <span data-slot="submenu-icon" aria-hidden="true">
          {/* Drawn from the scope's direction, not flipped by a selector: an RTL island in an LTR page stays right. */}
          <Glyph name={menu.dir === 'rtl' ? 'left' : 'right'} />
        </span>
      ) : null}
    </div>
  )
}

const GLYPHS = {
  check: 'M3.5 8.5 6.5 11.5 12.5 4.5',
  dot: 'M8 8h.01',
  down: 'M4.5 6.25 8 9.75 11.5 6.25',
  left: 'M9.75 4.5 6.25 8 9.75 11.5',
  right: 'M6.25 4.5 9.75 8 6.25 11.5',
} as const

function Glyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={name === 'dot' ? 6 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={GLYPHS[name]} />
    </svg>
  )
}
