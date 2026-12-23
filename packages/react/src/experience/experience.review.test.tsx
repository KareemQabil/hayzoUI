// @vitest-environment jsdom
/** Independent review of <Experience>: typed inputs, pending work, confirmation races, focus and cleanup. */
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { GRAMMARS, GRAMMAR_IDS, TASKS, compose, posCheckout, posShiftCloseSample, type DataType, type InformationItemInput, type TaskInput } from '@hayzo/experience'
import { layerCount, scrollLockCount } from '../behavior/overlay'
import { ExperienceScope } from '../platform/experience'
import { inScope } from '../testing'
import { Experience, type ExperienceProps } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const egp = (minor: number) => ({ minor, currency: 'EGP' })
const KEYS = ['goal', 'success', 'note', 'send', 'go', 'ready', 'busy', 'rows', 'name', 'price', 'count', 'share', 'day', 'tel', 'code', 'gift', 'qty', 'search']
const TEXT = Object.fromEntries(KEYS.map((key) => [`y.${key}`, { ar: `نص ${key}`, en: key }]))
const input = (id: string, dataType: DataType, label = `y.${id}`): InformationItemInput => ({ id, kind: 'input', dataType, importance: 'primary', volatility: 'session', label })
const task = (over: Partial<TaskInput> = {}): TaskInput => ({
  id: 'y.form', version: '0.1.0',
  intent: { goal: 'y.goal', success: 'y.success', completedBy: 'send' },
  information: [input('note', 'text')],
  actions: [{ id: 'send', label: 'y.send', importance: 'primary', frequency: 'every-time', risk: 'reversible', shortcut: 'confirm' }],
  states: [{ id: 'ready', kind: 'ready', label: 'y.ready' }, { id: 'busy', kind: 'offline', label: 'y.busy', unavailableActions: ['send'] }],
  initial: 'ready',
  transitions: [{ from: 'ready', to: 'busy', on: { event: 'y.busy' } }],
  ...over,
})
const type = (el: HTMLElement, value: string) => {
  act(() => el.focus())
  fireEvent.change(el, { target: { value } })
  fireEvent.blur(el)
}
const Till = (props: Partial<ExperienceProps>) => <Experience task={posCheckout} grammar="operator-dense" situation={GRAMMARS['operator-dense'].defaults} {...props} />

test('XR-29 an input of the task is the field of its data type: canonical values from Arabic-Indic, Extended and pasted digits, null when emptied', () => {
  const onItemValueChange = vi.fn()
  const last = (id: string) => onItemValueChange.mock.calls.filter(([item]) => item === id).at(-1)?.[1]
  const form = task({ information: [input('price', 'money'), input('count', 'quantity'), input('share', 'percent'), input('tel', 'phone'), input('code', 'identifier'), input('gift', 'boolean'), input('day', 'date')] })
  const { container } = inScope(<Experience task={form} messages={TEXT} onItemValueChange={onItemValueChange} />)
  const field = (id: string) => container.querySelector<HTMLInputElement>(`[data-item="${id}"] input`)!
  type(field('price'), '١٢٫٥')
  expect(last('price')).toEqual({ minor: 1250, currency: 'EGP' })
  type(field('price'), '\u200f۱۲٫۷۵\u00a0')
  expect(last('price')).toEqual({ minor: 1275, currency: 'EGP' })
  type(field('price'), '')
  expect(last('price')).toBeNull()
  type(field('count'), '٣')
  expect(last('count')).toBe(3)
  type(field('share'), '١٤')
  expect(last('share')).toBe(0.14)
  type(field('tel'), '٠١٠٠١٢٣٤٥٦٧')
  expect(last('tel')).toBe('+201001234567')
  type(field('code'), 'INV-7')
  expect(last('code')).toBe('INV-7')
  expect(field('code').dir).toBe('ltr')
  fireEvent.click(screen.getByRole('checkbox', { name: 'نص gift' }))
  expect(last('gift')).toBe(true)
  expect(container.querySelector('[data-item="day"] [data-hz="date-field"]')).toBeTruthy()
  expect(container.textContent).not.toContain('[object Object]')
})

test('XR-30 an editable field of a row is a control of its own type, never a silent read-only value', () => {
  const onItemValueChange = vi.fn()
  const rows = task({ information: [{ id: 'rows', kind: 'collection', dataType: 'record', importance: 'primary', volatility: 'session', label: 'y.rows', cardinality: { typical: 3 }, fields: [
    { id: 'name', dataType: 'text', importance: 'critical', label: 'y.name' },
    { id: 'price', dataType: 'money', importance: 'primary', label: 'y.price', editable: true },
  ] }] })
  const row = { id: 'r1', name: 'قهوة Turkish', price: egp(500) }
  for (const grammar of GRAMMAR_IDS) {
    inScope(<Experience task={rows} grammar={grammar} messages={TEXT} values={{ rows: [row] }} onItemValueChange={onItemValueChange} />)
    const field = screen.getByRole('textbox', { name: /نص price: قهوة Turkish/ })
    type(field, '٧٫٢٥')
    expect(onItemValueChange, grammar).toHaveBeenLastCalledWith('rows', { minor: 725, currency: 'EGP' }, { field: 'price', entry: row, index: 0 })
    cleanup()
    onItemValueChange.mockClear()
  }
})

