// @vitest-environment jsdom
/** Independent review of the menu family: cases the builder's suite did not cover. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useRef, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { focusScopeDepth, layerCount, scrollLockCount } from '../../behavior/overlay'
import { ExperienceScope } from '../../platform/experience'
import { DEFAULT_SELECTION, inScope, readStyles } from '../../testing'
import { ContextMenu, DropdownMenu, useMenu, useMenuPosition, useMenuTrigger, type MenuController, type MenuItem, type MenuLevel } from './index'

beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  expect([layerCount(), focusScopeDepth(), scrollLockCount(), document.querySelectorAll('[inert]').length]).toEqual([0, 0, 0, 0])
})

const EN = { language: 'en' } as const
const scoped = (ui: ReactNode) => <ExperienceScope selection={DEFAULT_SELECTION}>{ui}</ExperienceScope>
const focused = () => document.activeElement as HTMLElement
const key = (name: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(focused(), { key: name, ...init })
const type = (...keys: string[]) => keys.forEach((k) => key(k))
const mouseClick = (el: Element) => fireEvent.click(el, { detail: 1 })
const item = (name: string, role = 'menuitem') => screen.getByRole(role, { name })
const menus = () => screen.queryAllByRole('menu').map((m) => m.getAttribute('aria-label'))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const hover = (el: Element, x = 0, y = 0) => fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: x, clientY: y })
const touch = { pointerType: 'touch', isPrimary: true, clientX: 80, clientY: 90 }
const boxes = (map: (el: HTMLElement) => [number, number, number, number] | undefined) =>
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const [x, y, width, height] = map(this) ?? [0, 0, 0, 0]
    return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height } as DOMRect
  })
const EXPORT: MenuItem = { key: 'export', label: 'تصدير', items: ['PDF', 'Excel'] }

describe('menu review — focus', () => {
  test('MN-30 an item that moves focus itself («إعادة تسمية» focuses a field) keeps it there; the closing menu does not take it back', () => {
    function Rename({ nested }: { nested: boolean }) {
      const field = useRef<HTMLInputElement>(null)
      const rename: MenuItem = { label: 'إعادة تسمية', onSelect: () => field.current?.focus() }
      return (
        <>
          <DropdownMenu label="إجراءات" items={nested ? [{ label: 'المزيد', items: [rename] }] : [rename]} />
          <input ref={field} aria-label="الاسم" />
        </>
      )
    }
    for (const nested of [false, true]) {
      inScope(<Rename nested={nested} />)
      screen.getByRole('button').focus()
      type('Enter', ...(nested ? ['Enter'] : []), 'Enter')
      expect([menus(), focused()]).toEqual([[], screen.getByRole('textbox')])
      cleanup()
    }
  })

  test('MN-31 Enter held down on an item chooses it once: its repeats on the refocused trigger do not click it open again', () => {
    const chosen: string[] = []
    inScope(<DropdownMenu label="إجراءات" items={['نسخ']} onSelect={(k) => chosen.push(k)} />)
    const trigger = screen.getByRole('button')
    trigger.focus()
    type('Enter', 'Enter')
    expect(focused()).toBe(trigger)
    expect(key('Enter', { repeat: true }), 'the browser would turn an unprevented repeat into a click').toBe(false)
    expect([menus(), chosen]).toEqual([[], ['نسخ']])
  })

  test('MN-32 the focused item is removed or disabled while open: focus stays in the menu and the arrows still work', () => {
    const at = (items: MenuItem[]) => <DropdownMenu label="إجراءات" items={items} />
    const view = inScope(at(['نسخ', 'لصق', 'حذف']))
    screen.getByRole('button').focus()
    type('Enter', 'ArrowDown')
    view.rerender(scoped(at(['نسخ', 'حذف'])))
    expect(focused()).toBe(screen.getByRole('menu'))
    type('ArrowDown')
    expect(focused()).toBe(item('نسخ'))
    view.rerender(scoped(at([{ label: 'نسخ', disabled: true }, 'حذف'])))
    expect(focused()).toBe(screen.getByRole('menu'))
    type('ArrowDown')
    expect(focused()).toBe(item('حذف'))
  })
  test('MN-33 a context menu whose opener was deleted by the chosen action returns focus to the area', () => {
    function Row() {
      const [link, setLink] = useState(true)
      return <ContextMenu label="إجراءات الصف" items={[{ label: 'حذف', onSelect: () => setLink(false) }]}>{link ? <a href="#x">فاتورة</a> : 'فارغ'}</ContextMenu>
    }
    inScope(<Row />)
    screen.getByRole('link').focus()
    key('F10', { shiftKey: true })
    type('Enter')
    expect([screen.queryByRole('link'), focused()]).toEqual([null, screen.getByRole('group')])
  })
})

describe('menu review — pointer and touch', () => {
  test('MN-34 a pointer that rested on a sibling in the safe area does not take the menu back after the keyboard moved on', () => {
    boxes((el) => (el.dataset.level === '1' ? [100, 0, 200, 300] : undefined))
    inScope(<DropdownMenu label="إجراءات" items={['تعديل', EXPORT, 'طباعة', 'مشاركة']} />)
    mouseClick(screen.getByRole('button'))
    hover(item('تصدير'), 380, 20)
    wait(120)
    hover(item('طباعة'), 350, 50)
    expect(focused()).toBe(item('تصدير'))
    type('ArrowUp')
    expect(focused()).toBe(item('تعديل'))
    wait(1000)
    expect(focused()).toBe(item('تعديل'))
  })

  test('MN-35 nested context areas: a long press opens only the inner menu, as a right click does', () => {
    inScope(
      <ContextMenu label="الجدول" items={['تصدير']}>
        <ContextMenu label="الصف" items={['حذف']}><p>فاتورة</p></ContextMenu>
      </ContextMenu>,
    )
    fireEvent.pointerDown(screen.getByText('فاتورة'), touch)
    wait(600)
    expect(menus()).toEqual(['الصف'])
    type('Escape')
    fireEvent.pointerDown(screen.getByText('فاتورة'), { pointerType: 'mouse', button: 2 })
    fireEvent.contextMenu(screen.getByText('فاتورة'), { button: 2 })
    expect(menus()).toEqual(['الصف'])
  })

  test('MN-36 the click a touch screen sends after a long press does not also press the button under the finger; the next press does', () => {
    const pressed: string[] = []
    inScope(<ContextMenu label="الصف" items={['حذف']} onClick={() => pressed.push('area')}><button onClick={() => pressed.push('open')}>فاتورة</button></ContextMenu>)
    const button = screen.getByText('فاتورة')
    fireEvent.pointerDown(button, touch)
    wait(600)
    expect(menus()).toEqual(['الصف'])
    fireEvent.pointerUp(button, touch)
    expect(fireEvent.click(button, { detail: 1 })).toBe(false)
    expect(pressed).toEqual([])
    type('Escape')
    fireEvent.click(button, { detail: 0 }) // the keyboard, with no pointer press before it
    fireEvent.pointerDown(button, touch)
    fireEvent.pointerUp(button, touch)
    fireEvent.click(button, { detail: 1 })
    expect(pressed).toEqual(['open', 'area', 'open', 'area'])
    fireEvent.pointerDown(button, touch)
    wait(600)
    type('Escape')
    fireEvent.click(button, { detail: 0 }) // this browser sent no click for the long press: the keyboard is not robbed of its own
    expect(pressed).toHaveLength(6)
  })

  test('MN-37 only text fields keep the browser menu: a row’s checkbox opens the row menu by right click and by keyboard', () => {
    inScope(<ContextMenu label="الصف" items={['حذف']} focusable={false}><input type="checkbox" aria-label="اختيار" /><input type="search" aria-label="بحث" /><textarea aria-label="ملاحظة" /></ContextMenu>)
    const box = screen.getByRole('checkbox')
    expect(fireEvent.contextMenu(box, { button: 2 })).toBe(false)
    expect(menus()).toEqual(['الصف'])
    type('Escape')
    box.focus()
    key('F10', { shiftKey: true })
    expect(focused()).toBe(item('حذف'))
    type('Escape')
    expect(focused()).toBe(box)
    for (const field of [screen.getByRole('searchbox'), screen.getByRole('textbox')]) expect(fireEvent.contextMenu(field, { button: 2 })).toBe(true)
  })

  test('MN-38 clicking an item whose submenu hover already opened keeps it open', () => {
    inScope(<DropdownMenu label="إجراءات" items={[EXPORT]} />)
    mouseClick(screen.getByRole('button'))
    hover(item('تصدير'))
    wait(120)
    mouseClick(item('تصدير'))
    wait(1000)
    expect(menus()).toEqual(['إجراءات', 'تصدير'])
  })
})

describe('menu review — lifecycle', () => {
  test('MN-50 a full press (pointerdown, then click) on the trigger of an open menu closes it, and reports it once', () => {
    const changes: unknown[] = []
    inScope(<DropdownMenu label="إجراءات" items={['نسخ']} onOpenChange={(open, { reason }) => changes.push([open, reason])} />)
    const trigger = screen.getByRole('button')
    for (let i = 0; i < 2; i++) {
      fireEvent.pointerDown(trigger)
      mouseClick(trigger)
    }
    expect([menus(), changes]).toEqual([[], [[true, 'trigger'], [false, 'trigger']]])
  })

  test('MN-39 StrictMode, then unmount while a submenu, a hover timer and a long press are pending: no listener, timer or error is left', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    boxes((el) => (el.dataset.level === '1' ? [100, 0, 200, 300] : undefined))
    // Our timers are the ones with a delay (submenu 100/300, safe area 300, long press 500); React's have none.
    const alive = new Set<unknown>()
    const [start, stop] = [window.setTimeout.bind(window), window.clearTimeout.bind(window)]
    vi.spyOn(window, 'setTimeout').mockImplementation(((run: () => void, ms = 0) => {
      const id = start(() => { alive.delete(id); run() }, ms)
      if (ms >= 100) alive.add(id)
      return id
    }) as typeof window.setTimeout)
    vi.spyOn(window, 'clearTimeout').mockImplementation(((id: number) => { alive.delete(id); stop(id) }) as typeof window.clearTimeout)
    const mount = () => inScope(
      <StrictMode>
        <DropdownMenu label="إجراءات" items={[EXPORT, { key: 'send', label: 'إرسال', items: ['بريد'] }]} />
        <ContextMenu label="الصف" items={['حذف']}><p>صف</p></ContextMenu>
      </StrictMode>,
    )
    const openMenu = () => { screen.getByRole('button').focus(); type('Enter') }
    const scenarios = {
      'submenu hover delay': () => { openMenu(); type('ArrowLeft'); hover(item('إرسال'), 400, 20) },
      'rest in the safe area': () => { openMenu(); hover(item('تصدير'), 380, 20); wait(120); hover(item('إرسال'), 350, 50) },
      'long press': () => fireEvent.pointerDown(screen.getByText('صف'), touch),
    }
    for (const [name, act] of Object.entries(scenarios)) {
      const { unmount } = mount()
      act()
      expect(alive.size, name).toBe(1)
      unmount()
      expect(alive.size, `${name}: cancelled by unmounting`).toBe(0)
    }
    wait(2000)
    expect([menus(), errors.mock.calls]).toEqual([[], []])
    const count = (spy: typeof added | typeof removed, name: string) => spy.mock.calls.filter(([type]) => type === name).length
    for (const name of ['keydown', 'pointerdown', 'focusin']) expect(count(added, name), name).toBe(count(removed, name))
  })

  test('MN-40 defaultOpen under StrictMode opens on the first item, reports nothing and leaves one menu', () => {
    const changes: unknown[] = []
    inScope(<StrictMode><DropdownMenu label="إجراءات" items={['نسخ', EXPORT]} defaultOpen onOpenChange={(open) => changes.push(open)} /></StrictMode>)
    expect([menus(), focused(), changes]).toEqual([['إجراءات'], item('نسخ'), []])
    type('ArrowDown', 'ArrowLeft')
    expect(focused()).toBe(item('PDF'))
  })

  test('MN-41 a controlled menu that refuses to close stays open and usable; the prop alone opens and closes it silently', () => {
    const changes: unknown[] = []
    const at = (open: boolean) => <DropdownMenu label="إجراءات" items={['نسخ', 'لصق']} open={open} onOpenChange={(next, { reason }) => changes.push([next, reason])} />
    const view = inScope(at(true))
    type('Escape')
    expect([menus(), changes]).toEqual([['إجراءات'], [[false, 'escape']]])
    type('End')
    expect(focused()).toBe(item('لصق'))
    view.rerender(scoped(at(false)))
    expect([menus(), changes.length, focused()]).toEqual([[], 1, screen.getByRole('button')])
    view.rerender(scoped(at(true)))
    expect([menus().length, changes.length]).toEqual([1, 1])
  })

  test('MN-42 a radio value goes null → chosen → null through the prop, without the menu reporting the prop change', () => {
    const seen: unknown[] = []
    const at = (value: string | null) => <DropdownMenu label="عرض" closeOnSelect={false} defaultOpen items={[{ type: 'radio-group', label: 'الترتيب', value, onValueChange: (v) => seen.push(v), items: [{ value: 'a', label: 'الاسم' }, { value: 'b', label: 'المبلغ' }] }]} />
    const state = () => screen.getAllByRole('menuitemradio').map((el) => el.getAttribute('aria-checked'))
    const view = inScope(at(null))
    expect(state()).toEqual(['false', 'false'])
    fireEvent.click(item('المبلغ', 'menuitemradio'))
    expect([state(), seen]).toEqual([['false', 'false'], ['b']])
    view.rerender(scoped(at('b')))
    expect(state()).toEqual(['false', 'true'])
    view.rerender(scoped(at(null)))
    expect([state(), seen]).toEqual([['false', 'false'], ['b']])
  })
})

describe('menu review — content and language', () => {
  test('MN-43 typeahead reads Extended and Arabic-Indic digits, tashkeel and tatweel in the label, and Latin runs in a mixed one', () => {
    inScope(<DropdownMenu label="إجراءات" items={['نسخ', 'فاتورة ۱۲۳', 'فاتورة ٤٥٦', 'مُـحَـمَّـد', 'PDF ملف']} />)
    screen.getByRole('button').focus()
    type('Enter')
    for (const [typed, name] of [['فاتورة 1', 'فاتورة ۱۲۳'], ['فاتورة 4', 'فاتورة ٤٥٦'], ['فاتورة ١', 'فاتورة ۱۲۳'], ['محمد', 'مُـحَـمَّـد'], ['pdf', 'PDF ملف']] as const) {
      type(...typed)
      expect(focused(), typed).toBe(item(name))
      wait(600)
    }
  })

  test('MN-44 a very long vocalised mixed label is rendered whole, stays the name, and invisible marks in it do not reach a wrong item', () => {
    const long = `${'مُراجَعةُ الحِسَابِ مع Ahmed Khaled (INV-2026/114)، '.repeat(40)}\u200fنهاية\u00a0السطر`
    inScope(<DropdownMenu label="إجراءات" items={['نسخ', { key: 'long', label: long, description: long }]} />)
    fireEvent.click(screen.getByRole('button'))
    const row = screen.getAllByRole('menuitem')[1]!
    expect(row.getAttribute('aria-label')).toBe(long)
    expect(row.querySelector('[data-slot=label]')!.textContent).toBe(long)
  })

  test('MN-45 the same key strokes mirrored give the same walk in RTL and LTR, over 500 random walks, seed 20261224', { timeout: 60_000 }, () => {
    let seed = 20261224
    const random = () => {
      seed = (seed + 0x6d2b79f5) >>> 0
      let t = Math.imul(seed ^ (seed >>> 15), seed | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'inline-end', 'inline-end', 'inline-start', 'Escape'] as const
    const walk = (keys: readonly string[], dir: 'rtl' | 'ltr') => {
      const [end, start] = dir === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft']
      return keys.map((k) => {
        if (menus().length === 0) { screen.getByRole('button').focus(); type('Enter') }
        type(k === 'inline-end' ? end : k === 'inline-start' ? start : k)
        return `${menus().join('>')}|${focused().getAttribute('aria-label')}`
      })
    }
    const items: MenuItem[] = ['أ', { label: 'ب', items: ['ج', { label: 'د', items: ['ه'] }] }, { label: 'و', disabled: true }, 'ز']
    const walks = Array.from({ length: 50 }, () => Array.from({ length: 10 }, () => KEYS[Math.floor(random() * KEYS.length)]!))
    const run = (selection: object, dir: 'rtl' | 'ltr') => {
      inScope(<DropdownMenu label="قائمة" items={items} />, selection)
      const out = walks.map((keys) => walk(keys, dir))
      cleanup()
      return out
    }
    expect(run({}, 'rtl')).toEqual(run(EN, 'ltr'))
  })

  test('MN-46 two groups with the same heading are both rendered, without a React key warning', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    inScope(<DropdownMenu label="إجراءات" defaultOpen items={[{ type: 'group', label: 'أخرى', items: ['نسخ'] }, { type: 'group', label: 'أخرى', items: ['لصق'] }]} />)
    expect(screen.getAllByRole('group', { name: 'أخرى' })).toHaveLength(2)
    expect(errors.mock.calls).toEqual([])
  })

  test('MN-49 the interface direction changes while the menu is mounted: the submenu arrow changes with it', () => {
    const at = (language: 'ar' | 'en') => <ExperienceScope selection={{ ...DEFAULT_SELECTION, language }}><DropdownMenu label="إجراءات" items={[EXPORT]} /></ExperienceScope>
    const view = render(at('ar'))
    for (const [language, open, close] of [['ar', 'ArrowLeft', 'ArrowRight'], ['en', 'ArrowRight', 'ArrowLeft'], ['ar', 'ArrowLeft', 'ArrowRight']] as const) {
      view.rerender(at(language))
      screen.getByRole('button').focus()
      type('Enter', close)
      expect(menus(), language).toHaveLength(1)
      type(open)
      expect(focused(), language).toBe(item('PDF'))
      type('Escape', 'Escape')
    }
  })

  test('MN-48 in forced colours, where backgrounds vanish, the active item and the item of an open submenu are both outlined', () => {
    const forced = readStyles('@hayzo/styles/components/menu/menu.css').split('forced-colors: active')[1]!
    const outlined = forced.slice(0, forced.indexOf('solid Highlight'))
    for (const state of ['[data-active]', "[data-state='open']"]) expect(outlined).toContain(state)
  })

  test('MN-47 README hook snippet on bare elements: the panel is positioned and an item chosen', () => {
    function Panel({ menu, level }: { menu: MenuController; level: MenuLevel }) {
      const { style } = useMenuPosition(menu, level)
      return <ul {...menu.getMenuProps(level)} style={style}>{level.entries.map((entry) => entry.type === 'item' && <li key={entry.key} {...menu.getItemProps(entry)}>{entry.label}</li>)}</ul>
    }
    function Host() {
      const [last, setLast] = useState('')
      const menu = useMenu({ label: 'إجراءات', items: ['نسخ', 'لصق'], onSelect: setLast })
      const { getTriggerProps } = useMenuTrigger(menu)
      return <><button {...getTriggerProps({ onClick: (e) => e.shiftKey && e.preventDefault() })}>إجراءات</button>{menu.levels.map((level) => <Panel key={level.parentKey} menu={menu} level={level} />)}<output>{last}</output></>
    }
    render(<StrictMode><Host /></StrictMode>)
    fireEvent.click(screen.getByRole('button'), { shiftKey: true })
    expect(menus(), 'preventDefault in your handler opts out').toEqual([])
    mouseClick(screen.getByRole('button'))
    expect(screen.getByRole('menu').style.position).toBe('fixed')
    mouseClick(item('لصق'))
    expect([screen.getByRole('status').textContent, menus()]).toEqual(['لصق', []])
  })
})
