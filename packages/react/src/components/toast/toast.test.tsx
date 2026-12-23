// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef, StrictMode, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { checkContrast, PAGE } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/toast'
import { safeLineHeight } from '@hayzo/styles/typography'
import { focusScopeDepth, layerCount } from '../../behavior/overlay'
import { ExperienceScope } from '../../platform/experience'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer, type ScopeSelection } from '../../testing'
import { Dialog } from '../dialog'
import { TOAST_CONTRACT, TOAST_LABELS, TOAST_REGION_CONTRACT, ToastProvider, useToast, type ToastApi, type ToastProviderProps } from './index'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.body.removeAttribute('style')
  expect([layerCount(), focusScopeDepth()]).toEqual([0, 0])
})
const recipe = readStyles('@hayzo/styles/components/toast/toast.css')

let toast: ToastApi
function Grab({ children }: { children?: ReactNode }) {
  toast = useToast()
  return children
}
const mount = (props: Partial<ToastProviderProps> = {}, selection?: ScopeSelection, children?: ReactNode) => inScope(<ToastProvider {...props}><Grab>{children}</Grab></ToastProvider>, selection)
const toasts = () => [...document.querySelectorAll<HTMLElement>("[data-hz='toast']")]
const titles = () => toasts().map((el) => slot(el, 'title')!.textContent)
const slot = (root: Element, name: string) => root.querySelector<HTMLElement>(`[data-slot='${name}']`)
const region = () => document.querySelector<HTMLElement>("[data-hz='toast-region']")!
const heard = (role: 'status' | 'alert') => [...document.querySelector(`[data-hz='toast-announcer'] [role='${role}']`)!.children].map((entry) => [...entry.children].map((p) => p.textContent).join(' | '))
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)))
const show = <T,>(fn: () => T): T => {
  let out!: T
  act(() => void (out = fn()))
  return out
}
/** A pointer event with the fields jsdom leaves out of fireEvent's defaults. */
const pointer = (el: Element, type: 'Down' | 'Move' | 'Up' | 'Cancel', x: number, y = 0, pointerType = 'touch') => fireEvent[`pointer${type}`](el, { clientX: x, clientY: y, pointerId: 1, pointerType, button: 0, bubbles: true })
const wide = (width = 300) => vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width)

