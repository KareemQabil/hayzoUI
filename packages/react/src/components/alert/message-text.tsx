/**
 * A sentence of the interface, which may quote names in the other script: «حُذف Al Noor Trading & Supplies».
 *
 * MixedText takes the direction of the script with more words. That is right for data (a name, an address) and wrong
 * for a sentence: one long quoted name would turn the whole sentence around. Here a sentence that starts in the
 * interface's script keeps the interface's direction, however long the names in it are. Anything else, such as an
 * English error from a server inside an Arabic interface, is left to MixedText.
 */
import type { ReactNode } from 'react'
import { scriptRuns, wordDir, type ScriptRun } from '@hayzo/arabic'
import { MixedText } from '../../internal/mixed-text'
import { useExperience } from '../../platform/experience'

/** The runs of `text` when its base direction is `base`; null when MixedText already decides the same. */
export function sentenceRuns(text: string, base: 'rtl' | 'ltr'): ScriptRun[] | null {
  const words = text.split(/\s+/)
  if (words.map(wordDir).find((dir) => dir !== null) !== base || scriptRuns(text).dir === base) return null
  // `scriptRuns` has no option for the base direction. Words of that direction added after the text tip the count and
  // cannot change the runs before them; they are cut off again below.
  const { runs } = scriptRuns(text + (base === 'rtl' ? ' م' : ' m').repeat(words.length + 1))
  const out: ScriptRun[] = []
  let left = text.length
  for (const run of runs) {
    if (left <= 0) break
    out.push({ ...run, text: run.text.slice(0, left) })
    left -= run.text.length
  }
  return out
}

function Sentence({ text }: { text: string }) {
  const { direction } = useExperience()
  const runs = sentenceRuns(text, direction)
  if (!runs) return <MixedText text={text} />
  return <bdi dir={direction}>{runs.map((run, i) => (run.isolate ? <bdi key={i} dir={run.isolate}>{run.text}</bdi> : run.text))}</bdi>
}

/** A string becomes an isolated sentence; any other node is left as given. */
export function messageText(node: ReactNode): ReactNode {
  return typeof node === 'string' ? <Sentence text={node} /> : node
}
