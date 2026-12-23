import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_SEARCH, matchText } from '@hayzo/arabic'
import { useSite, type Bi } from '../prefs'
import { describe, ENTRIES, FAMILIES, owners, STATUS_NAMES, type SpotEntry } from '../blind-spots/data'
import { runNaive } from '../blind-spots/naive'
import { loadRunners, runEntry, sameValue, summarise, type CaseResult, type EntryResult, type Outcome } from '../blind-spots/run'
import { Specimen } from '../blind-spots/specimens'
import { Reversal } from './Reversal'
import { Badge, Loading, PlainField, type BadgeTone } from '../ui/kit'
import { codePoints, T, Verbatim } from '../ui/text'

/** Runs the whole catalogue once per visit, in this browser. */
function useCatalogue() {
  const [state, setState] = useState<{ results: readonly EntryResult[]; broken: readonly string[] } | null>(null)
  useEffect(() => {
    let live = true
    void loadRunners().then(({ table, broken }) => {
      if (live) setState({ results: ENTRIES.map((e) => runEntry(e, table)), broken })
    })
    return () => { live = false }
  }, [])
  return state
}

const OUTCOMES: Record<Outcome, { name: Bi; tone: BadgeTone }> = {
  passed: { name: { ar: 'نجحت', en: 'Passed' }, tone: 'good' },
  failed: { name: { ar: 'فشلت', en: 'Failed' }, tone: 'bad' },
  review: { name: { ar: 'تنتظر مراجعة لغوي', en: 'Awaiting a specialist' }, tone: 'warn' },
  'not-runnable': { name: { ar: 'بلا مشغّل', en: 'Not runnable' }, tone: 'neutral' },
}

export function SummaryBar({ results, broken }: { results: readonly EntryResult[]; broken: readonly string[] }) {
  const { n } = useSite()
  const s = summarise(results)
  const segments = [
    { outcome: 'passed', count: s.passed },
    { outcome: 'failed', count: s.failed },
    { outcome: 'review', count: s.review },
    { outcome: 'not-runnable', count: s.notRunnable },
  ] as const
  return (
    <div className="hzs-summary" data-summary={JSON.stringify(s)}>
      <p className="hzs-summary__line">
        <strong className="hzs-num">{n(s.ran)}</strong> <T text={{ ar: `حالة شُغّلت الآن في هذا المتصفح، من ${s.total} حالة في ${results.length} مشكلة موثّقة.`, en: `cases ran just now in this browser, out of ${s.total} cases across ${results.length} documented problems.` }} />
      </p>
      <div className="hzs-summary__bar" aria-hidden="true">
        {segments.map((x) => (x.count ? <span key={x.outcome} data-outcome={x.outcome} style={{ flexGrow: x.count }} /> : null))}
      </div>
      <dl className="hzs-summary__legend">
        {segments.map((x) => (
          <div key={x.outcome} data-outcome={x.outcome}><dt><T text={OUTCOMES[x.outcome].name} /></dt><dd className="hzs-num">{n(x.count)}</dd></div>
        ))}
      </dl>
      {broken.length ? <p className="hzs-hint"><T text={{ ar: 'مشغّلات تعذّر تحميلها: ', en: 'Runners that failed to load: ' }} /><code dir="ltr">{broken.join(', ')}</code></p> : null}
    </div>
  )
}

function Value({ value, points }: { value: unknown; points: boolean }) {
  const strings: string[] = []
  const show = (v: unknown): React.ReactNode => {
    if (typeof v === 'string') {
      strings.push(v)
      return <Verbatim text={v} />
    }
    if (Array.isArray(v)) return <span className="hzs-chunks" dir="ltr">{v.length ? v.map((x, i) => <span key={i}>{show(x)}</span>) : '[ ]'}</span>
    if (typeof v === 'object' && v !== null) {
      return <span className="hzs-object">{Object.entries(v).map(([k, x]) => <span key={k}><code dir="ltr">{k}</code> {show(x)}</span>)}</span>
    }
    return <code dir="ltr">{String(v)}</code>
  }
  const body = show(value)
  return <>{body}{points ? strings.filter(Boolean).map((s, i) => <code key={i} dir="ltr" className="hzs-points">{codePoints(s)}</code>) : null}</>
}

