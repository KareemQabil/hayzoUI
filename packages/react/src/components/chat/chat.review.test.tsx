// @vitest-environment jsdom
// Written by the reviewer of the family: what a real conversation does to it.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { visualOrder } from '@hayzo/arabic/bidi'
import { inScope, readStyles } from '../../testing'
import { ExperienceScope } from '../../platform/experience'
import { pasteText, type as typeIn } from '../../internal/field-kit.testing'
import { inlineNodes, plainInline, safeHref } from './inline'
import { readerOf } from './stream-source'
import { ChatMessage, ChatThread, MarkdownMessage, PromptInput, usePromptInput } from './index'

const recipe = readStyles('@hayzo/styles/components/chat/chat.css')
const slot = (name: string) => document.querySelector<HTMLElement>(`[data-slot='${name}']`)
const slots = (name: string) => [...document.querySelectorAll<HTMLElement>(`[data-slot='${name}']`)]
const Scoped = ({ children }: { children: ReactNode }) => <ExperienceScope>{children}</ExperienceScope>
const links = (text: string) => {
  inScope(<MarkdownMessage text={text} />)
  const out = [...document.querySelectorAll('a')].map((a) => decodeURI(a.getAttribute('href')!))
  cleanup()
  return out
}
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox')
const said = () => [...slot('announcer')!.children].map((p) => p.textContent)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('What a model writes', () => {
  test('CH-38 an address keeps its Arabic words and its spaces: a shortened address opens another page', () => {
    expect(links('راجع https://ar.wikipedia.org/wiki/مصر_القديمة، ثم')).toEqual(['https://ar.wikipedia.org/wiki/مصر_القديمة'])
    expect(links('https://x.example/a?q=قهوة&n=٢ تم')).toEqual(['https://x.example/a?q=قهوة&n=٢'])
    // A word written against the address is not a part of it.
    expect(links('افتح https://x.example/aوهذا')).toEqual(['https://x.example/a'])
    expect(links('[الملف](https://x.example/تقرير المبيعات.pdf)')).toEqual(['https://x.example/تقرير المبيعات.pdf'])
    expect(safeHref('mailto:a@b.co?subject=طلب جديد')).toBe('mailto:a@b.co?subject=طلب%20جديد')
    for (const bad of ['java script:alert(1)', 'java\tscript:alert(1)', '\u00a0javascript:x', '\u0001javascript:x', 'data:text/html,x']) expect(safeHref(bad), bad).toBeNull()
  })

  test('CH-39 the real site is shown also when the claimed one is decorated, is an e-mail address or hides before an @', () => {
    inScope(<MarkdownMessage text="[paypal.com 🔒](https://evil.example) [«paypal.com».](https://evil.example) [help@bank.example](mailto:x@evil.example) <https://paypal.com@evil.example/a> [help@bank.example](mailto:help@bank.example) [اقرأ المزيد.](https://x.example)" />)
    expect(slots('link-host').map((el) => el.textContent)).toEqual(Array.from({ length: 4 }, () => ' (evil.example)'))
  })

  test('CH-40 tight arithmetic keeps its asterisks, ± stays before its number, a backslash before a break is not drawn', () => {
    const plain = (text: string) => plainInline(inlineNodes(text))
    expect([plain('2*3*4 = 24'), plain('٢*٣*٤'), plain('و*هام*ة'), plain('سطر\\\nآخر')]).toEqual(['2*3*4 = 24', '٢*٣*٤', 'وهامة', 'سطر\nآخر'])
    inScope(<MarkdownMessage text="الدقة ±5 درجات" />)
    expect(slot('number')!.textContent).toBe('±5')
    expect(visualOrder('الدقة ±5', 'rtl')).toContain('5±') // the defect, without the isolate
  })

  test('CH-41 the lines of an indented code block lose the indentation of its fence and keep their own, also when copied', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(() => Promise.resolve()) } })
    const text = '1. ثبّت:\n\n    ```py\n    if x:\n        y()\n    ```\n2. شغّل'
    const { rerender } = render(<Scoped>{null}</Scoped>)
    for (let at = 1; at <= text.length; at++) {
      rerender(<Scoped><MarkdownMessage text={text.slice(0, at)} streaming /></Scoped>)
      if (slot('code')) expect('if x:\n    y()'.startsWith(slot('code')!.textContent!.trimEnd()), JSON.stringify(slot('code')!.textContent)).toBe(true)
    }
    rerender(<Scoped><MarkdownMessage text={text} /></Scoped>)
    expect(slot('code')!.textContent).toBe('if x:\n    y()')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'نسخ الشيفرة' })))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('if x:\n    y()')
  })

  test('CH-42 vocalised text gets its taller lines in a quote, a list item, a heading and a cell, not only in a paragraph', () => {
    const verse = 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ'
    inScope(<MarkdownMessage text={`# ${verse}\n\n> ${verse}\n\n- ${verse}\n- بند بلا تشكيل طويل\n\n| ${verse} |\n|---|\n| خلية بلا تشكيل |`} />)
    expect([...document.querySelectorAll<HTMLElement>("[data-tashkeel='full']")].map((el) => el.dataset.slot ?? el.tagName)).toEqual(['heading', 'quote', 'item-text', 'TH'])
    // Same specificity: the rule must come after the heading's own line height.
    expect(recipe.indexOf("[data-tashkeel='full'] { line-height: 2.45; }")).toBeGreaterThan(recipe.indexOf('line-height: 1.6;'))
  })

  test('CH-43 a column of numbers in a table without a letter still ends where its heading says', () => {
    inScope(<MarkdownMessage text={'| 1 | 2 |\n|---:|---:|\n| 3 | 4 |'} />)
    expect([slot('table-scroll')!.hasAttribute('dir'), screen.getAllByRole('cell')[0]!.dataset.cellAlign]).toEqual([false, 'end'])
    expect(recipe.indexOf("[data-cell-align='end'] { text-align: end; }")).toBeGreaterThan(0)
    expect(recipe.indexOf("[data-cell-align='end'] { text-align: end; }")).toBeLessThan(recipe.indexOf("[dir='rtl'] [data-cell-align='end']"))
  })

  test('CH-44 leaving while the clipboard is still answering leaves no timer behind', async () => {
    let answer: () => void = () => {}
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => new Promise<void>((resolve) => { answer = resolve }) } })
    const { unmount } = inScope(<StrictMode><MarkdownMessage text={'```\nx\n```'} /></StrictMode>)
    // From here on: when the scope puts the page's first <style> in, jsdom queues tasks of its own with setImmediate.
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'نسخ الشيفرة' }))
    unmount()
    await act(async () => answer())
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('A conversation', () => {
  /** A viewport that has a size and, like a browser, never scrolls past its end. */
  function layout() {
    const size = { content: 1000, view: 200 }
    let top = 0
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => size.content)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.view)
    vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(() => top)
    vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation((value) => { top = Math.max(0, Math.min(value, size.content - size.view)) })
    return size
  }

  test('CH-45 a tall block that lands before our own scroll is reported does not stop the following; a reader who moves up does', () => {
    const size = layout()
    const thread = (text: string) => <Scoped><ChatThread><ChatMessage role="assistant" text={text} streaming /></ChatThread></Scoped>
    const { rerender } = render(thread('أ'))
    const log = screen.getByRole('log')
    expect(log.scrollTop).toBe(800)
    size.content = 1600
    fireEvent.scroll(log)
    expect(screen.queryByRole('button', { name: 'آخر الرسائل' })).toBeNull()
    rerender(thread('أ ب'))
    expect(log.scrollTop).toBe(1400)
    fireEvent.scroll(log)
    // Up, and then down again but not to the end: still reading.
    for (const top of [700, 900]) {
      log.scrollTop = top
      fireEvent.scroll(log)
      rerender(thread(`أ ب ${top}`))
      expect([log.scrollTop, screen.queryByRole('button', { name: 'آخر الرسائل' }) !== null]).toEqual([top, true])
    }
    log.scrollTop = 1400
    fireEvent.scroll(log)
    size.content = 1700
    rerender(thread('أ ب ج'))
    expect([log.scrollTop, screen.queryByRole('button', { name: 'آخر الرسائل' })]).toEqual([1500, null])
  })

  test('CH-55 the scrolling boxes hold the positioned text inside them, so a long thread does not stretch the page', () => {
    // jsdom has no layout: seen in Chromium, where 60 blocks in a 300px thread made the page 10093px tall.
    for (const name of ['viewport', 'table-scroll']) expect(recipe).toMatch(new RegExp(`\\[data-slot='${name}'\\] \\{ position: relative;`))
  })

  test('CH-46 the person’s own message brings the thread to the end even when they had scrolled up', () => {
    layout()
    const thread = (more: boolean) => <Scoped><ChatThread><ChatMessage role="assistant" text="أ" />{more ? <ChatMessage role="user" text="ب" /> : null}</ChatThread></Scoped>
    const { rerender } = render(thread(false))
    const log = screen.getByRole('log')
    log.scrollTop = 100
    fireEvent.scroll(log)
    rerender(thread(true))
    expect([log.scrollTop, screen.queryByRole('button', { name: 'آخر الرسائل' })]).toEqual([800, null])
  })

  test('CH-47 a reply stopped before its first word is not announced; the time 0 is a time', () => {
    const thread = (streaming: boolean, text = '') => <Scoped><ChatThread><ChatMessage role="assistant" text={text} streaming={streaming} timestamp={0} /></ChatThread></Scoped>
    const { rerender } = render(thread(true))
    rerender(thread(false))
    expect(said()).toEqual([])
    expect(slot('timestamp')!.querySelectorAll('time')).toHaveLength(2)
    rerender(thread(true))
    rerender(thread(false, 'تم'))
    expect(said()).toEqual(['المساعد، تم'])
  })

  test('CH-48 leaving in the middle of a reply disconnects every observer, under StrictMode too', () => {
    const live = new Set<object>()
    vi.stubGlobal('ResizeObserver', class {
      constructor() { live.add(this) }
      observe() {}
      disconnect() { live.delete(this) }
    })
    const { unmount } = render(<StrictMode><Scoped><ChatThread><ChatMessage role="assistant" text={'```\nx\n```\n\nي'} streaming /></ChatThread><PromptInput label="رسالتك" streaming onStop={() => {}} /></Scoped></StrictMode>)
    expect(live.size).toBeGreaterThan(1)
    unmount()
    expect(live.size).toBe(0)
    vi.unstubAllGlobals()
  })
})

