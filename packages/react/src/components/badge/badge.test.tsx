// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { checkContrast, PAGE } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/badge'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { Button } from '../button'
import { BADGE_CONTRACT, Badge, BadgeAnchor, formatBadgeCount } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/badge/badge.css')
const badges = () => [...document.querySelectorAll<HTMLElement>("[data-hz='badge']")]
const slot = (root: Element, name: string) => root.querySelector<HTMLElement>(`[data-slot='${name}']`)
const MESSAGES = { one: 'رسالة واحدة', two: 'رسالتان', few: 'رسائل', many: 'رسالةً', other: 'رسالة' }

describe('Badge — behaviour', () => {
  test('BG-01 README snippets: a status word, and «٩٩+» with the plus inside one left-to-right unit', () => {
    inScope(<><Badge tone="success">مدفوعة</Badge><Badge count={120} /></>)
    const [status, count] = badges()
    expect([slot(status!, 'label')!.textContent, status!.dataset.kind, status!.dataset.variant]).toEqual(['مدفوعة', 'text', 'soft'])
    expect(slot(count!, 'count')!.outerHTML).toBe('<bdi data-slot="count" dir="ltr" aria-hidden="true">٩٩+</bdi>')
    expect([count!.dataset.kind, count!.dataset.variant, count!.dataset.tone]).toEqual(['count', 'solid', 'danger'])
  })

  test('BG-02 a count follows the numerals and not the language, up to a limit you choose', () => {
    const shown = (ui: React.ReactNode, selection = {}) => {
      inScope(ui, selection)
      const out = badges().map((b) => slot(b, 'count')!.textContent)
      cleanup()
      return out
    }
    expect(shown(<><Badge count={99} /><Badge count={100} /><Badge count={10} max={9} /><Badge count={1250} max={null} /></>)).toEqual(['٩٩', '٩٩+', '٩+', '١\u202f٢٥٠'])
    expect(shown(<Badge count={120} />, { language: 'ar', numerals: 'latn' })).toEqual(['99+'])
    expect(shown(<Badge count={120} />, { language: 'en' })).toEqual(['99+'])
  })

  test('BG-03 assistive technology hears the exact count with its noun: the six Arabic forms, or the two English ones', () => {
    const spoken = (n: number) => formatBadgeCount(n, { noun: MESSAGES, numerals: 'arab' }).spoken
    expect([1, 2, 3, 11, 100, 103, 120].map(spoken)).toEqual(['رسالة واحدة', 'رسالتان', '٣ رسائل', '١١ رسالةً', '١٠٠ رسالة', '١٠٣ رسائل', '١٢٠ رسالةً'])
    const en = { one: 'message', other: 'messages' }
    expect([1, 2, 120].map((n) => formatBadgeCount(n, { noun: en }).spoken)).toEqual(['1 message', '2 messages', '120 messages'])
    inScope(<Badge count={120} noun={MESSAGES} />)
    expect([slot(badges()[0]!, 'spoken')!.textContent, slot(badges()[0]!, 'count')!.getAttribute('aria-hidden')]).toEqual(['١٢٠ رسالةً', 'true'])
  })

  test('BG-04 nothing to count shows nothing: 0, null, negative and broken numbers; 0 only on request', () => {
    inScope(<><Badge count={0} /><Badge count={null} /><Badge count={-3} /><Badge count={Number.NaN} /><Badge count={0.4} /></>)
    expect(badges()).toHaveLength(0)
    cleanup()
    inScope(<Badge count={0} showZero />)
    expect(slot(badges()[0]!, 'count')!.textContent).toBe('٠')
  })

  test('BG-12 very large counts and unusual limits are written without exponents and never throw', () => {
    const read = (n: number, max?: number | null) => formatBadgeCount(n, { max }).text
    expect([read(1e21), read(Number.MAX_SAFE_INTEGER), read(5, 0), read(5, -3), read(1.9)]).toEqual(['99+', '99+', '0+', '0+', '1'])
    expect(read(1e21, null)).not.toMatch(/e/)
    expect(read(5, Number.NaN)).toBe('5')
  })

  test('BG-05 the four status tones carry their own icon; neutral and accent none; icon replaces or removes it', () => {
    inScope(<>{(['neutral', 'accent', 'info', 'success', 'warning', 'danger'] as const).map((tone) => <Badge key={tone} tone={tone}>حالة</Badge>)}<Badge tone="danger" icon={null}>حالة</Badge><Badge icon={<b>•</b>}>حالة</Badge></>)
    expect(badges().map((b) => slot(b, 'icon') !== null)).toEqual([false, false, true, true, true, true, false, true])
    expect(new Set(badges().slice(2, 6).map((b) => slot(b, 'icon')!.innerHTML)).size).toBe(4)
  })

  test('BG-06 BadgeAnchor keeps the badge outside the button’s name and readable after it', () => {
    inScope(<BadgeAnchor badge={<Badge count={3} noun={MESSAGES} />}><Button>الرسائل</Button></BadgeAnchor>)
    const button = screen.getByRole('button', { name: 'الرسائل' })
    expect(button.compareDocumentPosition(badges()[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(recipe).toMatch(/> \[data-slot='corner'\] \{[^}]*inset-inline-end: 0/)
  })

  test('BG-07 mixed text is isolated; ref and DOM attributes reach the root; its own hooks survive', () => {
    const ref = createRef<HTMLSpanElement>()
    inScope(<Badge ref={ref} id="b" className="host" {...{ 'data-kind': 'mine' }}>عميل VIP</Badge>)
    expect([ref.current!.id, ref.current!.className, ref.current!.dataset.kind, ref.current!.querySelector('bdi bdi')!.textContent]).toEqual(['b', 'host', 'text', 'VIP'])
  })
})

describe('Badge — gates', () => {
  const Sample = () => <><Badge tone="warning" variant="outline">متأخرة</Badge><Badge count={120} /><Badge count={3} variant="soft" tone="accent" /></>
  test('BG-08 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectIdenticalBehaviorDom(<Sample />)).toContain('data-kind=count')
  })

  test('BG-09 the recipe reads every badge token and nothing else, and never cuts Arabic on the block axis', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'badge', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const css = recipe.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/\b(left|right)\b|letter-spacing|overflow: hidden|\d(px|rem)\b/)
    expect(css).toMatch(/overflow-x: clip; overflow-y: visible; text-overflow: ellipsis/)
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) expect(Number(/line-height: ([\d.]+)/.exec(css)![1]), font).toBeGreaterThanOrEqual(safeLineHeight(font))
  })

  test('BG-10 text contrast of every tone in every variant, light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const b = 'component.badge'
    const pairs = (['neutral', 'accent', 'info', 'success', 'warning', 'danger'] as const).flatMap((tone) => [
      { use: 'text' as const, foreground: `${b}.${tone}.color`, backgrounds: [`${b}.${tone}.background`, `${b}.surface`] },
      { use: 'text' as const, foreground: `${b}.${tone}.on-solid`, backgrounds: [`${b}.${tone}.color`] },
      { use: 'ui' as const, foreground: `${b}.${tone}.color`, backgrounds: PAGE },
    ]).concat([{ use: 'ui' as const, foreground: `${b}.border-color`, backgrounds: PAGE }] as never)
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent: [], uncomputable: [] })
  })

  test('BG-11 the contract anatomy is exactly the rendered slots, and every tone and variant has a selector', () => {
    inScope(<Sample />)
    expectContractMatchesDom(BADGE_CONTRACT, badges())
    for (const [axis, values] of Object.entries(BADGE_CONTRACT.variants)) for (const value of values) expect(recipe).toContain(`[data-${axis}='${value}']`)
  })
})