describe('Toast — messages and announcements', () => {
  test('TS-01 README snippet: useToast()("تم الحفظ") shows one information toast that leaves after five seconds', () => {
    mount()
    expect(document.querySelector("[data-hz='toast-region']")).toBeNull()
    show(() => toast('تم الحفظ'))
    expect(titles()).toEqual(['تم الحفظ'])
    expect(toasts()[0]!.dataset.tone).toBe('info')
    wait(4999)
    expect(toasts()).toHaveLength(1)
    wait(1)
    expect(document.querySelector("[data-hz='toast-region']")).toBeNull()
  })

  test('TS-02 both live regions are in the page before the first toast; a toast is said once, danger at once and with its word', () => {
    mount()
    const polite = document.querySelector("[data-hz='toast-announcer'] [role='status']")!
    const assertive = document.querySelector("[data-hz='toast-announcer'] [role='alert']")!
    expect([polite.getAttribute('aria-live'), assertive.getAttribute('aria-live'), polite.childElementCount, assertive.childElementCount]).toEqual(['polite', 'assertive', 0, 0])
    show(() => toast.success('تم الدفع', { description: 'الإيصال 881' }))
    show(() => toast.danger('تعذّر الحفظ'))
    expect(document.querySelector("[data-hz='toast-announcer'] [role='status']")).toBe(polite)
    expect([heard('status'), heard('alert')]).toEqual([['نجاح: تم الدفع | الإيصال 881'], ['خطأ: تعذّر الحفظ']])
    expect(toasts().every((el) => !el.hasAttribute('role') && !el.hasAttribute('aria-live'))).toBe(true)
  })

  test('TS-03 announced text leaves the page after seven seconds, and unmounting leaves no timer', () => {
    const { unmount } = mount()
    show(() => toast.danger('خطأ في الطابعة'))
    wait(6999)
    expect(heard('alert')).toHaveLength(1)
    wait(1)
    expect([heard('alert').length, toasts().length]).toEqual([0, 1])
    show(() => toast('أ'))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('TS-04 in StrictMode the queue still works and a toast is announced once', () => {
    render(<StrictMode><ExperienceScope><ToastProvider><Grab /></ToastProvider></ExperienceScope></StrictMode>)
    show(() => toast('تم الحفظ'))
    expect([titles(), heard('status')]).toEqual([['تم الحفظ'], ['تم الحفظ']])
    wait(5000)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-05 mixed text is isolated, a node title is read like a string, and English has its own words', () => {
    mount({}, { language: 'en' })
    show(() => toast.warning({ title: <b>Low balance</b>, description: 'العميل Ahmed' }))
    expect(slot(toasts()[0]!, 'title')!.innerHTML).toBe('<b>Low balance</b>')
    expect(slot(toasts()[0]!, 'description')!.querySelector('bdi bdi')!.textContent).toBe('Ahmed')
    expect(heard('status')).toEqual(['Warning: Low balance | العميل Ahmed'])
    expect(screen.getByRole('region', { name: 'Notifications (F8)' })).toBe(region())
    expect(screen.getByRole('button', { name: 'Close notification' })).toBeTruthy()
  })

  test('TS-06 danger stays until closed even when a duration is asked for; durations and durationMs change the others', () => {
    mount({ durations: { info: 1000, danger: 1000 } })
    show(() => toast.danger('أ', { durationMs: 10 }))
    show(() => toast('ب'))
    show(() => toast('ج', { durationMs: 3000 }))
    wait(1000)
    expect(titles()).toEqual(['ج', 'أ'])
    wait(600_000)
    expect(titles()).toEqual(['أ'])
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق الإشعار' }))
    expect(toasts()).toHaveLength(0)
  })

  test('TS-07 the same key is one toast with a counter in the scope’s numerals, heard again with the Arabic count', () => {
    mount()
    const first = show(() => toast.danger('انقطع الاتصال', { key: 'net' }))
    expect(show(() => toast.danger('انقطع الاتصال', { key: 'net' }))).toBe(first)
    expect(slot(toasts()[0]!, 'repeated')!.textContent).toBe('تكرر مرتين')
    show(() => toast.danger('انقطع الاتصال', { key: 'net' }))
    expect(toasts()).toHaveLength(1)
    expect(slot(toasts()[0]!, 'count')!.querySelector('bdi')!.outerHTML).toBe('<bdi dir="ltr" aria-hidden="true">×٣</bdi>')
    expect(heard('alert').at(-1)).toBe('خطأ: انقطع الاتصال | تكرر ٣ مرات')
  })

  test('TS-08 beyond the limit toasts wait, and the wait is counted with the right Arabic form', () => {
    mount({ maxVisible: 1 })
    show(() => toast('١'))
    const queued = () => region().querySelector("[data-slot='queued']")?.textContent
    const seen: Array<string | undefined> = [queued()]
    for (let i = 2; i <= 13; i++) {
      show(() => toast(String(i)))
      seen.push(queued())
    }
    expect([seen[0], seen[1], seen[2], seen[3], seen[11]]).toEqual([undefined, 'إشعار واحد آخر في الانتظار', 'إشعاران آخران في الانتظار', '٣ إشعارات أخرى في الانتظار', '١١ إشعارًا آخر في الانتظار'])
    expect(heard('status')).toEqual(['١']) // a waiting toast is announced when it appears, not before
    wait(5000)
    expect(titles()).toEqual(['2'])
    expect(TOAST_LABELS.ar.queued(100, 'latn')).toBe('100 إشعار آخر في الانتظار')
  })
})

describe('Toast — promises, updates and actions', () => {
  test('TS-09 promise: loading does not time out, then success in the same toast, announced again and timed', async () => {
    mount()
    let done!: (n: number) => void
    show(() => toast.promise(new Promise<number>((resolve) => void (done = resolve)), { loading: 'جارٍ الحفظ', success: (n) => `حُفظت الفاتورة ${n}` }))
    const [el] = toasts()
    wait(60_000)
    expect([el!.hasAttribute('data-loading'), titles()]).toEqual([true, ['جارٍ الحفظ']])
    done(7)
    await settle()
    expect(toasts()[0]).toBe(el)
    expect([el!.dataset.tone, el!.hasAttribute('data-loading'), titles(), heard('status')]).toEqual(['success', false, ['حُفظت الفاتورة 7'], ['نجاح: حُفظت الفاتورة 7']])
    wait(4000)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-10 promise without any message has its own words; a failure is danger and stays; a message function that throws does not leave it loading', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    mount()
    show(() => toast.promise(Promise.reject(new Error('x'))))
    expect(titles()).toEqual(['جارٍ التنفيذ'])
    await settle()
    expect([titles(), toasts()[0]!.dataset.tone]).toEqual([['تعذّر إكمال العملية'], 'danger'])
    show(() => toast.promise(Promise.resolve(1), { success: () => { throw new Error('broken message') } }))
    await settle()
    expect([titles()[0], toasts()[0]!.hasAttribute('data-loading'), log.mock.calls.length]).toEqual(['تم', false, 1])
    wait(600_000)
    expect(titles()).toEqual(['تعذّر إكمال العملية'])
  })

  test('TS-11 update changes only what it is given and is announced; dismiss closes one or all; onDismiss gives each reason once', () => {
    mount()
    const reasons: string[] = []
    const onDismiss = (reason: string) => void reasons.push(reason)
    const id = show(() => toast('يُرفع الملف', { description: 'catalog.xlsx', onDismiss }))
    show(() => toast.update(id, { title: 'رُفع الملف', tone: 'success' }))
    expect([titles(), slot(toasts()[0]!, 'description')!.textContent, heard('status').at(-1)]).toEqual([['رُفع الملف'], 'catalog.xlsx', 'نجاح: رُفع الملف | catalog.xlsx'])
    show(() => toast.update('missing', 'x'))
    show(() => toast.dismiss(id))
    show(() => toast('أ', { onDismiss }))
    wait(5000)
    show(() => toast('ب', { onDismiss }))
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق الإشعار' }))
    show(() => { toast('ج', { onDismiss }); toast('د', { onDismiss }); toast.dismiss() })
    expect([reasons, toasts().length]).toEqual([['programmatic', 'timeout', 'user', 'programmatic', 'programmatic'], 0])
  })

  test('TS-12 an action runs and closes the toast, is offered in the announcement with its key, and can keep the toast', () => {
    mount()
    const undo = vi.fn()
    show(() => toast('حُذف العميل', { action: { label: 'تراجع', onPress: undo } }))
    expect(heard('status')).toEqual(['حُذف العميل | إجراء متاح: تراجع (F8)'])
    const button = screen.getByRole('button', { name: 'تراجع' })
    expect(document.getElementById(button.getAttribute('aria-describedby')!)!.textContent).toBe('حُذف العميل')
    fireEvent.click(button)
    expect([undo.mock.calls.length, toasts().length]).toEqual([1, 0])
    show(() => toast('أ', { action: { label: 'نسخ', onPress: undo, dismissOnPress: false } }))
    fireEvent.click(screen.getByRole('button', { name: 'نسخ' }))
    expect([undo.mock.calls.length, toasts().length]).toEqual([2, 1])
  })

  test('TS-13 an action that returns a promise: busy once, the toast waits for it, closes on success and stays on failure', async () => {
    mount()
    let settleIt!: { ok: () => void; no: (e: Error) => void }
    const run = vi.fn(() => new Promise<void>((ok, no) => void (settleIt = { ok, no })))
    show(() => toast('حُذف', { action: { label: 'تراجع', onPress: run } }))
    const button = screen.getByRole('button', { name: /تراجع/ })
    fireEvent.click(button)
    fireEvent.click(button)
    wait(60_000)
    expect([run.mock.calls.length, button.getAttribute('aria-busy'), toasts().length]).toEqual([1, 'true', 1])
    settleIt.no(new Error('offline'))
    await settle()
    expect([button.hasAttribute('aria-busy'), toasts().length]).toEqual([false, 1])
    fireEvent.click(button)
    settleIt.ok()
    await settle()
    expect(toasts()).toHaveLength(0)
  })

  test('TS-14 useToast outside a provider says what is missing in both languages; the api object is stable between renders', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => inScope(<Grab />)).toThrow(/<ToastProvider>.*يحتاج/s)
    cleanup()
    const seen = new Set<ToastApi>()
    function Watch() {
      seen.add(useToast())
      return null
    }
    const ui = (max: number) => <ExperienceScope><ToastProvider maxVisible={max}><Watch /></ToastProvider></ExperienceScope>
    const { rerender } = render(ui(1))
    rerender(ui(2))
    expect(seen.size).toBe(1)
  })
})

