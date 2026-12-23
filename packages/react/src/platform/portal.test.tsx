// @vitest-environment jsdom
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, cleanup } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { inScope, scopeElement } from '../testing'
import { useExperience } from './experience'
import { ScopedPortal, useScopeSnapshot } from './portal'

afterEach(cleanup)

function Floating({ open, children, container }: { open: boolean; children?: React.ReactNode; container?: Element | null }) {
  const anchor = useRef<HTMLSpanElement>(null)
  const snapshot = useScopeSnapshot(anchor, open)
  return (
    <>
      <span ref={anchor} data-testid="anchor" />
      {open && snapshot ? (
        <ScopedPortal snapshot={snapshot} container={container}>
          <div data-testid="floating">{children}</div>
        </ScopedPortal>
      ) : null}
    </>
  )
}
const Locale = () => <output>{useExperience().locale}</output>

describe('scoped portal', () => {
  test('PTL-01 the portaled content leaves the scope element but keeps dir, lang, numerals, density, motion, the scope key and every token', () => {
    const { container } = inScope(<Floating open><Locale /></Floating>, { visual: 'soft', context: 'pos', language: 'ar' })
    const scope = scopeElement(container)
    const floating = document.querySelector("[data-testid='floating']")!
    expect(scope.contains(floating)).toBe(false)
    const wrapper = floating.parentElement as HTMLElement
    expect(wrapper.parentElement).toBe(document.body)
    expect(wrapper.hasAttribute('data-hz-portal')).toBe(true)
    for (const name of ['dir', 'lang', 'data-numerals', 'data-density', 'data-motion', 'data-hz-experience']) expect(wrapper.getAttribute(name), name).toBe(scope.getAttribute(name))
    expect([wrapper.getAttribute('dir'), wrapper.getAttribute('data-density')]).toEqual(['rtl', 'touch'])
    const variables = [...Array(scope.style.length).keys()].map((i) => scope.style.item(i)).filter((name) => name.startsWith('--'))
    expect(variables.length).toBeGreaterThan(100)
    expect(variables.filter((name) => wrapper.style.getPropertyValue(name) !== scope.style.getPropertyValue(name))).toEqual([])
    expect(wrapper.style.getPropertyValue('--hz-component-button-height-md')).toBe('52px')
    expect(floating.querySelector('output')!.textContent).toBe('ar-EG') // the React context flows through the portal
  })

  test('PTL-02 the wrapper makes no box on its own (inline display: contents), and the module imports no stylesheet', () => {
    inScope(<Floating open />)
    expect((document.querySelector('[data-hz-portal]') as HTMLElement).style.display).toBe('contents')
    const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'portal.tsx'), 'utf8')
    expect(source).not.toMatch(/import\s+['"][^'"]+\.css['"]/)
    expect(source).not.toMatch(/from '\.\.\/components\//)
  })

  test('PTL-03 the snapshot exists only while open, and a portal opened from inside a portal finds the outer one as its scope', () => {
    function Toggle() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(!open)}>toggle</button>
          <Floating open={open}>
            <Floating open />
          </Floating>
        </>
      )
    }
    const { container } = inScope(<Toggle />, { visual: 'editorial', context: 'erp', language: 'en' })
    expect(document.querySelector('[data-hz-portal]')).toBeNull()
    act(() => container.querySelector('button')!.click())
    const portals = [...document.querySelectorAll('body > [data-hz-portal]')] as HTMLElement[]
    expect(portals).toHaveLength(2)
    expect(portals.map((p) => [p.getAttribute('dir'), p.getAttribute('data-density'), p.getAttribute('data-hz-experience')])).toEqual(Array(2).fill(['ltr', 'compact', scopeElement(container).getAttribute('data-hz-experience')]))
    expect(portals[1]!.style.getPropertyValue('--hz-component-button-height-md')).toBe('32px')
    act(() => container.querySelector('button')!.click())
    expect(document.querySelector('[data-hz-portal]')).toBeNull()
  })

  test('PTL-04 an explicit container receives the portal instead of document.body', () => {
    const target = document.createElement('section')
    document.body.append(target)
    inScope(<Floating open container={target} />)
    expect(target.querySelector(':scope > [data-hz-portal] > [data-testid="floating"]')).not.toBeNull()
    cleanup()
    target.remove()
  })
})
