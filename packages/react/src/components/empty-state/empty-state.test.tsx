// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { checkContrast, PAGE } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/empty-state'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { Button } from '../button'
import { EMPTY_STATE_CONTRACT, EmptyState } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/empty-state/empty-state.css')
const root = () => document.querySelector<HTMLElement>("[data-hz='empty-state']")!
const slot = (name: string) => root().querySelector(`[data-slot='${name}']`)

describe('EmptyState — behaviour', () => {
  test('ES-01 README snippet: title, description and one working action, in reading order', () => {
    const onPress = vi.fn()
    inScope(<EmptyState title="لا توجد فواتير بعد" description="ستظهر هنا أول فاتورة تُصدرها." action={<Button onPress={onPress}>إنشاء فاتورة</Button>} />)
    expect([...root().children].map((el) => el.getAttribute('data-slot'))).toEqual(['icon', 'title', 'description', 'action'])
    fireEvent.click(screen.getByRole('button', { name: 'إنشاء فاتورة' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect([slot('title')!.tagName, slot('icon')!.getAttribute('aria-hidden'), root().hasAttribute('role')]).toEqual(['P', 'true', false])
  })

  test('ES-02 "nothing yet" and "nothing matches" have different built-in words in Arabic and English, and only the second is announced', () => {
    inScope(<EmptyState />)
    expect([slot('title')!.textContent, slot('description')]).toEqual(['لا يوجد شيء هنا بعد', null])
    cleanup()
    inScope(<EmptyState reason="no-results" />)
    expect([screen.getByRole('status'), slot('title')!.textContent]).toEqual([root(), 'لا توجد نتائج مطابقة'])
    expect(slot('description')!.textContent).toMatch(/عوامل التصفية/)
    cleanup()
    inScope(<EmptyState reason="no-results" />, { language: 'en' })
    expect([slot('title')!.textContent, slot('description')!.textContent]).toEqual(['No matching results', 'Try different words or remove some filters.'])
  })

  test('ES-03 a title of your own is not followed by the built-in explanation, and labels change the built-in words', () => {
    inScope(<EmptyState reason="no-results" title="لا فاتورة بهذا الرقم" />)
    expect(slot('description')).toBeNull()
    cleanup()
    inScope(<EmptyState labels={{ emptyTitle: 'السلة فارغة', emptyDescription: 'أضف صنفًا' }} />)
    expect([slot('title')!.textContent, slot('description')!.textContent]).toEqual(['السلة فارغة', 'أضف صنفًا'])
  })

  test('ES-04 headingLevel puts the title in the page outline; mixed text is isolated', () => {
    inScope(<EmptyState headingLevel={3} title="لا ملفات PDF بعد" />)
    expect(screen.getByRole('heading', { level: 3, name: 'لا ملفات PDF بعد' }).querySelector('bdi bdi')!.textContent).toBe('PDF')
  })

  test('ES-05 icon replaces or removes the drawing; ref and DOM attributes reach the root', () => {
    const ref = createRef<HTMLDivElement>()
    inScope(<EmptyState ref={ref} icon={<b>٠</b>} id="none" className="host" {...{ 'data-hz': 'mine' }} />)
    expect([ref.current, root().id, root().className, slot('icon')!.innerHTML]).toEqual([root(), 'none', 'host', '<b>٠</b>'])
    cleanup()
    inScope(<EmptyState icon={null} />)
    expect(slot('icon')).toBeNull()
  })
})

describe('EmptyState — gates', () => {
  const Sample = () => <><EmptyState title="لا شيء" description="بعد" action={<Button>إضافة</Button>} /><EmptyState reason="no-results" /></>
  test('ES-06 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectIdenticalBehaviorDom(<Sample />)).toContain('data-reason=no-results')
  })

  test('ES-07 the recipe reads every empty-state token and nothing else, is logical, leaves room for tashkeel and passes contrast', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'empty-state', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b|letter-spacing|\d(px|rem)\b/)
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) expect(Number(/line-height: ([\d.]+)/.exec(recipe)![1]), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
    const pairs = ['foreground', 'muted'].map((name) => ({ use: 'text' as const, foreground: `component.empty-state.${name}`, backgrounds: PAGE }))
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent: [], uncomputable: [] })
  })

  test('ES-08 the contract anatomy is exactly the rendered slots, and every slot has a selector', () => {
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(EMPTY_STATE_CONTRACT, container.querySelectorAll("[data-hz='empty-state']"))
    for (const name of EMPTY_STATE_CONTRACT.anatomy.slice(1)) expect(recipe).toContain(`[data-slot='${name}']`)
  })
})
