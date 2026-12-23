// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode, createRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/menu'
import { safeLineHeight } from '@hayzo/styles/typography'
import { checkContrast, type ContrastPair } from '@hayzo/styles'
import { focusScopeDepth, layerCount } from '../../behavior/overlay'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { Button } from '../button'
import { Dialog } from '../dialog'
import { CONTEXT_MENU_CONTRACT, ContextMenu, DropdownMenu, MENU_CONTRACT, useContextMenuTrigger, useMenu, useMenuPosition, useMenuTrigger, type MenuController, type MenuItem, type MenuLevel } from './index'
import { isTravellingTo } from './safe-area'

beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  expect([layerCount(), focusScopeDepth()], 'a closed menu leaves no layer and no focus scope').toEqual([0, 0])
})

const EN = { language: 'en' } as const
const recipe = readStyles('@hayzo/styles/components/menu/menu.css')
const focused = () => document.activeElement as HTMLElement
const key = (name: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(focused(), { key: name, ...init })
const type = (...keys: string[]) => keys.forEach((k) => key(k))
const mouseClick = (el: Element) => fireEvent.click(el, { detail: 1 })
const item = (name: string, role = 'menuitem') => screen.getByRole(role, { name })
const menus = () => screen.queryAllByRole('menu').map((m) => m.getAttribute('aria-label'))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const hover = (el: Element, x = 0, y = 0) => fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: x, clientY: y })

const INVOICE: MenuItem[] = [
  { key: 'edit', label: 'تعديل', shortcut: 'Ctrl+E' },
  { key: 'export', label: 'تصدير', items: [{ key: 'pdf', label: 'ملف PDF' }, { key: 'more', label: 'صيغ أخرى', items: ['CSV', 'Excel'] }] },
  { key: 'archive', label: 'أرشفة', disabled: true },
  { type: 'separator' },
  { key: 'delete', label: 'حذف الفاتورة', tone: 'danger', description: 'لا يمكن التراجع' },
]