test('XR-31 a question that is still open when its action becomes unavailable does not run it', () => {
  const onAction = vi.fn()
  const ask = task({ actions: [{ ...task().actions[0]!, confirmation: 'explicit' }] })
  const at = (state: string) => <ExperienceScope><Experience task={ask} messages={TEXT} state={state} onAction={onAction} /></ExperienceScope>
  const { rerender } = render(at('ready'))
  fireEvent.click(document.querySelector('[data-action="send"] button')!)
  expect(screen.getByRole('dialog')).toBeTruthy()
  rerender(at('busy'))
  const confirm = screen.queryByRole('dialog')
  if (confirm) fireEvent.click(within(confirm).getByRole('button', { name: 'نص send' }))
  expect(onAction).not.toHaveBeenCalled()
})

test('XR-32 a held Enter does not answer an inline confirmation by itself, and a button that became unavailable is no longer waiting', () => {
  const onAction = vi.fn()
  const inline = task({ actions: [{ ...task().actions[0]!, confirmation: 'inline' }] })
  const at = (state: string) => <ExperienceScope><Experience task={inline} messages={TEXT} state={state} onAction={onAction} /></ExperienceScope>
  const { rerender } = render(at('ready'))
  const button = () => document.querySelector<HTMLButtonElement>('[data-action="send"] button')!
  button().focus()
  fireEvent.click(button())
  // A browser clicks again for every repeated keydown it is allowed to act on.
  expect(fireEvent.keyDown(button(), { key: 'Enter', repeat: true })).toBe(false)
  expect(fireEvent.keyDown(button(), { key: 'Enter' })).toBe(true)
  rerender(at('busy'))
  rerender(at('ready'))
  expect(button().textContent).not.toContain('ضغطة ثانية')
  fireEvent.click(button())
  expect(onAction).not.toHaveBeenCalled()
})

test('XR-33 focus asked for on mount follows the measured width: it survives the first re-composition, and a phone keeps none', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get')
  for (const each of Object.values(TASKS)) {
    for (const [px, viewport] of [[1200, 'wide'], [800, 'medium'], [400, 'narrow']] as const) {
      width.mockReturnValue(px)
      inScope(<Experience task={each} situation={{ inputModality: 'keyboard' }} values={{ denominations: posShiftCloseSample.denominations }} autoFocus />)
      const first = compose(each, { situation: { viewport, inputModality: 'keyboard' } }).initialFocus
      expect(document.querySelector('[data-hz="experience"]')!.getAttribute('data-viewport')).toBe(viewport)
      expect(document.activeElement?.closest('[data-item]')?.getAttribute('data-item') ?? null, `${each.id} ${viewport}`).toBe(first?.id ?? null)
      cleanup()
    }
  }
})

test('XR-34 editing keys stay with a field that has text, and a Shift+letter shortcut never swallows typing', () => {
  const onAction = vi.fn()
  inScope(<Till onAction={onAction} shortcuts={{ hold: 'Shift+H', delete: 'Alt+Backspace' }} />)
  const search = screen.getByRole<HTMLInputElement>('searchbox')
  search.focus()
  expect(fireEvent.keyDown(search, { key: 'H', code: 'KeyH', shiftKey: true })).toBe(true)
  expect(onAction).not.toHaveBeenCalled()
  fireEvent.change(search, { target: { value: 'جبنة رومي' } })
  // Option+Backspace deletes a word on a Mac.
  expect(fireEvent.keyDown(search, { key: 'Backspace', code: 'Backspace', altKey: true })).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.change(search, { target: { value: '' } })
  expect(fireEvent.keyDown(search, { key: 'Backspace', code: 'Backspace', altKey: true })).toBe(false)
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('XR-35 another task starts clean: what was typed, asked or armed for the last one does not carry over', () => {
  const onAction = vi.fn()
  const inline = (id: string) => task({ id, actions: [{ ...task().actions[0]!, confirmation: 'inline' }] })
  const [a, b] = [inline('y.a'), inline('y.b')]
  const at = (t: TaskInput) => <ExperienceScope><Experience task={t} messages={TEXT} onAction={onAction} /></ExperienceScope>
  const { rerender } = render(at(a))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'مَلاحظة Note ١٢' } })
  expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('مَلاحظة Note ١٢')
  fireEvent.click(document.querySelector('[data-action="send"] button')!)
  rerender(at(b))
  expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('')
  fireEvent.click(document.querySelector('[data-action="send"] button')!)
  expect(onAction).not.toHaveBeenCalled()
})

