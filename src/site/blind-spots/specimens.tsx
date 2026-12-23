/** Problems that are seen, not computed. Add an entry by id; the gallery shows it above the cases. */
import type { ReactNode } from 'react'
import { useSite, type Bi } from '../prefs'
import { T } from '../ui/text'

const VOCALISED = 'مُؤَسَّسَةٌ تُقَدِّرُ الْقِيمَةَ'
const box = (label: string, wrong: boolean, body: ReactNode) => ({ label, wrong, body })

const SPECIMENS: Readonly<Record<string, { note: Bi; items: ReturnType<typeof box>[] }>> = {
  Y1: {
    note: { ar: 'النص نفسه في هذا المتصفح، بتباعد وبلا تباعد.', en: 'The same text in this browser, with and without letter spacing.' },
    items: [box('letter-spacing: 0.12em', true, <span style={{ letterSpacing: '0.12em' }}>فاتورة مبيعات</span>), box('letter-spacing: 0', false, <span>فاتورة مبيعات</span>)],
  },
  Y3: {
    note: { ar: 'الإطار هو صندوق السطر، وما يخرج عنه مقصوص.', en: 'The frame is the line box; whatever leaves it is clipped.' },
    items: [1, 1.2, 1.9].map((lineHeight) => box('line-height: ' + lineHeight, lineHeight < 1.5, <span className="hzs-clip" style={{ lineHeight }}>{VOCALISED}</span>)),
  },
  B1: {
    note: { ar: 'السطر من اليمين، والاسم مرة بلا عزل ومرة معزول.', en: 'A right-to-left line, with the name bare and then isolated.' },
    items: [box('C++', true, <>خبرة في لغة C++</>), box('<bdi>C++</bdi>', false, <>خبرة في لغة <bdi>C++</bdi></>)],
  },
}

export function Specimen({ id }: { id: string }) {
  const { t } = useSite()
  const specimen = SPECIMENS[id]
  if (!specimen) return null
  return (
    <figure className="hzs-specimens">
      <figcaption className="hzs-hint"><T text={specimen.note} /></figcaption>
      {specimen.items.map((item) => (
        <div key={item.label}>
          <p lang="ar" dir="rtl" data-verbatim="">{item.body}</p>
          <span data-wrong={item.wrong || undefined}><code dir="ltr">{item.label}</code> {t(item.wrong ? { ar: 'خلل', en: 'Defect' } : { ar: 'سليم', en: 'Correct' })}</span>
        </div>
      ))}
    </figure>
  )
}