describe('DropdownMenu — opening, choosing, closing', () => {
  test('MN-01 README snippet: label and items alone give a named button that opens a named menu and reports the chosen key', () => {
    const chosen: string[] = []
    inScope(<DropdownMenu label="إجراءات الفاتورة" items={['تعديل', 'حذف']} onSelect={(k) => chosen.push(k)} />)
    const trigger = screen.getByRole('button', { name: 'إجراءات الفاتورة' })
    expect([trigger.getAttribute('aria-haspopup'), trigger.getAttribute('aria-expanded'), trigger.hasAttribute('aria-controls')]).toEqual(['menu', 'false', false])
    fireEvent.click(trigger)
    const menu = screen.getByRole('menu', { name: 'إجراءات الفاتورة' })
    expect([trigger.getAttribute('aria-expanded'), trigger.getAttribute('aria-controls')]).toEqual(['true', menu.id])
    expect(within(menu).getAllByRole('menuitem').map((el) => el.getAttribute('aria-label'))).toEqual(['تعديل', 'حذف'])
    expect(menu.closest('[data-hz-portal]')?.getAttribute('dir')).toBe('rtl')
    fireEvent.click(item('حذف'))
    expect(chosen).toEqual(['حذف'])
    expect(screen.queryByRole('menu')).toBeNull()
    expect(focused()).toBe(trigger)
  })

  test('MN-02 the trigger opens on the first item with Enter, Space and ArrowDown, on the last with ArrowUp, and on the surface with a mouse click', () => {
    inScope(<DropdownMenu label="إجراءات" items={INVOICE} />)
    const trigger = screen.getByRole('button')
    for (const [k, name] of [['Enter', 'تعديل'], [' ', 'تعديل'], ['ArrowDown', 'تعديل'], ['ArrowUp', 'حذف الفاتورة']] as const) {
      trigger.focus()
      expect(key(k), `${k} is consumed, so the button does not click as well`).toBe(false)
      expect(focused(), k).toBe(item(name))
      type('Escape')
      expect(focused(), k).toBe(trigger)
    }
    mouseClick(trigger)
    expect(focused()).toBe(screen.getByRole('menu'))
    type('ArrowDown')
    expect(focused()).toBe(item('تعديل'))
    mouseClick(trigger) // a second press on the trigger closes; it is not an "outside" press that would reopen
    expect(screen.queryByRole('menu')).toBeNull()
  })

  test('MN-03 arrows move with wrapping, skip disabled items and separators; Home and End jump', () => {
    inScope(<DropdownMenu label="إجراءات" items={INVOICE} />)
    screen.getByRole('button').focus()
    type('ArrowDown', 'ArrowDown', 'ArrowDown')
    expect(focused()).toBe(item('حذف الفاتورة'))
    type('ArrowDown')
    expect(focused()).toBe(item('تعديل'))
    type('End')
    expect(focused()).toBe(item('حذف الفاتورة'))
    type('Home')
    expect(focused()).toBe(item('تعديل'))
    const archived = item('أرشفة')
    expect([archived.getAttribute('aria-disabled'), archived.hasAttribute('tabindex')]).toEqual(['true', false])
    fireEvent.click(archived)
    expect(menus()).toEqual(['إجراءات'])
  })

  test('MN-04 the submenu arrows are logical: ArrowLeft opens and ArrowRight closes in RTL, the reverse in LTR, at every depth', () => {
    for (const [selection, open, close] of [[{}, 'ArrowLeft', 'ArrowRight'], [EN, 'ArrowRight', 'ArrowLeft']] as const) {
      inScope(<DropdownMenu label="Actions" items={INVOICE} />, selection)
      screen.getByRole('button').focus()
      type('Enter', 'ArrowDown', close)
      expect(menus(), 'the closing arrow does nothing at the root').toEqual(['Actions'])
      type(open)
      expect(menus()).toEqual(['Actions', 'تصدير'])
      const parent = item('تصدير')
      expect([parent.getAttribute('aria-expanded'), parent.getAttribute('aria-controls')]).toEqual(['true', screen.getByRole('menu', { name: 'تصدير' }).id])
      expect(focused()).toBe(item('ملف PDF'))
      type('ArrowDown', open)
      expect(focused()).toBe(item('CSV'))
      type(close)
      expect(focused()).toBe(item('صيغ أخرى'))
      type(close)
      expect(focused()).toBe(parent)
      expect(menus()).toEqual(['Actions'])
      cleanup()
    }
  })

  test('MN-05 Escape closes one level at a time and ends on the trigger', () => {
    const changes: unknown[] = []
    inScope(<DropdownMenu label="إجراءات" items={INVOICE} onOpenChange={(open, { reason }) => changes.push([open, reason])} />)
    const trigger = screen.getByRole('button')
    trigger.focus()
    type('Enter', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter')
    expect(menus()).toEqual(['إجراءات', 'تصدير', 'صيغ أخرى'])
    type('Escape')
    expect([menus().length, focused()]).toEqual([2, item('صيغ أخرى')])
    type('Escape')
    expect([menus().length, focused()]).toEqual([1, item('تصدير')])
    type('Escape')
    expect([menus().length, focused()]).toEqual([0, trigger])
    expect(changes).toEqual([[true, 'trigger'], [false, 'escape']])
  })

  test('MN-06 Tab closes every level, puts focus back on the trigger and lets the key through, so the browser moves on from there', () => {
    const changes: unknown[] = []
    inScope(<DropdownMenu label="إجراءات" items={INVOICE} onOpenChange={(open, { reason }) => changes.push([open, reason])} />)
    screen.getByRole('button').focus()
    type('Enter', 'ArrowDown', 'ArrowLeft')
    expect(key('Tab'), 'Tab keeps its default action').toBe(true)
    expect([menus().length, focused()]).toEqual([0, screen.getByRole('button')])
    expect(changes.at(-1)).toEqual([false, 'tab'])
  })

  test('MN-07 an outside press closes every level; a press inside a submenu does not; focus moved elsewhere by code closes too', () => {
    const changes: unknown[] = []
    inScope(
      <>
        <DropdownMenu label="إجراءات" items={INVOICE} onOpenChange={(open, { reason }) => changes.push([open, reason])} />
        <input aria-label="بحث" />
      </>,
    )
    const trigger = screen.getByRole('button')
    trigger.focus()
    type('Enter', 'ArrowDown', 'ArrowLeft')
    fireEvent.pointerDown(item('ملف PDF'))
    expect(menus()).toHaveLength(2)
    fireEvent.pointerDown(document.body)
    expect([menus().length, focused()]).toEqual([0, trigger])
    expect(changes.at(-1)).toEqual([false, 'outside'])
    type('Enter')
    act(() => screen.getByRole('textbox').focus())
    expect([menus().length, focused()]).toEqual([0, screen.getByRole('textbox')])
    expect(changes.at(-1)).toEqual([false, 'blur'])
  })

  test('MN-08 typeahead finds Arabic items: tashkeel and digit system do not matter, the two-letter «لا» key works, Space continues a search', () => {
    inScope(<DropdownMenu label="إجراءات" items={['نَسخ', 'تقرير 2026', 'لا شيء', 'حفظ', 'حفظ باسم']} />)
    screen.getByRole('button').focus()
    type('Enter', 'ن')
    expect(focused()).toBe(item('نَسخ'))
    wait(600)
    type(...'تقرير ٢'.split(''))
    expect(focused()).toBe(item('تقرير 2026'))
    wait(600)
    type('لا')
    expect(focused()).toBe(item('لا شيء'))
    wait(600)
    type(...'حفظ ب'.split(''))
    expect(focused()).toBe(item('حفظ باسم'))
  })

  test('MN-09 a held Enter opens the menu and does not choose the first item with its repeats', () => {
    const chosen: string[] = []
    inScope(<DropdownMenu label="إجراءات" items={INVOICE} onSelect={(k) => chosen.push(k)} />)
    screen.getByRole('button').focus()
    type('Enter')
    expect(key('Enter', { repeat: true })).toBe(false)
    expect([menus().length, chosen.length]).toEqual([1, 0])
    type('Enter')
    expect(chosen).toEqual(['edit'])
  })
})

describe('DropdownMenu — items', () => {
  test('MN-10 an item is named by its label alone; shortcut and description describe it; the shortcut is LTR-isolated inside the Arabic row', () => {
    inScope(<DropdownMenu label="إجراءات" items={[...INVOICE, 'تصدير إلى Excel']} />)
    fireEvent.click(screen.getByRole('button'))
    const edit = screen.getByRole('menuitem', { name: 'تعديل', description: 'Ctrl+E' })
    const hint = edit.querySelector('kbd')!
    expect([hint.dir, hint.textContent]).toEqual(['ltr', 'Ctrl+E'])
    screen.getByRole('menuitem', { name: 'حذف الفاتورة', description: 'لا يمكن التراجع' })
    expect([...item('تصدير إلى Excel').querySelectorAll('bdi bdi')].map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['ltr', 'Excel']])
  })

  test('MN-11 checkbox items: Space toggles and stays, Enter toggles and closes, closeOnSelect={false} stays; uncontrolled state survives closing', () => {
    const seen: unknown[] = []
    inScope(<DropdownMenu label="الأعمدة" items={[{ type: 'checkbox', key: 'date', label: 'التاريخ', defaultChecked: true, onCheckedChange: (c) => seen.push(['date', c]) }, { type: 'checkbox', key: 'tax', label: 'الضريبة', closeOnSelect: false, onCheckedChange: (c) => seen.push(['tax', c]) }]} onSelect={(k) => seen.push(k)} />)
    const box = (name: string) => item(name, 'menuitemcheckbox').getAttribute('aria-checked')
    screen.getByRole('button').focus()
    type('Enter')
    expect([box('التاريخ'), box('الضريبة')]).toEqual(['true', 'false'])
    type(' ')
    expect([box('التاريخ'), menus().length]).toEqual(['false', 1])
    fireEvent.click(item('الضريبة', 'menuitemcheckbox'))
    expect([box('الضريبة'), menus().length]).toEqual(['true', 1])
    type('Home', 'Enter')
    expect(menus()).toHaveLength(0)
    type('Enter')
    expect([box('التاريخ'), box('الضريبة')]).toEqual(['true', 'true'])
    expect(seen).toEqual([['date', false], ['tax', true], ['date', true]])
  })

  test('MN-12 a radio group is a group named by its label with one choice; two groups may offer the same value; choosing the chosen one reports nothing', () => {
    const seen: unknown[] = []
    const items: MenuItem[] = [
      { type: 'radio-group', label: 'الترتيب', defaultValue: 'none', onValueChange: (v) => seen.push(['sort', v]), items: [{ value: 'none', label: 'بلا' }, { value: 'new', label: 'الأحدث' }] },
      { type: 'radio-group', label: 'التجميع', onValueChange: (v) => seen.push(['group', v]), items: [{ value: 'none', label: 'بلا' }] },
    ]
    inScope(<DropdownMenu label="عرض" items={items} closeOnSelect={false} />)
    fireEvent.click(screen.getByRole('button'))
    const sort = within(screen.getByRole('group', { name: 'الترتيب' }))
    fireEvent.click(sort.getByRole('menuitemradio', { name: 'بلا' }))
    expect(seen).toEqual([])
    fireEvent.click(sort.getByRole('menuitemradio', { name: 'الأحدث' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'التجميع' })).getByRole('menuitemradio', { name: 'بلا' }))
    expect(seen).toEqual([['sort', 'new'], ['group', 'none']])
    expect(sort.getAllByRole('menuitemradio').map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true'])
  })

  test('MN-13 controlled checked, value and open: the prop decides, and an owner that ignores the change sees no change', () => {
    const seen: unknown[] = []
    function Controlled({ accept }: { accept: boolean }) {
      const [open, setOpen] = useState(false)
      const [value, setValue] = useState<string | null>(null)
      return (
        <DropdownMenu
          label="عرض"
          closeOnSelect={false}
          open={open}
          onOpenChange={(next, { reason }) => { seen.push([next, reason]); if (accept) setOpen(next) }}
          items={[{ type: 'checkbox', label: 'مقفل', checked: false, onCheckedChange: (c) => seen.push(c) }, { type: 'radio-group', label: 'الترتيب', value, onValueChange: setValue, items: [{ value: 'a', label: 'الاسم' }] }]}
        />
      )
    }
    const { unmount } = inScope(<StrictMode><Controlled accept /></StrictMode>)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(item('مقفل', 'menuitemcheckbox'))
    fireEvent.click(item('مقفل', 'menuitemcheckbox'))
    fireEvent.click(item('الاسم', 'menuitemradio'))
    expect([item('مقفل', 'menuitemcheckbox').getAttribute('aria-checked'), item('الاسم', 'menuitemradio').getAttribute('aria-checked')]).toEqual(['false', 'true'])
    type('Escape')
    expect(seen).toEqual([[true, 'trigger'], true, true, [false, 'escape']])
    unmount()
    seen.length = 0
    inScope(<Controlled accept={false} />)
    fireEvent.click(screen.getByRole('button'))
    expect([seen, menus()]).toEqual([[[true, 'trigger']], []])
  })

  test('MN-14 the item’s own onSelect runs first; a dialog opened from an item gets focus, and gives it back to the trigger', async () => {
    const order: string[] = []
    function WithDialog() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <DropdownMenu label="إجراءات" items={[{ key: 'delete', label: 'حذف', onSelect: () => { order.push('item'); setOpen(true) } }]} onSelect={(k) => order.push(k)} onOpenChange={(o) => order.push(o ? 'open' : 'close')} />
          <Dialog open={open} onOpenChange={setOpen} title="حذف الفاتورة؟">{null}</Dialog>
        </>
      )
    }
    inScope(<WithDialog />)
    const trigger = screen.getByRole('button')
    trigger.focus()
    type('Enter', 'Enter')
    expect(order).toEqual(['open', 'item', 'delete', 'close'])
    expect(screen.getByRole('dialog').contains(focused())).toBe(true)
    await act(async () => type('Escape')) // the dialog restores focus in a microtask, once the page is not inert
    expect([screen.queryByRole('dialog'), focused()]).toEqual([null, trigger])
  })

  test('MN-15 inside a modal dialog the menu is not inert, keeps focus against the dialog’s trap, and Escape closes the menu before the dialog', () => {
    inScope(<Dialog open onOpenChange={() => {}} title="فاتورة"><DropdownMenu label="إجراءات" items={INVOICE} /></Dialog>)
    screen.getByRole('button', { name: 'إجراءات' }).focus()
    type('Enter', 'ArrowDown', 'ArrowLeft')
    expect(focused()).toBe(item('ملف PDF'))
    expect(focused().closest('[inert]')).toBeNull()
    type('Escape', 'Escape')
    expect([menus().length, screen.queryAllByRole('dialog').length, focused().getAttribute('data-hz')]).toEqual([0, 1, 'button'])
  })

  test('MN-16 your own trigger keeps its handlers and gets the ARIA; disabled blocks opening; empty items say so; duplicate keys fail with the fix', () => {
    const clicks: string[] = []
    const ref = createRef<HTMLDivElement>()
    inScope(<DropdownMenu ref={ref} id="actions" className="w-60" data-testid="panel" label="المزيد" items={[]} trigger={<button type="button" onClick={() => clicks.push('own')}>⋯</button>} />)
    const trigger = screen.getByRole('button', { name: '⋯' })
    fireEvent.click(trigger)
    const menu = screen.getByRole('menu', { name: 'المزيد' })
    expect([clicks, trigger.getAttribute('aria-controls'), ref.current, menu.id, menu.className, menu.dataset.testid]).toEqual([['own'], 'actions', menu, 'actions', 'w-60', 'panel'])
    expect(within(menu).getByRole('menuitem').textContent).toBe('لا توجد إجراءات متاحة')
    cleanup()
    inScope(<DropdownMenu label="Actions" items={[]} labels={{ empty: 'Nothing here' }} defaultOpen />, EN)
    expect(screen.getByRole('menuitem').textContent).toBe('Nothing here')
    cleanup()
    inScope(<DropdownMenu label="إجراءات" items={INVOICE} disabled trigger={<Button>إجراءات</Button>} />)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowDown' })
    expect([menus().length, (screen.getByRole('button') as HTMLButtonElement).disabled]).toEqual([0, true])
    cleanup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => inScope(<DropdownMenu label="إجراءات" items={['نسخ', 'نسخ']} />)).toThrow(/unique/)
  })
})

