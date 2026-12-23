import { useEffect } from 'react'
import { createToaster, queuedToasts, visibleToasts, type ToastTone } from '@hayzo/headless/toast'
import { useSite, type Bi } from '../prefs'
import { Fact, Facts } from '../ui/kit'
import { T } from '../ui/text'
import { useEngine } from './use-engine'

export const code = `import { createToaster } from '@hayzo/headless/toast'

const toaster = createToaster({ now: Date.now, setTimeout, clearTimeout })
toaster.add({ payload: 'تم الحفظ', tone: 'success' })`

const SAMPLES: readonly { tone: ToastTone; label: Bi; text: Bi }[] = [
  { tone: 'success', label: { ar: 'نجاح', en: 'Success' }, text: { ar: 'حُفظت الفاتورة.', en: 'The invoice was saved.' } },
  { tone: 'info', label: { ar: 'معلومة', en: 'Info' }, text: { ar: 'توجد نسخة أحدث من القائمة.', en: 'A newer version of the list is available.' } },
  { tone: 'danger', label: { ar: 'خطأ', en: 'Error' }, text: { ar: 'لم يُرسَل الإيصال. يمكن إعادة المحاولة.', en: 'The receipt was not sent. It can be tried again.' } },
]

export default function ToastDemo() {
  const { t, n } = useSite()
  const [toaster, refresh] = useEngine(() => createToaster<Bi>({ now: () => performance.now(), setTimeout: (f, ms) => window.setTimeout(f, ms), clearTimeout: (h) => window.clearTimeout(h as number) }))
  useEffect(() => toaster.subscribe(refresh), [toaster, refresh])
  const state = toaster.getState()
  return (
    <>
      <div className="hzs-samples">{SAMPLES.map((s) => <button key={s.tone} type="button" className="hzs-chip" onClick={() => { toaster.add({ payload: s.text, tone: s.tone }); refresh() }}><T text={s.label} /></button>)}</div>
      <div className="hzs-toasts" role="log" aria-label={t({ ar: 'التنبيهات', en: 'Notifications' })} onMouseEnter={() => toaster.pause('hover')} onMouseLeave={() => toaster.resume('hover')}>
        {visibleToasts(state).map((x) => <div key={x.id} className="hzs-toast" data-tone={x.tone}><span><T text={x.payload} /></span><button type="button" className="hzs-textbtn" onClick={() => { toaster.dismiss(x.id); refresh() }}>{t({ ar: 'إغلاق', en: 'Dismiss' })}</button></div>)}
      </div>
      <Facts><Fact label={{ ar: 'في الانتظار', en: 'Waiting' }}>{n(queuedToasts(state).length)}</Fact></Facts>
      <p className="hzs-hint"><T text={{ ar: 'المؤشر فوق التنبيهات يوقف الوقت. ورسالة الخطأ لا تختفي وحدها.', en: 'Hovering stops the clock. An error never disappears by itself.' }} /></p>
    </>
  )
}
