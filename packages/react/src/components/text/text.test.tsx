// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { visualOrder } from '@hayzo/arabic/bidi'
import { graphemes, truncate } from '@hayzo/arabic/text'
import { layer } from '@hayzo/styles/components/text'
import { safeLineHeight } from '@hayzo/styles/typography'
import { contrastRatio } from '@hayzo/tokens/color'
import type { AtomContract } from '../contracts'
import { DEFAULT_SELECTION, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer, type ScopeSelection } from '../../testing'
import { bidiContent, gapOf, normalizeRanges, tashkeelOf } from './bidi-content'
import * as family from './index'
import { AmountText, AutoText, Counted, DateText, Heading, Highlight, Kbd, LtrIsland, Num, Text } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/text/text.css')
const ENGLISH: ScopeSelection = { ...DEFAULT_SELECTION, language: 'en' }
const LATIN: ScopeSelection = { ...DEFAULT_SELECTION, numerals: 'latn' }

const root = (ui: ReactNode, selection?: ScopeSelection): HTMLElement => {
  cleanup()
  return inScope(ui, selection).container.querySelector<HTMLElement>('[data-hz-experience] > [data-hz]')!
}
/** Text without the invisible marks a formatter may write. */
const visible = (el: Element) => el.textContent!.replace(/[\u200e\u200f\u061c]/g, '').replace(/[\u00a0\u202f]/g, ' ')
const isolated = (el: Element) => [...el.querySelectorAll('bdi')].map((b) => [b.getAttribute('dir'), b.textContent])

