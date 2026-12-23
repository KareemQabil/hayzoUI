/**
 * Helpers over a compiled numbering plan (see ../generated/phone-plans.ts). Pure.
 */
import type { PhoneCallingCode, PhoneFormatPlan, PhoneNumberType, PhonePlan, PhoneTypePlan } from '../generated/phone-plans'

/** The tables the engine runs on. The public API binds the generated ones; tests may pass synthetic plans. */
export interface PhoneTables {
  plans: Readonly<Record<string, PhonePlan>>
  callingCodes: readonly PhoneCallingCode[]
}

const regexCache = new Map<string, RegExp>()
function rx(source: string, anchorEnd = true): RegExp {
  const key = (anchorEnd ? '$' : '^') + source
  let compiled = regexCache.get(key)
  if (!compiled) {
    compiled = new RegExp(`^(?:${source})${anchorEnd ? '$' : ''}`)
    regexCache.set(key, compiled)
  }
  return compiled
}

function isComplete(type: PhoneTypePlan, nsn: string): boolean {
  return type.lengths.includes(nsn.length) && rx(type.pattern).test(nsn)
}

export type Classification = { valid: true; type: PhoneNumberType } | { valid: false; code: 'too-short' | 'too-long' | 'invalid-prefix' }

/**
 * Classifies a national significant number against the accepted types of one plan.
 *
 * When it is not a complete number, the order of the questions decides the code:
 *   1. a shorter beginning of it is a complete number            → too-long
 *   2. it is the beginning of some complete number               → too-short
 *   3. it has more digits than any accepted number can have      → too-long
 *   4. it has fewer digits than any accepted number can have     → too-short
 *   5. otherwise                                                 → invalid-prefix
 */
export function classifyNational(plan: PhonePlan, nsn: string, acceptTypes: readonly PhoneNumberType[] | undefined): Classification {
  const types = acceptTypes ? plan.types.filter((t) => acceptTypes.includes(t.type)) : plan.types
  for (const t of types) if (isComplete(t, nsn)) return { valid: true, type: t.type }
  for (const t of types) {
    for (const length of t.lengths) if (length < nsn.length && isComplete(t, nsn.slice(0, length))) return { valid: false, code: 'too-long' }
  }
  for (const t of types) {
    if (nsn.length < (t.lengths[t.lengths.length - 1] ?? 0) && rx(t.partial).test(nsn)) return { valid: false, code: 'too-short' }
  }
  const lengths = types.flatMap((t) => t.lengths)
  if (lengths.length > 0) {
    if (nsn.length > Math.max(...lengths)) return { valid: false, code: 'too-long' }
    if (nsn.length < Math.min(...lengths)) return { valid: false, code: 'too-short' }
  }
  return { valid: false, code: 'invalid-prefix' }
}

/** The first format (corpus order) whose leading digits match and whose length range still fits `nsn`. */
export function formatFor(plan: PhonePlan, nsn: string, partial: boolean): PhoneFormatPlan | null {
  for (const f of plan.formats) {
    if (nsn.length > f.max || (!partial && nsn.length < f.min)) continue
    if (rx(f.leading, false).test(nsn)) return f
  }
  return null
}

/** Group sizes for a complete or partial national significant number; one group when no format applies. */
export function groupSizes(plan: PhonePlan, nsn: string, partial: boolean): number[] {
  const f = formatFor(plan, nsn, partial)
  if (!f) return nsn.length > 0 ? [nsn.length] : []
  const sizes: number[] = []
  let left = nsn.length
  f.groups.forEach((size, i) => {
    const room = i === f.groups.length - 1 ? size + (f.max - f.min) : size
    const take = Math.min(left, room)
    if (take > 0) sizes.push(take)
    left -= take
  })
  return sizes
}

/** The number as dialled inside the country: trunk prefix + national significant number where the plan writes one. */
export function nationalDigits(plan: PhonePlan, nsn: string): string {
  const f = formatFor(plan, nsn, false)
  return (f?.trunk && plan.nationalPrefix ? plan.nationalPrefix : '') + nsn
}

export function findCallingCode(tables: PhoneTables, digits: string): PhoneCallingCode | null {
  for (const c of tables.callingCodes) if (digits.startsWith(c.callingCode)) return c
  return null
}

export function planOfCallingCode(tables: PhoneTables, code: PhoneCallingCode): PhonePlan | null {
  if (!code.supported) return null
  for (const region of code.regions) {
    const plan = tables.plans[region]
    if (plan && plan.callingCode === code.callingCode) return plan
  }
  return null
}

