// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { GRAMMARS, GRAMMAR_IDS, TASKS, checkEquivalence, compose, defineGrammar, defineTask, erpCustomerLedger, labelOf, posCheckout, posShiftClose, primaryActionOf, type ExperienceTree, type TaskInput, type TaskSpec } from '@hayzo/experience'
import { layer } from '@hayzo/styles/components/experience'
import { safeLineHeight } from '@hayzo/styles/typography'
import { contrastRatio, parseColor } from '@hayzo/tokens/color'
import { ALL_APPEARANCE_SELECTIONS, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../testing'
import { ExperienceScope } from '../platform/experience'
import { EXPERIENCE_CONTRACT, Experience, useExperienceTree, type ExperienceProps, type ExperienceSlotInfo } from './index'
import { EXPERIENCE_SHORTCUTS, matchesShortcut } from './shortcuts'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const recipe = readStyles('@hayzo/styles/components/experience/experience.css')
const ar = (code: string) => labelOf(code, 'ar')!
const egp = (minor: number) => ({ minor, currency: 'EGP' })
const CATALOGUE = [
  { id: 'p1', name: 'قهوة تركي 250 جم', price: egp(14500), stock: 34, sku: 'CF-0250' },
  { id: 'p2', name: 'جبنة رومي قديمة', price: egp(23800), stock: 9, sku: 'CH-RM-01' },
  { id: 'p3', name: 'Nescafé Gold برطمان', price: egp(31500), stock: 18, sku: 'CF-NG' },
]
const VALUES = {
  catalogue: CATALOGUE,
  'order-lines': [{ id: 'p1', product: 'قهوة تركي 250 جم', quantity: 2, 'unit-price': egp(14500), 'line-total': egp(29000) }],
  subtotal: egp(29000), discount: egp(0), tax: egp(4060), total: egp(33060),
  customer: 'منى Adel', 'customer-phone': '+201001234567', connection: 'متصل', 'pending-sync': 0,
}
const Till = (props: Partial<ExperienceProps>) => <Experience task={posCheckout} values={VALUES} grammar="operator-dense" situation={GRAMMARS['operator-dense'].defaults} {...props} />
const root = () => document.querySelector<HTMLElement>('[data-hz="experience"]')!
const press = (init: KeyboardEventInit, target: Element = document.activeElement ?? document.body) => fireEvent.keyDown(target, init)

/** Every item and action a person can get to: in the page, in each drawer, in each menu. */
function reachable(task: TaskSpec): { items: Set<string>; actions: Set<string> } {
  const items = new Set<string>()
  const actions = new Set<string>()
  const collect = () => {
    document.querySelectorAll<HTMLElement>('[data-item]').forEach((el) => items.add(el.dataset['item']!))
    document.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => actions.add(el.dataset['action']!))
  }
  collect()
  const openers = document.querySelectorAll('[data-opens]').length
  for (let i = 0; i < openers; i++) {
    fireEvent.click(document.querySelectorAll('[data-opens]')[i]!)
    collect()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  }
  const menus = root().querySelectorAll('[data-slot="menu"] button').length
  for (let i = 0; i < menus; i++) {
    fireEvent.click(root().querySelectorAll('[data-slot="menu"] button')[i]!)
    for (const entry of screen.getAllByRole('menuitem')) {
      const action = task.actions.find((a) => entry.textContent!.startsWith(ar(a.label)))
      if (action) actions.add(action.id)
    }
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  }
  return { items, actions }
}

test('XR-01 `<Experience task={posCheckout} />` alone is a named group of labelled regions with one primary action', () => {
  inScope(<Experience task={posCheckout} />)
  expect(screen.getByRole('group', { name: ar('pos.checkout.goal') })).toBe(root())
  expect(screen.getByRole('region', { name: 'مساحة العمل' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'دفع' })).toBeTruthy()
  expect(document.querySelectorAll('[data-primary]')).toHaveLength(1)
})

test('XR-02 every item and action of the three tasks can be reached in every grammar', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  for (const task of Object.values(TASKS)) {
    for (const grammar of GRAMMAR_IDS) {
      inScope(<Experience task={task} grammar={grammar} situation={GRAMMARS[grammar].defaults} />)
      const { items, actions } = reachable(task)
      expect([...items].sort(), `${task.id} ${grammar}`).toEqual(task.information.map((i) => i.id).sort())
      expect([...actions].sort(), `${task.id} ${grammar}`).toEqual(task.actions.map((a) => a.id).sort())
      cleanup()
    }
  }
})