function CaseRow({ result, op, points, compare }: { result: CaseResult; op: string; points: boolean; compare: boolean }) {
  const { t } = useSite()
  const { outcome } = result
  const other = runNaive(op, result.case.input)
  const tone = OUTCOMES[outcome].tone
  return (
    <tr data-outcome={outcome}>
      <td data-label={t({ ar: 'المدخل', en: 'Input' })}><Value value={result.case.input} points={points} /></td>
      <td data-label={t({ ar: 'المتوقع', en: 'Expected' })}><Value value={result.case.expected} points={points} /></td>
      <td data-label={t({ ar: 'الناتج', en: 'Actual' })}>{outcome === 'not-runnable' ? <span className="hzs-hint">{result.reason ? <T text={result.reason} /> : null}</span> : <Value value={result.actual} points={points} />}</td>
      <td data-label={t({ ar: 'الحكم', en: 'Verdict' })}>
        <Badge tone={tone}><T text={outcome === 'review' ? (result.matches ? { ar: 'يطابق، بانتظار المراجعة', en: 'Matches, awaiting review' } : { ar: 'يختلف، بانتظار المراجعة', en: 'Differs, awaiting review' }) : OUTCOMES[outcome].name} /></Badge>
      </td>
      {compare ? <td data-label={t({ ar: 'الحل الشائع', en: 'Common approach' })}>
        {other ? <span data-wrong={!sameValue(other.actual, result.case.expected) || undefined} className="hzs-naive"><Value value={other.actual} points={false} /></span> : null}
      </td> : null}
    </tr>
  )
}

export function SpotDetail({ result, headingLevel = 3 }: { result: EntryResult; headingLevel?: 2 | 3 }) {
  const { prefs, t } = useSite()
  const [points, setPoints] = useState(false)
  const { entry, runner } = result
  const text = describe(entry)
  const naive = runNaive(entry.op, entry.cases[0]?.input)
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <article className="hzs-spot" aria-labelledby={'spot-' + entry.id}>
      <Heading id={'spot-' + entry.id}><T verbatim text={{ ar: entry.name_ar, en: entry.name_en }} /></Heading>
      <p className="hzs-spot__meta">
        <code dir="ltr">{entry.id}</code>
        <Badge><T text={STATUS_NAMES[entry.status]} /></Badge>
        {entry.needs_review ? <Badge tone="warn"><T text={{ ar: 'تنتظر مراجعة لغوي', en: 'Awaiting a specialist' }} /></Badge> : null}
        <span className="hzs-owner">{owners(entry).map((o) => <code key={o} dir="ltr">{o}</code>)}</span>
      </p>
      <p className="hzs-spot__what"><T verbatim text={text.what} /></p>
      {prefs.language === 'ar' && text.impact ? <p><strong><T text={{ ar: 'الأثر: ', en: '' }} /></strong><T verbatim text={text.impact} /></p> : null}
      <p className="hzs-spot__rule"><strong><T text={{ ar: 'القاعدة: ', en: 'Rule: ' }} /></strong><T verbatim text={text.rule} /></p>
      <Specimen id={entry.id} />
      <div className="hzs-spot__calls">
        <span><T text={{ ar: 'يُستدعى: ', en: 'Calls: ' }} />{runner ? <code dir="ltr">{runner.calls}</code> : <T text={{ ar: 'لا يوجد مشغّل بعد', en: 'no runner yet' }} />}</span>
        {naive ? <span><T text={{ ar: 'الحل الشائع: ', en: 'Common approach: ' }} /><code dir="ltr">{naive.code}</code></span> : null}
        <label className="hzs-check"><input type="checkbox" checked={points} onChange={(e) => setPoints(e.target.checked)} /><T text={{ ar: 'نقاط الترميز', en: 'Code points' }} /></label>
      </div>
      <div className="hzs-tablewrap" tabIndex={0} role="region" aria-label={t({ ar: 'حالات الاختبار', en: 'Test cases' })}>
        <table className="hzs-cases">
          <thead><tr>
            <th scope="col"><T text={{ ar: 'المدخل', en: 'Input' }} /></th><th scope="col"><T text={{ ar: 'المتوقع', en: 'Expected' }} /></th><th scope="col"><T text={{ ar: 'الناتج', en: 'Actual' }} /></th>
            <th scope="col"><T text={{ ar: 'الحكم', en: 'Verdict' }} /></th>{naive ? <th scope="col"><T text={{ ar: 'الحل الشائع', en: 'Common approach' }} /></th> : null}
          </tr></thead>
          <tbody>{result.cases.map((c, i) => <CaseRow key={i} result={c} op={entry.op} points={points} compare={naive !== null} />)}</tbody>
        </table>
      </div>
    </article>
  )
}

/** The entry's overall mark in the list: the worst thing that happened in it. */
function worst(result: EntryResult): Outcome {
  for (const o of ['failed', 'review', 'passed'] as const) if (result.cases.some((c) => c.outcome === o)) return o
  return 'not-runnable'
}

export function matchesQuery(entry: SpotEntry, query: string): boolean {
  if (!query.trim()) return true
  return [entry.name_ar, entry.name_en, entry.id, entry.op, entry.rule_en, describe(entry).what.ar].some((s) => matchText(query, s, DEFAULT_SEARCH).match)
}

const FILTERS = ['all', 'failed', 'passed', 'review', 'not-runnable'] as const
type Filter = (typeof FILTERS)[number]

