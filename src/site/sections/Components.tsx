import { useDeferredValue, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Button, ExperienceScope, Switch, TextField } from '@hayzo/react'
import { CONTEXTS, defineBrand, VISUAL_SYSTEMS, type ContextId, type VisualSystemId } from '@hayzo/styles'
import { groupLabs } from '../labs/groups'
import { loadLabs, type LoadedLab } from '../labs/registry'
import { useSite, type Bi } from '../prefs'
import { mountsAll } from '../routes'
import { Building, DemoBoundary, Loading, PlainField, Segmented } from '../ui/kit'
import { T } from '../ui/text'

const VISUAL_NAMES: Record<string, Bi> = { quiet: { ar: 'هادئ', en: 'Quiet' }, editorial: { ar: 'تحريري', en: 'Editorial' }, soft: { ar: 'ناعم', en: 'Soft' } }
const CONTEXT_NAMES: Record<string, Bi> = { erp: { ar: 'محاسبة مكثفة', en: 'Dense ERP' }, pos: { ar: 'نقطة بيع باللمس', en: 'Touch POS' }, saas: { ar: 'تطبيق ويب', en: 'Web app' } }
const VISUALS = Object.keys(VISUAL_SYSTEMS) as VisualSystemId[]
const CONTEXT_IDS = Object.keys(CONTEXTS) as ContextId[]

/** The site's own accent, brought the way an application brings its brand. Follow `--site-accent` when that changes. */
const CATALOGUE = { brands: [defineBrand({ id: 'site', name: 'hayzoUI site', accent: { light: '#ce5f4a', dark: '#31a0b5' } })] }

/** The control bar, as an experience selection. Everything the scope supports follows it. */
function useSelection() {
  const { prefs, motion } = useSite()
  return { language: prefs.language, numerals: prefs.numerals, calendar: prefs.calendar, appearance: prefs.appearance, motion, brand: 'site' } as const
}

const SUBJECTS = {
  button: { name: { ar: 'زر', en: 'Button' }, code: '<Button onPress={collect}>…</Button>' },
  field: { name: { ar: 'حقل', en: 'Field' }, code: '<TextField label="…" />' },
  switch: { name: { ar: 'مفتاح', en: 'Switch' }, code: '<Switch label="…" />' },
} as const
type Subject = keyof typeof SUBJECTS

function Specimen({ subject }: { subject: Subject }) {
  const { t } = useSite()
  if (subject === 'button') return <Button>{t({ ar: 'تحصيل المبلغ', en: 'Collect payment' })}</Button>
  if (subject === 'field') return <TextField key={t({ ar: 'أ', en: 'a' })} label={t({ ar: 'اسم العميل', en: 'Customer name' })} defaultValue={t({ ar: 'أحمد Khaled', en: 'Ahmed خالد' })} />
  return <Switch label={t({ ar: 'إشعار بعد الدفع', en: 'Notify after payment' })} defaultChecked />
}

