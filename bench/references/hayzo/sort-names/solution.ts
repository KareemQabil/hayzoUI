import { compareArabic } from '@hayzo/arabic'

export function sortNames(names: string[]): string[] {
  return [...names].sort(compareArabic)
}
