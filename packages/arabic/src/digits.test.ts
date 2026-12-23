// arabic.digits — localizeNumbers and dotted identifiers. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { localizeNumbers, NNBSP } from './digits'

describe('localizeNumbers — dotted identifiers', () => {
  test('FIX-20 an IP address, a version or a dotted date is not a decimal number: no «٫» is written into it and it keeps its digits', () => {
    for (const id of ['192.168.1.1', '192.168.1.1:8080', '10.0.0.0/24', '2.1.0', '1.0.0-3', '23.12.2026']) {
      expect(localizeNumbers(id, 'arab')).toBe(id)
      expect(localizeNumbers(`الخادم ${id} يعمل`, 'arab')).toBe(`الخادم ${id} يعمل`)
      expect(localizeNumbers(`(${id})، و${id}.`, 'arab')).toBe(`(${id})، و${id}.`)
      expect(localizeNumbers(id, 'latn')).toBe(id)
    }
    // Read back in Latin digits, an identifier written with Arabic-Indic ones keeps its dots.
    expect(localizeNumbers('الإصدار ٢.١.٠', 'latn')).toBe('الإصدار 2.1.0')
    expect(localizeNumbers('الإصدار ٢.١.٠', 'arab')).toBe('الإصدار ٢.١.٠')
  })

  test('FIX-21 numbers are still shown as numbers: one decimal point, grouping, a full stop after the number, ranges, ISO dates', () => {
    expect(localizeNumbers('السعر 1,234.50.', 'arab')).toBe(`السعر ١${NNBSP}٢٣٤٫٥٠.`)
    expect(localizeNumbers('من 1.5-2.5 متر', 'arab')).toBe('من ١٫٥-٢٫٥ متر')
    expect(localizeNumbers('نسبة 12.5%', 'arab')).toBe('نسبة ١٢٫٥%')
    expect(localizeNumbers('بعد 3... ثم 4', 'arab')).toBe('بعد ٣... ثم ٤')
    expect(localizeNumbers('2026-12-23', 'arab')).toBe('٢٠٢٦-١٢-٢٣')
    expect(localizeNumbers('١٢٫٥', 'latn')).toBe('12.5')
  })
})
