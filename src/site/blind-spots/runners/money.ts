import { numberInWords } from '@hayzo/arabic/money'
import { selectPlural } from '@hayzo/arabic/plural'
import { NotRunnable, type RunnerTable } from '../run'
import { NOUNS } from './plural'

const GENDER: Record<string, 'masculine' | 'feminine'> = { day: 'masculine', minute: 'feminine' }

export const runners: RunnerTable = {
  spellCount: {
    calls: 'numberInWords(n, { gender })',
    module: '@hayzo/arabic/money',
    run: (input) => {
      const { n, unit } = input as { n: number; unit: string }
      const noun = NOUNS[unit]!
      const gender = GENDER[unit]!
      // numberInWords() gives the standalone form «ثمانٍ»; before a noun it becomes «ثماني», which it does not offer.
      if (n === 8 && gender === 'feminine') return new NotRunnable({ ar: 'الدالة تعطي الصيغة المستقلة «ثمانٍ»، ولا خيار لصيغتها قبل المعدود', en: 'The function gives the standalone form of eight; it has no option for the form used before a noun' })
      return `${numberInWords(n, { gender })} ${selectPlural(n, { ...noun, zero: noun.other })}`
    },
  },
}
