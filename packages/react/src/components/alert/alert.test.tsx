// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { checkContrast, PAGE } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/alert'
import { safeLineHeight } from '@hayzo/styles/typography'
import { ExperienceScope } from '../../platform/experience'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { Button } from '../button'
import { ALERT_CONTRACT, Alert, InlineMessage } from './index'
import { sentenceRuns } from '../../internal/message-text'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/alert/alert.css')
const slot = (root: Element, name: string) => root.querySelector(`[data-slot='${name}']`)

describe('Alert — behaviour', () => {
  test('AL-01 README snippet: a title alone is a polite information message with its icon and nothing else to set', () => {
    inScope(<Alert title="تم حفظ الفاتورة" />)
    const alert = screen.getByRole('status')
    expect([alert.getAttribute('data-hz'), alert.getAttribute('data-tone'), alert.getAttribute('data-variant'), alert.hasAttribute('dir')]).toEqual(['alert', 'info', 'box', false])
    expect(slot(alert, 'title')!.textContent).toBe('تم حفظ الفاتورة')
    expect(slot(alert, 'icon')!.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('button')).toBeNull()
  })

  test('AL-02 danger is assertive, the other tones polite, live overrides both, and off leaves no live region', () => {
    inScope(<><Alert tone="danger" title="تعذّر الحفظ" /><Alert tone="warning" title="أ" /><Alert tone="success" title="ب" /><Alert tone="warning" live="assertive" title="ج" /><Alert tone="danger" live="off" title="د" /></>)
    expect(screen.getAllByRole('alert').map((el) => slot(el, 'title')!.textContent)).toEqual(['تعذّر الحفظ', 'ج'])
    expect(screen.getAllByRole('status').map((el) => slot(el, 'title')!.textContent)).toEqual(['أ', 'ب'])
    expect(screen.getByText('د').closest("[data-hz='alert']")!.hasAttribute('role')).toBe(false)
  })

  test('AL-03 a tone is never colour alone: four different drawings, and the word before the message in Arabic and English, overridable', () => {
    const tones = ['info', 'success', 'warning', 'danger'] as const
    const read = () => tones.map((tone) => document.querySelector(`[data-tone='${tone}'] [data-slot='tone']`)?.textContent?.trim() ?? '')
    inScope(<>{tones.map((tone) => <Alert key={tone} tone={tone} title="x" />)}</>)
    expect(new Set(tones.map((tone) => document.querySelector(`[data-tone='${tone}'] svg`)!.innerHTML)).size).toBe(4)
    expect(read()).toEqual(['', 'نجاح:', 'تحذير:', 'خطأ:'])
    cleanup()
    inScope(<>{tones.map((tone) => <Alert key={tone} tone={tone} title="x" labels={{ info: 'Note:' }} />)}</>, { language: 'en' })
    expect(read()).toEqual(['Note:', 'Success:', 'Warning:', 'Error:'])
  })

  test('AL-04 title, description, longer content and actions are rendered in order; mixed text is isolated; a node is left as given', () => {
    inScope(<Alert title="فشل تصدير PDF" description={<em>انقطع الاتصال</em>} actions={<Button>إعادة المحاولة</Button>}>شُحن مع DHL</Alert>)
    const content = slot(screen.getByRole('status'), 'content')!
    expect([...content.children].map((el) => el.getAttribute('data-slot'))).toEqual(['title', 'description', 'body', 'actions'])
    expect(content.querySelector("[data-slot='title'] bdi bdi")!.outerHTML).toBe('<bdi dir="ltr">PDF</bdi>')
    expect(content.querySelector("[data-slot='description'] > em")).not.toBeNull()
    expect(content.querySelector("[data-slot='body'] bdi bdi")!.textContent).toBe('DHL')
    expect(content.contains(screen.getByRole('button', { name: 'إعادة المحاولة' }))).toBe(true)
  })

  test('AL-05 dismissible works uncontrolled: a named close button, one event with the reason, and focus continues after the message', () => {
    const onOpenChange = vi.fn()
    inScope(<><button>قبل</button><Alert title="تم" dismissible onOpenChange={onOpenChange} /><button>بعد</button></>)
    const close = screen.getByRole('button', { name: 'إغلاق الرسالة' })
    expect(document.getElementById(close.getAttribute('aria-describedby')!)!.textContent).toContain('تم')
    close.focus()
    fireEvent.click(close)
    expect(screen.queryByRole('status')).toBeNull()
    expect(onOpenChange.mock.calls).toEqual([[false, { reason: 'dismiss' }]])
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'بعد' }))
  })

  test('AL-06 focus is also kept when the host removes the message, falls back to what is before it, and is not moved when it was elsewhere', () => {
    function Host() {
      const [shown, setShown] = useState(true)
      return <><button>قبل</button>{shown ? <Alert title="تم" dismissible onOpenChange={setShown} /> : null}</>
    }
    inScope(<Host />)
    screen.getByRole('button', { name: 'إغلاق الرسالة' }).focus()
    fireEvent.click(document.activeElement!)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'قبل' }))
    cleanup()
    inScope(<><input aria-label="بحث" /><Alert title="تم" dismissible /><button>بعد</button></>)
    screen.getByRole('textbox').focus()
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق الرسالة' }))
    expect(document.activeElement).toBe(screen.getByRole('textbox'))
  })

  test('AL-07 controlled: the message stays until the host changes `open`, and an equal prop change reports nothing', () => {
    const onOpenChange = vi.fn()
    const ui = (open: boolean) => <ExperienceScope><Alert open={open} dismissible title="تم" onOpenChange={onOpenChange} /></ExperienceScope>
    const { rerender } = render(ui(true))
    fireEvent.click(screen.getByRole('button'))
    expect([screen.queryByRole('status') !== null, onOpenChange.mock.calls.length]).toEqual([true, 1])
    rerender(ui(false))
    expect([screen.queryByRole('status'), onOpenChange.mock.calls.length]).toEqual([null, 1])
  })

  test('AL-15 in StrictMode closing works once and keeps focus, with tashkeel and long mixed text untouched', () => {
    const onOpenChange = vi.fn()
    const text = 'تَعَذَّرَ تَحْمِيلُ ملفّ catalog-2026.xlsx\u00a0۱۲٫۵ '.repeat(20)
    render(<StrictMode><ExperienceScope><Alert title={text} dismissible onOpenChange={onOpenChange} /><button>بعد</button></ExperienceScope></StrictMode>)
    expect(slot(screen.getByRole('status'), 'title')!.textContent).toBe(text)
    const close = screen.getByRole('button', { name: 'إغلاق الرسالة' })
    close.focus()
    fireEvent.click(close)
    expect([onOpenChange.mock.calls.length, screen.queryByRole('status'), document.activeElement]).toEqual([1, null, screen.getByRole('button', { name: 'بعد' })])
  })

  test('AL-08 a custom icon replaces the drawing, null removes it, and the tone is still written', () => {
    inScope(<><Alert tone="warning" title="أ" icon={<b>!</b>} /><Alert tone="danger" title="ب" icon={null} /></>)
    expect(slot(screen.getByRole('status'), 'icon')!.innerHTML).toBe('<b>!</b>')
    expect(slot(screen.getByRole('alert'), 'icon')).toBeNull()
    expect(slot(screen.getByRole('alert'), 'tone')!.textContent!.trim()).toBe('خطأ:')
  })

  test('AL-09 InlineMessage is the same component in its inline variant; ref and DOM attributes reach the root and its hooks survive', () => {
    const ref = createRef<HTMLDivElement>()
    const hostile = { 'data-hz': 'mine', 'data-tone': 'mine' }
    inScope(<InlineMessage ref={ref} tone="warning" id="credit" className="host" style={{ marginBlock: 8 }} data-testid="m" {...hostile}>الرصيد أقل من الحد</InlineMessage>)
    const root = screen.getByRole('status')
    expect(ref.current).toBe(root)
    expect([root.id, root.className, root.style.marginBlock, root.dataset.testid, root.dataset.hz, root.dataset.tone, root.dataset.variant]).toEqual(['credit', 'host', '8px', 'm', 'alert', 'warning', 'inline'])
    expect(slot(root, 'body')!.textContent).toBe('الرصيد أقل من الحد')
  })
})

