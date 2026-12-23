// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { layer } from '@hayzo/styles/components/icon'
import { DEFAULT_SELECTION, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { ICON_CONTRACT, ICON_NAMES, ICONS, Icon, type IconName } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/icon/icon.css')
const ENGLISH = { ...DEFAULT_SELECTION, language: 'en' as const }
const FLIP = 'matrix(-1 0 0 1 24 0)'
const draw = (ui: React.ReactNode, selection = DEFAULT_SELECTION as Parameters<typeof inScope>[1]) => {
  cleanup()
  return inScope(ui, selection).container.querySelector('svg')!
}
const flipped = (svg: SVGElement) => svg.firstElementChild!.getAttribute('transform')

describe('Icon — behaviour', () => {
  test('IC-01 README snippet: a directional icon points along the reading direction with nothing to configure', () => {
    expect(flipped(draw(<Icon name="chevron-end" />))).toBe(FLIP)
    expect(flipped(draw(<Icon name="chevron-end" />, ENGLISH))).toBeNull()
  })

  test('IC-02 what never flips stays the same drawing in both directions', () => {
    for (const name of ['clock', 'check', 'search', 'edit', 'refresh', 'barcode', 'cash', 'phone', 'cart'] as const) {
      const [rtl, ltr] = [draw(<Icon name={name} />).outerHTML, draw(<Icon name={name} />, ENGLISH).outerHTML]
      expect(rtl, name).toBe(ltr)
    }
  })

  test('IC-03 decorative by default; named and exposed as an image when it has a label', () => {
    const plain = draw(<Icon name="lock" />)
    expect([plain.getAttribute('aria-hidden'), plain.hasAttribute('role'), plain.getAttribute('focusable')]).toEqual(['true', false, 'false'])
    inScope(<Icon name="lock" label="مقفل" />)
    expect(screen.getByRole('img', { name: 'مقفل' }).hasAttribute('aria-hidden')).toBe(false)
    expect(draw(<Icon name="lock" label=" " />).getAttribute('aria-hidden')).toBe('true')
  })

  test('IC-04 your own drawing uses the same grid and flips only when you say so', () => {
    const arrow = <path d="M4 12h16" data-mine="" />
    expect(flipped(draw(<Icon>{arrow}</Icon>))).toBeNull()
    const mine = draw(<Icon mirror="auto">{arrow}</Icon>)
    expect([flipped(mine), mine.getAttribute('viewBox'), mine.querySelectorAll('[data-mine]').length]).toEqual([FLIP, '0 0 24 24', 1])
    expect(flipped(draw(<Icon name="chevron-end" mirror="never" />))).toBeNull()
  })

  test('IC-05 root passthrough: ref, style, id and data-* reach the svg; CSS transform stays free; own hooks cannot be clobbered', () => {
    const ref = createRef<SVGSVGElement>()
    const hostile = { 'data-hz': 'mine', 'data-mirror': 'never', focusable: 'true' as const }
    const svg = draw(<Icon ref={ref} name="undo" id="i" className="c" style={{ transform: 'rotate(90deg)' }} {...hostile} />)
    expect(ref.current).toBe(svg)
    expect([svg.id, svg.getAttribute('class'), svg.style.transform, svg.dataset.hz, svg.dataset.mirror, svg.getAttribute('focusable')]).toEqual(['i', 'c', 'rotate(90deg)', 'icon', 'auto', 'false'])
  })

  test('IC-06 a name that is not in the set (from data) draws an empty box instead of failing', () => {
    for (const name of ['nope', 'constructor', '__proto__']) expect(draw(<Icon name={name as IconName} />).querySelectorAll('path')).toHaveLength(0)
  })
})

describe('Icon — review', () => {
  test('IC-11 aria-label and aria-labelledby name the icon like label does, instead of being dropped', () => {
    inScope(<><Icon name="lock" aria-label="مقفل" /><b id="t">مؤرشف</b><Icon name="receipt" aria-labelledby="t" /></>)
    for (const name of ['مقفل', 'مؤرشف']) expect(screen.getByRole('img', { name }).hasAttribute('aria-hidden')).toBe(false)
    const own = draw(<Icon name="lock" label="مقفل" aria-label="mine" />)
    expect(own.getAttribute('aria-label')).toBe('مقفل')
    expect(draw(<Icon name="lock" aria-label="" />).getAttribute('aria-hidden')).toBe('true')
  })
})

describe('Icon — the set', () => {
  test('IC-07 every icon states a rule and a reason, and directional names always flip', () => {
    expect(ICON_NAMES.length).toBeGreaterThanOrEqual(40)
    for (const name of ICON_NAMES) {
      const { rule, reason, mirror } = ICONS[name]
      expect([/^[a-z-]+$/.test(rule), reason.length > 10], name).toEqual([true, true])
      if (/-(start|end)$/.test(name)) expect(mirror, name).toBe('auto')
      if (/-(up|down)$/.test(name)) expect(mirror, name).toBe('never')
      expect(name, 'names say start and end, not a physical side').not.toMatch(/left|right/)
    }
    expect(ICON_NAMES.filter((n) => ICONS[n].mirror === 'auto').sort()).toEqual(['arrow-end', 'arrow-start', 'chevron-end', 'chevron-start', 'external-link', 'receipt', 'redo', 'reply', 'sort', 'undo'])
  })

  test('IC-08 every drawing is different, not empty, made of path commands only and stays inside the 24 grid', () => {
    const seen = new Set<string>()
    for (const name of ICON_NAMES) {
      const { d, dots = '' } = ICONS[name]
      const path = d + dots
      expect(path, name).toMatch(/^M[\d\sMmLlHhVvCcSsAaZz.,-]+$/)
      expect(seen.has(path), name).toBe(false)
      seen.add(path)
      for (const [, x, y] of path.matchAll(/[ML]\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/g)) for (const v of [Number(x), Number(y)]) expect(v >= 2.5 && v <= 21.5, `${name} ${v}`).toBe(true)
    }
  })
})

describe('Icon — gates', () => {
  const Sample = () => (
    <>
      <Icon name="chevron-end" />
      <Icon name="lock" label="مقفل" size="sm" />
      <Icon name="more" size="md" />
      <Icon mirror="auto" size="lg"><path d="M4 12h16" /></Icon>
    </>
  )
  test('IC-09 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectIdenticalBehaviorDom(<Sample />)).toContain('data-mirror=auto')
  })

  test('IC-10 the recipe reads only its tokens and no colour, and the contract matches the DOM', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'icon', layer)).toEqual(['--hz-component-icon-size', '--hz-component-icon-title-size'])
    expect(expectTokenNamesFollowOwnership(layer).byContext).toHaveLength(2)
    expect(recipe).not.toMatch(/\b(left|right)\b|(^|\s)color\s*:/)
    const { container } = inScope(<Sample />)
    expect(expectContractMatchesDom(ICON_CONTRACT, container.querySelectorAll("[data-hz='icon']"))).toEqual([])
    for (const size of ICON_CONTRACT.variants.size!) expect(recipe).toContain(`[data-size='${size}']`)
  })
})