function Gallery({ initial, full }: { initial: string | null; full: boolean }) {
  const { t, n } = useSite()
  const catalogue = useCatalogue()
  const first = ENTRIES.find((e) => e.id === initial)
  const [family, setFamily] = useState<string | null>(first?.family ?? (full ? null : 'digits'))
  const [selected, setSelected] = useState(first?.id ?? 'D11')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const deferred = useDeferredValue(query)
  const list = useMemo(
    () => (catalogue?.results ?? []).filter((r) => {
      if (deferred.trim()) return matchesQuery(r.entry, deferred)
      if (filter !== 'all') return r.cases.some((c) => c.outcome === filter)
      return family === null || r.entry.family === family
    }),
    [catalogue, deferred, filter, family],
  )
  // Where the list scrolls on its own (small screens), start with the selected problem in view.
  const box = useRef<HTMLUListElement>(null)
  const loaded = catalogue !== null
  useEffect(() => {
    const item = box.current?.querySelector<HTMLElement>('[aria-current]')
    if (box.current && item) box.current.scrollTop = item.offsetTop - box.current.offsetTop - 60
  }, [loaded, family])
  if (!catalogue) return <Loading />
  const current = list.find((r) => r.entry.id === selected) ?? list[0]
  const searching = deferred.trim() !== ''
  return (
    <div className="hzs-gallery">
      <SummaryBar results={catalogue.results} broken={catalogue.broken} />
      <div className="hzs-gallery__tools">
        <PlainField type="search" label={{ ar: 'بحث في المشكلات', en: 'Search the problems' }} hint={{ ar: 'بحث المكتبة نفسه: `احمد` تجد `أحمد`.', en: 'The library’s own search: `احمد` finds `أحمد`.' }} value={query} onValue={setQuery} dir="auto" />
        <label className="hzs-field hzs-select"><span><T text={{ ar: 'النتيجة', en: 'Result' }} /></span>
          <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            {FILTERS.map((f) => <option key={f} value={f}>{t(f === 'all' ? { ar: 'الكل', en: 'All' } : OUTCOMES[f].name)}</option>)}
          </select>
        </label>
      </div>
      <div className="hzs-families" role="group" aria-label={t({ ar: 'العائلات', en: 'Families' })}>
        {full ? <button type="button" className="hzs-chip" aria-pressed={!searching && filter === 'all' && family === null} onClick={() => { setFamily(null); setFilter('all'); setQuery('') }}><T text={{ ar: 'الكل', en: 'All' }} /> <span className="hzs-num">{n(ENTRIES.length)}</span></button> : null}
        {FAMILIES.map((f) => (
          <button key={f.id} type="button" className="hzs-chip" aria-pressed={!searching && filter === 'all' && family === f.id} onClick={() => { setFamily(f.id); setFilter('all'); setQuery(''); setSelected(f.entries[0]!.id) }}>
            <T text={f.name} /> <span className="hzs-num">{n(f.entries.length)}</span>
          </button>
        ))}
      </div>
      {current ? (
        <div className="hzs-split">
          <ul ref={box} className="hzs-list" aria-label={t({ ar: 'المشكلات', en: 'Problems' })}>
            {list.map((r) => (
              <li key={r.entry.id}>
                <button type="button" aria-current={r === current || undefined} onClick={() => setSelected(r.entry.id)}>
                  <span className="hzs-dot" data-outcome={worst(r)} role="img" aria-label={t(OUTCOMES[worst(r)].name)} />
                  <span><T verbatim text={{ ar: r.entry.name_ar, en: r.entry.name_en }} /></span>
                  <code dir="ltr">{r.entry.id}</code>
                </button>
              </li>
            ))}
          </ul>
          <div key={current.entry.id} className="hzs-opens"><SpotDetail result={current} headingLevel={full ? 2 : 3} /></div>
        </div>
      ) : <p className="hzs-empty"><T text={{ ar: 'لا نتائج لهذا البحث.', en: 'Nothing matches this search.' }} /></p>}
    </div>
  )
}

/** One problem from each family, set large. The rows only travel while the page is scrolled, each in its own direction. */
function Names() {
  const first = FAMILIES.map((f) => f.entries[0]!)
  const half = Math.ceil(first.length / 2)
  return (
    <div className="hzs-names" data-ground="deep" aria-hidden="true">
      {[first.slice(0, half), first.slice(half)].map((row, i) => (
        <p key={i} data-row={i}>{row.map((e) => <span key={e.id}><T verbatim text={{ ar: e.name_ar, en: e.name_en }} /></span>)}</p>
      ))}
    </div>
  )
}

export default function BlindSpots() {
  return (
    <>
      <div className="hzs-band" data-ground="1"><Reversal /></div>
      <Names />
      <Gallery initial={null} full={false} />
      <p className="hzs-more"><a href="#/site/blind-spots/all"><T text={{ ar: 'كل المشكلات في صفحة واحدة', en: 'All problems on one page' }} /></a></p>
    </>
  )
}

export function BlindSpotsPage({ entry }: { entry: string | null }) {
  return (
    <>
      <h1><T text={{ ar: 'المشكلات التي تبقى بعد «دعم RTL»', en: 'The problems that remain after “RTL support”' }} /></h1>
      <Gallery initial={entry} full />
    </>
  )
}
