import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createOtp, describeOtpCell, describeOtpRejection, type OtpTransition } from '@hayzo/headless/otp'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Samples } from '../ui/kit'
import { keyOf } from './use-engine'

export const code = `import { createOtp } from '@hayzo/headless/otp'

const otp = createOtp()
otp.code(otp.paste(otp.initial, '١٢٣٤٥٦').state) // '123456'`

const SMS = 'رمز التحقق الخاص بك هو ٤٨٢٩١٣ صالح لمدة 5 دقائق'

export default function OtpDemo() {
  const { prefs, t } = useSite()
  const otp = useMemo(() => createOtp({ paste: 'extract' }), [])
  const [state, setState] = useState(otp.initial)
  const [refused, setRefused] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const move = useRef(false)
  // Focus follows once the new state has rendered: moving it earlier would let the cell's own focus handler act on the old one.
  useLayoutEffect(() => {
    if (move.current) box.current?.querySelectorAll('input')[state.focused]?.focus()
    move.current = false
  })
  const apply = ({ state: next, effects }: OtpTransition, follow = true) => {
    move.current = follow
    setState(next)
    const no = effects.find((e) => e.type === 'rejected')
    const why = no?.type === 'rejected' ? describeOtpRejection(no.code, { language: prefs.language }) : null
    setRefused(why === null ? null : typeof why === 'string' ? why : Object.values(why).join(' '))
  }
  return (
    <>
      <div ref={box} dir="ltr" className="hzs-otp" role="group" aria-label={t({ ar: 'رمز التحقق', en: 'One-time code' })} onPaste={(e) => { e.preventDefault(); apply(otp.paste(state, e.clipboardData.getData('text'))) }}>
        {otp.cells(state, { numerals: prefs.numerals }).map((c) => <input key={c.index} value={c.display} tabIndex={c.tabStop ? 0 : -1} inputMode="numeric" autoComplete={c.index ? 'off' : 'one-time-code'} aria-label={describeOtpCell(c.index, otp.length, { language: prefs.language, numerals: prefs.numerals })}
          onFocus={() => c.index !== state.focused && apply(otp.focus(state, c.index))} onKeyDown={(e) => { const r = otp.key(state, keyOf(e)); if (r.handled) { e.preventDefault(); apply(r) } }}
          onChange={(e) => apply(otp.input(state, c.display ? e.target.value.replace(c.display, '') : e.target.value))} />)}
      </div>
      <Samples values={['١٢٣٤٥٦', '۰۰۰۱۲۳', { value: SMS, show: { ar: 'رسالة كاملة', en: 'A whole message' } }, { value: '482913 / 771204', show: { ar: 'رمزان معًا', en: 'Two codes at once' } }]} onPick={(v) => apply(otp.paste(otp.clear(state).state, v), false)} />
      {refused ? <p className="hzs-error" role="alert"><bdi>{refused}</bdi></p> : null}
      <Facts live><Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={otp.code(state)} /></Fact></Facts>
    </>
  )
}
