// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/tree-view'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { TREE_VIEW_CONTRACT, TreeView, useTreeView, type TreeViewItem } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const recipe = readStyles('@hayzo/styles/components/tree-view/tree-view.css')
const EN = { language: 'en' } as const
const ITEMS: TreeViewItem[] = [
  { key: 'docs', label: 'المستندات', children: [{ key: 'bills', label: 'الفواتير', children: ['فاتورة'] }, { key: 'old', label: 'مؤرشف', disabled: true }, { key: 'deals', label: 'العقود' }] },
  { key: 'pics', label: 'الصور' },
  { key: 'ahmad', label: 'أَحمد Khaled' },
]
const rows = () => screen.getAllByRole('treeitem')
const names = () => rows().map((row) => row.querySelector("[data-slot='item-label']")!.textContent)
const row = (name: string) => rows()[names().indexOf(name)]!
const focused = () => document.activeElement!.querySelector("[data-slot='item-label']")?.textContent
const press = (key: string, init = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init })
const selected = () => rows().filter((r) => r.getAttribute('aria-selected') === 'true').map((r) => r.querySelector("[data-slot='item-label']")!.textContent)
const enter = () => act(() => rows().find((r) => r.tabIndex === 0)!.focus())

describe('TreeView — behaviour', () => {
  test('TV-01 README snippet: a named tree, closed, nothing selected, one tab stop, with level and position on every item', () => {
    inScope(<TreeView label="الملفات" items={[{ key: 'docs', label: 'المستندات', children: ['الفواتير', 'العقود'] }, 'الصور']} />)
    enter()
    press('ArrowLeft')
    expect(names()).toEqual(['المستندات', 'الفواتير', 'العقود', 'الصور'])
    cleanup()
    inScope(<TreeView label="الملفات" items={ITEMS} />)
    expect(screen.getByRole('tree', { name: 'الملفات' })).toBeTruthy()
    expect(names()).toEqual(['المستندات', 'الصور', 'أَحمد Khaled'])
    expect(rows().map((r) => ['aria-level', 'aria-posinset', 'aria-setsize', 'aria-expanded', 'aria-selected'].map((a) => r.getAttribute(a)))).toEqual([['1', '1', '3', 'false', 'false'], ['1', '2', '3', null, 'false'], ['1', '3', '3', null, 'false']])
    expect(rows().map((r) => r.tabIndex)).toEqual([0, -1, -1])
  })

  test('TV-02 RTL: ArrowLeft opens a branch then enters it, ArrowRight goes back to the parent then closes it', () => {
    inScope(<TreeView label="x" items={ITEMS} />)
    enter()
    expect(press('ArrowLeft')).toBe(false)
    expect([names().length, focused()]).toEqual([6, 'المستندات'])
    press('ArrowLeft')
    expect(focused()).toBe('الفواتير')
    press('ArrowRight')
    expect(focused()).toBe('المستندات')
    press('ArrowRight')
    expect(names()).toHaveLength(3)
  })

  test('TV-03 LTR is the mirror; vertical arrows, Home and End do not mirror and skip disabled items', () => {
    inScope(<TreeView label="x" items={ITEMS} />, EN)
    enter()
    press('ArrowRight')
    press('ArrowRight')
    expect(focused()).toBe('الفواتير')
    press('ArrowDown')
    expect(focused()).toBe('العقود')
    press('ArrowLeft')
    expect(focused()).toBe('المستندات')
    press('End')
    expect(focused()).toBe('أَحمد Khaled')
    press('Home')
    press('ArrowLeft')
    expect([focused(), names().length]).toEqual(['المستندات', 3])
  })

  test('TV-04 single selection by click, Space or Enter; Enter and a double click also run the action; one tab stop follows', () => {
    const onValueChange = vi.fn()
    const onAction = vi.fn()
    inScope(<TreeView label="x" items={ITEMS} onValueChange={onValueChange} onAction={onAction} />)
    fireEvent.click(row('الصور'))
    expect([selected(), focused(), rows().map((r) => r.tabIndex)]).toEqual([['الصور'], 'الصور', [-1, 0, -1]])
    press('ArrowDown')
    press('Enter')
    fireEvent.doubleClick(row('الصور'))
    expect([onValueChange.mock.calls, onAction.mock.calls]).toEqual([[['pics'], ['ahmad']], [['ahmad'], ['pics']]])
  })

  test('TV-05 the toggle opens without selecting; a disabled item answers nothing', () => {
    const onValueChange = vi.fn()
    const onExpandedChange = vi.fn()
    inScope(<TreeView label="x" items={ITEMS} onValueChange={onValueChange} onExpandedChange={onExpandedChange} />)
    fireEvent.click(row('المستندات').querySelector("[data-slot='toggle']")!)
    fireEvent.click(row('مؤرشف'))
    expect([onExpandedChange.mock.calls, onValueChange.mock.calls, row('مؤرشف').getAttribute('aria-disabled'), row('مؤرشف').hasAttribute('aria-selected')]).toEqual([[[['docs']]], [], 'true', false])
  })

  test('TV-06 multiple: click and Space toggle, Shift extends over what is visible, Ctrl+A takes all of it', () => {
    const onValueChange = vi.fn()
    inScope(<TreeView selectionMode="multiple" label="x" items={ITEMS} onValueChange={onValueChange} />)
    expect(screen.getByRole('tree').getAttribute('aria-multiselectable')).toBe('true')
    fireEvent.click(row('المستندات'))
    fireEvent.click(row('أَحمد Khaled'))
    fireEvent.click(row('المستندات'))
    expect([selected(), onValueChange.mock.lastCall]).toEqual([['أَحمد Khaled'], [['ahmad']]])
    press('a', { ctrlKey: true })
    expect(selected()).toHaveLength(3)
  })

  test('TV-07 controlled value and expanded: the parent decides both, and its own changes are not reported back', () => {
    const onValueChange = vi.fn()
    const onExpandedChange = vi.fn()
    inScope(<TreeView label="x" items={ITEMS} value={null} expanded={['docs']} onValueChange={onValueChange} onExpandedChange={onExpandedChange} />)
    expect(names()).toHaveLength(6)
    fireEvent.click(row('الصور'))
    fireEvent.click(row('المستندات').querySelector("[data-slot='toggle']")!)
    expect([selected(), names().length, onValueChange.mock.calls, onExpandedChange.mock.calls]).toEqual([[], 6, [['pics']], [[[]]]])
  })

  test('TV-08 typeahead forgives hamza and tashkeel and takes the two-letter «لا» key', () => {
    inScope(<TreeView label="x" items={[...ITEMS, { key: 'l', label: 'لائحة' }]} />)
    enter()
    expect(press('ا')).toBe(false) // «أَحمد» or «الصور»: the next item that starts with an alef of any kind
    expect(focused()).toBe('الصور')
    press('لا')
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000)
    press('لا')
    expect(focused()).toBe('لائحة')
    press('Tab')
    expect(focused()).toBe('لائحة')
  })

  test('TV-09 children are fetched once when a branch is first opened; a failure says so, closes it and the next opening retries', async () => {
    const loadChildren = vi.fn<(key: string) => Promise<string[]>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(['فاتورة ١'])
    inScope(<StrictMode><TreeView label="x" loadChildren={loadChildren} items={[{ key: 'bills', label: 'الفواتير', hasChildren: true }]} /></StrictMode>)
    enter()
    press('ArrowLeft')
    expect([rows()[0]!.getAttribute('aria-busy'), rows()[0]!.textContent]).toEqual(['true', 'الفواتيرجارٍ التحميل…'])
    await act(async () => {})
    expect([rows()[0]!.getAttribute('aria-expanded'), screen.getByRole('status').textContent]).toEqual(['false', 'تعذّر التحميل. افتحه مرة أخرى للمحاولة.'])
    press('ArrowLeft')
    await act(async () => {})
    expect([names(), loadChildren.mock.calls, screen.getByRole('status').textContent]).toEqual([['الفواتير', 'فاتورة ١'], [['bills'], ['bills']], ''])
    press('ArrowLeft')
    expect(focused()).toBe('فاتورة ١')
  })

  test('TV-10 selectionMode="none" opens on click and announces no selection; empty, description, labels and passthrough', () => {
    const ref = createRef<HTMLDivElement>()
    inScope(<TreeView ref={ref} id="t" className="c" data-testid="r" selectionMode="none" label="x" hideLabel description="شرح" items={ITEMS} />)
    fireEvent.click(row('المستندات'))
    expect([names().length, rows().some((r) => r.hasAttribute('aria-selected'))]).toEqual([6, false])
    const tree = screen.getByRole('tree', { name: 'x' })
    expect([ref.current === tree, tree.getAttribute('aria-describedby')]).toEqual([true, 't-description'])
    expect([document.getElementById('t')!.className, document.getElementById('t')!.dataset.testid, document.getElementById('t')!.dataset.hz]).toEqual(['c', 'r', 'tree-view'])
    cleanup()
    inScope(<TreeView label="x" items={[]} labels={{ empty: 'فارغ' }} />)
    expect(document.querySelector("[data-slot='empty']")!.textContent).toBe('فارغ')
  })

  test('TV-11 useTreeView drives bare <li> elements without a scope; the arrows follow the direction of the page', () => {
    function Host() {
      const tree = useTreeView({ items: ITEMS })
      return <ul {...tree.getTreeProps()} aria-label="files">{tree.rows.map((r) => <li key={r.key} {...tree.getItemProps(r.key)}>{r.textValue}</li>)}</ul>
    }
    for (const [dir, key] of [['ltr', 'ArrowRight'], ['rtl', 'ArrowLeft']] as const) {
      render(<div dir={dir}><Host /></div>)
      enter()
      press(key)
      expect(rows().map((r) => r.textContent), dir).toContain('الفواتير')
      cleanup()
    }
  })
})

