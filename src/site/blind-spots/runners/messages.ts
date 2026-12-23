import { defineMessages, isolateValue } from '@hayzo/arabic/messages'
import { formatList } from '@hayzo/arabic/list'
import type { RunnerTable } from '../run'

// Whole sentences per plural category, written here as an application would write them.
const minute = { one: 'دقيقة', two: 'دقيقتين', few: 'دقائق', many: 'دقيقة', other: 'دقيقة' }
const app = defineMessages({
  ago: { ar: (p: { n: number }, t) => `قبل ${t.counted(p.n, minute)}`, en: (p: { n: number }, t) => `${t.v(p.n)} min ago` },
  soon: { ar: (p: { n: number }, t) => `خلال ${t.counted(p.n, minute)}`, en: (p: { n: number }, t) => `in ${t.v(p.n)} min` },
  selected: {
    ar: { plural: 'n', zero: 'لا عناصر محددة', one: 'عنصر واحد محدد', two: 'عنصران محددان', few: '{n} عناصر محددة', many: '{n} عنصرًا محددًا', other: '{n} عنصر محدد' },
    en: { plural: 'n', one: '{n} item selected', other: '{n} items selected' },
  },
})

export const runners: RunnerTable = {
  relativeMinutes: {
    calls: "messages.format('ago', { n })",
    module: '@hayzo/arabic/messages',
    run: (input) => app.format((input as number) < 0 ? 'ago' : 'soon', { n: Math.abs(input as number) }, { isolate: false }),
  },
  selectedItems: { calls: "messages.format('selected', { n })", module: '@hayzo/arabic/messages', run: (input) => app.format('selected', { n: input as number }, { isolate: false }) },
  isolateValue: { calls: 'isolateValue(value)', module: '@hayzo/arabic/messages', run: (input) => isolateValue(input as string) },
  joinList: { calls: 'formatList(items, { isolate: false })', module: '@hayzo/arabic/list', run: (input) => formatList(input as string[], { isolate: false }) },
}
