// @vitest-environment jsdom
/**
 * Adversarial review tests for the React foundation (RVW-*): the inputs and call patterns a first pass tends to miss —
 * an `id` that appears and disappears, function-valued state, a caller's own ARIA, a recipe that leaks out of its
 * layer, marks / surrogates / bidi controls in mixed text, and the measure → cap → re-measure loop of positioning.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer as separatorLayer } from '@hayzo/styles/components/separator'
import { computePosition, type Placement, type PositionInput } from './behavior/overlay/position'
import { Button, Checkbox, Dialog, Popover, RadioGroup, Switch, Tabs, TextField, Tooltip } from './components/index'
import { Separator } from './components/separator'
import { MixedText } from './internal'
import { useControllableState } from './platform/controllable'
import { ExperienceScope } from './platform/experience'
import { EVERY_SELECTION_TIMEOUT, expectRecipeReadsOnlyOwnTokens, inScope } from './testing'

afterEach(() => {
  cleanup()
  document.body.removeAttribute('style')
})

const HERE = path.dirname(fileURLToPath(import.meta.url))

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TABS = [{ value: 'a', label: 'الطلبات', content: 'أ' }, { value: 'b', label: 'العملاء', content: 'ب' }] as const
const PAY = [{ value: 'cash', label: 'نقدًا' }, { value: 'card', label: 'بطاقة' }] as const

describe('review — ids and hooks', () => {
  test('RVW-01 Tabs: giving and removing `id` between renders never breaks the hook order, and tab ids follow it', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const view = render(<ExperienceScope><Tabs label="أقسام" items={TABS} /></ExperienceScope>)
      const generated = screen.getAllByRole('tab').map((tab) => tab.id)
      expect(generated.every((id) => /^hz.+-tab-\d$/.test(id))).toBe(true)
      view.rerender(<ExperienceScope><Tabs label="أقسام" items={TABS} id="sections" /></ExperienceScope>)
      expect(screen.getAllByRole('tab').map((tab) => tab.id)).toEqual(['sections-tab-0', 'sections-tab-1'])
      expect(screen.getAllByRole('tabpanel', { hidden: true }).map((panel) => panel.getAttribute('aria-labelledby'))).toEqual(['sections-tab-0', 'sections-tab-1'])
      view.rerender(<ExperienceScope><Tabs label="أقسام" items={TABS} /></ExperienceScope>)
      expect(screen.getAllByRole('tab').map((tab) => tab.id)).toEqual(generated) // the generated ids are stable
      expect(errors).not.toHaveBeenCalled()
    } finally {
      errors.mockRestore()
    }
  })

  test('RVW-02 every component survives `id` being given and removed between renders, and the root follows it', { timeout: EVERY_SELECTION_TIMEOUT }, async () => {
    const cases: Array<[string, (id?: string) => ReactNode]> = [
      ['button', (id) => <Button id={id}>حفظ</Button>],
      ['field', (id) => <TextField label="الاسم" id={id} />],
      ['checkbox', (id) => <Checkbox label="الشروط" id={id} />],
      ['switch', (id) => <Switch label="الإشعارات" id={id} />],
      ['radio-group', (id) => <RadioGroup label="الدفع" options={PAY} id={id} />],
      ['tabs', (id) => <Tabs label="أقسام" items={TABS} id={id} />],
      ['separator', (id) => <Separator label="أو" id={id} />],
      ['popover', (id) => <Popover defaultOpen trigger={<button>تفاصيل</button>} aria-label="الرصيد" id={id}>١٢٠</Popover>],
      ['tooltip', (id) => <Tooltip defaultOpen content="اختصار" id={id}><button>حفظ</button></Tooltip>],
      ['dialog', (id) => <Dialog open onOpenChange={() => {}} title="تأكيد" id={id} />],
    ]
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      for (const [hz, make] of cases) {
        const view = render(<ExperienceScope>{make(undefined)}</ExperienceScope>)
        await act(async () => {})
        view.rerender(<ExperienceScope>{make('given')}</ExperienceScope>)
        await act(async () => {})
        expect(document.getElementById('given')?.getAttribute('data-hz'), hz).toBe(hz)
        view.rerender(<ExperienceScope>{make(undefined)}</ExperienceScope>)
        await act(async () => {})
        expect(document.getElementById('given'), hz).toBeNull()
        expect(document.querySelector(`[data-hz='${hz}']`), hz).not.toBeNull()
        cleanup()
      }
      expect(errors).not.toHaveBeenCalled()
    } finally {
      errors.mockRestore()
    }
  })

  test('RVW-03 no runtime file of the package calls a hook conditionally on one line (`a ?? useX()`, `a && useX()`, `a ? useX() : b`)', () => {
    const files = fs.readdirSync(HERE, { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    expect(files.length).toBeGreaterThan(30)
    const conditional = /(\?\?|&&|\|\||\?)[^;\n]*\buse[A-Z]\w*\(/
    const hits = files.flatMap((file) =>
      fs
        .readFileSync(path.join(HERE, file), 'utf8')
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && conditional.test(line))
        .map((line) => `${file}: ${line.trim()}`),
    )
    expect(hits).toEqual([])
  })
})

describe('review — useControllableState', () => {
  test('RVW-04 a value that is a function is stored as a value: never called as a lazy initialiser or as an updater', () => {
    const first = vi.fn(() => 'first')
    const second = vi.fn(() => 'second')
    const onValueChange = vi.fn()
    const { result } = renderHook(() => useControllableState<() => string>(undefined, first, onValueChange))
    expect(result.current[0]).toBe(first)
    act(() => result.current[1](second, undefined))
    expect(result.current[0]).toBe(second)
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(second, undefined)
    act(() => result.current[1](second, undefined))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 0])
  })

  test('RVW-05 controlled: a rejected change is reported again on the next try, and accepting it stops the reports (idempotent)', () => {
    const onValueChange = vi.fn()
    const { result, rerender } = renderHook(({ value }) => useControllableState<string | null>(value, null, onValueChange), { initialProps: { value: null as string | null } })
    act(() => result.current[1]('١٢٣', undefined))
    act(() => result.current[1]('١٢٣', undefined)) // the owner kept null: the same request is a change again
    expect(onValueChange).toHaveBeenCalledTimes(2)
    rerender({ value: '١٢٣' })
    act(() => result.current[1]('١٢٣', undefined))
    act(() => result.current[1]('١٢٣', undefined))
    expect(onValueChange).toHaveBeenCalledTimes(2)
    // Arabic-Indic and Latin digits are different strings: the hook never normalises to compare.
    act(() => result.current[1]('123', undefined))
    expect(onValueChange).toHaveBeenLastCalledWith('123', undefined)
  })
})

describe('review — a caller’s own ARIA and handlers', () => {
  test('RVW-06 Separator keeps a caller’s aria-labelledby when it writes none; its own label wins when there is one', () => {
    const { container } = inScope(
      <>
        <span id="outside">نهاية القائمة</span>
        <Separator aria-labelledby="outside" />
        <Separator aria-labelledby="outside" label="أو" />
      </>,
    )
    const [plain, labelled] = [...container.querySelectorAll("[data-hz='separator']")]
    expect(plain!.getAttribute('aria-labelledby')).toBe('outside')
    expect(screen.getByRole('separator', { name: 'نهاية القائمة' })).toBe(plain)
    expect(labelled!.getAttribute('aria-labelledby')).toBe(labelled!.querySelector("[data-slot='label']")!.id)
  })

  test('RVW-07 RadioGroup: a caller’s aria-describedby is appended after the group’s own error and description, never dropped', () => {
    inScope(
      <>
        <p id="policy">تُضاف رسوم على البطاقة</p>
        <RadioGroup label="الدفع" options={PAY} aria-describedby="policy" />
        <RadioGroup label="الشحن" options={PAY} aria-describedby="policy" description="اختر واحدة" error="مطلوب" id="ship" />
      </>,
    )
    expect(screen.getByRole('radiogroup', { name: 'الدفع' }).getAttribute('aria-describedby')).toBe('policy')
    expect(screen.getByRole('radiogroup', { name: 'الشحن' }).getAttribute('aria-describedby')).toBe('ship-error ship-description policy')
  })

  test('RVW-08 field-like components: native handlers given by the caller see the control’s events at the root, and never replace the value contract', () => {
    const seen: string[] = []
    const onValueChange = vi.fn()
    const onCheckedChange = vi.fn()
    inScope(
      <>
        <TextField label="الاسم" onValueChange={onValueChange} onFocus={() => seen.push('focus')} onBlur={() => seen.push('blur')} onKeyDown={() => seen.push('key')} onChange={() => seen.push('change')} />
        <Checkbox label="الشروط" onCheckedChange={onCheckedChange} onChange={() => seen.push('check')} />
      </>,
    )
    const input = screen.getByLabelText('الاسم') as HTMLInputElement
    act(() => input.focus())
    fireEvent.keyDown(input, { key: 'ا' })
    fireEvent.change(input, { target: { value: 'ا' } })
    act(() => input.blur())
    fireEvent.click(screen.getByRole('checkbox'))
    expect(seen).toEqual(['focus', 'key', 'change', 'blur', 'check'])
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('ا')
    expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith(true)
  })

  test('RVW-09 TextField reports exactly what was typed: whitespace, tashkeel, tatweel, mixed digit systems, bidi controls, surrogate pairs and 100 000 characters are never corrected', () => {
    const onValueChange = vi.fn()
    inScope(<TextField label="ملاحظة" onValueChange={onValueChange} />)
    const input = screen.getByLabelText('ملاحظة') as HTMLInputElement
    const typed = ['   ', 'مُحَمَّد', 'ـــ', '١٢3۴', '\u202Eabc', '\u2067أ\u2069', '👨‍👩‍👧', ' أحمد ', 'ب'.repeat(100_000)]
    for (const value of typed) fireEvent.change(input, { target: { value } })
    expect(onValueChange.mock.calls.map((call) => call[0])).toEqual(typed)
    fireEvent.change(input, { target: { value: '' } })
    expect(onValueChange).toHaveBeenLastCalledWith(null) // only the empty string is empty; whitespace is content
    expect(input.hasAttribute('dir')).toBe(false)
  })
})

describe('review — the recipe gate', () => {
  const ok = "@layer hayzo { [data-hz='separator'] { --_line: var(--hz-component-separator-thickness); color: var(--hz-component-separator-color); } }"

  test('RVW-10 expectRecipeReadsOnlyOwnTokens rejects a rule beside the layer block and a recipe that declares a token; statements and quoted braces are fine', () => {
    expect(() => expectRecipeReadsOnlyOwnTokens(ok, 'separator', separatorLayer)).not.toThrow()
    // Layer statements, and a brace inside a string, are not rules outside the layer.
    expect(() => expectRecipeReadsOnlyOwnTokens(`@layer hayzo;\n@layer hayzo { [data-hz='separator']::before { content: '}{'; color: var(--hz-component-separator-color); } }`, 'separator', separatorLayer)).not.toThrow()
    // One layered rule does not make the file layered: an unlayered rule beats every host layer.
    expect(() => expectRecipeReadsOnlyOwnTokens(`${ok}\n[data-hz='separator'] { color: var(--hz-component-separator-color); }`, 'separator', separatorLayer)).toThrow(/outside/)
    expect(() => expectRecipeReadsOnlyOwnTokens(`[data-hz='separator'] { color: var(--hz-component-separator-color); }\n${ok}`, 'separator', separatorLayer)).toThrow(/outside/)
    expect(() => expectRecipeReadsOnlyOwnTokens(`@layer other { [data-hz='separator'] { color: var(--hz-component-separator-color); } }\n${ok}`, 'separator', separatorLayer)).toThrow(/outside/)
    expect(() => expectRecipeReadsOnlyOwnTokens(`@media (hover: hover) { [data-hz='separator'] { color: var(--hz-component-separator-color); } }\n${ok}`, 'separator', separatorLayer)).toThrow(/outside/)
    // Redefining a token (semantic or its own) inside a recipe changes the experience from the wrong layer.
    expect(() => expectRecipeReadsOnlyOwnTokens(ok.replace('color:', '--hz-color-border-default: inherit; color:'), 'separator', separatorLayer)).toThrow(/recipe-private/)
    expect(() => expectRecipeReadsOnlyOwnTokens(ok.replace('color:', '--hz-component-separator-color: inherit; color:'), 'separator', separatorLayer)).toThrow(/recipe-private/)
  })
})

describe('review — MixedText', () => {
  const ALPHABET = ['ا', 'ب', 'م', 'ح', 'لا', '\u064E', '\u0651', '\u0640', 'a', 'B', 'z', ' ', ' ', '1', '٣', '۴', '-', '.', '\u200D', '\u200C', '\u202E', '\u2067', '\u2069', '😀', '👨‍👩‍👧', 'e\u0301', '(', ')', '\u00A0']

  test('RVW-11 property (seed 99, 2000 cases): the logical string is never changed, a surrogate pair is never split, and a mark is never separated from its letter', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const random = mulberry32(99)
    const letter = /[\p{L}\p{N}]/u
    for (let n = 0; n < 2000; n++) {
      let text = ''
      for (let i = 1 + Math.floor(random() * 12); i > 0; i--) text += ALPHABET[Math.floor(random() * ALPHABET.length)]!
      const view = render(<MixedText text={text} />)
      expect(view.container.textContent, JSON.stringify(text)).toBe(text)
      const outer = view.container.firstElementChild!
      expect(outer.tagName).toBe('BDI')
      let offset = 0
      for (const node of [...outer.childNodes].slice(0, -1)) {
        offset += node.textContent!.length
        const before = text.charCodeAt(offset - 1)
        const after = text.charCodeAt(offset)
        expect(before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff, `surrogate pair split in ${JSON.stringify(text)} at ${offset}`).toBe(false)
        expect(letter.test(text[offset - 1]!) && /\p{Mn}/u.test(text[offset]!), `mark separated from its base in ${JSON.stringify(text)} at ${offset}`).toBe(false)
      }
      // Every inner isolate states a direction. A second level holds one group of Arabic-Indic digits and nothing else.
      for (const inner of outer.querySelectorAll('bdi')) expect(['ltr', 'rtl'], JSON.stringify(text)).toContain(inner.getAttribute('dir'))
      for (const nested of outer.querySelectorAll(':scope bdi bdi')) expect(nested.textContent, JSON.stringify(text)).toMatch(/^[\u0660-\u0669]/)
      expect(outer.querySelectorAll(':scope bdi bdi bdi')).toHaveLength(0)
      // Rendering the same text again gives the same DOM.
      const html = view.container.innerHTML
      view.rerender(<MixedText text={text} />)
      expect(view.container.innerHTML).toBe(html)
      view.unmount()
    }
  })

  test('RVW-12 hand cases: whitespace-only and emoji-only text force no direction; a shadda on a Latin base stays with it; an override character stays inside the isolate', () => {
    const shape = (text: string) => {
      const { container, unmount } = render(<MixedText text={text} />)
      const outer = container.firstElementChild!
      const out = [outer.getAttribute('dir'), [...outer.childNodes].map((node) => node.textContent)]
      expect(container.textContent).toBe(text)
      unmount()
      return out
    }
    expect(shape('   ')).toEqual([null, ['   ']])
    expect(shape('😀')).toEqual([null, ['😀']])
    expect(shape('مُحَمَّد Khaled')).toEqual(['rtl', ['مُحَمَّد ', 'Khaled']])
    expect(shape('Khaled\u0651 أحمد')).toEqual(['rtl', ['Khaled\u0651', ' أحمد']])
    expect(shape('abc \u202Eمرحبا')[0]).toBe('rtl') // the RLO is content of the outer <bdi>: it cannot reach the page
    expect(shape('ب'.repeat(50_000) + ' x')[1]).toHaveLength(2)
  })
})

describe('review — anchored positioning', () => {
  const PLACEMENTS: Placement[] = ['block-start', 'block-end', 'block-end-start', 'block-start-end', 'inline-start', 'inline-end', 'inline-end-start']

  test('RVW-13 property (seed 5, 3000 cases): measuring the element again at the size the result asked for gives the same result — the cap loop settles in one step', () => {
    const random = mulberry32(5)
    for (let n = 0; n < 3000; n++) {
      const viewport = { x: 0, y: 0, width: 200 + random() * 1000, height: 200 + random() * 800 }
      const input: PositionInput = {
        anchor: { x: random() * viewport.width, y: random() * viewport.height, width: 10 + random() * 200, height: 10 + random() * 60 },
        floating: { width: 20 + random() * 300, height: 20 + random() * 900 },
        viewport,
        placement: PLACEMENTS[Math.floor(random() * PLACEMENTS.length)]!,
        dir: random() < 0.5 ? 'rtl' : 'ltr',
        offset: Math.floor(random() * 12),
        padding: Math.floor(random() * 16),
        maxHeight: random() < 0.5 ? Infinity : 50 + random() * 500,
        matchAnchorWidth: random() < 0.3 ? true : random() < 0.5 ? 'min' : undefined,
      }
      const first = computePosition(input)
      expect(first.maxHeight).toBeLessThanOrEqual(first.availableHeight)
      const width = first.width ?? Math.max(input.floating.width, first.minWidth ?? 0)
      const second = computePosition({ ...input, floating: { width, height: Math.min(input.floating.height, first.maxHeight!) } })
      expect([second.placement, second.maxHeight, second.width, second.minWidth], JSON.stringify(input)).toEqual([first.placement, first.maxHeight, first.width, first.minWidth])
      expect(second.x, JSON.stringify(input)).toBeCloseTo(first.x, 9)
      expect(second.y, JSON.stringify(input)).toBeCloseTo(first.y, 9)
    }
  })

  test('RVW-14 boundaries: a zero-size anchor at a viewport corner, a zero-size viewport and a zero cap give finite numbers and never a negative size', () => {
    const corner = computePosition({ anchor: { x: 0, y: 0, width: 0, height: 0 }, floating: { width: 120, height: 300 }, viewport: { x: 0, y: 0, width: 320, height: 200 }, placement: 'block-start', dir: 'rtl', offset: 4, padding: 8, maxHeight: Infinity, matchAnchorWidth: 'min' })
    expect([corner.placement, corner.maxHeight, corner.minWidth]).toEqual(['block-end', 188, 0])
    expect(Object.values({ x: corner.x, y: corner.y, h: corner.availableHeight, w: corner.availableWidth }).every(Number.isFinite)).toBe(true)
    const nowhere = computePosition({ anchor: { x: 5, y: 5, width: 10, height: 10 }, floating: { width: 50, height: 50 }, viewport: { x: 0, y: 0, width: 0, height: 0 }, placement: 'inline-end', dir: 'ltr', padding: 8, maxHeight: 0, matchAnchorWidth: true })
    expect([nowhere.availableHeight, nowhere.availableWidth, nowhere.maxHeight, nowhere.width]).toEqual([0, 0, 0, 10])
    expect([nowhere.x, nowhere.y].every(Number.isFinite)).toBe(true)
  })
})
