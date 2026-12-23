import { useMemo, useState } from 'react'
import { createStepper, describeStepper, describeStepperBlock, type StepperTransition } from '@hayzo/headless/stepper'
import { useSite, type Bi } from '../prefs'
import { Canonical, Fact, Facts } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { createStepper, describeStepper } from '@hayzo/headless/stepper'

const stepper = createStepper(['details', 'address', 'payment'])
describeStepper(stepper.view(stepper.next(stepper.initial).state))`

const NAMES: Record<string, Bi> = { details: { ar: 'البيانات', en: 'Details' }, address: { ar: 'العنوان', en: 'Address' }, note: { ar: 'ملاحظة (اختياري)', en: 'Note (optional)' }, payment: { ar: 'الدفع', en: 'Payment' } }

export default function StepperDemo() {
  const { prefs, t } = useSite()
  const stepper = useMemo(() => createStepper(['details', 'address', { key: 'note', optional: true }, 'payment']), [])
  const [state, setState] = useState(stepper.initial)
  const [blocked, setBlocked] = useState<string | null>(null)
  const view = stepper.view(state)
  const invalid = view.steps.find((s) => s.current)?.validity === 'invalid'
  const go = ({ state: next, effects }: StepperTransition) => {
    setState(next)
    const stop = effects.find((e) => e.type === 'blocked')
    const why = stop?.type === 'blocked' ? describeStepperBlock(stop.code, prefs.language) : null
    setBlocked(why === null ? null : typeof why === 'string' ? why : Object.values(why).join(' '))
  }
  return (
    <>
      <ol className="hzs-steps">{view.steps.map((s) => <li key={s.key}><button type="button" data-state={s.state} aria-current={s.current ? 'step' : undefined} disabled={!s.reachable && !s.current} onClick={() => go(stepper.goTo(state, s.key))}><T text={NAMES[s.key]!} /></button></li>)}</ol>
      <label className="hzs-check"><input type="checkbox" checked={invalid} onChange={(e) => state.current && setState(stepper.setValidity(state, state.current, e.target.checked ? 'invalid' : 'valid'))} /><T text={{ ar: 'في هذه الخطوة خطأ', en: 'This step has an error' }} /></label>
      <div className="hzs-samples">
        <button type="button" className="hzs-chip" disabled={!view.canPrev} onClick={() => go(stepper.prev(state))}>{t({ ar: 'السابق', en: 'Previous' })}</button>
        <button type="button" className="hzs-chip" onClick={() => go(view.isLast ? stepper.complete(state) : stepper.next(state))}>{t(view.isLast ? { ar: 'إتمام', en: 'Finish' } : { ar: 'التالي', en: 'Next' })}</button>
      </div>
      {blocked ? <p className="hzs-error" role="alert"><bdi>{blocked}</bdi></p> : null}
      <Facts live>
        <Fact label={{ ar: 'المعروض', en: 'Shown' }}>{describeStepper(view, { language: prefs.language, numerals: prefs.numerals })}</Fact>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={view.completed ? 'completed' : state.current} /></Fact>
      </Facts>
    </>
  )
}
