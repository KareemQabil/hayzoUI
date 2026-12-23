/** Small shared pieces of the site. Class names are `hzs-*`; nothing here touches elements inside an ExperienceScope. */
import { Component, Suspense, useEffect, useId, useRef, useState, type ComponentType, type InputHTMLAttributes, type ReactNode } from 'react'
import { useSite, type Bi } from '../prefs'
import { T } from './text'

export function Segmented<V extends string>({ label, value, options, onChange, showLabel = false }: { label: Bi; value: V; options: readonly { value: V; label: ReactNode; name?: Bi }[]; onChange: (value: V) => void; showLabel?: boolean }) {
  const { t } = useSite()
  const name = useId()
  return (
    <fieldset className="hzs-seg">
      <legend className={showLabel ? 'hzs-seg__legend' : 'hzs-sr'}><T text={label} /></legend>
      <div className="hzs-seg__track">
        {options.map((o) => (
          <label key={o.value} className="hzs-seg__item" data-checked={o.value === value || undefined}>
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} aria-label={o.name ? t(o.name) : undefined} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: Bi
  hint?: Bi
  value: string
  onValue: (value: string) => void
}
/** A plain labelled `<input>`: the demos show engines, not our own field. */
export function PlainField({ label, hint, value, onValue, ...rest }: FieldProps) {
  const id = useId()
  return (
    <div className="hzs-field">
      <label htmlFor={id}><T text={label} /></label>
      <input data-verbatim="" {...rest} id={id} value={value} onChange={(e) => onValue(e.target.value)} aria-describedby={hint ? id + 'h' : undefined} autoComplete="off" spellCheck={false} />
      {hint ? <p id={id + 'h'} className="hzs-hint"><T text={hint} /></p> : null}
    </div>
  )
}

/** Ready-made inputs for a field. `show` defaults to the value itself. */
export function Samples({ values, onPick, label = { ar: 'أمثلة', en: 'Examples' } }: { values: readonly (string | { value: string; show: Bi })[]; onPick: (value: string) => void; label?: Bi }) {
  const { t } = useSite()
  return (
    <div className="hzs-samples" role="group" aria-label={t(label)}>
      {values.map((v) => {
        const value = typeof v === 'string' ? v : v.value
        return (
          <button key={value} type="button" className="hzs-chip" onClick={() => onPick(value)}>
            {typeof v === 'string' ? <bdi data-verbatim="">{v}</bdi> : <T text={v.show} />}
          </button>
        )
      })}
    </div>
  )
}

export function Facts({ children, live = false }: { children: ReactNode; live?: boolean }) {
  return <dl className="hzs-facts" aria-live={live ? 'polite' : undefined}>{children}</dl>
}
export function Fact({ label, children, strong = false }: { label: Bi; children: ReactNode; strong?: boolean }) {
  return (
    <div className="hzs-fact" data-strong={strong || undefined}>
      <dt><T text={label} /></dt>
      <dd>{children}</dd>
    </div>
  )
}
/** A canonical value: ASCII, left-to-right, identical whatever the display preferences are. */
export function Canonical({ value }: { value: string | null }) {
  return <code className="hzs-canonical" dir="ltr" data-canonical={value ?? 'null'}>{value ?? 'null'}</code>
}

export type BadgeTone = 'neutral' | 'good' | 'bad' | 'warn'
export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className="hzs-badge" data-tone={tone}>{children}</span>
}

export function CodeBlock({ code, label = { ar: 'الكود', en: 'Code' } }: { code: string; label?: Bi }) {
  const { t } = useSite()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <figure className="hzs-codeblock">
      <figcaption>
        <span><T text={label} /></span>
        <button type="button" onClick={copy} className="hzs-textbtn">{t(copied ? { ar: 'نُسخ', en: 'Copied' } : { ar: 'نسخ', en: 'Copy' })}</button>
      </figcaption>
      <pre dir="ltr" tabIndex={0} role="region" aria-label={t(label)}><code>{code}</code></pre>
    </figure>
  )
}

/** What a missing or broken module looks like: a card with its name. The rest of the page is unaffected. */
export function Building({ name, detail }: { name: string; detail?: string }) {
  return (
    <div className="hzs-building" role="note">
      <strong><T text={{ ar: 'قيد البناء', en: 'Under construction' }} /></strong>
      <code dir="ltr">{name}</code>
      {detail ? <span dir="ltr" className="hzs-building__detail" data-verbatim="">{detail}</span> : null}
    </div>
  )
}

export class DemoBoundary extends Component<{ name: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }
  componentDidUpdate(previous: { name: string }) {
    if (previous.name !== this.props.name && this.state.error) this.setState({ error: null })
  }
  render() {
    return this.state.error ? <Building name={this.props.name} detail={this.state.error.message.slice(0, 160)} /> : this.props.children
  }
}

export function Loading() {
  return <p className="hzs-loading" role="status"><T text={{ ar: 'جارٍ التحميل…', en: 'Loading…' }} /></p>
}

export function Isolated({ name, component: Body }: { name: string; component: ComponentType }) {
  return (
    <DemoBoundary name={name}>
      <Suspense fallback={<Loading />}><Body /></Suspense>
    </DemoBoundary>
  )
}

/** True once the element has come near the viewport (or at once when `now`). Never goes back to false. */
export function useNear<E extends HTMLElement>(now: boolean) {
  const ref = useRef<E>(null)
  const [near, setNear] = useState(now || typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (now) setNear(true)
    const el = ref.current
    if (near || now || !el) return
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '700px 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [near, now])
  return [ref, near] as const
}
