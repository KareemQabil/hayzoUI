import { parsePhone } from '@hayzo/arabic/phone'

export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null {
  const phone = parsePhone(text, { region: country, regions: [country], types: ['mobile'] })
  return phone.status === 'valid' ? phone.e164 : null
}
