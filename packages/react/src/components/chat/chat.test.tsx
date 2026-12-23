// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createRef, StrictMode, useState, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { visualOrder } from '@hayzo/arabic/bidi'
import { layer } from '@hayzo/styles/components/chat'
import { checkContrast, type ContrastPair } from '@hayzo/styles'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { ExperienceScope } from '../../platform/experience'
import { pasteText, type as typeIn } from '../../internal/field-kit.testing'
import { inlineNodes, isolateInline, plainInline, safeHref } from './inline'
import { MessageModel, type MessageBlock } from './message-model'
import { CHAT_MESSAGE_CONTRACT, CHAT_THREAD_CONTRACT, ChatMessage, ChatThread, MARKDOWN_MESSAGE_CONTRACT, MarkdownMessage, PROMPT_INPUT_CONTRACT, PromptInput, STREAMING_TEXT_CONTRACT, StreamingText, usePromptInput, useStreamedText } from './index'

const recipe = readStyles('@hayzo/styles/components/chat/chat.css')
const slot = (name: string, root: ParentNode = document) => root.querySelector<HTMLElement>(`[data-slot='${name}']`)
const slots = (name: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(`[data-slot='${name}']`)]
const shown = (text: string, props: object = {}) => inScope(<MarkdownMessage text={text} {...props} />).container.querySelector<HTMLElement>("[data-hz='markdown-message']")!
const clipboard = (write: (text: string) => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(write) } })