test('XR-36 a control is never nested in the button that picks its row', () => {
  const picks = task({ information: [
    input('search', 'text'),
    { id: 'rows', kind: 'collection', dataType: 'record', importance: 'primary', volatility: 'session', label: 'y.rows', dependsOn: ['search'], feeds: ['basket'], cardinality: { typical: 20 }, fields: [
      { id: 'qty', dataType: 'quantity', importance: 'critical', label: 'y.qty', editable: true },
      { id: 'name', dataType: 'text', importance: 'critical', label: 'y.name' },
    ] },
    { id: 'basket', kind: 'collection', dataType: 'record', importance: 'primary', volatility: 'session', label: 'y.goal', cardinality: { typical: 3 }, fields: [{ id: 'name', dataType: 'text', importance: 'critical', label: 'y.name' }] },
  ] })
  for (const grammar of GRAMMAR_IDS) {
    const onEntrySelect = vi.fn()
    inScope(<Experience task={picks} grammar={grammar} messages={TEXT} values={{ rows: [{ id: 'r1', name: 'شاي', qty: 1 }] }} onEntrySelect={onEntrySelect} />)
    if (!document.querySelector('[data-entry]')) fireEvent.click(document.querySelector('[data-opens]')!)
    expect(document.querySelector('[data-item="rows"] input'), grammar).toBeTruthy()
    expect(document.querySelector('button button, button input'), grammar).toBeNull()
    fireEvent.click(document.querySelector('[data-entry]')!)
    expect(onEntrySelect, grammar).toHaveBeenCalledTimes(1)
    cleanup()
  }
})

test('XR-37 StrictMode, and unmounting with a drawer, a question or a promise open, leave no lock, inert or listener behind', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const onAction = vi.fn(() => new Promise<void>(() => {}))
  const mountTill = () => render(<StrictMode><ExperienceScope><Till onAction={onAction} /></ExperienceScope></StrictMode>)
  const clean = () => {
    expect([layerCount(), scrollLockCount(), document.querySelectorAll('[inert]').length, document.body.style.overflow]).toEqual([0, 0, 0, ''])
    fireEvent.keyDown(document.body, { key: 'F8' })
  }
  let page = mountTill()
  fireEvent.keyDown(document.body, { key: 'F8' })
  expect(onAction).toHaveBeenCalledTimes(1)
  fireEvent.keyDown(document.body, { key: 'F8' })
  expect(onAction).toHaveBeenCalledTimes(1)
  page.unmount()
  clean()
  page = mountTill()
  fireEvent.click(document.querySelector('[data-opens]')!)
  expect(scrollLockCount()).toBe(1)
  page.unmount()
  clean()
  page = mountTill()
  fireEvent.click(document.querySelector('[data-action="void-order"] button')!)
  page.unmount()
  clean()
  expect(onAction).toHaveBeenCalledTimes(1)
  expect(error).not.toHaveBeenCalled()
})

test('XR-38 the root takes ref, class, style, id and data attributes, and content of any length or script stays whole', () => {
  let node: HTMLDivElement | null = null
  const long = 'مُحَوَّجَة Turkish Coffee ٢٥٠ جم '.repeat(40).trim()
  inScope(<Experience task={posCheckout} grammar="touch-guided" ref={(el) => void (node = el)} id="till" className="mine" style={{ order: 2 }} data-x="1" values={{ catalogue: [{ id: 1, name: long, price: egp(1) }], customer: long }} />)
  const root = document.getElementById('till')!
  expect(node).toBe(root)
  expect([root.className, root.style.order, root.dataset['x'], root.dataset['hz']]).toEqual(['mine', '2', '1', 'experience'])
  expect(document.querySelector('[data-item="catalogue"] li')!.textContent!.replace(/[\u2066-\u2069]/g, '')).toContain(long)
})

test('XR-39 an emptied or null value stays null: a controlled null clears the field and hearing nothing changes nothing', () => {
  const onItemValueChange = vi.fn()
  const at = (value: unknown) => <ExperienceScope><Experience task={task()} messages={TEXT} values={{ note: value }} onItemValueChange={onItemValueChange} /></ExperienceScope>
  const { rerender } = render(at('أ'))
  const field = () => screen.getByRole<HTMLInputElement>('textbox')
  rerender(at(null))
  expect(field().value).toBe('')
  expect(onItemValueChange).not.toHaveBeenCalled()
  fireEvent.change(field(), { target: { value: 'ب' } })
  expect(onItemValueChange).toHaveBeenCalledWith('note', 'ب', { field: null, entry: null, index: null })
  expect(field().value).toBe('')
  rerender(at('ب'))
  fireEvent.change(field(), { target: { value: '' } })
  expect(onItemValueChange).toHaveBeenLastCalledWith('note', null, { field: null, entry: null, index: null })
})

