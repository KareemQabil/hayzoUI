import { counted, pluralCategory, type CountedNoun } from '@hayzo/arabic/plural'
import type { RunnerTable } from '../run'

// The library never derives a noun form; these are the forms the catalogue itself uses.
export const NOUNS: Record<string, CountedNoun> = {
  minute: { one: 'دقيقة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة', other: 'دقيقة' },
  day: { one: 'يوم', two: 'يومان', few: 'أيام', many: 'يومًا', other: 'يوم' },
}

export const runners: RunnerTable = {
  pluralCategory: { calls: 'pluralCategory(n)', module: '@hayzo/arabic/plural', run: (input) => pluralCategory(input as number) },
  countUnit: {
    calls: 'counted(n, noun, { isolate: false })',
    module: '@hayzo/arabic/plural',
    run: (input) => {
      const { n, unit } = input as { n: number; unit: string }
      return counted(n, NOUNS[unit]!, { isolate: false })
    },
  },
}
