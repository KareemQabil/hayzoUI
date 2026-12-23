// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { DemoModule } from './demos/catalogue'
import { SiteProvider } from './prefs'
import { ThreeWays } from './sections/ThreeWays'
import { DisplayRecord } from './sections/DisplayRecord'
import { StatusTable } from './sections/Evidence'
import Layers from './sections/Layers'
import { ControlBar } from './ui/ControlBar'
import { DemoBoundary } from './ui/kit'
import { Mixed } from './ui/text'

beforeEach(() => localStorage.clear())
afterEach(cleanup)
const canonical = (root: HTMLElement) => [...root.querySelectorAll('[data-canonical]')].map((e) => e.textContent)

test('ST-30 switching language and numerals changes the text and leaves every canonical value alone', () => {
  const { container } = render(<SiteProvider initial={{ language: 'ar', numerals: 'latn' }}><ControlBar /><DisplayRecord /></SiteProvider>)
  const before = canonical(container)
  expect(before).toContain('+201012345678')
  expect(container.textContent).toContain('المبلغ')
  fireEvent.click(screen.getByRole('radio', { name: 'أرقام عربية مشرقية' }))
  expect(container.textContent).toContain('١١ طلبًا')
  fireEvent.click(screen.getByRole('radio', { name: 'الإنجليزية' }))
  expect(container.textContent).toContain('Amount')
  expect(container.textContent).not.toContain('المبلغ')
  expect(document.documentElement.dir).toBe('ltr')
  expect(canonical(container)).toEqual(before)
})

test('ST-31 a status table with missing numbers says "no data"', () => {
  const { container } = render(<SiteProvider initial={{ language: 'en' }}><StatusTable caption={{ ar: 'س', en: 'x' }} rows={[{ key: 'p', passed: null, failed: 0, broken: null }]} /></SiteProvider>)
  expect([...container.querySelectorAll('tbody td')].map((c) => c.textContent)).toEqual(['No data', '0', 'No data'])
})

test('ST-32 a demo that throws becomes an "under construction" card with its module name', () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => { throw new Error('gone') }
  const { container } = render(<SiteProvider initial={{ language: 'ar' }}><DemoBoundary name="@hayzo/x"><Broken /></DemoBoundary><p>rest</p></SiteProvider>)
  expect(container.textContent).toMatch(/قيد البناء@hayzo\/xgone.*rest/)
  quiet.mockRestore()
})

test('ST-33 a sentence mark after a Latin name stays with the Arabic sentence', () => {
  const { container } = render(<Mixed text="ما الذي يبقى بعد «دعم RTL»؟" base="rtl" />)
  expect([...container.querySelectorAll('bdi')].map((b) => b.textContent)).toEqual(['RTL'])
  expect(container.textContent).toBe('ما الذي يبقى بعد «دعم RTL»؟')
})

test('ST-34 every playground renders in Arabic and in English without throwing, and shows its code', async () => {
  const files = import.meta.glob<DemoModule>('./demos/*.demo.tsx')
  expect(Object.keys(files).length).toBeGreaterThan(0)
  for (const [path, load] of Object.entries(files)) {
    const { default: Demo, code } = await load()
    expect(code, path).toMatch(/^import \{/)
    for (const language of ['ar', 'en'] as const) {
      const { container, unmount } = render(<SiteProvider initial={{ language }}><Demo /></SiteProvider>)
      expect(container.querySelector('.hzs')?.childElementCount, path).toBeGreaterThan(0)
      unmount()
    }
  }
})

test('ST-35 the layers section composes one task three ways and explains the selected item from the package', () => {
  const { container } = render(<SiteProvider initial={{ language: 'en' }}><Layers /></SiteProvider>)
  const plan = () => container.querySelector('.hzs-tree')!.textContent
  const touch = plan()
  expect(container.querySelectorAll('.hzs-trace li').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('radio', { name: 'Operator, dense' }))
  expect(plan()).not.toBe(touch)
  expect(container.textContent).toContain('All three grammars mean the same')
})

test('ST-36 the motion button stills the page and is remembered; a system that asks for stillness leaves nothing to choose', () => {
  const { container, unmount } = render(<SiteProvider initial={{ language: 'en' }}><ControlBar /></SiteProvider>)
  const root = container.querySelector<HTMLElement>('.hzs')!
  expect(root.dataset.motion).toBe('full')
  fireEvent.click(screen.getByRole('button', { name: 'Stop the motion' }))
  expect(root.dataset.motion).toBe('reduced')
  expect(JSON.parse(localStorage.getItem('hz.site.v1')!).motion).toBe('reduced')
  unmount()
  localStorage.clear()
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }))
  const still = render(<SiteProvider initial={{ language: 'en' }}><ControlBar /></SiteProvider>)
  expect(still.container.querySelector<HTMLElement>('.hzs')!.dataset.motion).toBe('reduced')
  expect(screen.queryByRole('button', { name: 'Stop the motion' })).toBeNull()
  vi.unstubAllGlobals()
})

test('ST-37 the three written forms differ and the stored value under them is the canonical one, or said to be missing', () => {
  const { container, rerender } = render(<SiteProvider initial={{ language: 'ar' }}><ThreeWays value="1250.50" canonical="1250.50" /></SiteProvider>)
  const lines = () => [...container.querySelectorAll('.hzs-way bdi')].map((e) => e.textContent!.replace(/\u202f/g, ' '))
  expect(new Set(lines()).size).toBe(4)
  expect(lines()[3]).toBe('1250.50')
  rerender(<SiteProvider initial={{ language: 'ar' }}><ThreeWays value={null} canonical={null} /></SiteProvider>)
  expect(lines()).toEqual(['—', '—', '—', 'لا قيمة'])
})