test('XR-40 the same keys do the same in Arabic and in English, and every control has a name', () => {
  for (const language of ['ar', 'en'] as const) {
    const onAction = vi.fn()
    inScope(<Till onAction={onAction} />, { language })
    fireEvent.keyDown(document.body, { key: language === 'ar' ? 'ح' : 'p', code: 'KeyP', ctrlKey: true })
    expect(onAction).toHaveBeenLastCalledWith('reprint-receipt', { source: 'shortcut' })
    cleanup()
    for (const each of Object.values(TASKS)) {
      for (const grammar of GRAMMAR_IDS) {
        inScope(<Experience task={each} grammar={grammar} />, { language })
        for (const role of ['button', 'textbox', 'searchbox', 'table', 'list'] as const) {
          expect(screen.queryAllByRole(role, { name: '' }), `${each.id} ${grammar} ${role}`).toEqual([])
        }
        cleanup()
      }
    }
  }
}, 120_000)

test('XR-41 the first measurement leaves out the padding a host gives the element, as the observer does', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1040)
  inScope(<Experience task={posCheckout} style={{ paddingInlineStart: 16, paddingInlineEnd: 16 }} />)
  expect(document.querySelector('[data-hz="experience"]')!.getAttribute('data-viewport')).toBe('medium')
})

test('XR-42 typing into a query the host controls does not filter behind its back', () => {
  inScope(<Till grammar="touch-guided" situation={{ viewport: 'wide' }} values={{ 'product-search': 'قهوة', catalogue: [{ id: 1, name: 'شاي', price: egp(1) }, { id: 2, name: 'قهوة', price: egp(2) }] }} />)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
  expect(document.querySelectorAll('[data-item="catalogue"] li')).toHaveLength(2)
})

test('XR-43 leaving a button that waits for its second press withdraws the question', () => {
  const onAction = vi.fn()
  inScope(<Experience task={task({ actions: [{ ...task().actions[0]!, confirmation: 'inline' }] })} messages={TEXT} onAction={onAction} />)
  const button = document.querySelector<HTMLButtonElement>('[data-action="send"] button')!
  act(() => button.focus())
  fireEvent.click(button)
  expect(button.textContent).toContain('ضغطة ثانية')
  act(() => button.blur())
  expect(button.textContent).not.toContain('ضغطة ثانية')
  fireEvent.click(button)
  expect(onAction).not.toHaveBeenCalled()
})

test('XR-44 a drawer left open by one grammar does not come back when that grammar returns', () => {
  const at = (grammar: 'operator-dense' | 'touch-guided') => <ExperienceScope><Experience task={posCheckout} grammar={grammar} situation={GRAMMARS[grammar].defaults} /></ExperienceScope>
  const { rerender } = render(at('operator-dense'))
  fireEvent.click(document.querySelector('[data-opens]')!)
  expect(screen.getByRole('dialog')).toBeTruthy()
  rerender(at('touch-guided'))
  rerender(at('operator-dense'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(scrollLockCount()).toBe(0)
})

test('XR-45 a key of a composition is not a shortcut, and the key listener goes with the experience', () => {
  const live = new Set<unknown>()
  const [add, remove] = [document.addEventListener.bind(document), document.removeEventListener.bind(document)]
  vi.spyOn(document, 'addEventListener').mockImplementation((...args: Parameters<typeof add>) => (args[0] === 'keydown' && live.add(args[1]), add(...args)))
  vi.spyOn(document, 'removeEventListener').mockImplementation((...args: Parameters<typeof remove>) => (args[0] === 'keydown' && live.delete(args[1]), remove(...args)))
  const onAction = vi.fn()
  const { unmount } = render(<StrictMode><ExperienceScope><Till onAction={onAction} /></ExperienceScope></StrictMode>)
  expect(live.size).toBe(1)
  fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'F8', isComposing: true })
  expect(onAction).not.toHaveBeenCalled()
  unmount()
  expect(live.size).toBe(0)
})

test('XR-46 a column that holds a control is as wide as the control and its padding, also at touch sizes', () => {
  for (const [context, least] of [['erp', 204], ['pos', 240]] as const) {
    inScope(<Till values={{ 'order-lines': [{ id: 1, product: 'شاي', quantity: 1, 'unit-price': egp(1), 'line-total': egp(1) }] }} />, { context })
    const cell = screen.getByRole('spinbutton').closest('td')!
    const column = document.querySelectorAll<HTMLElement>('[data-item="order-lines"] col')[cell.cellIndex]!
    expect(parseFloat(column.style.inlineSize), context).toBeGreaterThanOrEqual(least)
    cleanup()
  }
})