describe('ContextMenu', () => {
  const Area = (props: Partial<Parameters<typeof ContextMenu>[0]>) => (
    <ContextMenu label="إجراءات الصف" items={INVOICE} {...props}>
      <p>فاتورة ١٠٤</p>
      <input aria-label="ملاحظة" />
    </ContextMenu>
  )
  const right = (el: Element, x: number, y: number) => fireEvent.contextMenu(el, { button: 2, clientX: x, clientY: y })
  const at = () => { const { left, top } = screen.getByRole('menu').style; return [left, top] }

  test('MN-17 right click opens at the pointer on the menu surface, a second one moves it, and the browser menu is prevented', () => {
    inScope(<Area />)
    const text = screen.getByText('فاتورة ١٠٤')
    expect(right(text, 300, 200)).toBe(false)
    expect([at(), focused()]).toEqual([['300px', '200px'], screen.getByRole('menu', { name: 'إجراءات الصف' })])
    fireEvent.pointerDown(text)
    expect(menus()).toEqual([])
    right(text, 40, 60)
    expect(at()).toEqual(['40px', '60px'])
    expect(right(item('تعديل'), 1, 1), 'the menu itself has no browser menu').toBe(false)
    expect(at()).toEqual(['40px', '60px'])
  })

  test('MN-18 Shift+F10 and the Menu key open on the first item at the focused element’s reading-start corner; Escape returns focus to it', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [left, width] = this.dataset.hz === 'context-menu' ? [100, 400] : [0, 0]
      return { x: left, y: 50, left, right: left + width, top: 50, bottom: 90, width, height: 40 } as DOMRect
    })
    for (const [selection, x] of [[{}, '500px'], [EN, '100px']] as const) {
      inScope(<Area />, selection)
      const area = screen.getByRole('group', { name: 'إجراءات الصف' })
      expect(area.tabIndex).toBe(0)
      for (const [k, init] of [['F10', { shiftKey: true }], ['ContextMenu', {}]] as const) {
        area.focus()
        expect(key(k, init)).toBe(false)
        expect([at()[0], focused()]).toEqual([x, item('تعديل')])
        type('Escape')
        expect(focused()).toBe(area)
      }
      key('F10')
      expect(menus(), 'F10 alone is not ours').toEqual([])
      fireEvent.contextMenu(area) // the event a browser sends for the key: no button 2, no pointer type
      expect(focused()).toBe(item('تعديل'))
      cleanup()
    }
  })

  test('MN-19 a text field inside the area keeps the browser menu; disabled leaves everything to the browser', () => {
    inScope(<Area />)
    expect(right(screen.getByRole('textbox'), 5, 5)).toBe(true)
    expect(menus()).toEqual([])
    cleanup()
    inScope(<Area disabled />)
    expect(right(screen.getByText('فاتورة ١٠٤'), 5, 5)).toBe(true)
    const area = screen.getByRole('group')
    expect([menus().length, area.hasAttribute('tabindex'), area.hasAttribute('aria-describedby')]).toEqual([0, false, false])
  })

  test('MN-20 a long press opens once at the finger; moving the finger (a scroll) cancels it', () => {
    inScope(<Area />)
    const text = screen.getByText('فاتورة ١٠٤')
    const touch = { pointerType: 'touch', isPrimary: true, clientX: 80, clientY: 90 }
    fireEvent.pointerDown(text, touch)
    fireEvent.pointerMove(text, { ...touch, clientY: 120 })
    wait(600)
    expect(menus()).toEqual([])
    fireEvent.pointerDown(text, touch)
    wait(600)
    expect(at()).toEqual(['80px', '90px'])
    fireEvent.contextMenu(text, { clientX: 10, clientY: 10 }) // Android's own report of the same press
    expect(at()).toEqual(['80px', '90px'])
  })

  test('MN-21 the area is the root: ref, id, className and handlers reach it; the hint names the key; focusable={false} removes the Tab stop', () => {
    const ref = createRef<HTMLDivElement>()
    const seen: string[] = []
    inScope(<Area ref={ref} id="row" className="p-4" focusable={false} onContextMenu={(e) => { seen.push('own'); e.preventDefault() }} />, EN)
    const area = screen.getByRole('group', { name: 'إجراءات الصف', description: 'Press Shift+F10 to open the actions menu' })
    expect([ref.current, area.id, area.className, area.hasAttribute('tabindex')]).toEqual([area, 'row', 'p-4', false])
    right(area, 1, 1)
    expect([seen, menus()], 'preventDefault in your handler opts out').toEqual([['own'], []])
  })
})