/** What a reader sees from left to right, by UAX #9: an element with `dir`, or a <bdi>, is an isolate. */
const seen = (el: Element, base: 'rtl' | 'ltr' = 'rtl'): string => {
  const plain = (node: Node): string => {
    if (!(node instanceof HTMLElement)) return node.textContent!
    const inner = [...node.childNodes].map(plain).join('')
    const dir = node.getAttribute('dir')
    return dir || node.tagName === 'BDI' ? `${dir === 'rtl' ? '\u2067' : dir === 'ltr' ? '\u2066' : '\u2068'}${inner}\u2069` : inner
  }
  return visualOrder(plain(el), base)
}
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const order = {
  ar: { zero: 'لا طلبات', one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' },
  en: { zero: 'No orders', one: 'order', other: 'orders' },
}

describe('Text and Heading', () => {
  test('TX-01 README snippet: a mixed sentence takes the direction of its words and isolates the foreign ones', () => {
    const text = root(<Text>اشتراك Pro ينتهي غدًا.</Text>)
    expect([text.tagName, text.getAttribute('dir'), text.textContent]).toEqual(['P', 'rtl', 'اشتراك Pro ينتهي غدًا.'])
    expect(isolated(text)).toEqual([['ltr', 'Pro']])
  })

  test('TX-02 a foreign sentence keeps its own direction, so its full stop stays at its end; alignment is the scope’s', () => {
    const english = root(<Text>Ready to ship.</Text>)
    expect([english.getAttribute('dir'), english.getAttribute('data-align')]).toEqual(['ltr', 'ui'])
    expect(root(<Text>React مكتبة رائعة</Text>).getAttribute('dir')).toBe('rtl') // not first-strong
    expect(root(<Text>أهلًا بك</Text>, { ...ENGLISH, mixedScriptAlignment: 'content' }).getAttribute('data-align')).toBe('content')
    expect(recipe).toMatch(/\[data-align='ui'\][^}]*text-align: match-parent/)
  })

  test('TX-03 text without letters inherits the line direction while its value reads left to right', () => {
    const balance = root(<Text>-5</Text>)
    expect(balance.hasAttribute('dir')).toBe(false)
    expect(isolated(balance)).toEqual([['ltr', '-5']])
    expect(root(<Text>…</Text>).querySelector('bdi')).toBeNull()
  })

  test('TX-04 a phone number and an IBAN inside a sentence are one left-to-right unit each', () => {
    expect(isolated(root(<Text>هاتف +20 10 1234 5678 للحجز</Text>))).toEqual([['ltr', '+20 10 1234 5678']])
    expect(isolated(root(<Text>رقم EG38 0019 0005 0000 0000 2631 8000 2</Text>))).toEqual([['ltr', 'EG38 0019 0005 0000 0000 2631 8000 2']])
  })

  test('TX-05 text and numbers interleaved in JSX are one text; element children are left as given; nothing renders empty', () => {
    const count = 3
    const joined = root(<Text>{count} ملفات في Drive</Text>)
    expect([joined.textContent, joined.getAttribute('dir')]).toEqual(['3 ملفات في Drive', 'rtl'])
    const elements = root(<Text>الفاتورة <b>INV-1</b></Text>)
    expect([elements.hasAttribute('dir'), elements.innerHTML]).toEqual([false, 'الفاتورة <b>INV-1</b>'])
    expect(root(<Text />).innerHTML).toBe('')
  })

  test('TX-06 truncate and lines leave the whole text in the DOM, and the tooltip appears only while something is hidden', () => {
    const long = 'محضر اجتماع مجلس الإدارة بخصوص التوسع'
    const line = root(<Text truncate>{long}</Text>)
    expect([line.dataset.truncate, line.textContent, line.hasAttribute('title')]).toEqual(['line', long, false])
    fireEvent.pointerEnter(line)
    expect(line.hasAttribute('title')).toBe(false)
    Object.defineProperties(line, { scrollWidth: { value: 300 }, clientWidth: { value: 200 } })
    fireEvent.pointerEnter(line)
    expect(line.title).toBe(long)

    const clamped = root(<Heading level={3} lines={2}>{long}</Heading>)
    expect(clamped).toBe(screen.getByRole('heading', { level: 3, name: long }))
    expect([clamped.dataset.truncate, clamped.style.getPropertyValue('--_lines')]).toEqual(['lines', '2'])
  })

  test('TX-07 truncate={n} never cuts a letter from its tashkeel or «لا» in two, and the accessible name is the full text', () => {
    const name = 'مُحَمَّد عبد السلام الأنصاري'
    for (let max = 1; max <= graphemes(name).length; max++) {
      cleanup()
      inScope(<Heading truncate={max}>{name}</Heading>)
      const heading = screen.getByRole('heading', { name })
      const short = heading.querySelector("[data-slot='short']")
      const shown = short?.textContent ?? heading.textContent!
      expect(graphemes(shown).length, shown).toBeLessThanOrEqual(max)
      if (short) {
        const kept = shown.replace(/…$/, '')
        expect(name.startsWith(kept) && !/^\p{M}/u.test(name.slice(kept.length)), shown).toBe(true)
        expect(/ل$/.test(kept) && /^[اأإآ]/.test(name.slice(kept.length)), shown).toBe(false)
        expect([short.getAttribute('aria-hidden'), short.getAttribute('title'), heading.hasAttribute('title')]).toEqual(['true', name, false])
      } else expect(shown).toBe(name)
    }
  })

  test('TX-08 truncatePosition="middle" keeps the ending of a file name; a text that fits is untouched', () => {
    const file = root(<Text truncate={12} truncatePosition="middle">report-final-2026.pdf</Text>)
    expect(file.querySelector("[data-slot='short']")!.textContent).toMatch(/^repor.*….*\.pdf$/)
    const fits = root(<Text truncate={40}>قصير</Text>)
    expect([fits.childElementCount, fits.hasAttribute('title'), fits.hasAttribute('data-truncate')]).toEqual([0, false, false])
  })

  test('TX-09 the line height follows the tashkeel in the text', () => {
    expect([tashkeelOf('فاتورة'), tashkeelOf('شكرًا جزيلا'), tashkeelOf('إِنَّ الحِسَابَ المُرَاجَعَ'), tashkeelOf('Invoice')]).toEqual([undefined, 'some', 'full', undefined])
    expect(root(<Text>إِنَّ الحِسَابَ</Text>).dataset.tashkeel).toBe('full')
    expect(root(<Text>الحساب</Text>).hasAttribute('data-tashkeel')).toBe(false)
  })

  test('TX-10 localizeNumbers is a choice: copy is shown as written, and codes keep their digits when it is on', () => {
    expect(root(<Text>بقي 12 يومًا على R-120</Text>).textContent).toBe('بقي 12 يومًا على R-120')
    expect(root(<Text localizeNumbers>بقي 12 يومًا على R-120</Text>).textContent).toBe('بقي ١٢ يومًا على R-120')
    expect(root(<Text localizeNumbers>بقي ١٢ يومًا</Text>, LATIN).textContent).toBe('بقي 12 يومًا')
  })

  test('TX-11 heading level is the outline and size is the look; each defaults from the other’s natural pair', () => {
    inScope(<><Heading level={1}>أ</Heading><Heading>ب</Heading><Heading level={4}>ج</Heading><Heading level={2} size="sm">د</Heading></>)
    expect(screen.getAllByRole('heading').map((h) => [h.tagName, h.dataset.size, h.dataset.weight])).toEqual([['H1', 'lg', 'strong'], ['H2', 'md', 'strong'], ['H4', 'sm', 'strong'], ['H2', 'sm', 'strong']])
  })
})

