// @vitest-environment jsdom
// What a component contains is not its own to style: no recipe may reach into another component placed inside it,
// neither through a slot name both use nor through a private variable that is inherited.
import { cleanup, screen } from '@testing-library/react'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { inScope } from '../testing'
import * as H from '../index'

afterEach(cleanup)

const source = path.join(path.dirname(createRequire(import.meta.url).resolve('@hayzo/styles/recipes/choice.css')), '..')
const files = fs.readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.css')).sort()

/** Splits at commas that are not inside brackets. */
function split(selector: string): string[] {
  const out = ['']
  let depth = 0
  for (const ch of selector) {
    if ('(['.includes(ch)) depth++
    if (')]'.includes(ch)) depth--
    if (ch === ',' && depth === 0) out.push('')
    else out[out.length - 1] += ch
  }
  return out.map((s) => s.trim())
}
const rulesOf = (name: string) =>
  [...fs.readFileSync(path.join(source, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selectors: split(m[1]!.trim()), body: m[2]! }))
    .filter((rule) => rule.selectors[0]!.includes('['))

/** A state the test is not in (hover, disabled, focus) must not hide a rule. */
const anyState = (selector: string) => selector.replace(/::?(?:before|after|placeholder|selection|marker|-webkit-[\w-]+|-moz-[\w-]+)/g, '').replace(/:not\((?:[^()]|\([^()]*\))*\)|:(?:hover|focus-visible|focus-within|focus|active|disabled|checked|indeterminate|empty|first-child|last-child|only-child)\b/g, '').replace(/([>+~]\s*)(?=\)|$)/g, '$1*').replace(/:has\(\)/g, '')

const options = [{ value: 'a', label: 'أ', description: 'و' }, { value: 'b', label: 'ب' }]
const noop = () => {}
/** One of everything that has slot names others use too. */
const Content = () => (
  <div data-testid="content">
    <H.Button loading iconStart={<i />}>زر</H.Button>
    <H.IconButton label="زر" icon={<i />} />
    <H.Badge count={3}>ج</H.Badge>
    <H.TextField label="ح" description="و" error="خ" required />
    <H.Checkbox label="ح" description="و" error="خ" required />
    <H.RadioGroup label="ح" options={options} description="و" error="خ" required />
    <H.Switch label="ح" description="و" error="خ" required />
    <H.Tabs label="ت" items={[{ value: 'x', label: 'س', content: 'ع' }]} />
    <H.Alert title="ع" description="و" dismissible />
    <H.Accordion items={[{ value: 'x', label: 'س', content: 'ع' }]} defaultValue="x" />
    <H.NumberField label="ح" description="و" error="خ" required />
    <H.DateField label="ح" description="و" error="خ" required />
    <H.Select label="ح" options={options} description="و" error="خ" required />
    <H.Progress label="ت" value={5} description="و" />
    <H.Link href="#">ر</H.Link>
  </div>
)

const HOLDERS: Record<string, (content: ReactNode) => ReactNode> = {
  'tabs panel': (c) => <H.Tabs label="ت" items={[{ value: 'x', label: 'س', content: c }]} />,
  popover: (c) => <H.Popover defaultOpen trigger={<button>ز</button>} title="ع">{c}</H.Popover>,
  dialog: (c) => <H.Dialog open onOpenChange={noop} title="ع" description="و" footer="ذ">{c}</H.Dialog>,
  'dialog footer': (c) => <H.Dialog open onOpenChange={noop} title="ع" footer={c} />,
  drawer: (c) => <H.Drawer open onOpenChange={noop} title="ع" description="و" footer="ذ">{c}</H.Drawer>,
  'drawer footer': (c) => <H.Drawer open onOpenChange={noop} title="ع" footer={c} />,
  accordion: (c) => <H.Accordion items={[{ value: 'x', label: 'س', content: c }]} defaultValue="x" />,
  stepper: (c) => <H.Stepper label="خ" defaultValue="x" steps={[{ key: 'x', label: 'س', content: c }]} />,
  alert: (c) => <H.Alert title="ع" actions={c} />,
  'alert body': (c) => <H.Alert title="ع">{c}</H.Alert>,
  'empty state': (c) => <H.EmptyState title="ع" action={c} />,
  'checkbox description': (c) => <H.Checkbox label="ح" description={c} />,
  'radio group description': (c) => <H.RadioGroup label="ح" options={options} description={c} />,
  'switch description': (c) => <H.Switch label="ح" description={c} />,
  'text field description': (c) => <H.TextField label="ح" description={c} />,
  'number field description': (c) => <H.NumberField label="ح" description={c} />,
  'order line actions': (c) => <H.OrderLine name="ق" actions={c} unitPrice={{ minor: 100n, currency: 'EGP' } as never} />,
  'table cell': (c) => <H.Table label="ج" columns={[{ key: 'x', header: 'س', cell: () => c } as never]} rows={[{ x: 1 }] as never} rowKey={(() => '1') as never} />,
  form: (c) => <H.Form>{c}</H.Form>,
}

