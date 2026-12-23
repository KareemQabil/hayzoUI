// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { createRef, StrictMode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/icon-button'
import { contrastRatio } from '@hayzo/tokens/color'
import { DEFAULT_SELECTION, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { ICON_BUTTON_CONTRACT, IconButton } from './index'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const recipe = readStyles('@hayzo/styles/components/icon-button/icon-button.css')
const ENGLISH = { ...DEFAULT_SELECTION, language: 'en' as const }

describe('IconButton — behaviour', () => {
  test('IBT-01 README snippet: the label names the button, the picture is hidden, a press runs the action', () => {
    const remove = vi.fn()
    inScope(<IconButton icon="trash" label="حذف الفاتورة" onPress={remove} />)
    const button = screen.getByRole('button', { name: 'حذف الفاتورة' })
    expect([button.getAttribute('type'), button.dataset.variant, button.dataset.tone, button.dataset.size]).toEqual(['button', 'ghost', 'neutral', 'md'])
    expect(button.querySelector('svg')!.closest('[aria-hidden="true"]')).not.toBeNull()
    fireEvent.click(button)
    expect(remove).toHaveBeenCalledTimes(1)
  })

  test('IBT-02 a missing label is explained in the console with the fix', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      inScope(<IconButton icon="trash" label="  " />)
      expect(warn.mock.calls[0]![0]).toMatch(/IconButton needs a `label`.*Example/)
    } finally {
      warn.mockRestore()
    }
  })

  test('IBT-03 a promise keeps it busy: the state joins the name in the scope’s language and a second press does nothing', async () => {
    let finish = () => {}
    const save = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    for (const [selection, name, busy] of [[DEFAULT_SELECTION, 'رفع', 'رفع، جارٍ التنفيذ'], [ENGLISH, 'Upload', 'Upload, Working']] as const) {
      cleanup()
      save.mockClear()
      inScope(<IconButton icon="upload" label={name} onPress={save} />, selection)
      const button = screen.getByRole('button', { name })
      button.focus()
      fireEvent.click(button)
      fireEvent.click(button)
      expect(save).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('button', { name: busy })).toBe(button)
      expect([button.getAttribute('aria-busy'), document.activeElement === button, button.querySelector("[data-slot='icon']")]).toEqual(['true', true, null])
      await act(async () => finish())
      expect([screen.getByRole('button', { name }) === button, button.hasAttribute('aria-busy')]).toEqual([true, false])
    }
  })

  test('IBT-04 a tooltip that repeats the label is shown but not announced twice; Escape hides it', () => {
    inScope(<IconButton icon="print" label="طباعة" tooltip aria-describedby="note" />)
    const button = screen.getByRole('button', { name: 'طباعة' })
    act(() => button.focus())
    expect(screen.getByRole('tooltip').textContent).toBe('طباعة')
    expect(button.getAttribute('aria-describedby')).toBe('note') // the caller's own description only
    fireEvent.keyDown(button, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  test('IBT-05 a tooltip that says more describes the button while it is shown; hover waits, focus does not', () => {
    vi.useFakeTimers()
    inScope(<IconButton icon="print" label="طباعة" tooltip="على الطابعة الحرارية" />)
    const button = screen.getByRole('button', { name: 'طباعة' })
    expect(button.hasAttribute('aria-describedby')).toBe(false)
    act(() => button.focus())
    expect(screen.getByRole('button', { name: 'طباعة', description: 'على الطابعة الحرارية' })).toBe(button)
    act(() => button.blur())
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  test('IBT-06 root passthrough; disabled is native; your own icon element is accepted; own hooks cannot be clobbered', () => {
    const ref = createRef<HTMLButtonElement>()
    const press = vi.fn()
    const hostile = { 'data-hz': 'mine', 'aria-label': 'mine' }
    inScope(<IconButton ref={ref} icon={<svg data-testid="mine" />} label="تصدير" disabled onPress={press} className="c" id="x" aria-pressed="true" {...hostile} />)
    const button = screen.getByRole('button', { name: 'تصدير' })
    fireEvent.click(button)
    expect(press).not.toHaveBeenCalled()
    expect([ref.current === button, (button as HTMLButtonElement).disabled, button.className, button.id, button.getAttribute('aria-pressed'), button.dataset.hz]).toEqual([true, true, 'c', 'x', 'true', 'icon-button'])
    expect(button.querySelector('[data-testid=mine]')).not.toBeNull()
  })
})

describe('IconButton — review', () => {
  test('IBT-10 unmounting while a tooltip is open and a promise is pending leaves nothing behind, in StrictMode', async () => {
    vi.useFakeTimers()
    const problems = [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})]
    try {
      let finish = () => {}
      const { unmount } = inScope(<StrictMode><IconButton icon="upload" label="رفع" tooltip onPress={() => new Promise<void>((resolve) => { finish = resolve })} /></StrictMode>)
      const button = screen.getByRole('button', { name: 'رفع' })
      fireEvent.pointerEnter(button.parentElement!, { pointerType: 'mouse' })
      act(() => void vi.advanceTimersByTime(600))
      expect(screen.getByRole('tooltip')).toBeTruthy()
      fireEvent.click(button)
      expect(button.getAttribute('aria-busy')).toBe('true')
      fireEvent.pointerLeave(button.parentElement!, { pointerType: 'mouse' })
      unmount()
      await act(async () => finish())
      expect([vi.getTimerCount(), document.querySelector('[role=tooltip]'), ...problems.map((p) => p.mock.calls.length)]).toEqual([0, null, 0, 0])
    } finally {
      for (const p of problems) p.mockRestore()
    }
  })

  test('IBT-11 a misspelt icon name is a type error, not an empty button', () => {
    // @ts-expect-error «trahs» is not in the set
    const typo = <IconButton icon="trahs" label="حذف" />
    inScope(typo)
    expect(screen.getByRole('button', { name: 'حذف' }).querySelector('path')).toBeNull()
  })
})

describe('IconButton — gates', () => {
  const Sample = () => (
    <>
      <IconButton icon="chevron-end" label="التالي" />
      <IconButton icon="trash" label="حذف" variant="solid" tone="danger" size="sm" tooltip />
      <IconButton icon="plus" label="إضافة" variant="outline" tone="accent" size="lg" loading />
      <IconButton icon="edit" label="تعديل" disabled tooltip="مقفلة" />
    </>
  )
  test('IBT-07 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=icon-button', 'aria-busy=true', 'data-slot=spinner', 'disabled=']) expect(shape, hook).toContain(hook)
  })

  test('IBT-08 the recipe reads only its tokens, is square, and the contract matches the DOM', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'icon-button', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).toMatch(/inline-size: var\(--_side\);\s*block-size: var\(--_side\)/)
    expect(recipe).not.toMatch(/\b(left|right)\b/)
    const { container } = inScope(<Sample />)
    expect(expectContractMatchesDom(ICON_BUTTON_CONTRACT, container.querySelectorAll("[data-hz='icon-button']"))).toEqual(['icon', 'spinner'])
  })

  test('IBT-09 glyphs have 3:1 on every fill they sit on, and boundaries and focus 3:1 on the page, in light and dark', () => {
    for (const { variables, selection } of resolveWithComponentLayer(layer)) {
      const own = (name: string) => variables[`--hz-component-icon-button-${name}`]!
      const page = [variables['--hz-color-surface-canvas']!, variables['--hz-color-surface-raised']!]
      const pairs: Array<[string, string[]]> = [
        [own('neutral-foreground'), [...page, own('neutral-background'), own('neutral-tint')]],
        [own('accent-foreground'), [own('accent-background'), own('accent-background-hover')]],
        [own('accent-background'), [...page, own('accent-tint')]],
        [own('danger-foreground'), [own('danger-background'), own('danger-background-hover')]],
        [own('danger-background'), [...page, own('neutral-tint')]],
        [own('neutral-border'), page],
        [own('focus-color'), page],
      ]
      for (const [fg, backgrounds] of pairs) for (const bg of backgrounds) expect(contrastRatio(fg, bg), `${fg} on ${bg} ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(3)
    }
  })
})
