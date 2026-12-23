import { useMemo, useReducer, useEffect, useState } from 'react'
import { createFormStore, type Validator } from '@hayzo/headless/form'
import { builtinMessages, format } from '@hayzo/arabic/messages'
import { parsePhone } from '@hayzo/arabic/phone'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, PlainField } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { createFormStore } from '@hayzo/headless/form'

const form = createFormStore({ initialValues: { name: null, phone: null } })
form.register('name', { validators: [(v) => (v ? null : 'required')] }) // a code, not a sentence`

const required: Validator = (v) => (v === null || v === undefined ? 'required' : null)
const phone: Validator = (v) => (typeof v === 'string' && !parsePhone(v, { region: 'EG' }).e164 ? 'invalid-phone' : null)

export default function FormDemo() {
  const { prefs, t } = useSite()
  const store = useMemo(() => createFormStore({ initialValues: { name: null, phone: null } }), [])
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  const [saved, setSaved] = useState<string | null>(null)
  useEffect(() => {
    const off = [store.register('name', { validators: [required], validateOn: 'blur' }), store.register('phone', { validators: [required, phone], validateOn: 'blur' }), store.subscribe(refresh)]
    return () => off.forEach((f) => f())
  }, [store])
  const say = (path: string) => {
    const { error } = store.getField(path)
    if (!error) return null
    const text = error === 'required' || error === 'invalid-phone' ? format(error, undefined, { locale: prefs.language, numerals: prefs.numerals }) : error
    return <p className="hzs-error" role="alert">{builtinMessages.has(error) ? text : <code dir="ltr">{error}</code>}</p>
  }
  const field = (path: 'name' | 'phone') => ({ value: String(store.getField(path).value ?? ''), onValue: (v: string) => store.setValue(path, v), onBlur: () => store.blur(path), 'aria-invalid': store.getField(path).error ? true : undefined })
  return (
    <form noValidate className="hzs-form" onSubmit={(e) => { e.preventDefault(); void store.submit((values) => setSaved(JSON.stringify(values))) }}>
      <div><PlainField label={{ ar: 'اسم العميل', en: 'Customer name' }} dir="auto" {...field('name')} />{say('name')}</div>
      <div><PlainField label={{ ar: 'الهاتف', en: 'Phone' }} type="tel" dir="ltr" {...field('phone')} />{say('phone')}</div>
      <button type="submit" className="hzs-btn" data-kind="solid"><T text={{ ar: 'حفظ', en: 'Save' }} /></button>
      <Facts live>
        <Fact label={{ ar: 'رموز الأخطاء', en: 'Error codes' }}><code dir="ltr">{[store.getField('name').error, store.getField('phone').error].filter(Boolean).join(', ') || '—'}</code></Fact>
        <Fact label={{ ar: 'القيم', en: 'Values' }} strong><Canonical value={JSON.stringify(store.getSnapshot().values)} /></Fact>
        {saved ? <Fact label={{ ar: 'آخر حفظ', en: 'Last saved' }}><Canonical value={saved} /></Fact> : null}
      </Facts>
      <p className="hzs-hint">{t({ ar: 'المخزن يعيد رمزًا، والجملة تأتي من محرك الرسائل بلغة الصفحة.', en: 'The store returns a code; the sentence comes from the message engine in the page’s language.' })}</p>
    </form>
  )
}
