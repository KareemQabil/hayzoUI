// @vitest-environment jsdom
/** Independent review: attacks on the range picker that its own tests did not make. */
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { DateRangePicker, type DateRangePickerProps } from './index'

afterEach(cleanup)

const TODAY = '2026-12-23'
const fill = (name: string, ...texts: string[]) => texts.forEach((text, i) => fireEvent.change(within(screen.getByRole('group', { name })).getAllByRole('spinbutton')[i]!, { target: { value: text } }))
const open = () => act(() => { const t = screen.getByRole('button', { name: /^فتح التقويم/ }); t.focus(); fireEvent.click(t) })

describe('DateRangePicker — review', () => {
  test('DR-23 `issue` covers both ends, whichever was typed last: a start before min is not lost when the end completes the range', () => {
    const cases: Array<[Partial<DateRangePickerProps>, string[], string[], string]> = [
      [{ min: '2026-12-10' }, ['01', '12', '2026'], ['15', '12', '2026'], 'date-before-min'],
      [{ max: '2026-12-10' }, ['01', '12', '2026'], ['15', '12', '2026'], 'date-after-max'],
      [{ isDateUnavailable: (d) => d === '2026-12-01' }, ['01', '12', '2026'], ['15', '12', '2026'], 'date-unavailable'],
    ]
    for (const [limits, start, end, code] of cases) {
      for (const order of [[['من', start], ['إلى', end]], [['إلى', end], ['من', start]]] as const) {
        const onValueChange = vi.fn()
        inScope(<DateRangePicker label="x" onValueChange={onValueChange} {...limits} />)
        for (const [name, texts] of order) fill(name, ...texts)
        expect(onValueChange.mock.calls.map(([value, details]) => [value, details.issue?.code]), `${code}, ${order[0][0]} first`).toEqual([[{ start: '2026-12-01', end: '2026-12-15' }, code]])
        expect(screen.getAllByRole('alert'), 'said once, by the field it belongs to').toHaveLength(1)
        cleanup()
      }
    }
  })

  test('DR-24 a preset outside the limits is given with its issue, and onOpenChange says why it closed', () => {
    const onValueChange = vi.fn()
    const reasons: string[] = []
    inScope(<DateRangePicker label="x" today={TODAY} min="2026-12-10" presets={[{ label: 'p', value: { start: '2026-12-01', end: '2026-12-31' } }]} onValueChange={onValueChange} onOpenChange={(_, { reason }) => reasons.push(reason)} />)
    open()
    fireEvent.click(screen.getByRole('button', { name: 'p' }))
    expect(onValueChange.mock.calls[0]![1].issue?.code).toBe('date-before-min')
    open()
    fireEvent.click(screen.getByRole('button', { name: 'مسح' }))
    open()
    fireEvent.click(document.querySelector('[data-date="2026-12-20"]')!)
    fireEvent.click(document.querySelector('[data-date="2026-12-22"]')!)
    expect(reasons).toEqual(['trigger', 'preset', 'trigger', 'clear', 'trigger', 'select'])
  })
})
