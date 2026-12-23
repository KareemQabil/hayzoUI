// @vitest-environment jsdom
/** Independent review of Breadcrumb. */
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { Breadcrumb } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Breadcrumb — review', () => {
  test('BC-09 two levels with the same address (a «#» placeholder, a section and its index) are both shown, without a React key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    inScope(<Breadcrumb items={[{ label: 'الرئيسية', href: '#' }, { label: 'المخزون', href: '#' }, { label: 'الأصناف', href: '#' }, 'صنف']} />)
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['الرئيسية', 'المخزون', 'الأصناف'])
    expect(error).not.toHaveBeenCalled()
  })

  test('BC-10 StrictMode: revealing levels without an address puts focus on the first of them, not on the page', () => {
    inScope(<StrictMode><Breadcrumb maxItems={2} items={['أ', 'ب', 'ج', 'د', 'هـ']} /></StrictMode>)
    fireEvent.click(screen.getByRole('button', { name: 'إظهار المستويات المخفية' }))
    expect(document.activeElement!.textContent).toBe('ب')
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
  })

  test('BC-11 maxItems that makes no sense (0, NaN) never hides the first or the current level', () => {
    for (const maxItems of [0, 1, -3, Number.NaN]) {
      inScope(<Breadcrumb maxItems={maxItems} items={['أ', 'ب', 'ج', 'د', 'هـ']} />)
      const shown = screen.getAllByRole('listitem').map((li) => li.textContent)
      expect([shown[0], shown.at(-1)], String(maxItems)).toEqual(['أ', 'هـ'])
      cleanup()
    }
  })
})