/** What a reader sees of a line: <bdi>, dir and <code dir> as the isolates they are, resolved by our UAX #9. */
function seen(element: HTMLElement, base: 'rtl' | 'ltr'): string {
  const logical = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
    const inner = [...node.childNodes].map(logical).join('')
    const dir = (node as Element).getAttribute?.('dir')
    return dir ? `${dir === 'rtl' ? '\u2067' : '\u2066'}${inner}\u2069` : inner
  }
  return visualOrder([...element.childNodes].map(logical).join(''), base).replace(/[\u2066-\u2069]/g, '')
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('MarkdownMessage', () => {
  test('CH-01 README snippet: <MarkdownMessage text /> alone puts each block on the side of its own text', () => {
    const root = shown('React Query هي مكتبة.\n\nRun the command below.\n\n```sh\nnpm i\n```')
    expect([...root.children].map((el) => el.getAttribute('dir'))).toEqual(['rtl', 'ltr', 'ltr'])
    expect(slot('code')!.textContent).toBe('npm i')
  })

  test('CH-02 blocks are native elements, and a # in a message never outranks the headings of the page', () => {
    shown('# عنوان\n\n## فرعي\n\nنص\n\n- بند\n\n> قول\n\n---\n\n| أ | ب |\n|---|---|\n| ١ | ٢ |')
    expect(screen.getByRole('heading', { name: 'عنوان', level: 3 })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'فرعي', level: 4 })).toBeTruthy()
    expect(within(screen.getByRole('list')).getByRole('listitem').textContent).toBe('بند')
    expect(screen.getByRole('separator')).toBeTruthy()
    expect(document.querySelector('blockquote')!.textContent).toBe('قول')
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['أ', 'ب'])
    cleanup()
    shown('# عنوان', { headingLevel: 6 })
    expect(screen.getByRole('heading', { level: 6 })).toBeTruthy()
  })

  test('CH-03 a list has one side for its markers while each item keeps its own order; nesting and numbers survive', () => {
    shown('3. الأول\n4. React Router\n   - فرعي\n   - nested\n5. الأخير')
    const [outer, inner] = screen.getAllByRole('list')
    expect([outer!.tagName, outer!.getAttribute('start'), outer!.dir, inner!.tagName, inner!.dir]).toEqual(['OL', '3', 'rtl', 'UL', ''])
    expect(slots('item-text').map((el) => el.dir)).toEqual(['rtl', 'ltr', 'rtl', 'ltr', 'rtl'])
    expect(inner!.closest('li')!.textContent).toContain('React Router')
    expect(outer!.style.listStyleType).toBe('arabic-indic')
    cleanup()
    inScope(<MarkdownMessage text={'1. أول'} />, { numerals: 'latn' })
    expect(screen.getByRole('list').style.listStyleType).toBe('decimal')
    expect(recipe).toContain('text-align: match-parent')
  })

  test('CH-04 code is left to right in any language, also inside an item, and Arabic inside it stays as written', () => {
    shown('استعمل `useState` ثم:\n\n```ts\n// تعليق عربي\nconst x = 1\n```\n\n- بند\n  ```\n  داخل البند\n  ```')
    expect(slot('inline-code')!.dir).toBe('ltr')
    expect(slots('code-block').map((el) => el.dir)).toEqual(['ltr', 'ltr'])
    expect(slots('code').map((el) => el.textContent)).toEqual(['// تعليق عربي\nconst x = 1', 'داخل البند'])
    expect(slots('code-lang').map((el) => el.textContent)).toEqual(['ts', ''])
  })

  test('CH-05 the copy button copies the code without its fences, says so once, and says when it could not', async () => {
    clipboard(() => Promise.resolve())
    shown('```sh\nnpm i\nnpm t\n```')
    const button = screen.getByRole('button', { name: 'نسخ الشيفرة' })
    await act(async () => fireEvent.click(button))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('npm i\nnpm t')
    expect(document.querySelector("[aria-live='polite']")!.textContent).toBe('نُسخ')
    clipboard(() => Promise.reject(new Error('denied')))
    await act(async () => fireEvent.click(button))
    expect(document.querySelector("[aria-live='polite']")!.textContent).toBe('تعذّر النسخ')
  })

  test('CH-06 every cell has its own direction; the columns follow the table; :--- means where reading starts', () => {
    shown('| الاسم | API | السعر |\n|:---|:---:|---:|\n| هاتف | iPhone 16 | 1,200 |\n| a \\| b |')
    expect(slot('table-scroll')!.dir).toBe('rtl')
    expect(screen.getAllByRole('columnheader').map((c) => [c.dir, c.dataset.cellAlign])).toEqual([['rtl', 'start'], ['ltr', 'center'], ['rtl', 'end']])
    const cells = screen.getAllByRole('cell')
    expect(cells.map((c) => c.textContent)).toEqual(['هاتف', 'iPhone 16', '1,200', 'a | b', '', ''])
    expect(cells.slice(0, 2).map((c) => c.dir)).toEqual(['rtl', 'ltr'])
  })

  test('CH-07 HTML is text, an image is a link and is not fetched, and only safe addresses are links', () => {
    const root = shown('<img src=x onerror="alert(1)"> <script>alert(1)</script>\n\n![صورة](https://evil.example/p.png)\n\n[أ](javascript:alert(1)) [ب](data:text/html,x) [ج](/admin/delete) [د](mailto:a@b.co) https://hayzo.dev/x.')
    expect(root.querySelectorAll('img, script, iframe, [onerror]')).toHaveLength(0)
    expect(root.textContent).toContain('<script>alert(1)</script>')
    expect([...root.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://evil.example/p.png', 'mailto:a@b.co', 'https://hayzo.dev/x'])
    expect(root.querySelector('a')!.rel).toContain('noopener')
    for (const bad of ['java\nscript:alert(1)', ' JaVaScRiPt:x', '\u202ejavascript:x', 'vbscript:x', 'https://', '//evil.example']) expect(safeHref(bad), bad).toBeNull()
    cleanup()
    shown('[المستند](/docs/1)', { resolveHref: (href: string) => (href.startsWith('/docs/') ? href : null) })
    expect(screen.getByRole('link', { name: 'المستند' }).getAttribute('href')).toBe('/docs/1')
  })

  test('CH-08 a link whose text names another site shows the site it really opens', () => {
    shown('[paypal.com](https://evil.example/login) [https://bank.example/a](https://bank.example/b) [التوثيق](https://x.example)')
    expect(slots('link-host').map((el) => el.textContent)).toEqual([' (evil.example)'])
  })

  test('CH-09 hidden characters cannot reorder what is read: removed from text, shown in code, left out when copied', async () => {
    clipboard(() => Promise.resolve())
    const root = shown('الملف invoice\u202efdp.exe و\u2067\u2066admin\u2069\u2069 می\u200cخواهم\n\n```js\nif (a) { \u202e // x \u2066\n```')
    expect(slot('paragraph', root)!.textContent).toBe('الملف invoicefdp.exe وadmin می\u200cخواهم')
    expect(slot('code', root)!.textContent).toBe('if (a) { [U+202E] // x [U+2066]')
    expect(slot('code-warning', root)!.textContent).toContain('محارف مخفية')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'نسخ الشيفرة' })))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('if (a) {  // x ')
  })

  test('CH-10 emphasis closes after punctuation in front of an Arabic letter, and asterisks that mean nothing stay', () => {
    const strong = (text: string) => {
      const root = shown(text)
      const out = [[...root.querySelectorAll('strong, em, del')].map((el) => `${el.tagName}:${el.textContent}`), root.textContent]
      cleanup()
      return out
    }
    expect(strong('**ملاحظة:**النص و**«مهم»**و***كلاهما***')).toEqual([['STRONG:ملاحظة:', 'STRONG:«مهم»', 'STRONG:كلاهما', 'EM:كلاهما'], 'ملاحظة:النص و«مهم»وكلاهما'])
    expect(strong('snake_case_name و5 * 3 * 2 و**مفتوح')).toEqual([[], 'snake_case_name و5 * 3 * 2 و**مفتوح'])
    expect(strong('**a *b** و\\*حرفي\\* و~~قديم~~')).toEqual([['STRONG:a *b', 'DEL:قديم'], 'a *b و*حرفي* وقديم'])
  })

  test('CH-11 a Latin phrase is one isolate even across emphasis and code, so its words keep their order', () => {
    const root = shown('شغّل Please **restart** the `print` server now، ثم انتظر.')
    const [phrase] = [...root.querySelectorAll('bdi')]
    expect(phrase!.textContent).toBe('Please restart the print server now')
    expect(phrase!.querySelector('strong')!.textContent).toBe('restart')
    expect(seen(slot('paragraph', root)!, 'rtl')).toContain('Please restart the print server now')
    cleanup()
    // An island that starts inside an element and ends outside it is not cut into pieces.
    const crossing = shown('اضغط **زر Save** as ثم')
    expect(crossing.querySelectorAll('bdi')).toHaveLength(0)
    expect(crossing.textContent).toBe('اضغط زر Save as ثم')
  })

  test('CH-12 signed numbers, ranges, percentages, ISO dates and phones read in order inside Arabic (BLIND_SPOTS D5–D7)', () => {
    const line = (text: string) => {
      const result = seen(slot('paragraph', shown(text))!, 'rtl')
      cleanup()
      return result
    }
    expect(line('الرصيد -5 جنيه')).toContain('-5')
    // A range starts from the side of the line: ten is on the right (docs/adr/0013).
    expect(line('من 10-20 يومًا')).toContain('20-10')
    expect(line('خصم 25% اليوم')).toContain('25%')
    expect(line('التاريخ 2026-12-23.')).toContain('2026-12-23')
    expect(line('هاتف 010 1234 5678')).toContain('010 1234 5678')
    // The same line without the isolates, as a control: this is the defect.
    expect(visualOrder('التاريخ 2026-12-23', 'rtl')).toContain('23-12-2026')
    shown('من 10-20 وCOVID-19')
    expect(slots('number').map((el) => el.textContent)).toEqual(['10', '20'])
  })

  test('CH-57 sums and ISO dates read left to right in every digit system, and a range starts from the side of the line, also through emphasis', () => {
    const line = (text: string, base: 'rtl' | 'ltr' = 'rtl') => {
      const result = seen(slot('paragraph', shown(text))!, base)
      cleanup()
      return result
    }
    for (const value of ['2+3=5', '2 + 3 = 5', '7 - 2 = 5', '٢+٣=٥', '٢ + ٣ = ٥', '٤×٥=٢٠', '٢٠٢٦-١٢-٢٣', '۲۰۲۶-۱۲-۲۳', '٠١٠ ١٢٣٤ ٥٦٧٨']) {
      expect(line(`القيمة ${value} هنا`), value).toContain(value)
      expect(line(`The value ${value} here`, 'ltr'), value).toContain(value)
    }
    for (const [from, to] of [['10', '20'], ['١٠', '٢٠'], ['۱۰', '۲۰'], ['٣٪', '٥٪']] as const) {
      for (const dash of ['-', '–']) {
        const [value, reversed] = [`${from}${dash}${to}`, `${to}${dash}${from}`]
        expect(line(`القيمة ${value} هنا`), value).toContain(reversed)
        expect(line(`${value} طلبًا`), value).toContain(reversed)
        expect(line(`The value ${value} here`, 'ltr'), value).toContain(value)
      }
    }
    expect(line('من **١٠**-٢٠ يومًا')).toContain('٢٠-١٠')
    // Already in order, or a choice that is not ours to make: no isolate.
    for (const text of ['بتاريخ ٢٣/١٢/٢٠٢٦', 'الساعة ١٢:٣٠', 'خصم ٢٥٪', 'الرصيد -٥', 'الفصل ٣ - الدرس ٥', 'الصفحات 3 - 5 طلاب']) {
      expect(shown(text).querySelectorAll('bdi'), text).toHaveLength(0)
      cleanup()
    }
    // The control: without isolates this is what the browser draws, and one isolate around the whole is not enough.
    expect(visualOrder('التاريخ \u2066٢٠٢٦-١٢-٢٣\u2069', 'rtl')).toContain('٢٣-١٢-٢٠٢٦')
  })

  test('CH-13 format="plain" keeps what a person typed: no markup, every line with its own direction', () => {
    const root = shown('**مرحبا**\n\n1. first\n- قائمة\n٢٠', { format: 'plain' })
    expect(slots('line', root).map((el) => [el.dir, el.textContent])).toEqual([['rtl', '**مرحبا**'], ['rtl', ''], ['ltr', '1. first'], ['rtl', '- قائمة'], ['rtl', '٢٠']])
  })

  test('CH-14 hostile text costs little and never throws: deep nesting, unclosed markers, long runs', () => {
    const { rerender } = render(<Scoped>{null}</Scoped>)
    const started = performance.now()
    for (const text of ['['.repeat(5000), '*a '.repeat(5000), '`'.repeat(3000) + 'a', '- '.repeat(400) + 'x', '> '.repeat(400) + 'x', '![a]('.repeat(2000), '`a``b```c'.repeat(500), '<'.repeat(5000), '\\'.repeat(5000)]) {
      rerender(<Scoped><MarkdownMessage text={text} /></Scoped>)
      rerender(<Scoped><MarkdownMessage text={text} streaming /></Scoped>)
    }
    expect(performance.now() - started).toBeLessThan(15_000)
  })

  test('CH-15 vocalised paragraphs get taller lines, decided from their beginning', () => {
    const { rerender } = render(<Scoped>{null}</Scoped>)
    const level = (text: string, streaming = false) => {
      rerender(<Scoped><MarkdownMessage text={text} streaming={streaming} /></Scoped>)
      return slot('paragraph')!.dataset.tashkeel
    }
    expect(level('بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ')).toBe('full')
    expect(level('شُكرًا لتعاملكم معنا')).toBeUndefined()
    const text = 'بِسْمِ اللَّهِ الرَّحْمَنِ وبعد هذا نص طويل بلا تشكيل إلى آخره'
    const levels = Array.from({ length: text.length }, (_, i) => level(text.slice(0, i + 1), true))
    expect(levels.join(' ').trim().split(/\s+/).every((value) => value === 'full')).toBe(true)
    expect(levels.at(-1)).toBe('full')
  })

  test('CH-16 a table or a code block is a keyboard stop with a name only when it is wider than its place', () => {
    shown('```sh\nx\n```')
    expect(slot('code-scroll')!.hasAttribute('tabindex')).toBe(false)
    cleanup()
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    shown('```sh\nx\n```\n\n| أ |\n|---|\n| ب |')
    expect(screen.getByRole('group', { name: 'مقطع شيفرة: sh' }).tabIndex).toBe(0)
    expect(screen.getByRole('group', { name: 'جدول' }).tabIndex).toBe(0)
  })
})

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('StreamingText', () => {
  test('CH-17 property (seed 20261223, 600 streams): cut anywhere, the blocks are those of the whole text and no side ever changes', () => {
    const random = mulberry32(20261223)
    const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
    const PIECES = ['مُحَمَّد ', 'React ', 'API ', '👨‍👩‍👧 ', '😀', '12 ', '٣٤ ', '\n', '\n\n', '- ', '1. ', '# ', '> ', '| أ | b |\n|---|---|\n', '```ts\n', '```\n', '`x` ', '**', ' ', '\r\n', 'لا ']
    const facts = (blocks: readonly MessageBlock[]) => blocks.map(({ kind, source, dir, items, rows }) => ({ kind, source, dir, items: items?.map((i) => [i.text, i.dir]), rows }))
    for (let round = 0; round < 600; round++) {
      const text = Array.from({ length: 1 + Math.floor(random() * 14) }, () => pick(PIECES)).join('')
      const format = round % 4 === 0 ? 'plain' : 'markdown'
      const whole = new MessageModel(format, 3).read(text, true)
      const model = new MessageModel(format, 3)
      const sides: Array<string | undefined> = []
      for (let at = 0; at < text.length; ) {
        at = Math.min(text.length, at + 1 + Math.floor(random() * 5))
        model.read(text.slice(0, at), false).forEach((block, i) => {
          if (block.pending) return
          if (i in sides) expect(block.dir, JSON.stringify([text, at])).toBe(sides[i])
          else sides[i] = block.dir
          expect(block.source, JSON.stringify([text, at])).not.toMatch(/[\ud800-\udbff]$/)
        })
      }
      const streamed = model.read(text, true)
      expect(facts(streamed), JSON.stringify(text)).toEqual(facts(whole))
      streamed.forEach((block, i) => i in sides && expect(block.dir, JSON.stringify(text)).toBe(sides[i]))
    }
  })

  test('CH-18 a chunk may end inside an emoji or between a letter and its tashkeel: neither is ever drawn broken', () => {
    const text = 'مُحَمَّد 😀 تم'
    const { rerender } = render(<Streamed text="" />)
    for (let at = 1; at <= text.length; at++) {
      rerender(<Streamed text={text.slice(0, at)} />)
      const drawn = slot('paragraph')!.textContent!
      expect(drawn).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/)
      // A mark never begins a text node: it would be drawn on a dotted circle.
      const walker = document.createTreeWalker(slot('paragraph')!, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) expect(walker.currentNode.nodeValue).not.toMatch(/^[\u064b-\u065f]/)
    }
    expect(slot('paragraph')!.textContent).toBe(text)
  })

  test('CH-19 a code fence cut across chunks is never on the screen, and the code is never read as text', () => {
    const chunks = ['شغّل:\n\n`', '``t', 's\nconst أ = 1', '\n``', '`\n', '\nانتهى']
    let text = ''
    const { rerender } = render(<Streamed text="" />)
    for (const chunk of chunks) {
      text += chunk
      rerender(<Streamed text={text} />)
      expect(document.body.textContent).not.toContain('`')
    }
    rerender(<Streamed text={text} streaming={false} />)
    expect([slot('code-block')!.dir, slot('code')!.textContent]).toEqual(['ltr', 'const أ = 1'])
    expect(slots('paragraph').map((p) => p.dir)).toEqual(['rtl', 'rtl'])
  })

  test('CH-20 a paragraph is not drawn until its side is known, holds its line meanwhile, and then keeps the side', () => {
    const { rerender } = render(<Streamed text="React Query v5" />)
    expect([slot('pending') !== null, document.body.textContent!.includes('React')]).toEqual([true, false])
    rerender(<Streamed text="React Query v5 هي" />)
    expect([slot('pending'), slot('paragraph')!.dir, slot('paragraph')!.textContent]).toEqual([null, 'rtl', 'React Query v5 هي'])
    rerender(<Streamed text="React Query v5 هي a long run of English words after it" />)
    expect(slot('paragraph')!.dir).toBe('rtl')
    cleanup()
    // An English paragraph: known at the fourth word. Digits alone: known when the message ends, on the interface's side.
    const second = render(<Streamed text="This is an English" />)
    expect(slot('pending')).not.toBeNull()
    second.rerender(<Streamed text="This is an English a" />)
    expect(slot('paragraph')!.dir).toBe('ltr')
    second.rerender(<Streamed text="42" />)
    expect(slot('pending')).not.toBeNull()
    second.rerender(<Streamed text="42" streaming={false} />)
    expect([slot('paragraph')!.hasAttribute('dir'), slot('paragraph')!.textContent]).toEqual([false, '42'])
  })

  test('CH-21 an async iterable is read once, also under StrictMode; a ReadableStream works; a failure keeps what arrived', async () => {
    let reads = 0
    async function* reply(fail = false) {
      reads++
      yield 'مرحبا '
      yield 'يا سامي'
      if (fail) throw new Error('network')
    }
    const source = reply()
    inScope(<StrictMode><StreamingText source={source} /></StrictMode>)
    const root = document.querySelector<HTMLElement>("[data-hz='streaming-text']")!
    expect([root.getAttribute('aria-busy'), root.dataset.status]).toEqual(['true', 'streaming'])
    await waitFor(() => expect(root.dataset.status).toBe('done'))
    expect([slot('paragraph')!.textContent, root.hasAttribute('aria-busy'), slot('caret'), reads]).toEqual(['مرحبا يا سامي', false, null, 1])
    cleanup()
    // Mounted again, the finished text is still there.
    inScope(<StreamingText source={source} />)
    expect(slot('paragraph')!.textContent).toBe('مرحبا يا سامي')
    cleanup()
    inScope(<StreamingText source={reply(true)} />)
    expect((await screen.findByRole('alert')).textContent).toBe('انقطع الرد قبل أن يكتمل.')
    expect(slot('paragraph')!.textContent).toBe('مرحبا يا سامي')
    cleanup()
    const parts = ['Hello ', 'there']
    const stream = { getReader: () => ({ read: () => Promise.resolve(parts.length > 0 ? { done: false, value: parts.shift() } : { done: true, value: undefined }), releaseLock: () => {} }) } as unknown as ReadableStream<string>
    inScope(<StreamingText source={stream} />)
    await waitFor(() => expect(slot('paragraph')?.textContent).toBe('Hello there'))
    cleanup()
    // The hook alone, with another renderer and no scope.
    function Bare() {
      const message = useStreamedText({ source: 'API هي واجهة\n\nHello', streaming: true })
      return message.blocks.map((block, i) => <p key={i} dir={block.dir}>{block.pending ? '…' : block.source}</p>)
    }
    const { container } = render(<Bare />)
    expect([...container.querySelectorAll('p')].map((p) => [p.dir, p.textContent])).toEqual([['rtl', 'API هي واجهة'], ['rtl', '…']])
  })

  test('CH-22 markers that have not finished arriving are never shown, and unfinished emphasis is drawn already', () => {
    const text = 'هذا **غامق** و`npm i` و[رابط](https://x.example/a) تم'
    const { rerender } = render(<Streamed text="" />)
    for (let at = 1; at <= text.length; at++) {
      rerender(<Streamed text={text.slice(0, at)} />)
      expect(document.body.textContent, text.slice(0, at)).not.toMatch(/[*`]|\]\(/)
    }
    rerender(<Streamed text="هذا **غام" />)
    expect(document.querySelector('strong')!.textContent).toBe('غام')
    expect(plainInline(isolateInline(inlineNodes(text), 'rtl'))).toBe('هذا غامق وnpm i ورابط تم')
  })
})

function Streamed({ text, streaming = true }: { text: string; streaming?: boolean }) {
  return <Scoped><StreamingText source={text} streaming={streaming} /></Scoped>
}
function Scoped({ children }: { children: ReactNode }) {
  return <ExperienceScope>{children}</ExperienceScope>
}

describe('ChatMessage and ChatThread', () => {
  test('CH-23 README snippet: a message is an article named by its author and time, with initials that do not join', () => {
    inScope(<ChatMessage role="assistant" text="تم." />)
    expect(screen.getByRole('article', { name: 'المساعد' }).textContent).toContain('تم.')
    cleanup()
    inScope(<ChatMessage role="user" name="سامي الحلبي" text="شكرًا" timestamp="2026-12-23T09:12:00Z" />, { language: 'ar', timeZone: 'Africa/Cairo' })
    expect(slot('avatar')!.textContent).toBe('س\u200cح')
    expect([...slot('timestamp')!.querySelectorAll('time')].map((t) => t.dateTime)).toEqual(['2026-12-23', '2026-12-23T09:12:00.000Z'])
    expect(slot('timestamp')!.textContent).toContain('١١:١٢')
    expect(screen.getByRole('article', { name: /سامي الحلبي.*١١:١٢/ })).toBeTruthy()
  })

  test('CH-24 the assistant writes Markdown and a person does not; actions appear when the message is finished', async () => {
    clipboard(() => Promise.resolve())
    const { rerender } = render(<Scoped><ChatMessage role="assistant" text="**تم** الحفظ" streaming actions={<button>أعد</button>} /></Scoped>)
    expect([document.querySelector('strong')!.textContent, screen.queryByRole('group'), screen.getByRole('article').getAttribute('aria-busy')]).toEqual(['تم', null, 'true'])
    rerender(<Scoped><ChatMessage role="assistant" text="**تم** الحفظ" actions={<button>أعد</button>} /></Scoped>)
    const actions = screen.getByRole('group', { name: 'إجراءات الرسالة' })
    expect(within(actions).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['نسخ الرسالة', 'أعد'])
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'نسخ الرسالة' })))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('**تم** الحفظ')
    cleanup()
    inScope(<ChatMessage role="user" text="**حرفي**" />)
    expect([slot('line')!.textContent, screen.queryByRole('group')]).toEqual(['**حرفي**', null])
    cleanup()
    inScope(<ChatMessage role="assistant"><p>محتوى خاص</p></ChatMessage>)
    expect(slot('content')!.innerHTML).toBe('<p>محتوى خاص</p>')
  })

  test('CH-25 an error stays with what arrived; a bad timestamp is reported once and not drawn; the avatar can be left out', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inScope(<StrictMode><ChatMessage role="assistant" text="بدأت" error="انقطع الاتصال." timestamp="أمس" avatar={null} /></StrictMode>)
    expect([screen.getByRole('alert').textContent, slot('paragraph')!.textContent, slot('timestamp')!.textContent, slot('avatar')]).toEqual(['انقطع الاتصال.', 'بدأت', '', null])
    expect(warn).toHaveBeenCalledTimes(1)
  })

  const said = () => [...slot('announcer')!.children].map((p) => p.textContent)

  test('CH-26 a reply is announced once, when it is complete, in words; its pieces are not', () => {
    const thread = (text: string, streaming: boolean) => (
      <StrictMode><Scoped><ChatThread><ChatMessage role="assistant" text={text} streaming={streaming} /></ChatThread></Scoped></StrictMode>
    )
    const { rerender } = render(thread('', true))
    const log = screen.getByRole('log', { name: 'المحادثة' })
    expect([log.getAttribute('aria-live'), slot('announcer')!.getAttribute('aria-live')]).toEqual(['off', 'polite'])
    const text = '## النتيجة\n\nتم **الحفظ** في `db`.\n\n```sh\nls -la\n```'
    for (let at = 5; at < text.length; at += 5) rerender(thread(text.slice(0, at), true))
    expect(said()).toEqual([])
    rerender(thread(text, false))
    expect(said()).toEqual(['المساعد، النتيجة\nتم الحفظ في db.\nمقطع شيفرة'])
    rerender(thread(text, false))
    expect(said()).toHaveLength(1)
  })

  test('CH-27 history, older messages added above and the person’s own messages are not read out; a new reply is', () => {
    const thread = (list: Array<[string, 'user' | 'assistant']>) => (
      <StrictMode><Scoped><ChatThread>{list.map(([text, role]) => <ChatMessage key={text} role={role} text={text} />)}</ChatThread></Scoped></StrictMode>
    )
    const { rerender } = render(thread([['قديمة', 'assistant']]))
    rerender(thread([['أقدم', 'assistant'], ['قديمة', 'assistant']]))
    rerender(thread([['أقدم', 'assistant'], ['قديمة', 'assistant'], ['سؤالي', 'user']]))
    expect(said()).toEqual([])
    rerender(thread([['أقدم', 'assistant'], ['قديمة', 'assistant'], ['سؤالي', 'user'], ['جواب', 'assistant']]))
    expect(said()).toEqual(['المساعد، جواب'])
  })

  test('CH-28 the thread follows the end until the reader scrolls up; the button goes back and leaves the focus in the log', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1000)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
    const thread = (text: string) => <Scoped><ChatThread empty="ابدأ بسؤال"><ChatMessage role="assistant" text={text} /></ChatThread></Scoped>
    const { rerender } = render(thread('أ'))
    const log = screen.getByRole('log')
    expect([log.scrollTop, log.tabIndex, screen.queryByText('ابدأ بسؤال')]).toEqual([1000, 0, null])
    log.scrollTop = 300
    fireEvent.scroll(log)
    rerender(thread('أ ب'))
    expect(log.scrollTop).toBe(300)
    const jump = screen.getByRole('button', { name: 'آخر الرسائل' })
    act(() => jump.focus())
    fireEvent.click(jump)
    expect([log.scrollTop, document.activeElement === log, screen.queryByRole('button', { name: 'آخر الرسائل' })]).toEqual([1000, true, null])
    cleanup()
    inScope(<ChatThread empty="ابدأ بسؤال" />)
    expect(screen.getByText('ابدأ بسؤال')).toBeTruthy()
  })
})

describe('PromptInput', () => {
  const box = () => screen.getByRole<HTMLTextAreaElement>('textbox')
  const enter = (init: object = {}) => fireEvent.keyDown(box(), { key: 'Enter', ...init })

  test('CH-29 README snippet: Enter sends and empties the box, Shift+Enter does not send, in RTL and LTR', () => {
    for (const language of ['ar', 'en'] as const) {
      const onSubmit = vi.fn()
      inScope(<PromptInput label="رسالتك" onSubmit={onSubmit} />, { language })
      expect([box().getAttribute('placeholder'), screen.getByRole<HTMLButtonElement>('button', { name: language === 'ar' ? 'إرسال' : 'Send' }).disabled]).toEqual(['رسالتك', true])
      expect(screen.getByRole('textbox', { name: 'رسالتك' })).toBe(box())
      // Enter on nothing: no message, and no empty line either.
      expect([enter(), onSubmit.mock.calls.length]).toEqual([false, 0])
      typeIn(box(), 'سؤال\u060c hi')
      expect([box().dir, enter({ shiftKey: true }), onSubmit.mock.calls.length]).toEqual(['auto', true, 0])
      enter()
      expect([onSubmit.mock.calls, box().value]).toEqual([[['سؤال\u060c hi']], ''])
      cleanup()
    }
  })

  test('CH-30 Enter that chooses a word in an input method never sends, also the way Safari reports it', () => {
    const onSubmit = vi.fn()
    inScope(<PromptInput label="رسالتك" onSubmit={onSubmit} defaultValue="にほん" />)
    expect([enter({ isComposing: true }), enter({ keyCode: 229 })]).toEqual([true, true])
    expect(onSubmit).not.toHaveBeenCalled()
    cleanup()
    inScope(<PromptInput label="رسالتك" onSubmit={onSubmit} defaultValue="نص" submitOnEnter={false} />)
    expect([enter(), onSubmit.mock.calls.length]).toEqual([true, 0])
    enter({ ctrlKey: true })
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  test('CH-31 while a reply arrives the button stops it, Enter keeps the text, and a double click does not send and stop', () => {
    const onStop = vi.fn()
    const onSend = vi.fn()
    function Host() {
      const [streaming, setStreaming] = useState(false)
      return <PromptInput label="رسالتك" defaultValue="سؤال" streaming={streaming} onSubmit={(text) => { onSend(text); setStreaming(true) }} onStop={() => { onStop(); setStreaming(false) }} />
    }
    inScope(<Host />)
    fireEvent.click(screen.getByRole('button', { name: 'إرسال' }), { detail: 1 })
    expect([onSend.mock.calls.length, document.activeElement === box()]).toEqual([1, true])
    const stop = screen.getByRole('button', { name: 'إيقاف' })
    fireEvent.click(stop, { detail: 2 })
    expect(onStop).not.toHaveBeenCalled()
    typeIn(box(), 'التالي')
    enter()
    expect([onSend.mock.calls.length, box().value]).toEqual([1, 'التالي'])
    fireEvent.click(stop, { detail: 1 })
    expect([onStop.mock.calls.length, document.activeElement === box(), screen.getByRole<HTMLButtonElement>('button', { name: 'إرسال' }).disabled]).toEqual([1, true, false])
  })

  test('CH-32 a failed send gives the text back unless something new was typed; attachments alone can be sent; the limit counts letters', async () => {
    let fail: () => void = () => {}
    inScope(<PromptInput label="رسالتك" defaultValue="مهم" onSubmit={() => new Promise((_, reject) => { fail = () => reject(new Error('x')) })} />)
    enter()
    expect(box().value).toBe('')
    await act(async () => fail())
    expect(box().value).toBe('مهم')
    enter()
    typeIn(box(), 'جديد')
    await act(async () => fail())
    expect(box().value).toBe('جديد')
    cleanup()
    const onSubmit = vi.fn()
    inScope(<PromptInput label="رسالتك" allowEmpty attachments={<span>تقرير.pdf</span>} onSubmit={onSubmit} maxLength={4} />, { numerals: 'latn' })
    enter()
    expect([onSubmit.mock.calls, slot('attachments')!.textContent]).toEqual([[['']], 'تقرير.pdf'])
    pasteText(box(), 'مُحَمَّد')
    expect([box().value, slot('counter')!.textContent]).toEqual(['مُحَمَّد', 'لم يبقَ أي حرف'])
  })

  test('CH-33 the hook alone drives a bare <input> with no scope and no hayzo component', () => {
    const onSubmit = vi.fn()
    const mine = vi.fn()
    const ref = createRef<HTMLInputElement>()
    function Bare() {
      const prompt = usePromptInput({ onSubmit })
      return (
        <>
          <label {...prompt.getLabelProps()}>Message</label>
          <input {...prompt.getInputProps({ ref, onKeyDown: mine })} />
          <button {...prompt.getSubmitProps()}>Go</button>
        </>
      )
    }
    render(<Bare />)
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Message' })
    expect([ref.current, input.tagName, input.hasAttribute('rows'), input.getAttribute('enterkeyhint')]).toEqual([input, 'INPUT', false, 'send'])
    typeIn(input, 'مرحبا')
    fireEvent.keyDown(input, { key: 'Enter' })
    typeIn(input, 'ثانية')
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect([onSubmit.mock.calls, input.value, mine.mock.calls.length, document.activeElement]).toEqual([[['مرحبا'], ['ثانية']], '', 1, input])
  })
})

describe('Family — the gates', () => {
  test('CH-34 refs reach the primary element, root attributes the root, and control attributes the control', () => {
    const refs = { markdown: createRef<HTMLDivElement>(), stream: createRef<HTMLDivElement>(), message: createRef<HTMLElement>(), thread: createRef<HTMLDivElement>(), prompt: createRef<HTMLTextAreaElement>() }
    inScope(
      <>
        <MarkdownMessage ref={refs.markdown} text="أ" id="m" className="c" data-x="1" />
        <StreamingText ref={refs.stream} source="أ" id="s" />
        <ChatThread ref={refs.thread} id="t"><ChatMessage ref={refs.message} role="assistant" text="أ" id="a" /></ChatThread>
        <PromptInput ref={refs.prompt} label="رسالتك" id="p" className="c" data-x="1" name="q" spellCheck={false} aria-keyshortcuts="Control+K" error="خطأ" description="وصف" />
      </>,
    )
    expect([refs.markdown.current!.id, refs.stream.current!.id, refs.message.current!.id, refs.thread.current!.getAttribute('role'), refs.prompt.current!.id]).toEqual(['m', 's', 'a', 'log', 'p-control'])
    const root = document.getElementById('p')!
    expect([root.dataset.hz, root.className, root.dataset.x, root.hasAttribute('name')]).toEqual(['prompt-input', 'c', '1', false])
    expect([refs.prompt.current!.name, refs.prompt.current!.getAttribute('aria-keyshortcuts'), refs.prompt.current!.getAttribute('aria-invalid'), refs.prompt.current!.getAttribute('aria-describedby')]).toEqual(['q', 'Control+K', 'true', 'p-error p-description'])
  })

  const EVERYTHING = '# عنوان\n\nنص `x` و[paypal.com](https://evil.example) ومن 10-20\n\n1. أول\n   - second\n\n> قول\n\n---\n\n| أ | b |\n|---|---:|\n| ١ | 2 |\n\n```js\nx \u202e\n```\n\nيكتب'
  const Sample = () => (
    <>
      <MarkdownMessage text={EVERYTHING} streaming />
      <MarkdownMessage text="سطر" format="plain" />
      <MarkdownMessage text="" streaming />
      <StreamingText source="نص" error="خطأ" />
      <ChatThread>
        <ChatMessage role="user" text="سؤال" timestamp="2026-12-23T09:12:00Z" />
        <ChatMessage role="assistant" text="جواب" error="خطأ" />
      </ChatThread>
      <ChatThread empty="ابدأ" />
      <PromptInput label="رسالتك" maxLength={20} attachments="ملف" error="خطأ" description="وصف" />
    </>
  )

  test('CH-35 the behaviour DOM is the same in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectIdenticalBehaviorDom(<Sample />)).toContain('data-hz=chat-thread')
  })

  test('CH-36 the recipe reads only its own tokens, they resolve everywhere, and every colour pair passes contrast in light and dark', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'chat', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const page = ['color.surface.canvas', 'color.surface.raised']
    const k = (...names: string[]) => names.map((name) => `component.chat.${name}`)
    const pair = (use: ContrastPair['use'], foreground: string, ...backgrounds: string[]): ContrastPair => ({ use, foreground: `component.chat.${foreground}`, backgrounds })
    const pairs = [
      pair('text', 'color.text', ...page, ...k('color.fill', 'color.surface', 'input.background', 'input.background-disabled')),
      pair('text', 'color.muted', ...page, ...k('color.surface', 'color.fill')),
      pair('text', 'color.link', ...page, ...k('color.surface', 'color.fill')),
      pair('text', 'color.link-hover', ...page, ...k('color.surface', 'color.fill')),
      pair('text', 'color.error', ...page, ...k('color.surface')),
      pair('text', 'avatar.color', ...k('avatar.background')),
      pair('text', 'input.placeholder', ...k('input.background')),
      pair('ui', 'color.line-strong', ...page),
      pair('ui', 'input.border-color', ...page),
      pair('ui', 'input.border-color-hover', ...page),
      pair('ui', 'input.border-color-invalid', ...page),
      pair('ui', 'focus.color', ...page),
      pair('decorative', 'color.line', ...page, ...k('color.surface')),
    ]
    for (const { variables, selection } of resolveWithComponentLayer(layer)) {
      const report = checkContrast(variables, 'minimum', pairs)
      expect(report.failures, JSON.stringify(selection)).toEqual([])
      expect(report.uncomputable, JSON.stringify(selection)).toEqual([])
      for (const absent of report.absent) expect([absent.foreground, selection.visual]).toEqual(['component.chat.input.border-color', 'soft'])
    }
    // Line heights leave room for the marks each kind of text carries.
    const need = (tashkeel: 'none' | 'sparse' | 'full') => Math.max(...['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'].map((font) => safeLineHeight(font, { lines: 'multi', tashkeel })))
    const heights = [...recipe.matchAll(/line-height:\s*([\d.]+)/g)].map((m) => Number(m[1]))
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(need('none'))
    expect([1.92 >= need('sparse'), 2.45 >= need('full')]).toEqual([true, true])
    expect(recipe).not.toMatch(/overflow:\s*(hidden|clip)|overflow-(y|block):\s*(hidden|clip)|letter-spacing/)
  })

  test('CH-37 the contracts list exactly the parts that are rendered, and the recipe styles each root', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1000)
    const { container } = inScope(<Sample />)
    const log = screen.getAllByRole('log')[0]!
    log.scrollTop = 0
    fireEvent.scroll(log)
    for (const [name, contract] of [['markdown-message', MARKDOWN_MESSAGE_CONTRACT], ['streaming-text', STREAMING_TEXT_CONTRACT], ['chat-message', CHAT_MESSAGE_CONTRACT], ['chat-thread', CHAT_THREAD_CONTRACT], ['prompt-input', PROMPT_INPUT_CONTRACT]] as const) {
      expectContractMatchesDom(contract, container.querySelectorAll(`[data-hz='${name}']`))
      expect(recipe).toContain(`[data-hz='${name}']`)
      for (const id of contract.tests) expect(id).toMatch(/^CH-(0[1-9]|[12]\d|3[0-7])$/)
    }
  })
})
