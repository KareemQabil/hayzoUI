// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { createRef, type MouseEvent } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { composeEventHandlers, displayNumerals, isArabicLocale, labelLanguage, listSeparator, mergeProps, mergeRefs, MixedText, pickLabels, useMergedRefs, VisuallyHidden } from './index'

afterEach(cleanup)

/** The isolation structure of a rendered MixedText: `[dir, [text | [dir, text]]…]`. */
const structure = (root: Element) => [root.getAttribute('dir'), [...root.childNodes].map((n) => (n instanceof Element ? [n.tagName.toLowerCase(), n.getAttribute('dir'), n.textContent] : n.textContent))]

describe('MixedText', () => {
  test('RIN-01 an Arabic line keeps a Latin word in its own <bdi dir="ltr">, and a Latin line isolates the Arabic word', () => {
    const ar = render(<MixedText text="أحمد Khaled" />).container.firstElementChild!
    expect(ar.tagName).toBe('BDI')
    expect(ar.getAttribute('dir')).toBe('rtl')
    expect([...ar.querySelectorAll('bdi')].map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['ltr', 'Khaled']])
    expect(ar.textContent).toBe('أحمد Khaled') // nothing added, removed or reordered in the logical string
    cleanup()
    const en = render(<MixedText text="Invoice for سامي today" />).container.firstElementChild!
    expect(en.getAttribute('dir')).toBe('ltr')
    expect([...en.querySelectorAll('bdi')].map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['rtl', 'سامي']])
  })

  test('RIN-02 single-script text is one <bdi> with its direction and no inner isolates: tashkeel, tatweel and Arabic-Indic digits stay Arabic', () => {
    for (const text of ['مُحَمَّد', 'مـحـمـد', 'الطلب ١٢٣٤', 'فاتورة ۱۲۳']) {
      const el = render(<MixedText text={text} />).container.firstElementChild!
      expect(structure(el), text).toEqual(['rtl', [text]])
      cleanup()
    }
    expect(structure(render(<MixedText text="Sara Haddad" />).container.firstElementChild!)).toEqual(['ltr', ['Sara Haddad']])
  })

  test('RIN-03 text with no strong character is isolated without a forced direction; empty values render nothing', () => {
    const el = render(<MixedText text="123-456" />).container.firstElementChild!
    expect(el.tagName).toBe('BDI')
    expect(el.hasAttribute('dir')).toBe(false)
    cleanup()
    for (const empty of ['', null, undefined]) {
      expect(render(<MixedText text={empty} />).container.innerHTML).toBe('')
      cleanup()
    }
  })

  test('RIN-04 passes ref, className and data-* to the outer <bdi>; never accepts dir', () => {
    const ref = createRef<HTMLElement>()
    const el = render(<MixedText ref={ref} className="name" data-testid="n" text="أحمد Khaled" />).container.firstElementChild!
    expect(ref.current).toBe(el)
    expect([el.className, el.getAttribute('data-testid'), el.getAttribute('dir')]).toEqual(['name', 'n', 'rtl'])
    // @ts-expect-error dir is not a prop: the direction is derived from the text
    const forced = <MixedText dir="ltr" text="x" />
    expect(forced.type).toBe(MixedText)
  })
})

describe('VisuallyHidden', () => {
  test('RIN-05 stays in the accessibility tree (no display:none / hidden) and cannot be un-hidden by a caller style', () => {
    const ref = createRef<HTMLSpanElement>()
    const el = render(<VisuallyHidden ref={ref} id="h" style={{ position: 'static', color: 'red' }}>جارٍ التنفيذ</VisuallyHidden>).container.firstElementChild as HTMLElement
    expect(ref.current).toBe(el)
    expect(el.textContent).toBe('جارٍ التنفيذ')
    expect([el.style.position, el.style.overflow, el.style.whiteSpace, el.style.color, el.id]).toEqual(['absolute', 'hidden', 'nowrap', 'red', 'h'])
    expect(el.style.display).toBe('')
    expect(el.hidden).toBe(false)
    expect(el.hasAttribute('aria-hidden')).toBe(false)
  })
})

