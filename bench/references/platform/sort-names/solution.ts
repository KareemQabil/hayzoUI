const collator = new Intl.Collator('ar')

export function sortNames(names: string[]): string[] {
  return [...names].sort(collator.compare)
}
