export type Country = 'EG' | 'SA'

const PLANS = {
  EG: { code: '20', national: /^1[0125]\d{8}$/ },
  SA: { code: '966', national: /^5\d{8}$/ },
}

export function normalizeMobile(text: string, country: Country): string | null {
  const { code, national } = PLANS[country]
  let digits = text
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s().-]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  else if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.startsWith('0')) digits = code + digits.slice(1)
  if (!digits.startsWith(code)) return null
  const rest = digits.slice(code.length)
  return national.test(rest) ? `+${code}${rest}` : null
}