describe('menu — pointer and position', () => {
  /** A 200×100 trigger/item box per element, so the positioning primitive has something to measure. */
  const boxes = (map: (el: HTMLElement) => [number, number, number, number] | undefined) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [x, y, width, height] = map(this) ?? [0, 0, 0, 0]
      return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height } as DOMRect
    })

  test('MN-22 hovering opens a submenu after a delay without moving focus into it; siblings close it, except while the pointer travels to it', () => {
    boxes((el) => (el.dataset.level === '1' ? [100, 0, 200, 300] : undefined)) // RTL: the submenu is to the left
    inScope(<DropdownMenu label="إجراءات" items={[...INVOICE.slice(0, 2), 'طباعة', 'مشاركة']} />)
    mouseClick(screen.getByRole('button'))
    hover(item('تصدير'), 380, 20)
    expect(menus()).toHaveLength(1)
    wait(120)
    expect([menus().length, focused()]).toEqual([2, item('تصدير')])
    hover(item('طباعة'), 350, 50) // leftwards and down, towards the submenu
    hover(item('مشاركة'), 330, 70)
    expect(focused()).toBe(item('تصدير'))
    wait(250)
    expect(menus(), 'still within the rest time').toHaveLength(2)
    hover(item('ملف PDF'), 290, 90)
    wait(1000)
    expect([menus().length, focused()]).toEqual([2, item('ملف PDF')])
    // The same siblings, reached by moving away from the submenu.
    hover(item('تصدير'), 380, 20)
    hover(item('طباعة'), 390, 50)
    expect(focused()).toBe(item('طباعة'))
    wait(320)
    expect(menus()).toHaveLength(1)
    // Resting inside the safe area: the sibling takes over after a moment.
    hover(item('تصدير'), 380, 20)
    wait(120)
    hover(item('طباعة'), 350, 50)
    wait(320)
    expect(focused()).toBe(item('طباعة'))
    // Touch has no hover: the press opens at once.
    fireEvent.pointerMove(item('تصدير'), { pointerType: 'touch' })
    wait(400)
    expect(menus()).toHaveLength(1)
    mouseClick(item('تصدير'))
    expect(menus()).toHaveLength(2)
  })

  test('MN-23 the safe area is the same triangle mirrored: a property over 600 random points, seed 20261223', () => {
    let state = 20261223
    const random = () => {
      state = (state + 0x6d2b79f5) >>> 0
      let t = Math.imul(state ^ (state >>> 15), state | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const flip = (p: { x: number; y: number }) => ({ x: -p.x, y: p.y })
    let inside = 0
    for (let i = 0; i < 600; i++) {
      const rect = { left: 200, right: 400, top: random() * 60 - 30, bottom: 100 + random() * 200 }
      const apex = { x: random() * 190, y: random() * 40 }
      const previous = { x: apex.x + random() * 20, y: apex.y }
      const point = { x: random() * 260, y: random() * 400 - 50 }
      const answer = isTravellingTo(rect, apex, previous, point)
      expect(isTravellingTo({ ...rect, left: -rect.right, right: -rect.left }, flip(apex), flip(previous), flip(point))).toBe(answer)
      if (answer) {
        inside++
        expect(point.x >= previous.x && point.x <= rect.left && point.y >= Math.min(rect.top, apex.y) - 8 && point.y <= rect.bottom + 8).toBe(true)
      }
    }
    expect(inside).toBeGreaterThan(50)
    expect(isTravellingTo({ left: 0, right: 200, top: 50, bottom: 90 }, { x: 100, y: 20 }, { x: 100, y: 20 }, { x: 100, y: 40 })).toBe(false) // stacked
  })

  test('MN-24 a submenu opens on the inline-end side, flips when that side has no room, and goes under its item when neither has', () => {
    const width = vi.spyOn(document.documentElement, 'clientWidth', 'get')
    const place = (selection: object, itemX: number, viewport: number) => {
      width.mockReturnValue(viewport)
      boxes((el) => (el.dataset.hz === 'menu' ? [0, 0, 200, 150] : el.dataset.slot === 'item' ? [itemX, 40, 180, 40] : undefined))
      inScope(<DropdownMenu label="إجراءات" items={INVOICE} />, selection)
      screen.getByRole('button').focus()
      type('Enter', 'ArrowDown', 'Enter')
      const sub = screen.getByRole('menu', { name: 'تصدير' })
      const result = [sub.dataset.placement, sub.style.left]
      cleanup()
      return result
    }
    expect(place({}, 500, 1000)).toEqual(['inline-end-start', '298px']) // RTL: 500 − 2 − 200
    expect(place(EN, 500, 1000)).toEqual(['inline-end-start', '682px']) // LTR: 500 + 180 + 2
    expect(place({}, 100, 1000)).toEqual(['inline-start-start', '282px'])
    expect(place(EN, 700, 1000)).toEqual(['inline-start-start', '498px'])
    expect(place({}, 100, 390)).toEqual(['block-end-end', '100px'])
  })
})

