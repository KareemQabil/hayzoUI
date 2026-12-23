// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { graphemeLength, graphemes } from '@hayzo/arabic/text'
import { layer } from '@hayzo/styles/components/text-area'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { caretTo, described, edit, erase, expectContrast, expectRoomForArabic, fieldPairs, pasteText, type } from '../phone-field/field-kit.testing'
import { limitEdit } from './limit'
import { TEXT_AREA_CONTRACT, TextArea, useTextArea } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const recipe = readStyles('@hayzo/styles/components/text-area/text-area.css')
const area = (name = 'ملاحظة') => screen.getByRole<HTMLTextAreaElement>('textbox', { name: new RegExp(name) })
const counter = () => document.querySelector("[data-slot='counter']")?.textContent
const status = () => screen.getByRole('status').textContent
const MUHAMMAD = 'مُحَمَّد' // four letters, eight code units
const LATN = { numerals: 'latn' } as const

describe('TextArea — behaviour', () => {
  test('TA2-01 README snippet: <TextArea label /> alone keeps the text exactly as typed, and null when empty', () => {
    const onValueChange = vi.fn()
    inScope(<TextArea label="ملاحظة" onValueChange={onValueChange} />)
    expect([area().rows, area().value, area().hasAttribute('maxlength'), counter()]).toEqual([3, '', false, undefined])
    type(area(), 'سطر\nثانٍ')
    expect([area().value, onValueChange.mock.lastCall]).toEqual(['سطر\nثانٍ', ['سطر\nثانٍ']])
    act(() => area().select())
    edit(area(), '', { inputType: 'deleteContentBackward', data: null })
    expect(onValueChange.mock.lastCall).toEqual([null])
  })

  test('TA2-02 the counter counts letters, not code units: tashkeel, emoji families and lam-alef', () => {
    const left = (value: string) => {
      inScope(<TextArea label="ملاحظة" maxLength={15} defaultValue={value} />, LATN)
      const text = counter()
      cleanup()
      return text
    }
    expect([MUHAMMAD.length, left(MUHAMMAD)]).toEqual([8, 'بقي 11 حرفًا'])
    expect(left('👨‍👩‍👧‍👦')).toBe('بقي 14 حرفًا')
    expect(left('لا')).toBe('بقي 13 حرفًا')
  })

  test('TA2-03 the counter’s noun agrees with the number, in the numerals of the scope and in English', () => {
    const words = (language: 'ar' | 'en', numerals: 'arab' | 'latn', lefts: number[]) =>
      lefts.map((left) => {
        inScope(<TextArea label="ملاحظة" maxLength={100} defaultValue={'س'.repeat(100 - left)} />, { language, numerals })
        const text = counter()
        cleanup()
        return text
      })
    expect(words('ar', 'arab', [100, 11, 10, 3, 2, 1, 0])).toEqual(['بقي ١٠٠ حرف', 'بقي ١١ حرفًا', 'بقيت ١٠ أحرف', 'بقيت ٣ أحرف', 'بقي حرفان', 'بقي حرف واحد', 'لم يبقَ أي حرف'])
    expect(words('en', 'latn', [100, 1, 0])).toEqual(['100 characters left', '1 character left', '0 characters left'])
    inScope(<TextArea label="ملاحظة" counter defaultValue={MUHAMMAD} />, LATN)
    expect(counter()).toBe('4 أحرف')
  })

  test('TA2-04 at the limit nothing more is typed, but a mark can still be added to the last letter and text can be deleted', () => {
    inScope(<TextArea label="ملاحظة" maxLength={4} />, LATN)
    type(area(), 'محمدد')
    expect(area().value).toBe('محمد')
    type(area(), '\u064f') // damma on the last letter: still four letters
    expect([area().value, counter()]).toEqual(['محمد\u064f', 'لم يبقَ أي حرف'])
    caretTo(area(), 1)
    type(area(), 'س')
    expect([area().value, area().selectionStart]).toEqual(['محمد\u064f', 1]) // the end is not pushed out
    erase(area())
    expect(area().value).toBe('حمد\u064f')
  })

  test('TA2-05 a paste that does not fit is shortened between letters, never inside one, and that is announced', () => {
    inScope(<TextArea label="ملاحظة" maxLength={6} defaultValue="من إلى" />, LATN)
    act(() => area().select())
    pasteText(area(), `${MUHAMMAD} ${MUHAMMAD}`)
    expect([area().value, graphemeLength(area().value)]).toEqual([`${MUHAMMAD} مُ`, 6])
    expect(status()).toBe('النص أطول من المسموح. أقصى طول مقبول \u20686\u2069 أحرف.')
    act(() => area().setSelectionRange(0, 8))
    pasteText(area(), 'سارة وليد')
    expect([area().value, area().selectionStart]).toEqual(['سارة مُ', 4]) // the insertion is cut, not the tail
  })

  test('TA2-06 the live region speaks near the limit only, not on every letter', () => {
    inScope(<TextArea label="ملاحظة" maxLength={30} />, LATN)
    const said: string[] = []
    for (let i = 0; i < 30; i++) {
      type(area(), 'س')
      if (status() !== said.at(-1)) said.push(status()!)
    }
    expect(said).toEqual(['', 'بقي 20 حرفًا', 'بقيت 5 أحرف', 'لم يبقَ أي حرف'])
  })

  test('TA2-07 a stored text over the limit is kept, counted as over, may only shrink, and stops a native form', () => {
    const { container } = inScope(<form><TextArea label="ملاحظة" maxLength={4} defaultValue="محمد علي" /></form>, LATN)
    const form = container.querySelector('form')!
    expect([area().value, counter(), form.checkValidity()]).toEqual(['محمد علي', 'النص أطول من المسموح بعدد 4 أحرف', false])
    act(() => area().focus())
    type(area(), 'س')
    expect(area().value).toBe('محمد علي')
    fireEvent.blur(area())
    expect([area().getAttribute('aria-invalid'), described(area())[0]]).toEqual(['true', 'النص أطول من المسموح. أقصى طول مقبول \u20684\u2069 أحرف.'])
    act(() => area().setSelectionRange(4, 8))
    edit(area(), '', { inputType: 'deleteContentBackward', data: null })
    expect([area().value, area().hasAttribute('aria-invalid'), form.checkValidity()]).toEqual(['محمد', false, true])
  })

  test('TA2-08 a composition is not touched until it ends; then the limit applies to all of it', () => {
    inScope(<TextArea label="ملاحظة" maxLength={5} defaultValue="سلا" />, LATN)
    act(() => area().focus())
    caretTo(area(), 3)
    fireEvent.compositionStart(area())
    edit(area(), 'م عليكم', { inputType: 'insertCompositionText', isComposing: true })
    expect(area().value).toBe('سلام عليكم')
    fireEvent.compositionEnd(area())
    expect([area().value, area().selectionStart]).toEqual(['سلام ', 5])
  })

  test('TA2-09 seed 0x7a2: limitEdit never exceeds the limit, never touches what was there, and keeps as much as fits (600 edits)', () => {
    let seed = 0x7a2
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
    const pieces = ['م', 'مُ', 'حَّ', 'لا', '\u0651', 'a', ' ', '\n', '٣', '👍🏽', '👨‍👩‍👧', '\u200d']
    const make = (n: number) => Array.from({ length: Math.floor(random() * n) }, () => pick(pieces)).join('')
    for (let i = 0; i < 600; i++) {
      const before = make(8)
      const max = Math.floor(random() * 10)
      const bounds = [0, ...graphemes(before).map((_, k, all) => all.slice(0, k + 1).join('').length)]
      const [from, to] = [pick(bounds), pick(bounds)].sort((a, b) => a - b) as [number, number]
      const inserted = make(8)
      const head = before.slice(0, from) + inserted
      const tail = before.slice(to)
      const result = limitEdit(before, head + tail, head.length, max)
      const allowed = Math.max(max, graphemeLength(before))
      const context = JSON.stringify({ before, from, to, inserted, max, result })
      expect(graphemeLength(result.text), context).toBeLessThanOrEqual(allowed)
      if (graphemeLength(head + tail) <= allowed) expect([result.text, result.cut], context).toEqual([head + tail, false])
      else {
        expect(result.cut, context).toBe(true)
        if (result.text !== before) {
          expect(result.text.startsWith(before.slice(0, from)) && result.text.endsWith(tail), context).toBe(true)
          expect(result.text.slice(0, result.caret) + tail, context).toBe(result.text)
        }
      }
    }
  })

  test('TA2-10 direction: the interface’s until there is a letter, then the text’s own; `contentDirection` can state it', () => {
    inScope(<TextArea label="ملاحظة" placeholder="اكتب هنا" />)
    expect(area().hasAttribute('dir')).toBe(false)
    type(area(), '١٢ ')
    expect(area().hasAttribute('dir')).toBe(false)
    type(area(), 'Hello')
    expect([area().getAttribute('dir'), area().getAttribute('data-align')]).toEqual(['auto', 'right'])
    cleanup()
    inScope(<><TextArea label="ملاحظة" contentDirection="inherit" defaultValue="Hello" /><TextArea label="كود" contentDirection="ltr" /></>)
    expect([area().hasAttribute('dir'), area('كود').getAttribute('dir')]).toEqual([false, 'ltr'])
  })

  test('TA2-11 autoGrow follows the text up to maxRows, shrinks again, and leaves the height alone when it is off', () => {
    // jsdom has no layout: 20px lines, 8px padding on each side, 1px borders.
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLTextAreaElement) {
      return Math.max(this.rows, this.value.split('\n').length) * 20 + 16
    })
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) =>
      el instanceof HTMLTextAreaElement ? ({ lineHeight: '20px', paddingBlockStart: '8px', paddingBlockEnd: '8px', borderBlockStartWidth: '1px', borderBlockEndWidth: '1px', boxSizing: 'border-box', getPropertyValue: (name: string) => real(el).getPropertyValue(name) } as CSSStyleDeclaration) : real(el, pseudo),
    )
    inScope(<TextArea label="ملاحظة" autoGrow rows={2} maxRows={4} />)
    const size = () => [area().style.blockSize, area().style.overflowY]
    expect(size()).toEqual(['58px', 'hidden'])
    type(area(), 'أ\nب\nج')
    expect(size()).toEqual(['78px', 'hidden'])
    type(area(), '\nد\nه\nو')
    expect(size()).toEqual(['98px', 'auto'])
    act(() => area().select())
    edit(area(), '', { inputType: 'deleteContentBackward', data: null })
    expect(size()).toEqual(['58px', 'hidden'])
    cleanup()
    inScope(<TextArea label="ملاحظة" defaultValue={'أ\nب\nج\nد'} />)
    expect(area().style.blockSize).toBe('')
  })

  test('TA2-12 required, own error, description: the reason first, then the counter, then the help', () => {
    inScope(<TextArea label="ملاحظة" required maxLength={9} description="للمندوب." />, LATN)
    fireEvent.blur(area())
    expect(described(area())).toEqual(['هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.', 'بقيت 9 أحرف', 'للمندوب.'])
    type(area(), 'س')
    expect(described(area())).toEqual(['بقيت 8 أحرف', 'للمندوب.'])
    cleanup()
    inScope(<TextArea label="ملاحظة" error="لم تُحفظ." labels={{ required: 'لازم' }} required defaultValue="س" />)
    expect([described(area()), area().getAttribute('aria-invalid'), screen.getByText('(لازم)') !== null]).toEqual([['لم تُحفظ.'], 'true', true])
  })

  test('TA2-13 controlled: a parent that rewrites or refuses the text wins, and a prop change emits nothing', () => {
    const seen = vi.fn()
    function Host() {
      const [value, setValue] = useState<string | null>('أ')
      return <><TextArea label="ملاحظة" value={value} onValueChange={(next) => (seen(next), setValue(next?.replace(/x/g, '') ?? null))} /><button onClick={() => setValue(null)}>محو</button></>
    }
    inScope(<Host />)
    type(area(), 'x')
    expect(area().value).toBe('أ')
    fireEvent.click(screen.getByRole('button'))
    expect([area().value, seen.mock.calls]).toEqual(['', [['xأ']]])
  })

  test('TA2-14 passthrough: ref and control attributes reach the textarea, className, style, id and data-* the root; a form reset restores the default', () => {
    const ref = createRef<HTMLTextAreaElement>()
    const { container } = inScope(<form><TextArea ref={ref} label="ملاحظة" id="note" className="host" data-testid="root" name="note" spellCheck={false} aria-describedby="outside" defaultValue="أصل" /></form>)
    const root = screen.getByTestId('root')
    expect([ref.current === area(), root.id, root.className, area().id, area().name, area().getAttribute('spellcheck'), area().getAttribute('aria-describedby')]).toEqual([true, 'note', 'host', 'note-control', 'note', 'false', 'outside'])
    type(area(), ' جديد')
    act(() => container.querySelector('form')!.reset())
    expect(area().value).toBe('أصل')
  })

  test('TA2-15 the hook drives a bare <textarea> with no hayzo component and no ExperienceScope', () => {
    function Bare() {
      const note = useTextArea({ maxLength: 5, locale: 'en' })
      return (
        <>
          <label {...note.getLabelProps()}>Note</label>
          <textarea {...note.getTextAreaProps({ className: 'shadcn' })} />
          <p {...note.getCounterProps()}>{note.counter}</p>
          <p {...note.getAnnouncementProps()}>{note.announcement}</p>
        </>
      )
    }
    render(<Bare />)
    pasteText(area('Note'), `${MUHAMMAD} 12`)
    expect([area('Note').value, area('Note').className, described(area('Note')), status()]).toEqual([`${MUHAMMAD} `, 'shadcn', ['0 characters left'], 'This text is too long. Use at most \u20685\u2069 characters.'])
  })
})

describe('TextArea — gates', () => {
  const Sample = () => (
    <>
      <TextArea label="ملاحظة" required maxLength={3} defaultValue="طويلة" description="للمندوب." error="لم تُحفظ." />
      <TextArea label="أخرى" autoGrow disabled readOnly />
    </>
  )

  test('TA2-16 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=text-area', 'data-over=', 'data-autogrow=', 'data-invalid=', 'data-slot=counter', 'role=status']) expect(shape, hook).toContain(hook)
  })

  test('TA2-17 the recipe reads only its own tokens, they resolve everywhere and pass contrast, and the anatomy is what is rendered', () => {
    expect(layer.id).toBe('hz-components-text-area')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'text-area', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expectContrast(layer, fieldPairs('text-area', [{ use: 'text', foreground: 'component.text-area.placeholder', backgrounds: ['component.text-area.background'] }]))
    expectRoomForArabic(recipe, { typedParagraphs: true })
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(TEXT_AREA_CONTRACT, container.querySelectorAll("[data-hz='text-area']"))
    for (const slot of TEXT_AREA_CONTRACT.anatomy.filter((s) => s !== 'root' && s !== 'status')) expect(recipe).toContain(`[data-slot='${slot}']`)
  })
})
