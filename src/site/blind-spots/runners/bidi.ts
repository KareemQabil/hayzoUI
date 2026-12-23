import { dominantDir } from '@hayzo/arabic'
import { getRuns, resolveLevels, reorderVisual } from '@hayzo/arabic/bidi'
import type { RunnerTable } from '../run'

const CONTROLS = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g
const RTL_LETTER = /\p{Script=Arabic}/u

/** The catalogue lists chunks left to right with logical text inside each: turn that into the characters as drawn. */
const drawn = (chunks: readonly string[]) =>
  chunks.map((chunk) => (RTL_LETTER.test(chunk) && !/\p{Nd}/u.test(chunk) ? Array.from(chunk).reverse().join('') : chunk)).join('')

export const runners: RunnerTable = {
  visual: {
    calls: 'reorderVisual(text, resolveLevels(text, base))',
    module: '@hayzo/arabic/bidi',
    run: (input, expected) => {
      const { text, base } = input as { text: string; base: 'rtl' | 'ltr' }
      const levels = resolveLevels(text, base)
      const visual = reorderVisual(text, levels, { stripControls: true }).text
      // Same picture → show it cut the way the case cuts it; otherwise show the engine's own runs.
      if (visual === drawn(expected as string[])) return expected
      return getRuns(text, levels).map((run) => run.text.replace(CONTROLS, '')).filter(Boolean)
    },
  },
  dominantDir: { calls: 'dominantDir(text)', module: '@hayzo/arabic', run: (input) => dominantDir(input as string) },
}
