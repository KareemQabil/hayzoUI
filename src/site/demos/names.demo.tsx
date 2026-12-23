import { useState } from 'react'
import { initials, normalizeNameForMatch, splitName } from '@hayzo/arabic/names'
import { useSite } from '../prefs'
import { Badge, Fact, Facts, PlainField, Samples } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { initials, splitName } from '@hayzo/arabic/names'

initials('د. سامي الحلبي')
splitName('خالد بن ماجد العتيبي').parts`

export default function NamesDemo() {
  const { t } = useSite()
  const [name, setName] = useState('د. عبد الله بن ماجد العتيبي')
  const [other, setOther] = useState('عبدالله بن ماجد العتيبى')
  const split = splitName(name)
  const same = normalizeNameForMatch(name) === normalizeNameForMatch(other)
  const chips = (parts: readonly { text: string; start: number }[]) => <span className="hzs-samples" dir="auto">{parts.length ? parts.map((p) => <Badge key={p.start}><bdi>{p.text}</bdi></Badge>) : '—'}</span>
  return (
    <>
      <PlainField label={{ ar: 'الاسم', en: 'Name' }} value={name} onValue={setName} dir="auto" />
      <Samples values={['د. عبد الله بن ماجد العتيبي', 'محمد علي', 'أبو بكر الحلبي', 'Sami Al-Halabi']} onPick={setName} />
      <PlainField label={{ ar: 'اسم للمقارنة', en: 'Name to compare' }} value={other} onValue={setOther} dir="auto" />
      <Facts live>
        <Fact label={{ ar: 'الأحرف الأولى', en: 'Initials' }} strong><span className="hzs-avatar" data-verbatim="">{initials(name)}</span></Fact>
        <Fact label={{ ar: 'الأجزاء', en: 'Parts' }}>{chips(split.parts)}</Fact>
        <Fact label={{ ar: 'اللقب', en: 'Title' }}>{chips(split.honorifics)}</Fact>
        <Fact label={{ ar: 'قد يكونان اسمًا واحدًا', en: 'Possibly the same name' }}>{t(same ? { ar: 'نعم', en: 'Yes' } : { ar: 'لا', en: 'No' })}</Fact>
      </Facts>
      <p className="hzs-hint"><T text={{ ar: 'هذا للعرض والبحث فقط. الاسم يُخزَّن كما كتبه صاحبه.', en: 'For display and search only. A name is stored as its owner wrote it.' }} /></p>
    </>
  )
}