describe('useMenu — in somebody else’s markup', () => {
  function Panel({ menu, level }: { menu: MenuController; level: MenuLevel }) {
    const { style } = useMenuPosition(menu, level)
    return (
      <ul {...menu.getMenuProps(level)} style={style}>
        {level.entries.map((entry) => entry.type === 'item' && <li key={entry.key} {...menu.getItemProps(entry)}>{entry.label}</li>)}
      </ul>
    )
  }
  function Plain({ context = false, dir, onSelect }: { context?: boolean; dir?: 'ltr'; onSelect?: (key: string) => void }) {
    const menu = useMenu({ label: 'إجراءات', items: ['نسخ', { label: 'المزيد', items: ['طباعة'] }], onSelect, dir })
    const { getTriggerProps } = useMenuTrigger(menu)
    const { getAreaProps } = useContextMenuTrigger(menu)
    return (
      <>
        {context ? <section {...getAreaProps({ tabIndex: 0 })}>منطقة</section> : <button {...getTriggerProps()}>إجراءات</button>}
        {menu.levels.map((level) => <Panel key={level.parentKey} menu={menu} level={level} />)}
      </>
    )
  }

  test('MN-25 the hooks drive a bare <button> and a bare <section> with no hayzo component and no ExperienceScope: RTL by default, LTR when told', () => {
    const chosen: string[] = []
    render(<Plain onSelect={(k) => chosen.push(k)} />)
    screen.getByRole('button').focus()
    type('Enter', 'ArrowDown', 'ArrowLeft')
    expect(focused()).toBe(item('طباعة'))
    type('Enter')
    expect([chosen, menus().length, focused()]).toEqual([['طباعة'], 0, screen.getByRole('button')])
    cleanup()
    render(<Plain dir="ltr" />)
    screen.getByRole('button').focus()
    type('Enter', 'ArrowDown', 'ArrowLeft')
    expect(menus()).toHaveLength(1)
    type('ArrowRight')
    expect(focused()).toBe(item('طباعة'))
    cleanup()
    render(<Plain context />)
    const area = screen.getByText('منطقة')
    area.focus()
    key('F10', { shiftKey: true })
    expect(focused()).toBe(item('نسخ'))
    type('Escape')
    expect(focused()).toBe(area)
  })
})