describe('locale helpers', () => {
  test('RIN-06 isArabicLocale reads the language subtag only: ar, ar-EG, AR_sa yes; en, fa, ur, arn, empty no', () => {
    for (const yes of ['ar', 'ar-EG', 'ar-SA', 'AR_sa', ' ar-u-nu-latn ']) expect(isArabicLocale(yes), yes).toBe(true)
    for (const no of ['en', 'en-US', 'fa-IR', 'ur', 'arn', 'ary', '']) expect(isArabicLocale(no), no).toBe(false)
    expect([labelLanguage('ar-EG'), labelLanguage('fr-FR')]).toEqual(['ar', 'en'])
    expect(pickLabels('ar-SA', { ar: 'إغلاق', en: 'Close' })).toBe('إغلاق')
    expect(pickLabels('en-US', { ar: 'إغلاق', en: 'Close' })).toBe('Close')
    expect([listSeparator('ar-EG'), listSeparator('en-US')]).toEqual(['، ', ', '])
  })

  test('RIN-07 displayNumerals follows the numbering system, not the language: Arabic with Latin digits is latn; arabext and unknown display as latn', () => {
    expect(displayNumerals({ numberingSystem: 'arab' })).toBe('arab')
    expect(displayNumerals({ numberingSystem: 'latn' })).toBe('latn')
    expect(displayNumerals({ numberingSystem: 'arabext' })).toBe('latn')
    expect(displayNumerals({ numberingSystem: 'deva' })).toBe('latn')
  })
})

describe('mergeProps / composeEventHandlers / mergeRefs', () => {
  test('RIN-08 composeEventHandlers: theirs first, then ours; preventDefault in theirs skips ours unless told otherwise', () => {
    const calls: string[] = []
    const run = (prevent: boolean, check?: boolean) => {
      calls.length = 0
      const event = { defaultPrevented: false }
      composeEventHandlers<typeof event>((e) => void (calls.push('theirs'), prevent && (e.defaultPrevented = true)), () => void calls.push('ours'), check === undefined ? undefined : { checkDefaultPrevented: check })(event)
      return [...calls]
    }
    expect(run(false)).toEqual(['theirs', 'ours'])
    expect(run(true)).toEqual(['theirs'])
    expect(run(true, false)).toEqual(['theirs', 'ours'])
    expect(() => composeEventHandlers(undefined, undefined)({ defaultPrevented: false })).not.toThrow()
  })

  test('RIN-09 mergeProps: handlers composed, className joined, style merged with ours winning, own data-* always win, own undefined keeps a caller attribute', () => {
    const theirs = vi.fn()
    const ours = vi.fn()
    const merged = mergeProps(
      { onClick: theirs, className: 'host', style: { color: 'red', left: 1 }, 'data-hz': 'mine', 'data-invalid': '', 'aria-label': 'caller', id: 'caller', title: 'kept' },
      { onClick: ours, className: undefined, style: { left: 5 }, 'data-hz': 'button', 'data-invalid': undefined, 'aria-label': undefined, id: 'own', role: 'dialog' },
    ) as Record<string, unknown>
    ;(merged.onClick as (e: object) => void)({ defaultPrevented: false })
    expect([theirs.mock.calls.length, ours.mock.calls.length]).toEqual([1, 1])
    expect(merged.className).toBe('host')
    expect(merged.style).toEqual({ color: 'red', left: 5 })
    expect([merged['data-hz'], merged['data-invalid'], merged['aria-label'], merged.id, merged.title, merged.role]).toEqual(['button', undefined, 'caller', 'own', 'kept', 'dialog'])
    expect('data-invalid' in merged).toBe(true)
    expect(mergeProps(undefined, { id: 'a' })).toEqual({ id: 'a' })
  })

  test('RIN-10 mergeProps on a real element: a caller handler that prevents default stops the component handler', () => {
    const ours = vi.fn()
    const { container } = render(<button {...mergeProps({ onClick: (e: MouseEvent) => e.preventDefault() }, { onClick: ours })} />)
    fireEvent.click(container.firstElementChild!)
    expect(ours).not.toHaveBeenCalled()
  })

  test('RIN-11 mergeRefs feeds object and callback refs, clears them on unmount, and honours a callback ref cleanup', () => {
    const object = createRef<HTMLSpanElement>()
    const seen: Array<string | null> = []
    const cleaned = vi.fn()
    const withCleanup = (node: HTMLSpanElement | null) => {
      seen.push(node ? 'cleanup-ref:set' : 'cleanup-ref:null')
      return cleaned
    }
    const plain = (node: HTMLSpanElement | null) => void seen.push(node ? 'plain:set' : 'plain:null')
    function Probe() {
      return <span ref={useMergedRefs(object, plain, withCleanup, null, undefined)} />
    }
    const { container, rerender, unmount } = render(<Probe />)
    expect(object.current).toBe(container.firstElementChild)
    rerender(<Probe />)
    expect(seen).toEqual(['plain:set', 'cleanup-ref:set']) // stable identity: not re-run on re-render
    unmount()
    expect(object.current).toBeNull()
    expect(seen).toEqual(['plain:set', 'cleanup-ref:set', 'plain:null'])
    expect(cleaned).toHaveBeenCalledTimes(1)
    expect(typeof mergeRefs<HTMLSpanElement>()).toBe('function')
  })
})