describe('The prompt', () => {
  test('CH-56 a component that left hears nothing more of its stream, and one that comes later still gets all of it', async () => {
    let next: () => void = () => {}
    async function* reply() {
      yield 'أول '
      await new Promise<void>((resolve) => { next = resolve })
      yield 'ثان'
    }
    const reader = readerOf(reply())
    const left = vi.fn()
    const stays = vi.fn()
    const leave = reader.subscribe(left)
    reader.subscribe(stays)
    await vi.waitFor(() => expect(left).toHaveBeenCalledTimes(1))
    leave()
    next()
    await vi.waitFor(() => expect(reader.getSnapshot()).toEqual({ text: 'أول ثان', status: 'done', error: null }))
    expect([left.mock.calls.length, stays.mock.calls.length]).toEqual([1, 3])
  })

  test('CH-49 the focus is never left on nothing: a reply that ends while Stop is focused gives it to the text, in RTL and LTR', () => {
    for (const language of ['ar', 'en'] as const) {
      const prompt = (streaming: boolean) => <ExperienceScope selection={{ language }}><button>outside</button><PromptInput label="رسالتك" defaultValue="نص" streaming={streaming} onStop={() => {}} /></ExperienceScope>
      const { rerender } = render(prompt(true))
      act(() => screen.getByRole('button', { name: language === 'ar' ? 'إيقاف' : 'Stop' }).focus())
      rerender(prompt(false))
      expect(document.activeElement).toBe(box())
      // And the other way round.
      act(() => screen.getByRole('button', { name: language === 'ar' ? 'إرسال' : 'Send' }).focus())
      rerender(prompt(true))
      expect(document.activeElement).toBe(box())
      // A reader who is elsewhere is left there.
      act(() => screen.getByRole('button', { name: 'outside' }).focus())
      rerender(prompt(false))
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'outside' }))
      cleanup()
    }
  })

  test('CH-50 a message of characters that draw nothing is empty; what is sent is exactly what was typed or pasted', () => {
    const onSubmit = vi.fn()
    inScope(<PromptInput label="رسالتك" onSubmit={onSubmit} />)
    for (const nothing of ['\u200f', '\u00a0\u200b', '\u2067\u2069\n']) {
      pasteText(box(), nothing)
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'إرسال' }).disabled, JSON.stringify(nothing)).toBe(true)
      fireEvent.keyDown(box(), { key: 'Enter' })
    }
    expect(onSubmit).not.toHaveBeenCalled()
    cleanup()
    inScope(<PromptInput label="رسالتك" onSubmit={onSubmit} />)
    const text = '\u200fالسعر\u00a0١٢٫٥ و۱۲ و12 مُحَمَّد API '
    pasteText(box(), text)
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onSubmit.mock.calls).toEqual([[text]])
  })

  test('CH-51 a send that throws gives the text back, controlled or not; the error still reaches the caller', () => {
    const errors = vi.fn((event: ErrorEvent) => event.preventDefault())
    window.addEventListener('error', errors)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fail = () => { throw new Error('offline') }
    function Controlled() {
      const [value, setValue] = useState<string | null>('مهم')
      return <PromptInput label="رسالتك" value={value} onValueChange={setValue} onSubmit={fail} />
    }
    for (const prompt of [<PromptInput key="u" label="رسالتك" defaultValue="مهم" onSubmit={fail} />, <Controlled key="c" />]) {
      inScope(prompt)
      fireEvent.keyDown(box(), { key: 'Enter' })
      expect(box().value).toBe('مهم')
      cleanup()
    }
    window.removeEventListener('error', errors)
    expect(errors).toHaveBeenCalledTimes(2)
  })

  test('CH-52 controlled: null is empty and controlled, a change from outside is not reported back, a refused change is not kept', () => {
    const onValueChange = vi.fn()
    const prompt = (value: string | null) => <StrictMode><Scoped><PromptInput label="رسالتك" value={value} onValueChange={onValueChange} /></Scoped></StrictMode>
    const { rerender } = render(prompt(null))
    rerender(prompt('سؤال'))
    rerender(prompt(null))
    expect([box().value, onValueChange.mock.calls.length]).toEqual(['', 0])
    typeIn(box(), 'أ')
    expect([box().value, onValueChange.mock.calls]).toEqual(['', [['أ']]])
    rerender(prompt('أ'))
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onValueChange.mock.calls).toEqual([['أ'], [null]])
  })

  test('CH-53 rapid Enter sends once, and nothing is announced while typing far from the limit', () => {
    const onSubmit = vi.fn()
    inScope(<StrictMode><PromptInput label="رسالتك" onSubmit={onSubmit} maxLength={200} /></StrictMode>)
    typeIn(box(), 'مرحبا يا سامي')
    expect([...document.querySelectorAll("[role='status'], [aria-live]")].map((el) => el.textContent).join('')).toBe('')
    for (let i = 0; i < 5; i++) fireEvent.keyDown(box(), { key: 'Enter', repeat: i > 0 })
    expect(onSubmit.mock.calls).toEqual([['مرحبا يا سامي']])
  })

  test('CH-54 read-only and disabled boxes do not send; the hook says the same to a bare input', () => {
    const onSubmit = vi.fn()
    inScope(<PromptInput label="رسالتك" defaultValue="نص" readOnly onSubmit={onSubmit} />)
    fireEvent.keyDown(box(), { key: 'Enter' })
    cleanup()
    inScope(<PromptInput label="رسالتك" defaultValue="نص" disabled onSubmit={onSubmit} />)
    fireEvent.keyDown(box(), { key: 'Enter' })
    cleanup()
    function Bare() {
      const prompt = usePromptInput({ onSubmit, defaultValue: 'نص', disabled: true, error: 'خطأ', description: 'وصف' })
      return <><input {...prompt.getInputProps({ 'aria-label': 'x' })} /><p {...prompt.getErrorProps()}>خطأ</p><p {...prompt.getDescriptionProps()}>وصف</p><button {...prompt.getSubmitProps()}>Go</button></>
    }
    render(<Bare />)
    const input = screen.getByRole<HTMLInputElement>('textbox')
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.click(screen.getByRole('button'))
    expect([onSubmit.mock.calls.length, input.disabled, input.getAttribute('aria-invalid')]).toEqual([0, true, 'true'])
    expect(input.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)?.textContent)).toEqual(['خطأ', 'وصف'])
  })
})
