/**
 * Free text that may mix scripts (a name like «أحمد Khaled», «Dr. سامي», an address with a Latin street name).
 *
 * The line direction comes from the dominant script by words, and every foreign-script run is isolated in its own
 * <bdi dir>, so a Latin word inside an Arabic line cannot reorder its neighbours and trailing punctuation or digits
 * stay attached to the right run. Built on `scriptRuns` from @hayzo/arabic — never on flipping `dir` by hand.
 * Text with no strong characters (digits, punctuation) is isolated with `<bdi>` alone: first-strong, no forced dir.
 */
import type { ComponentPropsWithRef } from 'react'
import { scriptRuns } from '@hayzo/arabic'

export interface MixedTextProps extends Omit<ComponentPropsWithRef<'bdi'>, 'children' | 'dir'> {
  /** The text to render. `null`, `undefined` and `''` render nothing. */
  text: string | null | undefined
}

export function MixedText({ text, ...props }: MixedTextProps) {
  if (text === null || text === undefined || text === '') return null
  const { dir, runs } = scriptRuns(text)
  if (!dir || runs.every((run) => !run.isolate)) {
    return (
      <bdi {...props} dir={dir ?? undefined}>
        {text}
      </bdi>
    )
  }
  return (
    <bdi {...props} dir={dir}>
      {runs.map((run, i) => (run.isolate ? <bdi key={i} dir={run.isolate}>{run.text}</bdi> : run.text))}
    </bdi>
  )
}
