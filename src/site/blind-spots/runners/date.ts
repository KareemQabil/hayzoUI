import { monthName, resolveDateLocale, weekInfo, WEEKDAYS } from '@hayzo/arabic/date'
import { NotRunnable, type RunnerTable } from '../run'

const unsupported = (region: string) => new NotRunnable({ ar: `المنطقة ${region} غير مدعومة بعد، والمكتبة تصرّح بذلك ولا تخمّن`, en: `Region ${region} is not supported yet; the library says so instead of guessing` })

export const runners: RunnerTable = {
  monthName: {
    calls: "monthName(month, 'gregory', 'ar-EG')",
    module: '@hayzo/arabic/date',
    run: (input) => {
      const { region, month } = input as { region: string; month: number }
      const locale = resolveDateLocale('ar-' + region)
      return locale.ok ? monthName(month, 'gregory', locale.value) : unsupported(region)
    },
  },
  weekInfo: {
    calls: 'weekInfo(region)',
    module: '@hayzo/arabic/date',
    run: (input) => {
      const info = weekInfo(input as string)
      if (!info.supported) return unsupported(input as string)
      // The catalogue counts Monday as 1 … Sunday as 7 (ISO 8601); the library names the days.
      const iso = (day: (typeof WEEKDAYS)[number]) => WEEKDAYS.indexOf(day) || 7
      return { firstDay: iso(info.firstDay), weekend: info.weekend.map(iso) }
    },
  },
}
