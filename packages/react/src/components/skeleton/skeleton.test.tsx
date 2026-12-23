// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { layer } from '@hayzo/styles/components/skeleton'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { SKELETON_CONTRACT, Skeleton } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/skeleton/skeleton.css')
const css = recipe.replace(/\/\*[\s\S]*?\*\//g, '')
const roots = () => [...document.querySelectorAll<HTMLElement>("[data-hz='skeleton']")]
const bones = (root: Element) => [...root.querySelectorAll<HTMLElement>("[data-slot='bone']")]

describe('Skeleton — behaviour', () => {
  test('SK-01 README snippet: <Skeleton /> alone is one line of text, hidden from assistive technology', () => {
    inScope(<Skeleton />)
    const [root] = roots()
    expect([root!.dataset.shape, root!.getAttribute('aria-hidden'), root!.hasAttribute('role'), bones(root!).length, root!.textContent]).toEqual(['text', 'true', false, 1, ''])
  })

  test('SK-02 lines: one bone each and only the last of several is short; a broken number is one line', () => {
    inScope(<><Skeleton lines={3} /><Skeleton lines={1} /><Skeleton lines={0} /><Skeleton lines={Number.NaN} /><Skeleton shape="block" lines={4} /></>)
    expect(roots().map((root) => bones(root).map((bone) => bone.hasAttribute('data-last')))).toEqual([[false, false, true], [false], [false], [false], [false]])
  })

  test('SK-03 label announces the loading once: the built-in words in both languages, or your own', () => {
    inScope(<><Skeleton lines={2} label /><Skeleton label="جارٍ تحميل الطلبات" /><Skeleton label={false} /></>)
    expect(screen.getAllByRole('status').map((el) => el.textContent)).toEqual(['جارٍ التحميل', 'جارٍ تحميل الطلبات'])
    expect(roots()[0]!.hasAttribute('aria-hidden')).toBe(false)
    expect(bones(roots()[0]!).every((bone) => bone.getAttribute('aria-hidden') === 'true')).toBe(true)
    cleanup()
    inScope(<Skeleton label />, { language: 'en' })
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })

  test('SK-04 width and height are logical inline sizes, a text height is the height of each line, and the caller’s style is kept', () => {
    inScope(<><Skeleton shape="block" width={120} height="4em" style={{ marginBlock: 8 }} /><Skeleton lines={2} height={20} width="50%" /></>)
    const [block, lines] = roots()
    expect([block!.style.inlineSize, block!.style.blockSize, block!.style.marginBlock]).toEqual(['120px', '4em', '8px'])
    expect([lines!.style.inlineSize, lines!.style.blockSize, ...bones(lines!).map((bone) => bone.style.blockSize)]).toEqual(['50%', '', '20px', '20px'])
  })

  test('SK-09 a circle given one size is a circle of that size, and an ellipse only when both are given', () => {
    inScope(<><Skeleton shape="circle" width={64} /><Skeleton shape="circle" height="3em" /><Skeleton shape="circle" width={64} height={32} /><Skeleton shape="circle" /></>)
    expect(roots().map((root) => [root.style.inlineSize, root.style.blockSize])).toEqual([['64px', '64px'], ['3em', '3em'], ['64px', '32px'], ['', '']])
  })

  test('SK-05 ref and DOM attributes reach the root; its own hooks survive', () => {
    const ref = createRef<HTMLDivElement>()
    inScope(<Skeleton ref={ref} id="k" className="host" {...{ 'data-shape': 'mine' }} />)
    expect([ref.current!.id, ref.current!.className, ref.current!.dataset.shape]).toEqual(['k', 'host', 'text'])
  })
})

describe('Skeleton — gates', () => {
  const Sample = () => <><Skeleton lines={3} label /><Skeleton shape="block" /><Skeleton shape="circle" /></>
  test('SK-06 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectIdenticalBehaviorDom(<Sample />)).toContain('data-shape=circle')
  })

  test('SK-07 the recipe reads every skeleton token and nothing else; the highlight exists only without a reduced-motion request, crosses in the reading direction, and forced colours keep the shape', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'skeleton', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(css.indexOf('animation:')).toBeGreaterThan(css.indexOf('@media (prefers-reduced-motion: no-preference)'))
    expect(css.match(/animation:/g)).toHaveLength(1)
    expect(css).toMatch(/\[data-motion='reduced'\] \[data-hz='skeleton'\] > \[data-slot='bone'\]::after \{ content: none; \}/)
    expect(css).toMatch(/:dir\(rtl\)[^{]*\{ --_from: translateX\(100%\); --_to: translateX\(-100%\); \}/)
    expect(css).toMatch(/@media \(forced-colors: active\) \{[^}]*border:/)
    expect(css).not.toMatch(/\b(left|right)\b|\d(px|rem)\b/)
  })

  test('SK-08 the contract anatomy is exactly the rendered slots, and every shape has a selector', () => {
    inScope(<Sample />)
    expect(expectContractMatchesDom(SKELETON_CONTRACT, roots())).toEqual(['bone', 'label'])
    for (const shape of SKELETON_CONTRACT.variants.shape!) expect(recipe).toContain(`[data-shape='${shape}']`)
  })
})
