/** Internal: the primary language subtag of a BCP 47 tag, lower-cased, or null when the tag is not well formed. */
export function languageOf(locale: unknown): string | null {
  if (typeof locale !== 'string') return null
  const match = /^([A-Za-z]{2,3})(?:[-_][A-Za-z0-9]{1,8})*$/.exec(locale)
  return match ? (match[1] as string).toLowerCase() : null
}

/** Internal: the tag in the hyphenated form `Intl` expects. */
export function intlTag(locale: string): string {
  return locale.replace(/_/g, '-')
}
