import { typographyChecks } from '@hayzo/styles/typography'
import type { RunnerTable } from '../run'

export const runners: RunnerTable = {
  lintCss: {
    calls: 'typographyChecks({ [property]: value }, { font: "IBM Plex Sans Arabic" }).map((f) => f.property)',
    module: '@hayzo/styles/typography',
    // Safe line height is a property of a font, and the cases name none: this page's own font is used.
    run: (input) => {
      const [property = '', value = ''] = (input as string).split(':').map((s) => s.trim())
      return [...new Set(typographyChecks({ [property]: value }, { font: 'IBM Plex Sans Arabic' }).map((f) => f.property))]
    },
  },
}
