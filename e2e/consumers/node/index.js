// Plain JavaScript, plain Node, one package. No bundler, no TypeScript, no React.
import assert from 'node:assert/strict'
import { formatDate } from '@hayzo/arabic/date'
import { formatMoney, parseMoney } from '@hayzo/arabic/money'
import { parseNumber } from '@hayzo/arabic/number'
import { parsePhone } from '@hayzo/arabic/phone'

const price = parseMoney('١٬٢٥٠٫٥٠', 'EGP')
assert.equal(price.status, 'valid')
assert.deepEqual(price.money, { minor: 125050, currency: 'EGP' })
assert.equal(parseNumber('۱۲٫۵').canonical, '12.5')
assert.equal(parseNumber('').status, 'empty')
assert.equal(parsePhone('٠١٠١٢٣٤٥٦٧٨', { region: 'EG' }).e164, '+201012345678')

console.log(formatMoney(price.money))
console.log(formatDate('2026-12-23', { calendar: 'islamic-umalqura' }))
