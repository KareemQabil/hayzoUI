export type Currency = 'EGP' | 'SAR' | 'KWD'

const SYMBOLS = { EGP: 'ج.م', SAR: 'ر.س', KWD: 'د.ك' }

export function formatMoney(minor: number, currency: Currency): string {
  const amount = (minor / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${amount} ${SYMBOLS[currency]}`
}
