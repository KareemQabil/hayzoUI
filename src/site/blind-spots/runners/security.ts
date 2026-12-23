import { scanBidiControls, scanMixedDigits } from '@hayzo/arabic/security'
import type { RunnerTable } from '../run'

const module = '@hayzo/arabic/security'
export const runners: RunnerTable = {
  hasBidiOverride: { calls: "!['none', 'marks'].includes(scanBidiControls(name).verdict)", module, run: (input) => !['none', 'marks'].includes(scanBidiControls(input as string).verdict) },
  mixedDigits: { calls: 'scanMixedDigits(text).length > 0', module, run: (input) => scanMixedDigits(input as string).length > 0 },
}