test('XR-03 regions are landmarks with unique names, and `label` keeps two experiences apart', () => {
  inScope(<><Till label="صندوق 1" /><Till label="صندوق 2" /></>)
  const names = [...document.querySelectorAll('section[data-region]')].map((el) => el.getAttribute('aria-label'))
  expect(names.length).toBeGreaterThan(6)
  expect(new Set(names).size).toBe(names.length)
  expect(screen.getByRole('region', { name: 'الملخص، صندوق 1' })).toBeTruthy()
})

test('XR-04 the primary action is unique, focusable and the last stop of the command bar, in Arabic and in English', () => {
  for (const language of ['ar', 'en'] as const) {
    for (const grammar of GRAMMAR_IDS) {
      inScope(<Experience task={posCheckout} grammar={grammar} situation={{ viewport: GRAMMARS[grammar].defaults.viewport }} />, { language })
      const bar = document.querySelector('[data-region="command-bar"]')!
      const buttons = within(bar as HTMLElement).getAllByRole('button')
      const primary = bar.querySelector<HTMLElement>('[data-primary] button')!
      expect(buttons.at(-1)).toBe(primary)
      primary.focus()
      expect(document.activeElement).toBe(primary)
      expect(primary.closest('[data-action]')!.getAttribute('data-action')).toBe(primaryActionOf(compose(posCheckout)))
      cleanup()
    }
  }
})

test('XR-05 switching the grammar changes regions and arrangement, not what can be done', () => {
  const at = (grammar: 'operator-dense' | 'touch-guided') => <ExperienceScope><Experience task={posCheckout} values={VALUES} grammar={grammar} situation={GRAMMARS[grammar].defaults} /></ExperienceScope>
  const { rerender } = render(at('operator-dense'))
  const lines = () => document.querySelector('[data-item="order-lines"]')!
  expect([lines().getAttribute('data-arrangement'), lines().closest('[data-region]')!.getAttribute('data-region')]).toEqual(['table', 'workspace'])
  const before = reachable(posCheckout)
  rerender(at('touch-guided'))
  expect([lines().getAttribute('data-arrangement'), lines().closest('[data-region]')!.getAttribute('data-region')]).toEqual(['list', 'summary'])
  expect(document.querySelector('ul[data-arrangement="grid"]')).toBeTruthy()
  const after = reachable(posCheckout)
  expect([...after.actions].sort()).toEqual([...before.actions].sort())
  expect([...after.items].sort()).toEqual([...before.items].sort())
})

test('XR-06 density, input modality and direction default to the scope, and a stated situation wins', () => {
  const seen: ExperienceTree[] = []
  const Probe = (props: { stated?: boolean }) => {
    seen.push(useExperienceTree({ task: posCheckout, ...(props.stated ? { situation: { inputModality: 'keyboard', density: 'default' } } : {}) }).tree)
    return null
  }
  inScope(<><Probe /><Probe stated /></>, { context: 'pos', language: 'en' })
  expect(seen[0]!.situation).toMatchObject({ density: 'touch', inputModality: 'touch', direction: 'ltr', viewport: 'wide' })
  expect(seen[1]!.situation).toMatchObject({ density: 'default', inputModality: 'keyboard', direction: 'ltr' })
  expect(checkEquivalence(posCheckout, seen[0]!, seen[1]!).equivalent).toBe(true)
})

test('XR-07 with one stated situation the behaviour DOM is identical in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  // «الكمية: قهوة» is one script and "Quantity: قهوة" is two, so its label holds one more <bdi> in English: isolation
  // follows the words. With rows the languages are therefore compared one at a time, without them all together.
  for (const language of ['ar', 'en']) expectIdenticalBehaviorDom(<Till />, { selections: ALL_APPEARANCE_SELECTIONS.filter((s) => s.language === language) })
  expectIdenticalBehaviorDom(<Till values={{ ...VALUES, 'order-lines': [] }} />)
})

test('XR-08 the recipe reads only its own tokens, they resolve in every selection and their names follow ownership', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  const read = expectRecipeReadsOnlyOwnTokens(recipe, 'experience', layer)
  expect(read.sort()).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
  expectTokenNamesFollowOwnership(layer)
})

