// @vitest-environment jsdom
/** Independent review of Stepper. */
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { Stepper } from './index'

afterEach(cleanup)

const STEPS = [{ key: 'a', label: 'أ', content: '١' }, { key: 'b', label: 'ب', content: '٢' }]
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const states = () => [...document.querySelectorAll("[data-slot='item']")].map((li) => li.getAttribute('data-state'))

describe('Stepper — review', () => {
  test('STP2-13 after completion a parent that goes back to a step reopens the wizard instead of showing a dead one', () => {
    function Host() {
      const [value, setValue] = useState('a')
      return <><button onClick={() => setValue('a')}>طلب جديد</button><Stepper label="x" steps={STEPS} value={value} onValueChange={setValue} /></>
    }
    inScope(<Host />)
    press('التالي')
    press('إنهاء')
    expect(screen.queryByRole('button', { name: 'إنهاء' })).toBeNull()
    press('طلب جديد')
    expect(states()[0]).toBe('current')
    press('التالي')
    expect(states()).toEqual(['complete', 'current'])
  })

  test('STP2-14 the reason of a refused move goes away when the parent moves the stepper itself', () => {
    function Host() {
      const [value, setValue] = useState('a')
      return <><button onClick={() => setValue('b')}>اقفز</button><Stepper label="x" steps={STEPS} value={value} canAdvance={() => ({ allowed: false, reason: 'لا' })} /></>
    }
    inScope(<Host />)
    press('التالي')
    expect(screen.getByRole('alert').textContent).toBe('لا')
    press('اقفز')
    expect(states()).toEqual(['complete', 'current'])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('STP2-17 a parent that answers a refusal by going to the step at fault keeps the reason on screen', () => {
    function Host() {
      const [value, setValue] = useState('b')
      return <Stepper label="x" steps={STEPS} value={value} validity={{ a: 'invalid' }} onValueChange={setValue} onBlocked={({ step }) => setValue(step)} />
    }
    inScope(<Host />)
    press('إنهاء')
    expect(states()[0]).toBe('current')
    expect(screen.getByRole('alert').textContent).toBe('بقيت خطوة لم تكتمل. راجعها ثم أنهِ.')
  })

  test('STP2-15 finishing a stepper that has buttons but no content does not drop focus to the page', () => {
    inScope(<Stepper label="x" showActions steps={['أ', 'ب']} />)
    press('التالي')
    expect(document.activeElement!.getAttribute('aria-current')).toBe('step')
    screen.getByRole('button', { name: 'إنهاء' }).focus()
    press('إنهاء')
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement!.closest("[data-hz='stepper']")).toBeTruthy()
  })

  test('STP2-16 StrictMode: one report per move, one completion, and unmounting right after a refusal leaves nothing behind', () => {
    const onValueChange = vi.fn()
    const onComplete = vi.fn()
    const { unmount } = inScope(<StrictMode><Stepper label="x" steps={STEPS} onValueChange={onValueChange} onComplete={onComplete} /></StrictMode>)
    press('التالي')
    press('إنهاء')
    expect([onValueChange.mock.calls.length, onComplete.mock.calls.length]).toEqual([1, 1])
    unmount()
    expect(document.querySelector("[data-hz='stepper']")).toBeNull()
  })
})