describe('AutoText and Highlight', () => {
  test('TX-12 a name in either script order reads in its own order, with no wrong first-strong guess', () => {
    const doctor = root(<AutoText>Dr. سامي الحلبي</AutoText>)
    expect([doctor.tagName, doctor.getAttribute('dir'), isolated(doctor)]).toEqual(['SPAN', 'rtl', [['ltr', 'Dr.']]])
    expect(root(<AutoText>Sara Haddad</AutoText>).getAttribute('dir')).toBe('ltr')
    expect(isolated(root(<AutoText>لغة C++</AutoText>))).toEqual([['ltr', 'C++']]) // B1
  })

  test('TX-13 AutoText adds no size, weight, colour or element of its own', () => {
    expect([...root(<AutoText as="div">أحمد</AutoText>).attributes].map((a) => a.name).sort()).toEqual(['data-align', 'data-hz', 'dir'])
  })

  test('TX-14 a Highlight inside Text or AutoText gives the container its direction and keeps its marks', () => {
    for (const ui of [<Text truncate><Highlight text="Sara Haddad" query="haddad" /></Text>, <AutoText><Highlight text="Sara Haddad" query="haddad" /></AutoText>]) {
      const el = root(ui)
      expect([el.getAttribute('dir'), el.querySelector('mark')!.textContent]).toEqual(['ltr', 'Haddad'])
    }
  })

  test('TX-15 a plain query marks vocalised text whole, across hamza and digit systems, and the text is unchanged', () => {
    const marks = (text: string, query: string | string[]) => {
      cleanup()
      const { container } = render(<Highlight text={text} query={query} />) // no scope needed
      expect(container.textContent).toBe(text)
      return [...container.querySelectorAll('mark')].map((m) => m.textContent)
    }
    expect(marks('مُحَمَّد عبد الله', 'محمد')).toEqual(['مُحَمَّد'])
    expect(marks('أحمد وإحسان', 'احمد')).toEqual(['أحمد'])
    expect(marks('هاتف ٠١٠١٢٣٤', '0101')).toEqual(['٠١٠١'])
    expect(marks('سامي الحلبي', 'الحلبي سامي')).toEqual(['سامي', 'الحلبي']) // word by word when the phrase is absent
    expect(marks('سامي الحلبي', ['سامي', 'حلبي'])).toEqual(['سامي', 'حلبي'])
    expect(marks('سامي', '')).toEqual([])
    expect(marks('سامي', 'خالد')).toEqual([])
  })

  test('TX-16 given ranges are sorted, merged, kept inside the text and grown to whole characters', () => {
    const text = 'مُحَمَّد'
    expect(normalizeRanges(text, [[0, 1]])).toEqual([[0, 2]]) // the damma stays with its meem
    expect(normalizeRanges('abcdef', [[4, 5], [0, 2], [1, 3], [3, 3], [9, 12], [-4, 1]])).toEqual([[0, 3], [4, 5]])
    expect(normalizeRanges('abc', [[1, 99]])).toEqual([[1, 3]])
  })

  test('TX-17 seeded property (mulberry32 20261223, 600 cases): any text and ranges give back the text, and marks cover the ranges', () => {
    let seed = 20261223
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const alphabet = ['ا', 'ل', 'م', 'َ', 'ّ', 'ـ', ' ', 'a', 'B', '1', '٣', '(', ')', '.', '+', '👩‍👧', '-']
    const { container, rerender } = render(<Highlight text="" />)
    for (let i = 0; i < 600; i++) {
      const text = Array.from({ length: Math.floor(random() * 14) }, () => alphabet[Math.floor(random() * alphabet.length)]).join('')
      const ranges = Array.from({ length: Math.floor(random() * 4) }, () => [Math.floor(random() * 16) - 1, Math.floor(random() * 16) - 1] as const)
      rerender(<Highlight text={text} ranges={ranges} />)
      expect(container.textContent).toBe(text)
      const covered = new Set<number>()
      let at = 0
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode as unknown as Text & { data: string; parentElement: Element }
        for (let k = 0; k < node.data.length; k++, at++) if (node.parentElement.closest('mark')) covered.add(at)
      }
      for (const [s, e] of ranges) for (let k = Math.max(0, s); k < Math.min(e, text.length); k++) expect(covered.has(k), JSON.stringify([text, ranges])).toBe(true)
    }
  })
})

