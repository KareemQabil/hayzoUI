import { useEffect, useMemo, useState } from 'react'
import { createStreamDirection, detectDirection, graphemeLength, truncate } from '@hayzo/arabic/text'
import { useSite } from '../prefs'
import { Fact, Facts, PlainField } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { createStreamDirection } from '@hayzo/arabic/text'

const stream = createStreamDirection({ patience: 2 })
for await (const chunk of reply) render(stream.push(chunk), stream.blocks)`

const REPLY = '1. API هي واجهة برمجية تربط بين نظامين.\n\nREST is one common style for it.\n\n- `GET` لقراءة البيانات\n- `POST` لإرسالها'
const CHUNK = 4

export default function TextDemo() {
  const { n, t } = useSite()
  const [at, setAt] = useState(REPLY.length)
  const [text, setText] = useState('مُحَمَّد عبد الله')
  const [max, setMax] = useState(6)
  const running = at < REPLY.length
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setAt((x) => Math.min(REPLY.length, x + CHUNK)), 70)
    return () => clearTimeout(timer)
  }, [at, running])
  const blocks = useMemo(() => {
    const stream = createStreamDirection({ patience: 2 })
    for (let i = 0; i < at; i += CHUNK) stream.push(REPLY.slice(i, Math.min(at, i + CHUNK)))
    return stream.blocks
  }, [at])
  return (
    <>
      <button type="button" className="hzs-btn" style={{ justifySelf: 'start' }} disabled={running} onClick={() => setAt(0)}><T text={{ ar: 'تشغيل رد يصل قطعة قطعة', en: 'Play a reply that arrives in pieces' }} /></button>
      <div className="hzs-stream" data-verbatim="" aria-live="off">{blocks.map((b) => <p key={b.index} dir={b.dir} style={{ whiteSpace: 'pre-wrap' }}>{REPLY.slice(b.start, Math.min(b.end, at)).trimEnd()} <code className="hzs-hint" dir="ltr">{b.direction}</code></p>)}</div>
      <p className="hzs-hint">{t({ ar: 'اتجاه كل كتلة يتحدد من محتواها ثم لا ينقلب.', en: 'Each block gets its direction from its content, and never flips afterwards.' })}</p>
      <PlainField label={{ ar: 'نص للقصّ', en: 'Text to cut' }} value={text} onValue={setText} dir="auto" />
      <label className="hzs-field"><span><T text={{ ar: 'أقصى طول', en: 'Maximum length' }} /> <output className="hzs-num">{n(max)}</output></span><input type="range" min={1} max={16} value={max} onChange={(e) => setMax(Number(e.target.value))} /></label>
      <Facts live>
        <Fact label={{ ar: 'قصّ يحفظ الحركات', en: 'Cut that keeps marks' }} strong><bdi data-verbatim="" className="hzs-large">{truncate(text, max)}</bdi></Fact>
        <Fact label={{ ar: 'القصّ الشائع', en: 'The common cut' }}><bdi data-verbatim="" className="hzs-large" data-wrong="">{text.slice(0, max)}</bdi> <code dir="ltr">slice(0, {max})</code></Fact>
        <Fact label={{ ar: 'ما يعدّه القارئ', en: 'What a reader counts' }}>{n(graphemeLength(text))} <span className="hzs-hint"><code dir="ltr">length = {text.length}</code></span></Fact>
        <Fact label={{ ar: 'الاتجاه', en: 'Direction' }}><code dir="ltr">{String(detectDirection(text))}</code></Fact>
      </Facts>
    </>
  )
}
