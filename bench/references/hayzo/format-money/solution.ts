import { formatMoney as format, money } from '@hayzo/arabic/money'

export type Currency = 'EGP' | 'SAR' | 'KWD'

export function formatMoney(minor: number, currency: Currency): string {
  return format(money(minor, currency), { isolate: true })
}