test('XR-09 the recipe uses logical properties only and never letter-spacing', () => {
  const css = recipe.replace(/\/\*[\s\S]*?\*\//g, '')
  expect(css.match(/(?:^|[\s;{])(?:left|right|top|bottom|width|height|min-width|max-width|min-height|max-height|(?:margin|padding|border)-(?:left|right|top|bottom)[a-z-]*)\s*:/g)).toBeNull()
  expect(css.match(/(?:text-align|float|clear)\s*:\s*(?:left|right)/g)).toBeNull()
  expect(css).not.toMatch(/letter-spacing|position:\s*fixed/)
})

test('XR-10 the contract lists exactly the slots that are rendered', () => {
  inScope(
    <>
      <Till label="أ" values={{ ...VALUES, customer: null }} state="offline" />
      <Experience label="ب" task={posCheckout} values={VALUES} grammar="touch-guided" situation={GRAMMARS['touch-guided'].defaults} state="offline" />
      <Experience label="ج" task={posCheckout} grammar="touch-guided" situation={GRAMMARS['touch-guided'].defaults} />
      <Experience label="د" task={{ ...SMALL, actions: [SMALL.actions[0]!, { id: 'drop', label: 'x.drop', importance: 'tertiary', frequency: 'often', risk: 'destructive', confirmation: 'explicit' }] }} messages={TEXT} />
    </>,
  )
  expectContractMatchesDom(EXPERIENCE_CONTRACT, document.querySelectorAll('[data-hz="experience"]'))
})

const TEXT = Object.fromEntries(['goal', 'success', 'note', 'send', 'drop', 'ready'].map((key) => [`x.${key}`, { ar: `نص ${key}`, en: key }]))
const SMALL: TaskInput = {
  id: 'x.small', version: '0.1.0',
  intent: { goal: 'x.goal', success: 'x.success', completedBy: 'send' },
  information: [{ id: 'note', kind: 'value', dataType: 'text', importance: 'critical', volatility: 'session', label: 'x.note' }],
  actions: [{ id: 'send', label: 'x.send', importance: 'primary', frequency: 'every-time', risk: 'reversible', confirmation: 'inline' }],
  states: [{ id: 'ready', kind: 'ready', label: 'x.ready' }],
  initial: 'ready',
}

test('XR-11 a slot renderer gets the value, the emphasis and the default drawing; an action renderer acts through the same path', () => {
  const onAction = vi.fn()
  const seen: ExperienceSlotInfo[] = []
  inScope(<Till onAction={onAction} slots={{ total: (slot) => (seen.push(slot), <strong data-mine="">{slot.fallback}</strong>), 'void-order': ({ act, label }) => <button type="button" onClick={act}>{label}!</button> }} />)
  expect(seen[0]).toMatchObject({ type: 'information', id: 'total', label: 'الإجمالي المستحق', value: egp(33060), emphasis: 4, reach: 'always' })
  expect(document.querySelector('[data-item="total"] dd [data-mine] [data-hz="amount-text"]')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'إلغاء الطلب!' }))
  expect(onAction).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog', { name: 'تأكيد: إلغاء الطلب' })).toBeTruthy()
})

test('XR-12 an editable quantity is a field named by its row, and one field of a collection can be redrawn', () => {
  const onItemValueChange = vi.fn()
  inScope(<Till onItemValueChange={onItemValueChange} slots={{ 'order-lines.unit-price': ({ entry, value }) => <i>{`${String(entry!['id'])}:${(value as { minor: number }).minor}`}</i> }} />)
  expect(screen.getByText('p1:14500')).toBeTruthy()
  const field = screen.getByRole('spinbutton', { name: 'الكمية: قهوة تركي 250 جم' })
  fireEvent.keyDown(field, { key: 'ArrowUp' })
  expect(onItemValueChange).toHaveBeenLastCalledWith('order-lines', 3, { field: 'quantity', entry: VALUES['order-lines'][0], index: 0 })
})

