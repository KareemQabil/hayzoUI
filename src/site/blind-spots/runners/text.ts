import { firstStrongDirection, stripTatweel, truncate } from '@hayzo/arabic/text'
import type { RunnerTable } from '../run'

const module = '@hayzo/arabic/text'
export const runners: RunnerTable = {
  firstStrong: { calls: 'firstStrongDirection(text)', module, run: (input) => firstStrongDirection(input as string) },
  stripTatweel: {
    calls: 'stripTatweel(text, { keepEdges })',
    module,
    run: (input) => {
      const { text, for: use } = input as { text: string; for: 'match' | 'display' }
      return stripTatweel(text, { keepEdges: use === 'display' })
    },
  },
  truncateGraphemes: {
    calls: "truncate(text, max, { ellipsis: '' })",
    module,
    run: (input) => {
      const { text, max } = input as { text: string; max: number }
      return truncate(text, max, { ellipsis: '' })
    },
  },
}
