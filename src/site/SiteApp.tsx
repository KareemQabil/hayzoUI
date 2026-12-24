/** The public home of hayzoUI: the default route of the workbench app. See ./README.md for how each part grows. */
import { lazy, Suspense, useEffect, useState } from 'react'
import './site.css'
import './motion.css'
import { SiteProvider, useSite } from './prefs'
import { mountsAll, REPO_URL, sitePage } from './routes'
import { SECTIONS, type SectionId, type SiteSection } from './sections/registry'
import { Hero } from './sections/Hero'
import { ControlBar } from './ui/ControlBar'
import { DemoBoundary, Loading, useNear } from './ui/kit'
import { Logo } from './ui/Logo'
import { T } from './ui/text'

const BlindSpotsPage = lazy(() => import('./sections/BlindSpots').then((m) => ({ default: m.BlindSpotsPage })))
const EnginePage = lazy(() => import('./sections/Engines').then((m) => ({ default: m.EnginePage })))
const PosPage = lazy(() => import('./pos/PosPage').then((m) => ({ default: m.PosPage })))
const ReceiptPage = lazy(() => import('./pos/SaleReceipt').then((m) => ({ default: m.ReceiptPage })))
const StatusPage = lazy(() => import('./sections/Evidence').then((m) => ({ default: m.StatusPage })))

function LazySection({ section, mount }: { section: SiteSection; mount: boolean }) {
  const [ref, near] = useNear<HTMLElement>(mount)
  const Body = section.component
  return (
    <section ref={ref} id={section.id} className="hzs-section" aria-labelledby={section.id + '-title'} tabIndex={-1}>
      <header className="hzs-open" data-ground={section.ground} data-long={section.title.ar.length > 12 || undefined}>
        <h2 id={section.id + '-title'}><T text={section.title} /></h2>
        <p><T text={section.intro} /></p>
      </header>
      <div className="hzs-section__body" style={near ? undefined : { minBlockSize: section.reserve }}>
        {near ? (
          <DemoBoundary name={'site/' + section.id}>
            <Suspense fallback={<div style={{ minBlockSize: section.reserve }}><Loading /></div>}><Body /></Suspense>
          </DemoBoundary>
        ) : null}
      </div>
    </section>
  )
}

function Home({ section }: { section: SectionId | null }) {
  const all = mountsAll(window.location.hash)
  // Scroll to the section named in the hash; look again once the sections above it have taken their real height.
  useEffect(() => {
    if (!section) {
      window.scrollTo(0, 0)
      return
    }
    const go = () => document.getElementById(section)?.scrollIntoView({ block: 'start' })
    go()
    let moved = false
    const stop = () => { moved = true }
    window.addEventListener('wheel', stop, { once: true, passive: true })
    window.addEventListener('touchstart', stop, { once: true, passive: true })
    window.addEventListener('keydown', stop, { once: true })
    const timers = [250, 700].map((ms) => setTimeout(() => !moved && go(), ms))
    return () => {
      timers.forEach(clearTimeout)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
      window.removeEventListener('keydown', stop)
    }
  }, [section])
  return (
    <>
      <Hero />
      {SECTIONS.map((s) => <LazySection key={s.id} section={s} mount={all} />)}
    </>
  )
}

function Page({ route }: { route: readonly string[] }) {
  const target = sitePage(route)
  const key = target.page === 'home' ? 'home' : route.join('/')
  useEffect(() => {
    if (target.page !== 'home') window.scrollTo(0, 0)
  }, [key, target.page])
  if (target.page === 'home') return <Home section={target.section} />
  if (target.page === 'pos') return <DemoBoundary name={key}><Suspense fallback={<Loading />}><PosPage /></Suspense></DemoBoundary>
  return (
    <div className="hzs-deep">
      <a className="hzs-back" href={target.page === 'blind-spots' ? '#/site/blind-spots' : target.page === 'engine' ? '#/site/engines' : '#/site/evidence'}><T text={{ ar: 'العودة إلى الصفحة الرئيسية', en: 'Back to the main page' }} /></a>
      <DemoBoundary name={key}>
        <Suspense fallback={<Loading />}>
          {target.page === 'blind-spots' ? <BlindSpotsPage entry={target.entry} /> : target.page === 'engine' ? <EnginePage id={target.id} /> : <StatusPage />}
        </Suspense>
      </DemoBoundary>
    </div>
  )
}

function Footer() {
  return (
    <footer className="hzs-footer" data-ground="dusk">
      <Logo form="bilingual" ground="dark" />
      <p><T text={{ ar: 'مفتوح المصدر برخصة MIT. الاسم والشعار لهما شروط استخدام مستقلة. لا شيء هنا مشورة قانونية أو ضريبية.', en: 'Open source under the MIT licence. The name and logo have their own terms. Nothing here is legal or tax advice.' }} /></p>
      <ul>
        <li><a href="#/progress"><T text={{ ar: 'المختبر', en: 'Workbench' }} /></a></li>
        <li><a href={REPO_URL}><T text={{ ar: 'المستودع على GitHub', en: 'Repository on GitHub' }} /></a></li>
        <li><a href={REPO_URL + '/blob/main/LICENSE'}><T text={{ ar: 'الرخصة', en: 'Licence' }} /></a></li>
        <li><a href={REPO_URL + '/blob/main/TRADEMARKS.md'}><T text={{ ar: 'الاسم والشعار', en: 'Name and logo' }} /></a></li>
      </ul>
    </footer>
  )
}

function Skip() {
  const { t } = useSite()
  return <button type="button" className="hzs-skip" onClick={() => document.getElementById('hzs-main')?.focus()}>{t({ ar: 'الانتقال إلى المحتوى', en: 'Skip to content' })}</button>
}

export function SiteApp({ route }: { route: readonly string[] }) {
  // The query part of the hash is not in `route`; remount when it changes so `?mount=all` always applies.
  const [query, setQuery] = useState(() => window.location.hash.split('?')[1] ?? '')
  useEffect(() => {
    const on = () => setQuery(window.location.hash.split('?')[1] ?? '')
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const target = sitePage(route)
  // What the printer gets: the receipt and nothing around it.
  if (target.page === 'receipt') return <SiteProvider><Suspense fallback={<Loading />}><ReceiptPage number={target.number} /></Suspense></SiteProvider>
  return (
    <SiteProvider>
      <Skip />
      <ControlBar />
      <main id="hzs-main" tabIndex={-1}><Page key={query} route={route} /></main>
      <Footer />
    </SiteProvider>
  )
}
