import { truncate } from '@hayzo/arabic/text'

export function truncateTitle(title: string, max: number): string {
  return truncate(title, max)
}
