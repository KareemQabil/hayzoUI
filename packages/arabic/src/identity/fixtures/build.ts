/**
 * Turns a row of pairs-*.ts into two records. Everything about the people is invented; numbers are derived from the
 * row number, so no real number is chosen on purpose.
 *
 * Flags: p same phone (one local, one +20) · q different phones · e same email · f different emails ·
 * n same identity number · x two different identity numbers · y two identity numbers one slip apart ·
 * with n, i writes the second number in Arabic digits with spaces · s same address · t different addresses · c same code · d different codes ·
 * z the same filler phone (01000000000) · Z a phone declared as shared by many · m the same office mailbox ·
 * G «السيدة» in one record and «السيد/» in the other.
 */
import type { IdentityOptions, IdentityRecord } from '../compare'

export interface LabelledPair {
  row: string
  samePerson: boolean
  phenomenon: string
  a: IdentityRecord
  b: IdentityRecord
  options: IdentityOptions
}

const PLACES = ['12 شارع النخيل، المعادي، القاهرة', '٧ شارع الورد، سموحة، الإسكندرية', '33 طريق الملك فهد، العليا، الرياض', '5 شارع البحر، طنطا، الغربية']
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

export function buildPairs(rows: string, seed: number): LabelledPair[] {
  return rows
    .trim()
    .split('\n')
    .map((row, i) => {
      const [label, phenomenon, nameA, nameB, flags = ''] = row.split('|') as [string, string, string, string, string?]
      const has = (f: string): boolean => flags.includes(f)
      const n = (k: number, digits: number): string => String((seed * 7919 + i * 104729 + k * 1299709) % 10 ** digits).padStart(digits, '0')
      const a: IdentityRecord = { name: nameA }
      const b: IdentityRecord = { name: nameB }
      const options: IdentityOptions = {}
      const local = (k: number): string => `01${'0125'[(i + k) % 4]}${n(k, 8)}`
      if (has('p')) {
        const p = local(1)
        a.phones = i % 3 === 0 ? [...p].map((d) => ARABIC_DIGITS[Number(d)]).join('') : p
        b.phones = [`+20 ${p.slice(1, 3)} ${p.slice(3)}`]
      }
      if (has('q')) {
        a.phones = local(1)
        b.phones = [local(2)]
      }
      if (has('z')) {
        a.phones = '01000000000'
        b.phones = '01000000000'
      }
      if (has('Z')) {
        a.phones = local(1)
        b.phones = local(1)
        options.sharedPhones = [local(1)]
      }
      if (has('e')) {
        a.email = `person${n(3, 5)}@example.com`
        b.email = `Person${n(3, 5)}@Example.com `
      }
      if (has('f')) {
        a.email = `person${n(3, 5)}@example.com`
        b.email = `someone${n(4, 5)}@example.org`
      }
      if (has('m')) {
        a.email = 'info@example.com'
        b.email = 'info@example.com'
      }
      const id = (k: number): string => `2${String(70 + ((i + k) % 29))}${String(1 + ((i * 5 + k) % 12)).padStart(2, '0')}${String(1 + ((i * 7 + k * 3) % 28)).padStart(2, '0')}01${n(k, 5)}`
      if (has('n')) {
        a.nationalId = id(5)
        b.nationalId = id(5)
      }
      if (has('x')) {
        a.nationalId = id(5)
        b.nationalId = id(6)
      }
      if (has('y')) {
        const v = id(5)
        const d = v[9] === '4' ? '7' : '4'
        a.nationalId = v
        b.nationalId = v.slice(0, 9) + d + v.slice(10)
      }
      if (has('i')) b.nationalId = id(5).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] as string).replace(/(.{7})/, '$1 ')
      const place = PLACES[i % PLACES.length] as string
      if (has('s')) {
        a.address = place
        b.address = place.replace('شارع', 'ش')
      }
      if (has('t')) {
        a.address = place
        b.address = PLACES[(i + 1) % PLACES.length] as string
      }
      if (has('c')) {
        a.code = `C-${n(8, 5)}`
        b.code = `C-${n(8, 5)}`
      }
      if (has('d')) {
        a.code = `C-${n(8, 5)}`
        b.code = `C-${n(9, 5)}`
      }
      if (has('G')) {
        a.name = `السيدة ${nameA}`
        b.name = `السيد/ ${nameB}`
      }
      return { row, samePerson: label === 'S', phenomenon, a, b, options }
    })
}