describe('LtrIsland and Kbd', () => {
  test('TX-18 an identifier is one left-to-right isolate that a page translator leaves alone; no scope is needed', () => {
    const { container } = render(<p dir="rtl">رقم <LtrIsland>INV-2026-0148</LtrIsland></p>)
    const island = container.querySelector('bdi')!
    expect([island.dir, island.getAttribute('translate'), island.innerHTML]).toEqual(['ltr', 'no', 'INV-2026-0148'])
  })

  test('TX-19 every Arabic part of a path is isolated on its own, and copying gives the stored value', () => {
    const path = '/home/صور العائلة/ملف جديد.txt'
    const island = root(<LtrIsland>{path}</LtrIsland>)
    expect(isolated(island).map(([, text]) => text)).toEqual(['صور العائلة', 'ملف جديد'])
    expect(island.textContent).toBe(path)
    expect(isolated(root(<LtrIsland>C:\ملفات\صور</LtrIsland>)).map(([, text]) => text)).toEqual(['ملفات', 'صور'])
    expect(isolated(root(<LtrIsland>https://example.com/متجر?q=قميص&amp;p=2</LtrIsland>)).map(([, text]) => text)).toEqual(['متجر', 'قميص'])
  })

  test('TX-20 groups of Arabic-Indic digits cannot swap, around spaces or hyphens; only long values may wrap', () => {
    expect(isolated(root(<LtrIsland>+٢٠ ١٠ ١٢٣٤</LtrIsland>)).map(([, text]) => text)).toEqual(['٢٠', '١٠', '١٢٣٤'])
    expect(isolated(root(<LtrIsland>٢٠٢٦-١٢-٢٣</LtrIsland>)).map(([, text]) => text)).toEqual(['٢٠٢٦', '١٢', '٢٣'])
    expect(root(<LtrIsland>INV-1</LtrIsland>).hasAttribute('data-wrap')).toBe(false)
    expect(root(<LtrIsland>https://example.com/a/very/long/address</LtrIsland>).hasAttribute('data-wrap')).toBe(true)
    expect(root(<LtrIsland wrap={false}>https://example.com/a/very/long/address</LtrIsland>).hasAttribute('data-wrap')).toBe(false)
  })

  test('TX-21 a shortcut keeps its order and its plus key', () => {
    const keys = (ui: ReactNode) => [...render(ui).container.querySelectorAll("[data-slot='key']")].map((k) => k.textContent)
    expect(keys(<Kbd>Ctrl+Shift+K</Kbd>)).toEqual(['Ctrl', 'Shift', 'K'])
    expect(keys(<Kbd>Ctrl++</Kbd>)).toEqual(['Ctrl', '+'])
    expect(keys(<Kbd>+</Kbd>)).toEqual(['+'])
    expect(keys(<Kbd>{['⌘', 'K']}</Kbd>)).toEqual(['⌘', 'K'])
    expect(document.querySelector("[data-hz='kbd']")!.getAttribute('dir')).toBe('ltr')
  })
})

describe('Values', () => {
  test('TX-22 Num writes the exact value in the scope’s numerals, whichever they are', () => {
    expect(visible(root(<Num value="1250.5" />))).toBe('١ ٢٥٠٫٥')
    expect(visible(root(<Num value="1250.5" />, LATIN))).toBe('1,250.5')
    expect(visible(root(<Num value="1250.5" />, { ...DEFAULT_SELECTION, numerals: 'arabext' }))).toBe('۱ ۲۵۰٫۵')
    expect(visible(root(<Num value="12345678901234567890.10" />, ENGLISH))).toBe('12,345,678,901,234,567,890.10')
    expect(visible(root(<Num value="12.5" percent signDisplay="always" />, ENGLISH))).toBe('+12.5%')
    expect(root(<Num value="2.345" maxFractionDigits={2} rounding="halfEven" />, ENGLISH).textContent).toBe('2.34')
  })

  test('TX-23 the sign takes the side AmountText gives it: right of Arabic-Indic digits in Arabic, left of Latin ones', () => {
    expect([root(<Num value={-3} />).dir, root(<Num value={-3} />, LATIN).dir, root(<Num value={-3} numerals="arab" />, ENGLISH).dir]).toEqual(['rtl', 'ltr', 'ltr'])
  })

  test('TX-24 AmountText formats minor units with the currency’s own decimals and side', () => {
    expect(visible(root(<AmountText value={{ minor: 150050, currency: 'EGP' }} />, LATIN))).toBe('1,500.50 ج.م')
    expect(visible(root(<AmountText value={{ minor: 150050, currency: 'EGP' }} />))).toBe('١ ٥٠٠٫٥٠ ج.م')
    expect(visible(root(<AmountText value={{ minor: 1500, currency: 'KWD' }} currencyDisplay="none" />, LATIN))).toBe('1.500')
    expect(visible(root(<AmountText value={{ minor: 300, currency: 'EGP' }} currencyDisplay="name" />, LATIN))).toBe('3.00 جنيهات مصرية')
    const english = root(<AmountText value={{ minor: 150050, currency: 'EGP' }} />, ENGLISH)
    expect([visible(english), english.dir]).toEqual(['EGP 1,500.50', 'ltr'])
  })

  test('TX-25 a Latin currency code is isolated by an element, so no isolate character is copied', () => {
    const amount = root(<AmountText value={{ minor: -75025, currency: 'SAR' }} currencyDisplay="code" accounting />, LATIN)
    expect([amount.dir, isolated(amount), visible(amount)]).toEqual(['rtl', [['ltr', 'SAR']], '(750.25 SAR)'])
    expect(amount.textContent).not.toMatch(/[\u2066-\u2069]/)
  })

  test('TX-26 DateText shows one stored day in the scope’s calendar and keeps the ISO value for machines', () => {
    const gregorian = root(<DateText value="2026-12-23" />, LATIN) as HTMLTimeElement
    expect([gregorian.tagName, gregorian.dateTime, gregorian.textContent, gregorian.dir]).toEqual(['TIME', '2026-12-23', '23 ديسمبر 2026', 'rtl'])
    const hijri = root(<DateText value="2026-12-23" />, { ...DEFAULT_SELECTION, calendar: 'islamic-umalqura' }) as HTMLTimeElement
    expect([hijri.textContent, hijri.dateTime]).toEqual(['١٤ رجب ١٤٤٨ هـ', '2026-12-23'])
    expect(root(<DateText value="2026-12-23" showOtherCalendar />, ENGLISH).textContent).toBe('December 23, 2026 (Rajab 14, 1448 AH)')
  })

  test('TX-27 a day outside the Hijri table is shown as Gregorian and says so, never approximated', () => {
    expect(root(<DateText value="1700-01-01" calendar="islamic-umalqura" />, LATIN).textContent).toBe('1 يناير 1700 م')
    expect(root(<DateText value="1700-01-01" showOtherCalendar />, LATIN).textContent).toBe('1 يناير 1700')
  })

  test('TX-28 Counted follows Arabic counting: words for one and two, plural for 3–10, accusative for 11–99', () => {
    const say = (n: number | string) => visible(root(<Counted count={n} noun={order} />, LATIN))
    expect([0, 1, 2, 3, 11, 100, 101, 103].map(say)).toEqual(['لا طلبات', 'طلب واحد', 'طلبان', '3 طلبات', '11 طلبًا', '100 طلب', '101 طلب', '103 طلبات'])
    expect(visible(root(<Counted count={2} noun={order.ar} oneTwo="numeral" />))).toBe('٢ طلب')
  })

  test('TX-29 the same Counted reads as English in an English scope; Arabic forms alone stay Arabic there', () => {
    const say = (n: number) => root(<Counted count={n} noun={order} />, ENGLISH)
    expect([0, 1, 2, 1500].map((n) => say(n).textContent)).toEqual(['No orders', '1 order', '2 orders', '1,500 orders'])
    const arabic = root(<Counted count={3} noun={order.ar} />, ENGLISH)
    expect([arabic.dir, arabic.textContent]).toEqual(['rtl', '3 طلبات'])
  })

  test('TX-30 no value draws the fallback; a bad value is shown as it came and explained once, without breaking the page', () => {
    const { container } = inScope(<p><Num value={null} />|<AmountText value={undefined} fallback="—" />|<DateText value={null} fallback="—" />|<Counted count={null} noun={order} /></p>)
    expect(container.querySelector('p')!.textContent).toBe('|—|—|')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(root(<DateText value="2026-12-23T10:00:00Z" />).outerHTML).toContain('data-invalid')
      expect(root(<DateText value="2026-12-23T10:00:00Z" />).textContent).toBe('2026-12-23T10:00:00Z')
      expect(root(<Num value="12abc" />).textContent).toBe('12abc')
      expect(root(<AmountText value={{ minor: 1.5, currency: 'EGP' }} />).textContent).toBe('{"minor":1.5,"currency":"EGP"}')
      expect(root(<Counted count={-1} noun={order} />).textContent).toBe('-1')
      expect(error.mock.calls.map(([message]) => String(message).match(/^\[hz\] (\w+)/)?.[1])).toEqual(['DateText', 'Num', 'AmountText', 'Counted'])
    } finally {
      error.mockRestore()
    }
  })
})

describe('Text primitives — shared rules', () => {
  test('TX-31 root passthrough: ref, className, style, id, data-* and handlers reach every root; own hooks cannot be clobbered', () => {
    const hostile = { 'data-hz': 'mine', className: 'c', id: 'x', 'data-testid': 'root', style: { opacity: 0.5 } }
    const refs = Array.from({ length: 10 }, () => createRef<never>())
    const items: ReactNode[] = [
      <Text ref={refs[0]} {...hostile}>أ</Text>, <Heading ref={refs[1]} {...hostile}>أ</Heading>, <AutoText ref={refs[2]} {...hostile}>أ</AutoText>,
      <Highlight ref={refs[3]} {...hostile} text="أ" />, <LtrIsland ref={refs[4]} {...hostile}>a</LtrIsland>, <Kbd ref={refs[5]} {...hostile}>K</Kbd>,
      <Num ref={refs[6]} {...hostile} value={1} />, <AmountText ref={refs[7]} {...hostile} value={{ minor: 1, currency: 'EGP' }} />,
      <DateText ref={refs[8]} {...hostile} value="2026-12-23" />, <Counted ref={refs[9]} {...hostile} count={3} noun={order} />,
    ]
    items.forEach((ui, i) => {
      const el = root(ui)
      expect([refs[i]!.current === el, el.className, el.id, el.dataset.testid, el.style.opacity], el.outerHTML).toEqual([true, 'c', 'x', 'root', '0.5'])
      expect(el.dataset.hz).not.toBe('mine')
    })
    const enter = vi.fn()
    fireEvent.pointerEnter(root(<Text truncate onPointerEnter={enter} title="اسمي">أ</Text>))
    expect([enter.mock.calls.length, screen.getByTitle('اسمي').textContent]).toEqual([1, 'أ'])
  })
})

describe('Text primitives — review', () => {
  test('TX-32 groups of Arabic-Indic digits keep their order in Text, AutoText and Highlight, alone, in a sentence and in an English line', () => {
    expect(seen(root(<Text>٠١٠ ١٢٣٤ ٥٦٧٨</Text>))).toBe('٠١٠ ١٢٣٤ ٥٦٧٨')
    expect(seen(root(<AutoText>+٢٠ ١٠ ١٢٣٤ ٥٦٧٨</AutoText>))).toBe('+٢٠ ١٠ ١٢٣٤ ٥٦٧٨')
    expect(seen(root(<Text>هاتف ٠١٠ ١٢٣٤ ٥٦٧٨ للحجز</Text>))).toContain('٠١٠ ١٢٣٤ ٥٦٧٨')
    expect(seen(root(<Text>Call ٠١٠ ١٢٣٤ ٥٦٧٨ now</Text>))).toBe('Call ٠١٠ ١٢٣٤ ٥٦٧٨ now')
    expect(seen(root(<Text localizeNumbers>هاتف 010 1234 5678</Text>)).replace(/\u202f/g, ' ')).toContain('٠١٠ ١٢٣٤ ٥٦٧٨')
    const marked = root(<Highlight text="٠١٠ ١٢٣٤ ٥٦٧٨" query="1234" />)
    expect([seen(marked), marked.querySelector('mark')!.textContent, marked.textContent]).toEqual(['٠١٠ ١٢٣٤ ٥٦٧٨', '١٢٣٤', '٠١٠ ١٢٣٤ ٥٦٧٨'])
  })

  test('TX-33 seeded property (mulberry32 7, 600 cases): a text of digit groups without letters is drawn as written in all three digit systems', () => {
    const random = mulberry32(7)
    const { container, rerender } = render(<Highlight text="" />)
    for (let i = 0; i < 600; i++) {
      const zero = [0x30, 0x660, 0x6f0][i % 3]!
      const digits = () => Array.from({ length: 1 + Math.floor(random() * 4) }, () => String.fromCharCode(zero + Math.floor(random() * 10))).join('')
      let text = random() < 0.3 ? '+' : ''
      for (let g = 0, groups = 1 + Math.floor(random() * 5); g < groups; g++) text += (g ? [' ', '-', ' - ', '\u00a0', '/'][Math.floor(random() * 5)] : '') + digits()
      rerender(<Highlight text={text} />)
      expect([seen(container.firstElementChild!), container.textContent]).toEqual([text, text])
    }
  })

  test('TX-34 a cut text is drawn like the whole one: no part changes side, and the ellipsis stays where the text stops', () => {
    const cut = (text: string, max: number, position?: 'middle' | 'start') => root(<Text truncate={max} truncatePosition={position}>{text}</Text>).querySelector("[data-slot='short']")!
    const doctor = cut('Go C++ سامي الحلبي المحترم', 10)
    expect([doctor.textContent, isolated(doctor), seen(doctor)]).toEqual(['Go C++ سا…', [['ltr', 'Go C++']], '…اس Go C++'])
    expect(seen(cut('+20 10 1234 5678 خدمة العملاء', 17))).toBe('…+20 10 1234 5678')
    expect(seen(cut('شركة International Business Machines للنظم والحلول', 16))).toBe('Internatio… ةكرش')
    expect(isolated(cut('محمد عبد الله International Business', 12, 'middle')).every(([dir]) => dir === 'ltr')).toBe(true)
    const { container, rerender } = render(<i />)
    for (const text of ['Go C++ سامي الحلبي المحترم', 'محمد International Business عبد الله', '٠١٠ ١٢٣٤ ٥٦٧٨ أو 0100', 'انتظر… ثم Next… ثم أكمل']) {
      for (const position of ['end', 'middle', 'start'] as const) {
        for (let max = 1; max < graphemes(text).length; max++) {
          const short = truncate(text, max, { position })
          const gap = gapOf(text, short)
          expect(gap, `${position} ${max}`).not.toBeNull()
          rerender(<i>{bidiContent(text, [], gap).content}</i>)
          expect(container.textContent, `${position} ${max}`).toBe(short)
        }
      }
    }
  })

  test('TX-35 a cut text is announced once: the tooltip is not a second description of the same words', () => {
    inScope(<Heading truncate={5}>محمد عبد الله</Heading>)
    expect(screen.getByRole('heading', { name: 'محمد عبد الله', description: '' })).toBeTruthy()
    cleanup()
    inScope(<Heading truncate={5} title="عنوان مني">محمد عبد الله</Heading>)
    const own = screen.getByRole('heading', { name: 'محمد عبد الله', description: 'عنوان مني' })
    expect(own.querySelector('[title]')).toBeNull()
  })

  test('TX-36 in a path the digits that touch an Arabic name move with it in every digit system, and a bracket pair is never split', () => {
    const names = (path: string) => {
      const island = root(<LtrIsland>{path}</LtrIsland>)
      expect(island.textContent).toBe(path)
      return isolated(island).map(([, text]) => text)
    }
    for (const two of ['2', '٢', '۲']) expect(names(`/home/صور${two}/ملف${two}.txt`)).toEqual([`صور${two}`, `ملف${two}`])
    expect(names('صورة (نسخة).jpg')).toEqual(['صورة (نسخة)'])
    expect(names('(نسخة) صورة [نهائي].jpg')).toEqual(['(نسخة) صورة [نهائي]'])
    expect(names('ملف (1).pdf')).toEqual(['ملف'])
    expect(names('INV2026-فرع')).toEqual(['فرع'])
    expect(seen(root(<LtrIsland>صورة (نسخة).jpg</LtrIsland>))).toBe('(ةخسن) ةروص.jpg')
  })

  test('TX-37 a shortcut written in pieces is the same shortcut', () => {
    const mod = 'Ctrl'
    const keys = (ui: ReactNode) => [...render(ui).container.querySelectorAll("[data-slot='key']")].map((k) => k.textContent)
    for (const ui of [<Kbd>{mod}+K</Kbd>, <Kbd>{mod}+{'K'}</Kbd>, <Kbd>Ctrl+{'K'}</Kbd>]) expect(keys(ui)).toEqual(['Ctrl', 'K'])
    expect(keys(<Kbd>{['Shift', '+']}</Kbd>)).toEqual(['Shift', '+'])
  })

  test('TX-38 many matches in a long text cost about one pass: 60,000 characters and 12,000 ranges in under 2 s', () => {
    const text = 'مُحمد علي سامي '.repeat(4000)
    const ranges = Array.from({ length: 12000 }, (_, i) => [i * 5, i * 5 + 1] as const)
    const start = performance.now()
    const out = normalizeRanges(text, ranges)
    expect(performance.now() - start).toBeLessThan(2000)
    expect(out.length).toBeGreaterThan(8000)
  })

  test('TX-44 a clamped paragraph in the other direction leaves room for its ellipsis on the interface’s side; others do not', () => {
    const room = (ui: ReactNode, selection?: ScopeSelection) => root(ui, selection).style.getPropertyValue('--_overhang')
    const [arabic, english] = [<Text lines={2}>يُرسل النظام تذكيرًا</Text>, <Text lines={2}>The system reminds everyone.</Text>]
    expect([room(english), room(arabic), room(english, ENGLISH), room(arabic, ENGLISH), room(english, { ...DEFAULT_SELECTION, mixedScriptAlignment: 'content' })]).toEqual(['1em', '', '', '1em', ''])
    expect(recipe).toMatch(/margin-inline-end: calc\(var\(--_overhang\) \* -1\);\s*padding-inline-end: var\(--_overhang\)/)
  })

  test('TX-39 Text as a label names its control; a negative count is refused in English as in Arabic', () => {
    inScope(<><Text as="label" htmlFor="qty">الكمية</Text><input id="qty" /></>)
    expect(screen.getByRole('textbox', { name: 'الكمية' }).id).toBe('qty')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const bad = root(<Counted count={-2} noun={order} />, ENGLISH)
      expect([bad.textContent, bad.hasAttribute('data-invalid'), error.mock.calls.length]).toEqual(['-2', true, 1])
    } finally {
      error.mockRestore()
    }
  })
})

const Sample = () => (
  <>
    <Text>اشتراك Pro، هاتف +20 10 1234 5678.</Text>
    <Text as="span" size="sm" weight="medium" tone="muted" truncate>Ready to ship.</Text>
    <Text size="lg" weight="strong" tone="accent" lines={2}>إِنَّ الحِسَابَ</Text>
    <Text tone="danger" truncate={5}>محمد عبد الله</Text>
    <Heading level={1} truncate={4}>مرحبًا بكم</Heading>
    <Heading size="sm" weight="medium" tone="muted" truncate>Title</Heading>
    <Heading size="lg" weight="regular" tone="accent" lines={3}>عنوان</Heading>
    <AutoText>أحمد Khaled</AutoText>
    <Highlight text="محمد Mohamed" ranges={[[0, 9]]} />
    <LtrIsland mono wrap>/home/صور</LtrIsland>
    <Kbd>Ctrl+K</Kbd>
    <Num value={-3} />
    <AmountText value={{ minor: 150050, currency: 'EGP' }} currencyDisplay="none" />
    <DateText value="2026-12-23" />
    <Counted count={3} noun={order.ar} />
  </>
)
const CONTRACTS = Object.entries(family).filter(([name]) => name.endsWith('_CONTRACT')).map(([, contract]) => contract as AtomContract)

describe('Text primitives — gates', () => {
  test('TX-40 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=text', 'data-hz=heading', 'data-truncate=characters', 'data-tashkeel=full', 'data-slot=mark', 'aria-hidden=true', 'data-hz=date-text']) expect(shape, hook).toContain(hook)
  })

  test('TX-41 the recipe reads only its tokens, breaks no Arabic joining, and every line height clears the interface fonts', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'text', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/\b(left|right)\s*:|letter-spacing|word-break|overflow:\s*(clip|scroll)/)
    const mark = recipe.match(/\[data-slot='mark'\] \{([^}]*)\}/)![1]!
    expect(mark).not.toMatch(/border|font|inline-block/)

    const highest = (tashkeel: 'none' | 'sparse' | 'full', lines: 'single' | 'multi') => Math.max(...['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'].map((font) => safeLineHeight(font, { tashkeel, lines })))
    const leading = (selector: string) => Number(recipe.slice(recipe.indexOf(selector)).match(/--_leading: ([\d.]+)/)![1])
    expect(leading("[data-hz='text'],\n  [data-hz='heading'] {")).toBeGreaterThanOrEqual(Math.max(highest('none', 'single'), highest('none', 'multi')))
    expect(leading("[data-hz='heading'] { --_leading")).toBeGreaterThanOrEqual(highest('none', 'multi'))
    expect(leading("[data-tashkeel='some']")).toBeGreaterThanOrEqual(highest('sparse', 'multi'))
    expect(leading("[data-tashkeel='full']")).toBeGreaterThanOrEqual(highest('full', 'multi'))
    expect(leading("[data-hz='heading'][data-truncate='lines'] {")).toBeGreaterThanOrEqual(highest('none', 'single'))
    expect(leading("[data-truncate='lines'][data-tashkeel]")).toBeGreaterThanOrEqual(highest('full', 'single'))
  })

  test('TX-42 each contract’s anatomy is exactly its rendered slots, its variants have selectors and its tests exist', () => {
    const { container } = inScope(<Sample />)
    expect(CONTRACTS).toHaveLength(10)
    const source = readStyles('@hayzo/styles/components/text/text.css')
    for (const contract of CONTRACTS) {
      const hz = contract.id.replace('atomic.', '')
      expectContractMatchesDom(contract, container.querySelectorAll(`[data-hz='${hz}']`))
      expect(contract.recipe).toBe('components/text/text.css')
      for (const [axis, values] of Object.entries(contract.variants)) {
        // The default value of an axis needs no selector; every value is still rendered by the component.
        const styled = values.filter((v) => source.includes(`[data-hz='${hz}'][data-${axis}='${v}']`))
        expect(styled.length, `${contract.id} ${axis}`).toBeGreaterThanOrEqual(values.length - 1)
      }
      expect(contract.tests.every((id) => /^TX-\d\d$/.test(id))).toBe(true)
    }
  })

  test('TX-43 every text colour of the recipe has 4.5:1 and every boundary 3:1, on the page, in light and dark', () => {
    for (const { variables, selection } of resolveWithComponentLayer(layer)) {
      const color = (name: string) => variables[`--hz-${name}`]!
      const ratio = (a: string, b: string) => contrastRatio(color(a), color(b))
      const pages = ['color-surface-canvas', 'color-surface-raised']
      for (const page of pages) {
        for (const tone of ['neutral', 'muted', 'accent', 'danger']) expect(ratio(`component-text-color-${tone}`, page), `${tone} ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(4.5)
        for (const boundary of ['key-border-color', 'mark-line-color']) expect(ratio(`component-text-${boundary}`, page), boundary).toBeGreaterThanOrEqual(3)
      }
      expect(ratio('component-text-mark-color', 'component-text-mark-background')).toBeGreaterThanOrEqual(4.5)
      expect(ratio('component-text-key-color', 'component-text-key-background')).toBeGreaterThanOrEqual(4.5)
    }
  })
})