describe('Toast — time stops while someone is reading', () => {
  test('TS-15 hover pauses every toast and leaving continues with exactly the time that was left', () => {
    mount()
    show(() => toast('أ'))
    wait(3000)
    fireEvent.pointerEnter(toasts()[0]!, { pointerType: 'mouse' })
    wait(60_000)
    expect(toasts()).toHaveLength(1)
    fireEvent.pointerLeave(region(), { pointerType: 'mouse' })
    wait(1999)
    expect(toasts()).toHaveLength(1)
    wait(1)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-16 keyboard focus inside pauses, and leaving the region continues', () => {
    mount({}, undefined, <button>صفحة</button>)
    show(() => toast('أ'))
    act(() => screen.getByRole('button', { name: 'إغلاق الإشعار' }).focus())
    wait(60_000)
    expect(toasts()).toHaveLength(1)
    act(() => screen.getByRole('button', { name: 'صفحة' }).focus())
    wait(5000)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-17 a window without focus or a hidden tab pauses; a focused iframe in the page does not', () => {
    mount()
    const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    show(() => toast('أ'))
    act(() => void window.dispatchEvent(new Event('blur')))
    wait(60_000)
    expect(toasts()).toHaveLength(1)
    act(() => void window.dispatchEvent(new Event('focus')))
    wait(5000)
    expect(toasts()).toHaveLength(0)
    focus.mockReturnValue(true) // what a document reports while one of its iframes has focus
    show(() => toast('ب'))
    act(() => void window.dispatchEvent(new Event('blur')))
    wait(5000)
    expect(toasts()).toHaveLength(0)
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    show(() => toast('ج'))
    wait(60_000)
    expect(toasts()).toHaveLength(1)
    visibility.mockReturnValue('visible')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    wait(5000)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-18 a toast removed under a still pointer does not stop the others for good: the next movement outside ends the hover', () => {
    mount()
    show(() => toast('أ'))
    const id = show(() => toast('ب'))
    fireEvent.pointerEnter(toasts()[0]!, { pointerType: 'mouse' })
    show(() => toast.dismiss(id)) // no pointerleave arrives from a removed element
    wait(60_000)
    expect(titles()).toEqual(['أ'])
    fireEvent.pointerMove(document.body, { pointerType: 'mouse' })
    wait(5000)
    expect(toasts()).toHaveLength(0)
  })
})