describe('Alert — sentences with quoted names', () => {
  const html = (text: string, language: 'ar' | 'en') => {
    inScope(<Alert title={text} />, { language })
    const out = slot(screen.getByRole('status'), 'title')!.innerHTML
    cleanup()
    return out
  }
  test('AL-13 a sentence keeps the direction of the interface however long the quoted name is, in both directions', () => {
    expect(html('حُذف Al Noor Trading & Supplies', 'ar')).toBe('<bdi dir="rtl">حُذف <bdi dir="ltr">Al Noor Trading &amp; Supplies</bdi></bdi>')
    expect(html('Deleted مؤسسة النور الحديثة today', 'en')).toBe('<bdi dir="ltr">Deleted <bdi dir="rtl">مؤسسة النور الحديثة</bdi> today</bdi>')
    // A foreign sentence is not turned around to fit the interface.
    expect(html('Invoice of أحمد was refused', 'ar')).toBe('<bdi dir="ltr">Invoice of <bdi dir="rtl">أحمد</bdi> was refused</bdi>')
    expect(html('تم الحفظ', 'ar')).toBe('<bdi dir="rtl">تم الحفظ</bdi>')
    expect(html('١٢٣', 'ar')).toBe('<bdi><bdi dir="ltr">١٢٣</bdi></bdi>') // no letters: the line keeps the interface's side, the number reads left to right
  })

  test('AL-14 seed 20261224, 600 sentences: the text is never changed, the base is the interface’s, and every foreign word is in an isolate', () => {
    let seed = 20261224
    const random = () => { // mulberry32
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const AR = ['حُذف', 'من', 'العميل', 'مؤسَّسة', 'النور']
    const EN = ['Deleted', 'from', 'Ahmed', 'Al-Noor', 'PDF']
    const NEUTRAL = ['42', '٤٢', '—', '&']
    let forced = 0
    for (let i = 0; i < 600; i++) {
      const base = random() < 0.5 ? 'rtl' : 'ltr'
      const [own, foreign] = base === 'rtl' ? [AR, EN] : [EN, AR]
      const pick = (list: string[]) => list[Math.floor(random() * list.length)]!
      const text = [pick(own), ...Array.from({ length: 1 + Math.floor(random() * 9) }, () => pick(random() < 0.65 ? foreign : random() < 0.5 ? own : NEUTRAL))].join(' ')
      const runs = sentenceRuns(text, base)
      if (!runs) continue
      forced++
      expect(runs.map((run) => run.text).join(''), text).toBe(text)
      for (const run of runs) {
        if (run.isolate) expect(run.isolate, text).toBe(base === 'rtl' ? 'ltr' : 'rtl')
        else expect(run.text.split(/\s+/).some((word) => foreign.includes(word)), text).toBe(false)
      }
    }
    expect(forced).toBeGreaterThan(200)
  })
})

describe('Alert — gates', () => {
  const Sample = () => (
    <>
      <Alert title="تمت المزامنة" description="منذ دقيقة">نص</Alert>
      <Alert tone="success" variant="banner" title="تم الدفع" />
      <InlineMessage tone="warning">الرصيد أقل من الحد</InlineMessage>
      <Alert tone="danger" title="تعذّر الحفظ" actions={<Button>إعادة</Button>} dismissible />
    </>
  )
  test('AL-10 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['role=alert', 'role=status', 'data-variant=banner', 'data-variant=inline', 'data-slot=dismiss']) expect(shape, hook).toContain(hook)
  })

  test('AL-11 the recipe reads every alert token and nothing else, is logical, and its line height leaves room for tashkeel in the three fonts', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'alert', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b|letter-spacing|\d(px|rem)\b/)
    const line = Number(/--_alert-line: ([\d.]+)/.exec(recipe)![1])
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) expect(line, font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
    // Inherited by whatever the host puts in the message: Button falls back to an inherited --_border and --_bg.
    expect([...recipe.matchAll(/(--_[a-z-]+):/g)].filter((m) => !m[1]!.startsWith('--_alert-'))).toEqual([])
    const own = (path: string) => (path.startsWith('color.') ? path : `component.alert.${path}`)
    const pair = (use: 'text' | 'ui', foreground: string, ...backgrounds: string[]) => ({ use, foreground: own(foreground), backgrounds: backgrounds.map(own) })
    const surfaces = ['info.background', 'success.background', 'warning.background', 'danger.background', ...PAGE]
    const pairs = [
      pair('text', 'foreground', ...surfaces, 'dismiss.background-hover'),
      pair('text', 'muted', ...surfaces),
      ...(['info', 'success', 'warning', 'danger'] as const).map((tone) => pair('ui', `${tone}.color`, `${tone}.background`, ...PAGE)),
      pair('ui', 'danger.border', ...PAGE),
      pair('ui', 'focus.color', ...surfaces),
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent: [], uncomputable: [] })
  })

  test('AL-12 the contract anatomy is exactly the rendered slots, and every visible slot and variant value has a selector', () => {
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(ALERT_CONTRACT, container.querySelectorAll("[data-hz='alert']"))
    for (const name of ALERT_CONTRACT.anatomy.filter((s) => !['root', 'tone'].includes(s))) expect(recipe).toContain(`[data-slot='${name}']`)
    for (const [axis, values] of Object.entries(ALERT_CONTRACT.variants)) for (const value of values) expect(recipe).toContain(`[data-${axis}='${value}']`)
    expect(ALERT_CONTRACT.tests).toHaveLength(15)
  })
})