describe('TreeView — gates', () => {
  const Sample = () => <><TreeView label="أ" description="و" items={[{ ...ITEMS[0]!, icon: <i /> }, ...ITEMS.slice(1)]} defaultExpanded={['docs']} defaultValue="deals" /><TreeView selectionMode="multiple" label="ب" hideLabel items={ITEMS} defaultValue={['pics']} /><TreeView selectionMode="none" label="ج" items={[]} /></>

  test('TV-12 identical behaviour DOM in every experience selection; the anatomy is what is rendered', { timeout: EVERY_SELECTION_TIMEOUT }, async () => {
    expectIdenticalBehaviorDom(<Sample />)
    const { container } = inScope(<><Sample /><TreeView label="د" loadChildren={(key) => (key === 'f' ? Promise.reject(new Error()) : new Promise(() => {}))} items={[{ key: 'f', label: 'ف', hasChildren: true }, { key: 'w', label: 'ن', hasChildren: true }]} /></>)
    const lazy = [...container.querySelectorAll("[data-hz='tree-view']")].at(-1)!
    for (const toggle of lazy.querySelectorAll("[data-slot='toggle']")) fireEvent.click(toggle)
    await act(async () => {})
    expectContractMatchesDom(TREE_VIEW_CONTRACT, container.querySelectorAll("[data-hz='tree-view']"))
    for (const slot of TREE_VIEW_CONTRACT.anatomy.slice(1)) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
  })

  test('TV-13 the recipe reads exactly its own tokens, they resolve and name their owner in every selection, and its colours pass contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'tree-view', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const c = 'component.tree-view'
    const surfaces = [...PAGE, `${c}.background-hover`, `${c}.background-selected`]
    const pairs = [
      ...['foreground', 'muted', 'accent', 'error-color'].map((name) => ({ use: 'text' as const, foreground: `${c}.${name}`, backgrounds: surfaces })),
      { use: 'ui' as const, foreground: `${c}.on-accent`, backgrounds: [`${c}.accent`] },
      { use: 'ui' as const, foreground: `${c}.border-color`, backgrounds: [...PAGE] },
      { use: 'ui' as const, foreground: `${c}.focus-color`, backgrounds: surfaces },
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })
})
