import { useState } from 'react'
import { formatIban, validateIban } from '@hayzo/arabic/iban'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, PlainField, Samples } from '../ui/kit'

export const code = `import { validateIban } from '@hayzo/arabic/iban'

const iban = validateIban('SA03 8000 0000 6080 1016 7519')
iban.status // 'valid': well-formed, not "this account exists"`

export default function IbanDemo() {
  const { prefs, n } = useSite()
  const [text, setText] = useState('SA03 8000 0000 6080 1016 7519')
  const r = validateIban(text)
  return (
    <>
      <PlainField label={{ ar: 'رقم الآيبان', en: 'IBAN' }} hint={{ ar: '«صحيح» تعني سليم البنية، ولا تعني أن الحساب موجود.', en: '“Valid” means well-formed. It does not mean the account exists.' }} value={text} onValue={setText} dir="ltr" />
      <Samples values={['SA03 8000 0000 6080 1016 7519', 'EG38 0019 0005 0000 0000 2631 8000 2', 'SA03 8000 0000 6080 1016 7591', 'SA٠٣٨٠٠٠٠٠٠٠٦٠٨٠١٠١٦٧٥١٩', 'SA03 8000']} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={r.iban} /></Fact>
        <Fact label={{ ar: 'الحالة', en: 'Status' }}><code dir="ltr">{r.error?.code ?? r.status}</code></Fact>
        {r.iban ? <Fact label={{ ar: 'المعروض', en: 'Shown' }}><span data-verbatim="">{formatIban(r.iban)}</span></Fact> : null}
        {r.bankCode ? <Fact label={{ ar: 'رمز البنك', en: 'Bank code' }}><code dir="ltr">{r.bankCode}</code></Fact> : null}
        {r.error?.expectedLength ? <Fact label={{ ar: 'الطول المتوقع', en: 'Expected length' }}>{n(r.error.expectedLength)}</Fact> : null}
        {r.error ? <Fact label={{ ar: 'الرسالة', en: 'Message' }}><bdi>{r.error.message[prefs.language]} {r.error.fix[prefs.language]}</bdi></Fact> : null}
      </Facts>
    </>
  )
}
