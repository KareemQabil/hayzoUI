/** Where a lab sits in the index of components. A lab nobody listed is placed by the shape of its id, so it is never lost. */
import { DEFAULT_SEARCH, matchText } from '@hayzo/arabic'
import type { Bi } from '../prefs'

export type LabGroup = 'numbers' | 'text' | 'dates' | 'choice' | 'navigation' | 'feedback' | 'data' | 'commerce' | 'composed' | 'other'

export const LAB_GROUPS: readonly { id: LabGroup; name: Bi; labs: readonly string[]; like?: RegExp }[] = [
  { id: 'numbers', name: { ar: 'أرقام ومبالغ', en: 'Numbers and money' }, labs: ['number-field', 'currency-field', 'percent-field', 'quantity-field', 'numeric-keypad', 'amount-in-words', 'iban-field', 'otp-field', 'phone-field', 'slider'], like: /number|numeric|amount|currency|percent|iban|phone/ },
  { id: 'text', name: { ar: 'نصوص وإدخال', en: 'Text and input' }, labs: ['text', 'text-field', 'text-area', 'search-field', 'form', 'icon'], like: /-field$|input|text|form|editor|upload/ },
  { id: 'dates', name: { ar: 'تواريخ', en: 'Dates' }, labs: ['calendar', 'date-field', 'date-picker', 'date-range-picker'], like: /date|time|calendar|schedule/ },
  { id: 'choice', name: { ar: 'اختيار', en: 'Choice' }, labs: ['choice', 'select', 'combobox', 'listbox', 'segmented-control'], like: /select|combo|choice|checkbox|radio|switch|toggle|filter|picker/ },
  { id: 'navigation', name: { ar: 'أفعال وتنقّل', en: 'Actions and navigation' }, labs: ['button', 'icon-button', 'link', 'menu', 'breadcrumb', 'pagination', 'tabs', 'stepper', 'accordion'], like: /button|menu|nav|bar$|crumb|link|command|tab/ },
  { id: 'feedback', name: { ar: 'رسائل وحالات', en: 'Messages and states' }, labs: ['alert', 'toast', 'overlays', 'badge', 'progress', 'spinner', 'skeleton', 'empty-state'], like: /alert|toast|dialog|drawer|popover|tooltip|notification|progress|state|status/ },
  { id: 'data', name: { ar: 'بيانات', en: 'Data' }, labs: ['table', 'data-grid', 'tree-view'], like: /table|grid|tree|list|chart|card|timeline|avatar/ },
  { id: 'commerce', name: { ar: 'بيع وفواتير', en: 'Selling and invoices' }, labs: ['order-line', 'tax-summary', 'receipt'], like: /order|tax|receipt|invoice|payment|cart|price/ },
  { id: 'composed', name: { ar: 'تجارب مركّبة', en: 'Composed experiences' }, labs: ['experience', 'layers-studio', 'chat'], like: /experience|studio|chat|page|screen/ },
  { id: 'other', name: { ar: 'غيرها', en: 'Others' }, labs: [] },
]

export function groupOf(id: string): LabGroup {
  return (LAB_GROUPS.find((g) => g.labs.includes(id)) ?? LAB_GROUPS.find((g) => g.like?.test(id)))?.id ?? 'other'
}

/** The groups that have something to show for `query`, in reading order, with their labs in the listed order. */
export function groupLabs<L extends { id: string; title: Bi }>(labs: readonly L[], query = ''): { id: LabGroup; name: Bi; labs: L[] }[] {
  const wanted = query.trim()
  const hits = wanted ? labs.filter((l) => [l.title.ar, l.title.en, l.id].some((s) => matchText(wanted, s, DEFAULT_SEARCH).match)) : labs
  return LAB_GROUPS.map((g) => {
    const rank = (l: L) => { const at = g.labs.indexOf(l.id); return at < 0 ? g.labs.length : at }
    return { id: g.id, name: g.name, labs: hits.filter((l) => groupOf(l.id) === g.id).sort((a, b) => rank(a) - rank(b)) }
  }).filter((g) => g.labs.length > 0)
}
