/**
 * An Arabic terminal in the page. The scrollback stores the lines that were typed and re-runs them, so changing the
 * language or the numerals redraws every earlier answer while its stored value stays the same.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { graphemes } from '@hayzo/arabic/text'
import { useSite, type Bi } from '../prefs'
import { Canonical } from '../ui/kit'
import { Mixed, T } from '../ui/text'
import { answer, COMMANDS, complete, run, type Line } from './commands'
import './terminal.css'

interface Entry {
  id: number
  typed: string
  /** What ran: differs from `typed` when the visitor answered a question with its number. */
  line: string
}

const EXAMPLES = ['money', 'discount', 'message', 'compare', 'find', 'check', 'cells'] as const
const COPY = {
  title: { ar: 'الترمينال العربي', en: 'The Arabic terminal' },
  intro: {
    ar: 'اكتب الأمر كما تقوله، وصِل أمرًا بأمر بكلمة «ثم». وإن احتمل كلامك معنيين يسألك الترمينال قبل أن يحسب.',
    en: 'Type a command the way you would say it, and join commands with “then”. When your words can mean two things, the terminal asks before it calculates.',
  },
  log: { ar: 'ما كُتب ونتائجه', en: 'Commands and their results' },
  input: { ar: 'اكتب أمرًا', en: 'Type a command' },
  examples: { ar: 'جرّب', en: 'Try' },
  keys: { ar: 'السهم لأعلى يعيد ما كتبته، وTab يكمل اسم الأمر.', en: 'Up arrow brings back what you typed, and Tab completes a command name.' },
  limits: {
    ar: 'كل نتيجة من محركات المكتبة، وتُحسب في متصفحك. الأسماء والمنتجات للمثال. تجربة داخل الصفحة، وليست طرفية لنظام التشغيل.',
    en: 'Every result comes from the library’s engines and is computed in your browser. Names and products are examples. It is an experiment in a page, not a shell for your system.',
  },
} satisfies Record<string, Bi>

const showInvisible = (text: string) => text.replace(/\u202e/gu, '[U+202E]')

function Marked({ text, ranges }: { text: string; ranges: readonly (readonly [number, number])[] }) {
  const { dir } = useSite()
  if (ranges.length === 0) return <Mixed text={text} base={dir} />
  let at = 0
  return (
    <bdi>
      {ranges.map(([start, end]) => {
        const before = text.slice(at, start)
        at = end
        return <span key={start}>{before}<mark>{text.slice(start, end)}</mark></span>
      })}
      {text.slice(at)}
    </bdi>
  )
}

function Output({ line, onChoose }: { line: Line; onChoose: ((n: number) => void) | null }) {
  const { dir, prefs } = useSite()
  switch (line.kind) {
    case 'text': return <p data-tone={line.tone}><T text={line.text} /></p>
    case 'pair': return (
      <p className="hzt-pair"><span className="hzt-label"><T text={line.label} /></span>{line.stored ? <Canonical value={line.value} /> : <span data-verbatim=""><Mixed text={line.value} base={dir} /></span>}</p>
    )
    case 'match': return <p data-verbatim=""><Marked text={line.text} ranges={line.ranges} /></p>
    case 'cells': return (
      <p className="hzt-cells"><span className="hzs-sr">{line.text}</span><span aria-hidden="true" dir="ltr">{graphemes(line.text).map((g, i) => <span key={i}>{g}</span>)}</span></p>
    )
    case 'choice': return (
      <p><button type="button" className="hzt-choice" disabled={!onChoose} onClick={() => onChoose?.(line.number)}><span className="hzs-num">{prefs.numerals === 'arab' ? '٠١٢٣٤٥٦٧٨٩'[line.number] : line.number}</span> <Mixed text={line.text} base={dir} /></button></p>
    )
    case 'help': return (
      <dl className="hzt-help">{COMMANDS.map((c) => <div key={c.id}><dt>{c.names[prefs.language][0]}</dt><dd><T text={c.about} /></dd></div>)}</dl>
    )
  }
}