test('XR-13 canonical values are written by their data type, and nothing is invented for a missing one', () => {
  inScope(<Experience task={posShiftClose} situation={GRAMMARS['operator-dense'].defaults} grammar="operator-dense" values={{ 'shift-id': 'SH-02', 'opened-at': '2026-12-23T09:05:00+02:00', variance: egp(-1500) }} />, { language: 'en' })
  const cell = (id: string) => document.querySelector(`[data-item="${id}"] dd`)!
  expect(cell('variance').querySelector('[data-hz="amount-text"]')!.textContent).toContain('15.00')
  expect(cell('shift-id').querySelector('bdi[dir="ltr"]')!.textContent).toBe('SH-02')
  expect(cell('opened-at').querySelector('time')!.getAttribute('datetime')).toBe('2026-12-23')
  expect(cell('opened-at').textContent).toContain('09:05')
  expect(cell('cashier').textContent).toBe('—No value')
})

test('XR-14 accelerators are real keys, also on an Arabic layout; the hint is drawn when the grammar shows it', () => {
  const onAction = vi.fn()
  inScope(<Till onAction={onAction} />)
  const pay = document.querySelector('[data-primary] button')!
  expect(pay.getAttribute('aria-keyshortcuts')).toBe('Control+Enter')
  expect(pay.querySelector('[data-hz="kbd"]')).toBeTruthy()
  press({ key: 'F8', code: 'F8' }, document.body)
  expect(onAction).toHaveBeenLastCalledWith('hold', { source: 'shortcut' })
  const search = screen.getByRole('searchbox')
  search.focus()
  expect(press({ key: 'ح', code: 'KeyP', ctrlKey: true })).toBe(false)
  expect(onAction).toHaveBeenLastCalledWith('reprint-receipt', { source: 'shortcut' })
  press({ key: 'F8', code: 'F8', repeat: true })
  expect(onAction).toHaveBeenCalledTimes(2)
  expect(matchesShortcut('Ctrl+K', { key: 'ن', code: 'KeyK', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false })).toBe(true)
  expect(matchesShortcut('Ctrl+K', { key: 'k', code: 'KeyK', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true })).toBe(false)
  // BLIND_SPOTS I4: the Latin letter when the key types one (AZERTY), its position when it does not (Arabic 101).
  for (const [key, code, want, expected] of [['k', 'KeyK', 'K', true], ['ن', 'KeyK', 'K', true], ['ن', 'KeyJ', 'K', false], ['a', 'KeyQ', 'Q', false]] as const) {
    expect(matchesShortcut(`Ctrl+${want}`, { key, code, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }), `${key} ${code}`).toBe(expected)
  }
  for (const keys of Object.values(EXPERIENCE_SHORTCUTS)) expect(keys).not.toMatch(/(Ctrl|Alt)\+Shift/)
  cleanup()
  inScope(<Experience task={posCheckout} grammar="touch-guided" />)
  expect(document.querySelector('[data-hz="kbd"]')).toBeNull()
})

test('XR-15 shortcuts stay inside their experience when there are two, and rest while a question is open or an action is unavailable', () => {
  const first = vi.fn()
  const second = vi.fn()
  inScope(<><Till label="أ" onAction={first} /><Till label="ب" onAction={second} state="empty" /></>)
  press({ key: 'F8' }, document.body)
  expect(first).not.toHaveBeenCalled()
  const [a, b] = [...document.querySelectorAll<HTMLElement>('[data-hz="experience"] input[type="search"]')]
  expect(press({ key: 'F8' }, b!)).toBe(false)
  expect(second).not.toHaveBeenCalled()
  press({ key: 'Delete', altKey: true }, a!)
  expect(screen.getByRole('dialog')).toBeTruthy()
  press({ key: 'F8' }, a!)
  expect(first).not.toHaveBeenCalled()
})

test('XR-16 a destructive action asks first, starts on the way back, and runs once while its promise is pending', async () => {
  let settle = () => {}
  const onAction = vi.fn(() => new Promise<void>((resolve) => void (settle = resolve)))
  inScope(<Till onAction={onAction} />)
  const button = () => document.querySelector<HTMLButtonElement>('[data-action="void-order"] button')!
  button().focus()
  fireEvent.click(button())
  const back = screen.getByRole('button', { name: 'رجوع' })
  await waitFor(() => expect(document.activeElement).toBe(back))
  fireEvent.click(back)
  expect(onAction).not.toHaveBeenCalled()
  await waitFor(() => expect(document.activeElement).toBe(button()))
  fireEvent.click(button())
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'إلغاء الطلب' }))
  expect(onAction).toHaveBeenCalledWith('void-order', { source: 'button' })
  await waitFor(() => expect(button().getAttribute('aria-busy')).toBe('true'))
  press({ key: 'Delete', altKey: true }, button())
  expect(screen.queryByRole('dialog')).toBeNull()
  settle()
  await waitFor(() => expect(button().hasAttribute('aria-busy')).toBe(false))
  expect(onAction).toHaveBeenCalledTimes(1)
})