describe('Toast — focus and keyboard', () => {
  const Page = () => <><input aria-label="بحث" /><button>صفحة</button></>
  const F8 = (init = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'F8', ...init })

  for (const language of ['ar', 'en'] as const) {
    test(`TS-${language === 'ar' ? 19 : 20} ${language === 'ar' ? 'RTL' : 'LTR'}: a toast never takes focus; F8 enters, Escape on a toast closes it and moves to the next, then returns to where the person was`, () => {
      mount({}, { language }, <Page />)
      const field = screen.getByRole('textbox')
      act(() => field.focus())
      show(() => { toast.danger('أ'); toast.danger('ب') })
      expect(document.activeElement).toBe(field)
      F8({ ctrlKey: true })
      expect(document.activeElement).toBe(field)
      F8()
      expect(document.activeElement).toBe(region())
      fireEvent.keyDown(region(), { key: 'Escape' })
      expect([document.activeElement, toasts().length]).toEqual([field, 2])
      F8()
      act(() => slot(toasts()[0]!, 'close')!.focus())
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
      expect([titles(), document.activeElement]).toEqual([['أ'], slot(toasts()[0]!, 'close')])
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
      expect([toasts().length, document.activeElement]).toEqual([0, field])
    })
  }

  test('TS-21 closing with the pointer gives focus back to the page, so the remaining timers run', () => {
    mount({}, undefined, <Page />)
    const field = screen.getByRole('textbox')
    act(() => field.focus())
    show(() => { toast('أ'); toast('ب') })
    const close = slot(toasts()[0]!, 'close')!
    pointer(close, 'Down', 0, 0, 'mouse')
    act(() => close.focus())
    fireEvent.click(close)
    expect([titles(), document.activeElement]).toEqual([['أ'], field])
    wait(5000)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-22 hotkey: another key, none, and nothing to do when no toast is shown', () => {
    const { unmount } = mount({ hotkey: 'F6' }, undefined, <Page />)
    expect(fireEvent.keyDown(document.body, { key: 'F6' })).toBe(true) // not prevented: the browser keeps its key
    show(() => toast('أ'))
    expect(region().getAttribute('aria-label')).toBe('الإشعارات (F6)')
    expect(fireEvent.keyDown(document.body, { key: 'F6' })).toBe(false)
    expect(document.activeElement).toBe(region())
    unmount()
    mount({ hotkey: null }, undefined, <Page />)
    show(() => toast('أ', { action: { label: 'تراجع', onPress: () => {} } }))
    F8()
    expect([document.activeElement, region().getAttribute('aria-label'), heard('status')]).toEqual([document.body, 'الإشعارات', ['أ | إجراء متاح: تراجع']])
  })

  test('TS-23 with a dialog open the toast is heard and usable: not inert, a press on it does not close the dialog, F8 enters, Escape closes the toast only', async () => {
    const closed = vi.fn()
    function Page23() {
      const [open, setOpen] = useState(true)
      return <Dialog open={open} onOpenChange={(next, { reason }) => { closed(reason); setOpen(next) }} title="تعديل العميل"><input aria-label="الاسم" /></Dialog>
    }
    mount({}, undefined, <Page23 />)
    show(() => toast.danger('تعذّر الحفظ'))
    await settle()
    const portal = region().parentElement!
    expect(portal.hasAttribute('inert')).toBe(false)
    const field = screen.getByRole('textbox', { name: 'الاسم' })
    act(() => field.focus())
    F8()
    expect(document.activeElement).toBe(region())
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect([document.activeElement, closed.mock.calls.length]).toEqual([field, 0])
    await settle()
    expect(portal.hasAttribute('inert')).toBe(false)
    fireEvent.pointerEnter(toasts()[0]!, { pointerType: 'mouse' })
    const close = slot(toasts()[0]!, 'close')!
    pointer(close, 'Down', 0, 0, 'mouse')
    expect(closed).not.toHaveBeenCalled()
    act(() => close.focus())
    expect(document.activeElement).toBe(close)
    fireEvent.click(close)
    expect([toasts().length, document.activeElement, closed.mock.calls.length]).toEqual([0, field, 0])
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(closed.mock.calls).toEqual([['escape']])
  })
})

