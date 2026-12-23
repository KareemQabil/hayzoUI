import { detectNameScript, initials, normalizeNameForMatch, splitName } from '@hayzo/arabic/names'
import type { RunnerTable } from '../run'

const module = '@hayzo/arabic/names'
export const runners: RunnerTable = {
  isArabicWord: { calls: "detectNameScript(text) === 'arabic'", module, run: (input) => detectNameScript(input as string) === 'arabic' },
  initials: {
    calls: "initials(name, { max, separator: ' ' })",
    module,
    run: (input) => {
      const { name, count } = input as { name: string; count: 1 | 2 }
      return initials(name, { max: count, separator: ' ' })
    },
  },
  splitGiven: { calls: 'splitName(name).first', module, run: (input) => splitName(input as string).first },
  stripHonorific: {
    calls: 'name.slice(splitName(name).parts[0].start)',
    module,
    run: (input) => (input as string).slice(splitName(input as string).parts[0]?.start ?? 0),
  },
  // The match key drops every space; which words belong together is what splitName() knows.
  compoundKey: { calls: "splitName(name).parts.map((p) => p.text.replaceAll(' ', '')).join(' ')", module, run: (input) => splitName(input as string).parts.map((p) => p.text.replace(/ /g, '')).join(' ') },
  alFamily: {
    calls: 'normalizeNameForMatch(a) === normalizeNameForMatch(b)',
    module,
    run: (input) => {
      const [a, b] = input as [string, string]
      return normalizeNameForMatch(a) === normalizeNameForMatch(b)
    },
  },
}