/** Read in a part that is always drawn inside the part that declares it, so an ancestor never answers. */
const INSIDE: Readonly<Record<string, string>> = {
  'components/experience/experience.css --_tone': 'the label is, or sits in, an item',
  'components/experience/experience.css --_size': 'the label is, or sits in, an item',
  'components/experience/experience.css --_weight': 'the label is, or sits in, an item',
  'components/select/select.css --_clear': 'the clear button is drawn only in a clearable control',
  'components/tree-view/tree-view.css --_box': 'the toggle sits in an item',
}

describe('Recipes stay inside their own component', () => {
  const selectors = [...new Set(files.flatMap(rulesOf).flatMap((rule) => rule.selectors.map(anyState)))].filter((s) => s.includes('[data-'))

  test.each(Object.keys(HOLDERS))('WF-15 nothing a holder’s recipe says reaches the components placed in it: %s', (name) => {
    inScope(HOLDERS[name]!(<Content />))
    const inside = [...screen.getByTestId('content').querySelectorAll('*')]
    expect(inside.length).toBeGreaterThan(100)
    const leaks = new Set<string>()
    for (const selector of selectors) {
      for (const el of inside) {
        if (!el.matches(selector)) continue
        const owner = el.closest('[data-hz]')!.getAttribute('data-hz')!
        const named = [...selector.matchAll(/\[data-hz='([\w-]+)'\]/g)].map((m) => m[1])
        if (named.length > 0 && !named.includes(owner)) leaks.add(`${selector} → ${owner}`)
      }
    }
    expect([...leaks]).toEqual([])
  })

  test('WF-16 a private variable is declared where it is read, so the same name on an ancestor never arrives', () => {
    const missing: string[] = []
    const excused = new Set<string>()
    for (const file of files) {
      const rules = rulesOf(file)
      const declared = (variable: string) => rules.filter((rule) => new RegExp(`${variable}\\s*:`).test(rule.body)).flatMap((rule) => rule.selectors)
      for (const rule of rules) {
        for (const [, variable] of rule.body.matchAll(/var\((--_[\w-]+)/g)) {
          const places = declared(variable!)
          // Declared by the component (the recipe sets it), or written inline by it for this very element.
          if (places.length === 0) continue
          for (const selector of rule.selectors) {
            // The root alone, or the part itself, whatever its variant: a variant that is missing must not open the door.
            const own = places.some((place) => selector === place || [' ', ':', '[', '>'].some((next) => selector.startsWith(place + next)))
            const key = `${file} ${variable}`
            if (own) continue
            if (key in INSIDE) excused.add(key)
            else missing.push(`${file}: ${variable} in ${selector}`)
          }
        }
      }
    }
    expect(missing).toEqual([])
    expect([...excused].sort()).toEqual(Object.keys(INSIDE).sort())
  })

  test('WF-17 a spinner drawn as an open ring stays open in forced colours, in every recipe that has one', () => {
    const rings = files.filter((file) => rulesOf(file).some((rule) => /border: 2px solid/.test(rule.body) && /border-inline-end-color: transparent/.test(rule.body)))
    expect(rings).toEqual(['components/combobox/combobox.css', 'components/icon-button/icon-button.css', 'recipes/button.css'])
    for (const file of rings) {
      const forced = fs.readFileSync(path.join(source, file), 'utf8').split('@media (forced-colors: active)').slice(1).join()
      expect(forced, file).toMatch(/\[data-slot='spinner'\] \{ forced-color-adjust: none; border-color: ButtonText; border-inline-end-color: transparent; \}/)
    }
  })

  test('WF-25 a solid badge or button keeps its text in forced colours, where the browser paints a plate of the page’s colour behind text', () => {
    for (const file of ['recipes/button.css', 'components/icon-button/icon-button.css']) expect(fs.readFileSync(path.join(source, file), 'utf8').split('@media (forced-colors: active)')[1], file).toMatch(/button'\] \{[^}]*background: ButtonFace;[^}]*color: ButtonText; \}/)
    const forced = fs.readFileSync(path.join(source, 'components/badge/badge.css'), 'utf8').split('@media (forced-colors: active)')[1] ?? ''
    expect(forced).toMatch(/\[data-variant='solid'\] \{ forced-color-adjust: none; --_fg: Canvas; --_bg: CanvasText; \}/)
  })
})