describe('Toast — swipe', () => {
  const swipe = (el: Element, dx: number, dy = 0, type = 'touch') => {
    pointer(el, 'Down', 100, 100, type)
    for (const part of [0.5, 1]) {
      vi.advanceTimersByTime(1000)
      pointer(el, 'Move', 100 + dx * part, 100 + dy * part, type)
    }
    const transform = (el as HTMLElement).style.transform
    act(() => void pointer(el, 'Up', 100 + dx, 100 + dy, type))
    return transform
  }

  test('TS-24 a swipe goes to the nearest inline edge: end by default, start for a start corner, mirrored between RTL and LTR', () => {
    wide()
    const outcome = (selection: ScopeSelection, placement: ToastProviderProps['placement'], dx: number) => {
      const { unmount } = mount({ placement }, selection)
      show(() => toast.danger('أ'))
      const transform = swipe(toasts()[0]!, dx)
      const left = toasts().length
      unmount()
      return [transform, left]
    }
    const ar = { language: 'ar' } as const
    const en = { language: 'en' } as const
    expect(outcome(ar, 'block-end-end', -200)).toEqual(['translateX(-200px)', 0])
    expect(outcome(en, 'block-end-end', 200)).toEqual(['translateX(200px)', 0])
    expect(outcome(ar, 'block-end-end', 200)).toEqual(['translateX(0px)', 1])
    expect(outcome(en, 'block-end-end', -200)).toEqual(['translateX(0px)', 1])
    expect(outcome(ar, 'block-start-start', 200)).toEqual(['translateX(200px)', 0])
    expect(outcome(en, 'block-start-start', -200)).toEqual(['translateX(-200px)', 0])
  })

  test('TS-25 a short swipe comes back, a vertical one is a scroll, a mouse drag selects text, a press on a button is a press, and onDismiss says swipe', () => {
    wide()
    mount()
    const onDismiss = vi.fn()
    show(() => toast.danger('أ', { onDismiss }))
    const el = toasts()[0]!
    expect([swipe(el, -100), el.style.transform]).toEqual(['translateX(-100px)', ''])
    expect(swipe(el, -60, 200)).toBe('')
    expect(swipe(el, -200, 0, 'mouse')).toBe('')
    expect(swipe(slot(el, 'close')!, -200)).toBe('')
    pointer(el, 'Down', 100)
    pointer(el, 'Move', -100)
    act(() => void pointer(el, 'Cancel', -100))
    expect([toasts().length, el.style.transform, onDismiss.mock.calls.length]).toEqual([1, '', 0])
    swipe(el, -200)
    expect(onDismiss.mock.calls).toEqual([['swipe']])
  })
})

