import { useEffect, useState } from 'react'
import { DOCUMENTED_MODULES, ENGINE_ENTRIES, loadDemoCode, type EngineEntry, type EngineGroup } from '../demos/catalogue'
import { useSite, type Bi } from '../prefs'
import { mountsAll, repoFile } from '../routes'
import { Badge, Building, CodeBlock, Isolated } from '../ui/kit'
import { T } from '../ui/text'

const GROUPS: Record<EngineGroup, Bi> = { arabic: { ar: 'نواة اللغة', en: 'Language core' }, headless: { ar: 'محركات السلوك', en: 'Behaviour engines' }, styles: { ar: 'الطباعة', en: 'Typography' } }
const STATES: Record<EngineEntry['state'], Bi> = {
  ready: { ar: 'جاهز للتجربة', en: 'Ready to try' },
  built: { ar: 'الوحدة موجودة، والتجربة لم تُكتب', en: 'Module exists, demo not written' },
  building: { ar: 'قيد البناء', en: 'Under construction' },
}

function DemoCode({ id }: { id: string }) {
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    loadDemoCode(id)?.then((c) => live && setCode(c), () => {})
    return () => { live = false }
  }, [id])
  return code ? <CodeBlock code={code} label={{ ar: 'الأسطر التي تكفي', en: 'The lines it takes' }} /> : null
}

function Playground({ engine, level = 3 }: { engine: EngineEntry; level?: 1 | 3 }) {
  const Heading = level === 1 ? 'h1' : 'h3'
  return (
    <article className="hzs-play" aria-labelledby={'engine-' + engine.id} data-engine={engine.id}>
      <header>
        <Heading id={'engine-' + engine.id}><T text={engine.title} /></Heading>
        <p><T text={engine.summary} /></p>
        <p className="hzs-spot__meta">
          <code dir="ltr">{engine.module}</code>
          {engine.folder && engine.state !== 'building' ? <a href={repoFile(engine.folder + '/README.md')}><T text={{ ar: 'التوثيق والحدود', en: 'Docs and limits' }} /></a> : null}
        </p>
      </header>
      {engine.component ? <div className="hzs-play__body"><Isolated name={engine.module} component={engine.component} /></div> : <Building name={engine.module} />}
      {engine.component ? <DemoCode id={engine.id} /> : null}
    </article>
  )
}

export default function Engines() {
  const { t, n } = useSite()
  const [id, setId] = useState('bidi')
  const current = ENGINE_ENTRIES.find((e) => e.id === id) ?? ENGINE_ENTRIES[0]!
  const ready = ENGINE_ENTRIES.filter((e) => e.state === 'ready')
  const later = ENGINE_ENTRIES.filter((e) => e.state !== 'ready')
  return (
    <>
      <p><a className="hzs-btn" data-kind="solid" href="#/site/terminal"><T text={{ ar: 'جرّبها بالكلام في الترمينال العربي', en: 'Try them in words, in the Arabic terminal' }} /></a></p>
      <p className="hzs-count"><strong className="hzs-num">{n(ready.length)}</strong> <T text={{ ar: `تجربة حيّة الآن. وفي المستودع ${DOCUMENTED_MODULES.length} وحدة موثّقة بملف README.`, en: `live playgrounds now. The repository has ${DOCUMENTED_MODULES.length} modules documented with a README.` }} /></p>
      {mountsAll(window.location.hash) ? (
        <div className="hzs-stack">{ready.map((e) => <Playground key={e.id} engine={e} />)}</div>
      ) : (
        <div className="hzs-index">
          <nav className="hzs-index__names" aria-label={t({ ar: 'المحركات', en: 'Engines' })}>
            <div className="hzs-index__groups">{(['arabic', 'headless', 'styles'] as const).map((g) => {
              const list = ready.filter((e) => e.group === g)
              return (
                <div key={g} className="hzs-index__group" role="group" aria-label={t(GROUPS[g])}>
                  <p><T text={GROUPS[g]} /> <span className="hzs-num">{n(list.length)}</span></p>
                  <div>{list.map((e) => <button key={e.id} type="button" className="hzs-tile" aria-pressed={e.id === current.id} onClick={() => setId(e.id)}><T text={e.title} /></button>)}</div>
                </div>
              )
            })}</div>
          </nav>
          <div className="hzs-index__stage">
            <div key={current.id} className="hzs-opens"><Playground engine={current} /></div>
            <p><a href={'#/site/engines/' + current.id}><T text={{ ar: 'هذه التجربة في صفحة مستقلة', en: 'This playground on its own page' }} /></a></p>
          </div>
        </div>
      )}
      {later.length ? (
        <div className="hzs-later">
          <h3><T text={{ ar: 'لم تصل بعد', en: 'Not here yet' }} /></h3>
          <ul>{later.map((e) => <li key={e.id}><T text={e.title} /> <code dir="ltr">{e.module}</code> <Badge><T text={STATES[e.state]} /></Badge></li>)}</ul>
        </div>
      ) : null}
    </>
  )
}

export function EnginePage({ id }: { id: string }) {
  const engine = ENGINE_ENTRIES.find((e) => e.id === id)
  if (!engine) return <><h1><T text={{ ar: 'لا محرك بهذا الاسم', en: 'No engine by that name' }} /></h1><p><code dir="ltr">{id}</code></p></>
  return <Playground engine={engine} level={1} />
}
