import { useMemo, useState } from 'react'
import { createNumericInput, mapCaret, type NumericInputState } from '@hayzo/headless/numeric-input'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts } from '../ui/kit'
import { T } from '../ui/text'
import { useNumberInput } from './use-number-input'

export const code = `import { createNumericInput } from '@hayzo/headless/numeric-input'

const field = createNumericInput({ numerals: 'arab' })
const next = field.insert(state, '٥', caret) // → { state, caret }`

interface Step { action: { ar: string; en: string }; state: NumericInputState; caret: number }

/** A scripted edit, replayed through the engine: the caret is computed, not guessed. */
function script(numerals: 'arab' | 'latn'): Step[] {
  const field = createNumericInput({ numerals })
  const steps: Step[] = []
  let state = field.initial('1250.5')
  let caret = state.text.length
  const push = (action: Step['action'], next: { state: NumericInputState; caret: number }) => {
    ;({ state, caret } = next)
    steps.push({ action, state, caret })
  }
  push({ ar: 'الحقل قبل التركيز، والمؤشر في آخره', en: 'At rest, caret at the end' }, { state, caret })
  push({ ar: 'تركيز: يختفي التجميع ويبقى المؤشر بعد الرقم نفسه', en: 'Focus: grouping goes, the caret stays after the same digit' }, field.focus(state, caret))
  push({ ar: 'مؤشر بعد أول رقمين', en: 'Caret after the first two digits' }, { state, caret: 2 })
  push({ ar: 'كتابة ٩ في وسط العدد', en: 'Type ٩ in the middle' }, field.insert(state, '٩', caret))
  push({ ar: 'حذف حرف إلى الخلف', en: 'Delete one character back' }, field.delete(state, 'backward', caret))
  push({ ar: 'خروج: يعود التجميع، والمؤشر محسوب بالأرقام لا بالحروف', en: 'Blur: grouping returns; the caret is counted in digits, not characters' }, field.blur(state, caret))
  return steps
}

export default function NumericInputDemo() {
  const { prefs, n, t } = useSite()
  const { state, inputProps } = useNumberInput({ numerals: prefs.numerals }, '1250.5')
  const steps = useMemo(() => script(prefs.numerals), [prefs.numerals])
  const [at, setAt] = useState(0)
  const step = steps[at]!
  return (
    <>
      <div className="hzs-field"><label htmlFor="ni-live"><T text={{ ar: 'حقل عادي فوق المحرك', en: 'A plain input on the engine' }} /></label><input id="ni-live" autoComplete="off" {...inputProps} /></div>
      <Facts live>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={state.value} /></Fact>
        <Fact label={{ ar: 'الحالة', en: 'Status' }}><code dir="ltr">{state.error?.code ?? state.status}</code></Fact>
      </Facts>
      <div className="hzs-stepper">
        <p className="hzs-stepper__title"><T text={{ ar: 'المؤشر خطوة بخطوة', en: 'The caret, step by step' }} /></p>
        <p className="hzs-caretline" dir="ltr" aria-hidden="true" data-verbatim="">{step.state.text.slice(0, step.caret)}<i />{step.state.text.slice(step.caret)}</p>
        <p aria-live="polite"><span className="hzs-num">{n(at + 1)}/{n(steps.length)}</span> <T text={step.action} /> <span className="hzs-hint"><T text={{ ar: 'موضع المؤشر:', en: 'caret offset:' }} /> <code dir="ltr">{step.caret}</code></span></p>
        <div className="hzs-samples">
          <button type="button" className="hzs-chip" disabled={at === 0} onClick={() => setAt(at - 1)}>{t({ ar: 'السابق', en: 'Previous' })}</button>
          <button type="button" className="hzs-chip" disabled={at === steps.length - 1} onClick={() => setAt(at + 1)}>{t({ ar: 'التالي', en: 'Next' })}</button>
        </div>
        <p className="hzs-hint"><code dir="ltr">mapCaret('1250.5', '1,250.5', 4) → {mapCaret('1250.5', '1,250.5', 4)}</code></p>
      </div>
    </>
  )
}