describe('Toast — portal and passthrough', () => {
  test('TS-26 the portal carries the experience of where the provider is, and follows a change of theme and language while a toast is shown', () => {
    const ui = (selection: ScopeSelection) => <ExperienceScope selection={selection}><ToastProvider><Grab /></ToastProvider></ExperienceScope>
    const { rerender } = render(ui({ language: 'ar', appearance: 'light' }))
    show(() => toast.danger('أ'))
    const read = () => {
      const portal = region().parentElement!
      return [portal.parentElement === document.body, portal.getAttribute('dir'), portal.getAttribute('lang'), portal.getAttribute('data-appearance'), portal.getAttribute('data-numerals')]
    }
    const background = () => region().parentElement!.style.getPropertyValue('--hz-color-surface-raised')
    expect(read()).toEqual([true, 'rtl', 'ar-EG', 'light', 'arab'])
    const light = background()
    const [el] = toasts()
    rerender(ui({ language: 'ar', appearance: 'dark' })) // the theme alone: neither language nor direction changes
    expect(read()).toEqual([true, 'rtl', 'ar-EG', 'dark', 'arab'])
    expect(background()).not.toBe(light)
    rerender(ui({ language: 'en', appearance: 'dark' }))
    expect(read()).toEqual([true, 'ltr', 'en-US', 'dark', 'latn'])
    expect(background()).not.toBe(light)
    expect(toasts()[0]).toBe(el)
  })

  test('TS-27 placement is two logical axes and never a physical side; ref and DOM attributes reach the region and its hooks survive', () => {
    const ref = createRef<HTMLElement>()
    mount({ ref, placement: 'block-start', id: 'news', className: 'host', style: { marginBlock: 8 }, ...{ 'data-hz': 'mine', 'data-side': 'left' } })
    show(() => toast('أ'))
    expect(ref.current).toBe(region())
    expect([region().dataset.side, region().dataset.align, region().id, region().className, region().style.marginBlock]).toEqual(['block-start', 'center', 'news', 'host', '8px'])
    expect(within(region()).getAllByRole('listitem')).toEqual(toasts())
  })
})

