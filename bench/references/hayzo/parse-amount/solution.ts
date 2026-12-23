import { parseMoney } from '@hayzo/arabic/money'

export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null {
  return parseMoney(text, currency).money?.minor ?? null
}