test('XR-17 an inline confirmation is a second press on the same button, withdrawn by Escape or leaving', () => {
  const onAction = vi.fn()
  inScope(<Experience task={SMALL} messages={TEXT} onAction={onAction} />)
  const button = screen.getByRole('button', { name: 'نص send' })
  fireEvent.click(button)
  expect(button.textContent).toContain('ضغطة ثانية للتأكيد')
  fireEvent.keyDown(button, { key: 'Escape' })
  expect(button.textContent).not.toContain('ضغطة ثانية')
  fireEvent.click(button)
  fireEvent.click(button)
  expect(onAction).toHaveBeenCalledTimes(1)
})

test('XR-18 a search forgives «جبنه», Enter opens the lookup on what it found, and one pick returns to the search', async () => {
  const onEntrySelect = vi.fn()
  inScope(<Till onEntrySelect={onEntrySelect} />)
  const search = screen.getByRole('searchbox')
  search.focus()
  fireEvent.change(search, { target: { value: 'جبنه' } })
  // Prevented: otherwise the browser presses the entry that takes focus with the same key.
  expect(fireEvent.keyDown(search, { key: 'Enter' })).toBe(false)
  const drawer = screen.getByRole('dialog', { name: 'الأصناف' })
  expect([...drawer.querySelectorAll('[data-entry]')].map((el) => el.getAttribute('data-entry'))).toEqual(['p2'])
  const found = within(drawer).getByRole('button', { name: 'جبنة رومي قديمة' })
  await waitFor(() => expect(document.activeElement).toBe(found))
  fireEvent.click(found)
  expect(onEntrySelect).toHaveBeenCalledWith('catalogue', CATALOGUE[1], { index: 1 })
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(search))
})

test('XR-19 a controlled query is filtered by whoever controls it', () => {
  inScope(<Experience task={posCheckout} grammar="touch-guided" values={{ ...VALUES, 'product-search': 'قهوة' }} situation={{ viewport: 'wide' }} />)
  expect(document.querySelectorAll('[data-item="catalogue"] li')).toHaveLength(3)
})

test('XR-20 the state of the task disables, hides, marks as stale and announces', () => {
  inScope(<Experience task={posShiftClose} state="offline" />)
  expect(document.querySelector<HTMLButtonElement>('[data-primary] button')!.disabled).toBe(true)
  expect(document.querySelector('[data-item="variance"]')!.textContent).toContain('قد لا يكون محدَّثًا')
  expect(screen.getAllByRole('status').some((el) => el.textContent === ar('pos.shift-close.state.offline'))).toBe(true)
  cleanup()
  inScope(<Till state="error" />)
  expect(screen.getByRole('alert').textContent).toBe(ar('pos.checkout.state.error'))
  cleanup()
  const hiding = defineTask({ ...SMALL, information: [...SMALL.information, { id: 'extra', kind: 'value', dataType: 'text', importance: 'secondary', volatility: 'session', label: 'x.note' }], states: [{ id: 'ready', kind: 'ready', label: 'x.ready', hiddenInformation: ['extra'] }] })
  inScope(<Experience task={hiding} messages={TEXT} />)
  expect(document.querySelector('[data-item="extra"]')).toBeNull()
})

test('XR-21 a state that takes over is a dialog when it can be answered and an alert when it cannot', () => {
  const onStateDismiss = vi.fn()
  const touch = { grammar: 'touch-guided', situation: GRAMMARS['touch-guided'].defaults, state: 'error' } as const
  inScope(<Till {...touch} />)
  expect(screen.getByRole('alert').textContent).toBe(ar('pos.checkout.state.error'))
  cleanup()
  inScope(<Till {...touch} onStateDismiss={onStateDismiss} />)
  fireEvent.click(within(screen.getByRole('dialog', { name: 'تنبيه' })).getByRole('button', { name: 'متابعة' }))
  expect(onStateDismiss).toHaveBeenCalledWith('error')
})