describe('Toast — review: messages that must not be lost', () => {
  test('TS-31 a retry that fails again under the same key keeps the new message, whether the action is synchronous or a promise', async () => {
    mount()
    const fail = () => void toast.danger('تعذّر الحفظ', { key: 'save', description: 'المحاولة الثانية', action: { label: 'إعادة', onPress: () => {} } })
    show(() => toast.danger('تعذّر الحفظ', { key: 'save', action: { label: 'إعادة', onPress: fail } }))
    fireEvent.click(screen.getByRole('button', { name: 'إعادة' }))
    expect([titles(), slot(toasts()[0]!, 'description')?.textContent]).toEqual([['تعذّر الحفظ'], 'المحاولة الثانية'])
    show(() => toast.dismiss())
    show(() => toast.danger('تعذّر الحفظ', { key: 'save', action: { label: 'إعادة', onPress: () => Promise.resolve().then(fail) } }))
    fireEvent.click(screen.getByRole('button', { name: 'إعادة' }))
    await settle()
    expect([titles(), slot(toasts()[0]!, 'description')?.textContent]).toEqual([['تعذّر الحفظ'], 'المحاولة الثانية'])
    show(() => toast.dismiss())
    let id = ''
    id = show(() => toast('رُفع الملف', { action: { label: 'نسخ', onPress: () => toast.update(id, 'نُسخ الرابط') } }))
    fireEvent.click(screen.getByRole('button', { name: 'نسخ' }))
    expect(titles()).toEqual(['نُسخ الرابط'])
  })

  test('TS-32 a promise action that keeps the toast gives its time back afterwards; it does not stay for good', async () => {
    mount()
    let done!: () => void
    show(() => toast('أ', { action: { label: 'نسخ', dismissOnPress: false, onPress: () => new Promise<void>((ok) => void (done = ok)) } }))
    fireEvent.click(screen.getByRole('button', { name: 'نسخ' }))
    wait(60_000)
    expect(toasts()).toHaveLength(1)
    done()
    await settle()
    wait(4999)
    expect(toasts()).toHaveLength(1)
    wait(1)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-33 a promise that fails after its loading toast was closed is still reported, once; a success is not', async () => {
    mount()
    const onDismiss = vi.fn()
    const error = vi.fn(() => 'تعذّر الحفظ')
    let no!: (e: Error) => void
    const id = show(() => toast.promise(new Promise((_, reject) => void (no = reject)), { error }, { onDismiss }))
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق الإشعار' }))
    expect(toasts()).toHaveLength(0)
    no(new Error('offline'))
    await settle()
    expect([titles(), toasts()[0]?.dataset.tone, toasts()[0]?.dataset.toastId, heard('alert'), error.mock.calls.length, onDismiss.mock.calls]).toEqual([['تعذّر الحفظ'], 'danger', id, ['خطأ: تعذّر الحفظ'], 1, [['user']]])
    show(() => toast.dismiss())
    let ok!: () => void
    show(() => toast.promise(new Promise<void>((resolve) => void (ok = resolve))))
    show(() => toast.dismiss())
    ok()
    await settle()
    expect(toasts()).toHaveLength(0)
  })

  test('TS-34 an action label with `$` patterns is announced as written', () => {
    mount()
    show(() => toast('أ', { action: { label: 'ادفع $$ أو $&', onPress: () => {} } }))
    expect(heard('status')).toEqual(['أ | إجراء متاح: ادفع $$ أو $& (F8)'])
  })

  test('TS-35 a finger that stops moving before it lifts is not a flick, a quick one is, in both directions', () => {
    wide()
    for (const [language, sign] of [['ar', -1], ['en', 1]] as const) {
      const { unmount } = mount({}, { language })
      show(() => toast.danger('أ'))
      const at = (type: 'Down' | 'Move' | 'Up', x: number, timeStamp: number) => {
        const event = createEvent[`pointer${type}`](toasts()[0]!, { clientX: x, clientY: 0, pointerId: 1, pointerType: 'touch', button: 0, bubbles: true })
        Object.defineProperty(event, 'timeStamp', { value: timeStamp })
        fireEvent(toasts()[0]!, event)
      }
      at('Down', 0, 1000)
      at('Move', sign * 60, 1040)
      at('Up', sign * 60, 3000)
      expect(toasts(), language).toHaveLength(1)
      at('Down', 0, 5000)
      at('Move', sign * 60, 5040)
      at('Up', sign * 60, 5050)
      expect(toasts(), language).toHaveLength(0)
      unmount()
    }
  })

  test('TS-36 a dialog that opens while the pointer rests on a toast does not take the toasts away: a press on one keeps the dialog open, and F8 still enters', async () => {
    const closed = vi.fn()
    let openDialog!: () => void
    function PageWithDialog() {
      const [open, setOpen] = useState(false)
      openDialog = () => setOpen(true)
      return <Dialog open={open} onOpenChange={(next, { reason }) => { closed(reason); setOpen(next) }} title="التفاصيل"><input aria-label="الاسم" /></Dialog>
    }
    mount({}, undefined, <PageWithDialog />)
    show(() => { toast.danger('أ'); toast.danger('ب', { action: { label: 'التفاصيل', onPress: () => openDialog() } }) })
    fireEvent.pointerEnter(toasts()[0]!, { pointerType: 'mouse' })
    fireEvent.click(screen.getByRole('button', { name: 'التفاصيل' }))
    await settle()
    expect([titles(), screen.getByRole('dialog') !== null]).toEqual([['أ'], true])
    act(() => screen.getByRole('textbox', { name: 'الاسم' }).focus())
    fireEvent.keyDown(document.activeElement!, { key: 'F8' })
    expect(document.activeElement).toBe(region())
    act(() => screen.getByRole('textbox', { name: 'الاسم' }).focus())
    act(() => void pointer(slot(toasts()[0]!, 'close')!, 'Down', 0, 0, 'mouse'))
    expect(closed).not.toHaveBeenCalled()
    fireEvent.click(slot(toasts()[0]!, 'close')!)
    expect([toasts().length, closed.mock.calls.length]).toEqual([0, 0])
  })

  test('TS-39 a press alone is enough: without any movement it keeps the toasts above a newly opened dialog, and outside them it ends the hover', async () => {
    const closed = vi.fn()
    let openDialog!: () => void
    function PageWithDialog() {
      const [open, setOpen] = useState(false)
      openDialog = () => setOpen(true)
      return <Dialog open={open} onOpenChange={(next, { reason }) => { closed(reason); setOpen(next) }} title="التفاصيل"><input aria-label="الاسم" /></Dialog>
    }
    mount({}, undefined, <PageWithDialog />)
    show(() => { toast.danger('أ'); toast('ب') })
    fireEvent.pointerEnter(toasts()[0]!, { pointerType: 'mouse' })
    show(() => openDialog())
    await settle()
    act(() => void pointer(slot(toasts()[1]!, 'close')!, 'Down', 0, 0, 'mouse'))
    expect([closed.mock.calls.length, screen.queryAllByRole('dialog').length]).toEqual([0, 1])
    act(() => void pointer(screen.getByRole('textbox', { name: 'الاسم' }), 'Down', 0, 0, 'mouse'))
    wait(5000)
    expect([titles(), closed.mock.calls.length]).toEqual([['أ'], 0])
  })

  test('TS-40 touch has no hover: a finger on a toast stops the time only until it lifts', () => {
    mount()
    show(() => toast('أ'))
    const [el] = toasts()
    fireEvent.pointerEnter(el!, { pointerType: 'touch' })
    pointer(el!, 'Down', 10)
    wait(60_000)
    expect(toasts()).toHaveLength(1)
    act(() => void pointer(el!, 'Up', 10))
    wait(5000)
    expect(toasts()).toHaveLength(0)
  })

  test('TS-37 unmounting while hovered, focused, swiping and waiting for an action and a promise leaves no layer, scope or timer, also in StrictMode', async () => {
    wide()
    vi.useRealTimers()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }) // not setImmediate: jsdom queues its own work there
    const { unmount } = render(<StrictMode><ExperienceScope><ToastProvider><Grab /></ToastProvider></ExperienceScope></StrictMode>)
    let end!: () => void
    let fail!: (e: Error) => void
    show(() => {
      toast('أ', { action: { label: 'تراجع', onPress: () => new Promise<void>((ok) => void (end = ok)) } })
      toast.promise(new Promise((_, no) => void (fail = no)))
    })
    fireEvent.pointerEnter(toasts()[0]!, { pointerType: 'mouse' })
    act(() => screen.getByRole('button', { name: 'تراجع' }).focus())
    fireEvent.click(document.activeElement!)
    pointer(toasts()[1]!, 'Down', 100)
    pointer(toasts()[1]!, 'Move', 20)
    expect(layerCount()).toBe(1)
    unmount()
    expect([layerCount(), focusScopeDepth(), vi.getTimerCount()]).toEqual([0, 0, 0])
    end()
    fail(new Error('late'))
    await vi.advanceTimersByTimeAsync(0)
    expect([vi.getTimerCount(), document.querySelector('[data-hz-portal]')]).toEqual([0, null])
  })

  test('TS-38 tashkeel, Persian digits, NBSP, direction marks and markup in a message are shown exactly as given, and a burst of 200 under one key is one toast', () => {
    mount()
    const nasty = 'فُقِدَ الاتِّصالُ بـ\u200fالخادم\u00a0۱۲۳ <b>Ahmed</b> \u2066INV-7\u2069'
    show(() => { for (let i = 0; i < 200; i++) toast.danger(nasty, { key: 'x' }) })
    expect([titles(), slot(toasts()[0]!, 'count')!.querySelector('bdi')!.textContent]).toEqual([[nasty], '×٢٠٠'])
    expect(slot(toasts()[0]!, 'title')!.querySelector('b')).toBeNull()
    expect(heard('alert')).toHaveLength(1)
  })
})