export default function Terminal({ today }: { today?: string }) {
  const { t, dir, prefs } = useSite()
  const [now] = useState(() => today ?? new Intl.DateTimeFormat('en-CA').format(new Date()))
  const context = useMemo(() => ({ language: prefs.language, numerals: prefs.numerals, today: now }), [prefs.language, prefs.numerals, now])
  const first = COMMANDS[0]!.example[prefs.language]
  const [entries, setEntries] = useState<Entry[]>(() => [{ id: 0, typed: first, line: first }])
  const [value, setValue] = useState('')
  const [back, setBack] = useState(0)
  const next = useRef(1)
  const input = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const id = useId()
  const results = useMemo(() => entries.map((e) => ({ ...e, result: run(e.line, context) })), [entries, context])
  const open = results.at(-1)?.result.choices ?? []

  useEffect(() => {
    if (next.current > 1 && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [entries])

  const submit = (typed: string) => {
    const line = answer(typed, open) ?? typed.trim()
    if (!line) return
    setValue('')
    setBack(0)
    if (run(line, context).clear) return setEntries([])
    setEntries((old) => [...old.slice(-49), { id: next.current++, typed, line }])
  }
  const recall = (step: number) => {
    const typed = entries.map((e) => e.typed)
    const to = Math.min(Math.max(back + step, 0), typed.length)
    setBack(to)
    setValue(to === 0 ? '' : typed[typed.length - to]!)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      recall(e.key === 'ArrowUp' ? 1 : -1)
    } else if (e.key === 'Tab' && !e.shiftKey && e.currentTarget.selectionStart === value.length) {
      const done = complete(value, prefs.language)
      if (done === null) return
      e.preventDefault()
      setValue(done)
    }
  }

  return (
    <>
      <h1><T text={COPY.title} /></h1>
      <p className="hzt-intro"><T text={COPY.intro} /></p>
      <div className="hzt" dir={dir}>
        <div ref={log} className="hzt-log" role="log" aria-label={t(COPY.log)} tabIndex={0}>
          {results.map((e, i) => (
            <div key={e.id} className="hzt-entry">
              <p className="hzt-typed" data-verbatim=""><span aria-hidden="true">›</span> <Mixed text={showInvisible(e.typed)} base={dir} /></p>
              {e.typed.trim() !== e.line ? <p className="hzt-ran" data-verbatim=""><Mixed text={e.line} base={dir} /></p> : null}
              {e.result.lines.map((line, k) => <Output key={k} line={line} onChoose={i === results.length - 1 ? (n) => { submit(String(n)); input.current?.focus() } : null} />)}
            </div>
          ))}
        </div>
        <form className="hzt-form" onSubmit={(e) => { e.preventDefault(); submit(value) }}>
          <label htmlFor={id}><span aria-hidden="true">›</span><span className="hzs-sr"><T text={COPY.input} /></span></label>
          <input ref={input} id={id} data-verbatim="" dir={dir} value={value} onChange={(e) => { setValue(e.target.value); setBack(0) }} onKeyDown={onKeyDown} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go" placeholder={t(COPY.input)} aria-describedby={id + 'k'} />
        </form>
      </div>
      <div className="hzt-try">
        <p id={id + 'k'} className="hzs-hint"><T text={COPY.keys} /></p>
        <div className="hzs-samples" role="group" aria-label={t(COPY.examples)}>
          {EXAMPLES.map((name) => COMMANDS.find((c) => c.id === name)!.example[prefs.language]).concat(t({ ar: 'مساعدة', en: 'help' })).map((example) => (
            <button key={example} type="button" className="hzs-chip" onClick={() => submit(example)}><span data-verbatim=""><Mixed text={showInvisible(example)} base={dir} /></span></button>
          ))}
        </div>
        <p className="hzs-hint"><T text={COPY.limits} /></p>
      </div>
    </>
  )
}