test('XR-22 a broken rule, a missing text and an unknown state are each reported once, with the fix', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const strict = { ...posCheckout, constraints: [{ kind: 'action-reach' as const, id: 'void-in-view', label: 'pos.checkout.rule.pay-in-view', action: 'void-order', atMost: 'always' as const }] }
  const { rerender } = render(<ExperienceScope><Experience task={strict} grammar="touch-guided" /></ExperienceScope>)
  rerender(<ExperienceScope><Experience task={strict} grammar="touch-guided" /></ExperienceScope>)
  const said = warn.mock.calls.map(([text]) => String(text))
  expect(said.filter((text) => text.includes('void-in-view'))).toHaveLength(1)
  cleanup()
  warn.mockClear()
  inScope(<Experience task={{ ...SMALL, id: 'x.other' }} state="gone" />)
  expect(warn.mock.calls.some(([text]) => String(text).includes('messages={{'))).toBe(true)
  expect(warn.mock.calls.some(([text]) => String(text).includes('no state "gone"'))).toBe(true)
  expect(screen.getByRole('button', { name: 'send' })).toBeTruthy()
})

test('XR-23 the viewport class follows the width of the element, and focus moves on mount only when asked', () => {
  let resize = (_: number) => {}
  vi.stubGlobal('ResizeObserver', class { constructor(cb: (e: unknown[]) => void) { resize = (width) => cb([{ contentRect: { width } }]) } observe() {} disconnect() {} })
  const { rerender } = render(<ExperienceScope><Experience task={SMALL} messages={TEXT} /></ExperienceScope>)
  expect(root().dataset['viewport']).toBe('wide')
  rerender(<ExperienceScope><Experience task={SMALL} messages={TEXT} className="x" /></ExperienceScope>)
  resize(500)
  return waitFor(() => expect(root().dataset['viewport']).toBe('narrow')).then(() => {
    cleanup()
    vi.unstubAllGlobals()
    inScope(<Till />)
    expect(document.activeElement).toBe(document.body)
    cleanup()
    inScope(<Till autoFocus />)
    expect(document.activeElement).toBe(screen.getByRole('searchbox'))
  })
})

test('XR-24 a grammar of your own is drawn like a shipped one', () => {
  const mine = defineGrammar({ ...GRAMMARS['balanced-responsive'], id: 'counter', prefix: 'X', hierarchy: { maxSizeStep: 0 } })
  inScope(<Experience task={erpCustomerLedger} grammar={mine} />)
  expect(root().dataset['grammar']).toBe('counter')
  expect(document.querySelector('[data-item="balance"]')!.getAttribute('data-size-step')).toBe('0')
})

test('XR-25 the recipe\'s text reaches 4.5:1 and its boundaries 3:1 in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
  const v = (name: string) => `--hz-component-experience-${name}`
  for (const { selection, variables } of resolveWithComponentLayer(layer)) {
    const ratio = (fg: string, bg: string) => contrastRatio(parseColor(variables[fg]!)!, parseColor(variables[bg]!)!)
    for (const bg of [v('surface-region'), v('surface-sunken'), v('surface-hover'), '--hz-color-surface-canvas']) {
      for (const fg of ['color-text', 'color-muted']) expect(ratio(v(fg), bg), `${fg} on ${bg} ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const bg of [v('surface-region'), '--hz-color-surface-canvas']) expect(ratio(v('color-accent'), bg)).toBeGreaterThanOrEqual(4.5)
    for (const fg of ['color-boundary', 'color-danger', 'focus-color']) expect(ratio(v(fg), v('surface-region')), `${fg} ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(3)
  }
})

test('XR-28 the line heights of the recipe hold wrapped Arabic with scattered marks in the three families, and nothing clips the block axis', () => {
  const heights = [...recipe.matchAll(/line-height:\s*([\d.]+)/g)].map((m) => Number(m[1]))
  expect(heights.length).toBeGreaterThan(0)
  const needed = Math.max(...['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'].map((family) => safeLineHeight(family, { lines: 'multi', tashkeel: 'sparse' })))
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(needed)
  // The only hidden overflow is that of visually hidden text.
  for (const rule of recipe.split('}').filter((r) => /overflow:\s*(?:hidden|clip)/.test(r))) expect(rule).toContain('clip-path: inset(50%)')
})
