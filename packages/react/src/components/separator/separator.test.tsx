// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { layer } from '@hayzo/styles/components/separator'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { SEPARATOR_CONTRACT, Separator } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/separator/separator.css')

describe('Separator — behaviour', () => {
  test('SEP-01 README snippet: <Separator /> alone is a horizontal separator with nothing to configure', () => {
    inScope(<Separator />)
    const separator = screen.getByRole('separator')
    expect([separator.tagName, separator.getAttribute('data-hz'), separator.getAttribute('data-orientation')]).toEqual(['DIV', 'separator', 'horizontal'])
    expect(separator.hasAttribute('aria-orientation')).toBe(false) // horizontal is the role's default
    expect(separator.hasAttribute('dir')).toBe(false)
    expect(separator.childElementCount).toBe(0)
  })

  test('SEP-02 vertical announces its orientation; decorative is hidden as a separator and drops the ARIA', () => {
    inScope(<Separator orientation="vertical" />)
    expect(screen.getByRole('separator').getAttribute('aria-orientation')).toBe('vertical')
    cleanup()
    const { container } = inScope(<Separator orientation="vertical" decorative label="أو" />)
    expect(screen.queryByRole('separator')).toBeNull()
    const root = container.querySelector("[data-hz='separator']")!
    expect([root.getAttribute('role'), root.hasAttribute('aria-orientation'), root.hasAttribute('aria-labelledby'), root.getAttribute('data-orientation')]).toEqual(['none', false, false, 'vertical'])
    expect(root.textContent).toBe('أو') // the label stays readable as plain text
  })

  test('SEP-03 a label names the separator (aria-labelledby) and a mixed-script string is bidi-isolated without any prop', () => {
    inScope(<Separator label="أو OR" />)
    const separator = screen.getByRole('separator', { name: 'أو OR' })
    const label = separator.querySelector("[data-slot='label']")!
    expect(separator.getAttribute('aria-labelledby')).toBe(label.id)
    expect(separator.hasAttribute('data-labelled')).toBe(true)
    expect([...label.querySelectorAll('bdi bdi')].map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['ltr', 'OR']])
    cleanup()
    // Tashkeel and Arabic-Indic digits are Arabic text: one run, nothing isolated. A node label is rendered as given.
    inScope(
      <>
        <Separator label="اليَوْم ١٢" />
        <Separator label={<b>٣ رسائل</b>} />
        <Separator label="" />
      </>,
    )
    const [plain, node, empty] = screen.getAllByRole('separator')
    expect(plain!.querySelectorAll('bdi bdi')).toHaveLength(0)
    expect(plain!.textContent).toBe('اليَوْم ١٢')
    expect(node!.querySelector("[data-slot='label'] > b")?.textContent).toBe('٣ رسائل')
    expect([empty!.hasAttribute('data-labelled'), empty!.hasAttribute('aria-labelledby'), empty!.childElementCount]).toEqual([false, false, 0])
  })

  test('SEP-04 root passthrough: ref, className, style, id, data-* and aria-label reach the root; own hooks and role cannot be clobbered', () => {
    const ref = createRef<HTMLDivElement>()
    const hostile = { 'data-hz': 'mine', 'data-labelled': '', role: 'button' }
    inScope(<Separator ref={ref} className="my-4" style={{ marginBlock: 8 }} id="between" data-testid="sep" aria-label="نهاية القائمة" {...hostile} />)
    const separator = screen.getByRole('separator', { name: 'نهاية القائمة' })
    expect(ref.current).toBe(separator)
    expect([separator.className, separator.style.marginBlock, separator.id, separator.getAttribute('data-testid')]).toEqual(['my-4', '8px', 'between', 'sep'])
    expect([separator.getAttribute('data-hz'), separator.hasAttribute('data-labelled')]).toEqual(['separator', false])
  })

  test('SEP-08 outside an ExperienceScope it fails with the reason, not silently unstyled', () => {
    const error = console.error
    console.error = () => {}
    try {
      expect(() => inScope(<></>).rerender(<Separator />)).toThrow(/ExperienceScope/)
    } finally {
      console.error = error
    }
  })
})

describe('Separator — gates', () => {
  const Sample = () => (
    <>
      <Separator />
      <Separator orientation="vertical" />
      <Separator label="أو" />
      <Separator orientation="vertical" label="OR" decorative />
    </>
  )

  test('SEP-05 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=separator', 'data-orientation=vertical', 'data-labelled=', 'role=none', 'aria-orientation=vertical', 'aria-labelledby=#', 'data-slot=label']) expect(shape, hook).toContain(hook)
  })

  test('SEP-06 separator.css is layered, colour-free and reads only separator tokens; the unregistered layer resolves in every selection and follows the naming rule', () => {
    expect(layer.id).toBe('hz-components-separator')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'separator', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    const { byContext } = expectTokenNamesFollowOwnership(layer)
    expect(byContext).toEqual(['--hz-component-separator-gap', '--hz-component-separator-label-size'])
    // The line follows the visual system's border weight and the brand's border colour, whatever the context.
    for (const { variables, selection } of resolveWithComponentLayer(layer)) {
      expect(variables['--hz-component-separator-thickness'], JSON.stringify(selection)).toBe(variables['--hz-shape-border-width'])
      expect(variables['--hz-component-separator-color'], JSON.stringify(selection)).toBe(variables['--hz-color-border-default'])
    }
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })

  test('SEP-07 the contract anatomy is exactly the rendered slots, and every slot and variant value has a selector in the recipe', () => {
    const { container } = inScope(<Sample />)
    expect(expectContractMatchesDom(SEPARATOR_CONTRACT, container.querySelectorAll("[data-hz='separator']"))).toEqual(['label'])
    for (const slot of SEPARATOR_CONTRACT.anatomy.filter((s) => s !== 'root')) expect(recipe).toContain(`[data-slot='${slot}']`)
    for (const [axis, values] of Object.entries(SEPARATOR_CONTRACT.variants)) for (const value of values) expect(recipe).toContain(`[data-${axis}='${value}']`)
    expect(SEPARATOR_CONTRACT.tests.every((id) => /^SEP-\d\d$/.test(id))).toBe(true)
  })
})