describe('Toast — gates', () => {
  function Fill() {
    const api = useToast()
    useState(() => {
      api('تم الحفظ', { key: 'k' })
      api('تم الحفظ', { key: 'k' })
      api.danger('تعذّر الدفع', { description: 'رُفضت البطاقة', action: { label: 'إعادة', onPress: () => {} } })
      api.warning('الرصيد منخفض')
      api('في الانتظار')
    })
    return null
  }
  const Sample = () => <ToastProvider><Fill /></ToastProvider>

  test('TS-28 identical behaviour DOM in every experience selection, live regions and portal included', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz-portal', 'data-hz=toast-announcer', 'aria-live=assertive', 'data-side=block-end', 'data-slot=queued', 'data-slot=repeated']) expect(shape, hook).toContain(hook)
  })

  test('TS-29 the recipe reads every toast token and nothing else, is logical, still on request, leaves room for tashkeel and passes contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'toast', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const css = recipe.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/\b(left|right)\b|letter-spacing|overflow: hidden|\d(px|rem)\b/)
    for (const guard of ['@media (prefers-reduced-motion: reduce)', "[data-motion='reduced']"]) expect(css.slice(css.indexOf(guard)).split('}')[0]).toContain('animation: none; transition: none')
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) expect(Number(/line-height: ([\d.]+)/.exec(css)![1]), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
    expect([...recipe.matchAll(/(--_[a-z-]+):/g)].filter((m) => !m[1]!.startsWith('--_toast-'))).toEqual([]) // inherited by the Button inside
    const own = (use: 'text' | 'ui', name: string, ...backgrounds: string[]) => ({ use, foreground: `component.toast.${name}`, backgrounds: backgrounds.map((b) => (b.startsWith('color.') ? b : `component.toast.${b}`)) })
    const pairs = [
      own('text', 'foreground', 'background', 'close.background-hover'),
      own('text', 'muted', 'background'),
      ...['info', 'success', 'warning', 'danger'].map((tone) => own('ui', `${tone}.color`, 'background')),
      own('ui', 'focus.color', 'background', ...PAGE),
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent: [], uncomputable: [] })
  })

  test('TS-30 both contracts list exactly the rendered slots, and every variant value has a selector', () => {
    inScope(<Sample />)
    expectContractMatchesDom(TOAST_CONTRACT, toasts())
    expectContractMatchesDom(TOAST_REGION_CONTRACT, region())
    for (const contract of [TOAST_CONTRACT, TOAST_REGION_CONTRACT]) for (const [axis, values] of Object.entries(contract.variants)) for (const value of values) expect(recipe).toContain(`[data-${axis}='${value}']`)
  })
})