function SameComponent() {
  const { t } = useSite()
  const selection = useSelection()
  const [subject, setSubject] = useState<Subject>('button')
  return (
    <section className="hzs-same" aria-labelledby="same-title">
      <header>
        <h3 id="same-title"><T text={{ ar: 'المكوّن نفسه، تسع تجارب', en: 'The same component, nine experiences' }} /></h3>
        <Segmented label={{ ar: 'المكوّن', en: 'Component' }} value={subject} onChange={setSubject} options={(Object.keys(SUBJECTS) as Subject[]).map((s) => ({ value: s, label: t(SUBJECTS[s].name) }))} />
        <code dir="ltr" className="hzs-same__code">{SUBJECTS[subject].code}</code>
      </header>
      <div className="hzs-tablewrap" tabIndex={0} role="region" aria-label={t({ ar: 'المكوّن في كل تجربة', en: 'The component in every experience' })}>
        <table className="hzs-matrix">
          <thead><tr><td />{CONTEXT_IDS.map((c) => <th key={c} scope="col"><T text={CONTEXT_NAMES[c] ?? { ar: c, en: c }} /></th>)}</tr></thead>
          <tbody>
            {VISUALS.map((visual, row) => (
              <tr key={visual}>
                <th scope="row"><T text={VISUAL_NAMES[visual] ?? { ar: visual, en: visual }} /></th>
                {CONTEXT_IDS.map((context, column) => (
                  // How far each cell is from the middle one: on arrival all nine lie there as one and then spread out.
                  <td key={context} style={{ '--dx': (CONTEXT_IDS.length - 1) / 2 - column, '--dy': (VISUALS.length - 1) / 2 - row } as React.CSSProperties}><DemoBoundary name="@hayzo/react"><ExperienceScope catalogue={CATALOGUE} selection={{ ...selection, visual, context }} paint className="hzs-scope"><Specimen subject={subject} /></ExperienceScope></DemoBoundary></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function LabStage({ lab, visual, context }: { lab: LoadedLab; visual: VisualSystemId; context: ContextId }) {
  const selection = useSelection()
  const Body = lab.component
  return (
    <DemoBoundary name={lab.path}>
      <ExperienceScope catalogue={CATALOGUE} selection={{ ...selection, visual, context }} paint className="hzs-scope hzs-stage" data-lab={lab.id}><Body /></ExperienceScope>
    </DemoBoundary>
  )
}

export default function Components() {
  const { t, n } = useSite()
  const [state, setState] = useState<Awaited<ReturnType<typeof loadLabs>> | null>(null)
  const [id, setId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [visual, setVisual] = useState<VisualSystemId>('quiet')
  const [context, setContext] = useState<ContextId>('saas')
  const wanted = useDeferredValue(query)
  useEffect(() => {
    let live = true
    void loadLabs().then((s) => live && setState(s))
    return () => { live = false }
  }, [])
  const labs = useMemo(() => state?.labs ?? [], [state])
  const groups = useMemo(() => groupLabs(labs, wanted), [labs, wanted])
  const found = groups.reduce((sum, g) => sum + g.labs.length, 0)
  const current = labs.find((l) => l.id === id) ?? groupLabs(labs)[0]?.labs[0]
  const openFirst = (event: FormEvent) => {
    event.preventDefault()
    const first = groupLabs(labs, query)[0]?.labs[0]
    if (first) setId(first.id)
  }
  const axes = (
    <div className="hzs-labs__axes">
      <Segmented showLabel label={{ ar: 'النظام البصري', en: 'Visual system' }} value={visual} onChange={setVisual} options={VISUALS.map((v) => ({ value: v, label: t(VISUAL_NAMES[v] ?? { ar: v, en: v }) }))} />
      <Segmented showLabel label={{ ar: 'السياق', en: 'Context' }} value={context} onChange={setContext} options={CONTEXT_IDS.map((c) => ({ value: c, label: t(CONTEXT_NAMES[c] ?? { ar: c, en: c }) }))} />
    </div>
  )
  return (
    <>
      <SameComponent />
      <section className="hzs-labs" aria-labelledby="labs-title">
        <h3 id="labs-title"><T text={{ ar: 'كل المكوّنات', en: 'Every component' }} /></h3>
        {!state ? <Loading /> : mountsAll(window.location.hash) ? (
          <>{axes}<div className="hzs-stack">{labs.map((l) => <div key={l.id}><h4><T text={l.title} /></h4><LabStage lab={l} visual={visual} context={context} /></div>)}</div></>
        ) : (
          <div className="hzs-index">
            <div className="hzs-index__names">
              <form role="search" onSubmit={openFirst}>
                <PlainField type="search" label={{ ar: 'ابحث باسم المكوّن', en: 'Find a component' }} hint={{ ar: 'بلا همزات ولا تشكيل: `الايبان` تجد «حقل الآيبان».', en: 'By its Arabic or English name: `الايبان` finds the IBAN field.' }} value={query} onValue={setQuery} dir="auto" enterKeyHint="go" />
              </form>
              <p className="hzs-sr" aria-live="polite">{wanted.trim() ? t({ ar: 'النتائج: ', en: 'Results: ' }) + n(found) : ''}</p>
              <div className="hzs-index__groups">{groups.map((g) => (
                <div key={g.id} className="hzs-index__group" role="group" aria-label={t(g.name)}>
                  <p><T text={g.name} /> <span className="hzs-num">{n(g.labs.length)}</span></p>
                  <div>{g.labs.map((l) => <button key={l.id} type="button" className="hzs-tile" aria-pressed={l === current} onClick={() => setId(l.id)}><T text={l.title} /></button>)}</div>
                </div>
              ))}</div>
              {found === 0 ? <p className="hzs-empty"><T text={{ ar: 'لا مكوّن بهذا الاسم.', en: 'No component by that name.' }} /></p> : null}
            </div>
            {current ? (
              <div className="hzs-index__stage">
                <h4 aria-live="polite"><T text={current.title} /></h4>
                {axes}
                <div key={current.id} className="hzs-opens"><LabStage lab={current} visual={visual} context={context} /></div>
              </div>
            ) : null}
          </div>
        )}
        {state?.broken.map((p) => <Building key={p} name={p} />)}
      </section>
    </>
  )
}