describe('menu — gates', () => {
  const ALL: MenuItem[] = [
    ...INVOICE,
    { type: 'group', label: 'العرض', items: [{ type: 'checkbox', label: 'الضريبة', defaultChecked: true, icon: <svg /> }] },
    { type: 'radio-group', label: 'الترتيب', defaultValue: 'new', items: [{ value: 'new', label: 'الأحدث' }] },
  ]
  const Sample = () => (
    <>
      <DropdownMenu label="إجراءات" items={ALL} defaultOpen />
      <ContextMenu label="إجراءات الصف" items={ALL}>صف</ContextMenu>
    </>
  )

  test('MN-26 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['role=menu', 'role=menuitemcheckbox', 'role=menuitemradio', 'aria-checked=true', 'aria-haspopup=menu', 'data-hz=context-menu', 'data-tone=danger', 'data-slot=shortcut']) expect(shape, hook).toContain(hook)
  })

  test('MN-27 menu.css is layered, colour-free, logical and reads exactly the menu tokens, which resolve everywhere and follow the naming rule; lines have room for tashkeel', () => {
    expect(layer.id).toBe('hz-components-menu')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'menu', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const css = recipe.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/(^|[^-\w])(left|right|width|height)\s*:|letter-spacing|text-overflow/)
    const lineHeight = Number(/line-height: ([\d.]+)/.exec(css)![1])
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) expect(lineHeight, font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
  })

  test('MN-28 contrast in every selection: text 4.5:1 on the panel and on the active item, focus ring 3:1', () => {
    const on = ['component.menu.background', 'component.menu.item.background-active']
    const pairs: ContrastPair[] = [
      ...['foreground', 'muted', 'danger'].map((name): ContrastPair => ({ foreground: `component.menu.${name}`, backgrounds: on, use: 'text' })),
      { foreground: 'component.menu.focus.color', backgrounds: [...on, 'color.surface.canvas'], use: 'ui' },
      { foreground: 'component.menu.border-color', backgrounds: ['component.menu.background'], use: 'decorative' },
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
  })

  test('MN-29 the contract anatomies are exactly the rendered slots, and every slot and variant value has a selector in the recipe', () => {
    inScope(<DropdownMenu label="فارغة" items={[]} defaultOpen />)
    const empty = screen.getByRole('menu')
    cleanup()
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(MENU_CONTRACT, [empty, screen.getByRole('menu')])
    expectContractMatchesDom(CONTEXT_MENU_CONTRACT, container.querySelector("[data-hz='context-menu']"))
    for (const slot of MENU_CONTRACT.anatomy.filter((s) => s !== 'root')) expect(recipe).toContain(`[data-slot='${slot}']`)
    for (const [axis, values] of Object.entries(MENU_CONTRACT.variants)) for (const value of values) expect(recipe).toContain(`[data-${axis}='${value}']`)
  })
})
