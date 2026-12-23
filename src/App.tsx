import { lazy, Suspense, useEffect } from 'react'
import { useRoute } from './app/router'
import { isSiteRoute } from './site/routes'

// The public site is the default route. It and the workbench load on demand, so neither pays for the other.
const SiteApp = lazy(() => import('./site/SiteApp').then((m) => ({ default: m.SiteApp })))

const SettingsProvider = lazy(() => import('./system').then((m) => ({ default: m.SettingsProvider })))
const RootLocale = lazy(() => import('./system').then((m) => ({ default: m.RootLocale })))
const ToastProvider = lazy(() => import('./system').then((m) => ({ default: m.ToastProvider })))
const Shell = lazy(() => import('./app/Shell').then((m) => ({ default: m.Shell })))
const ComponentsPage = lazy(() => import('./pages/components/ComponentsPage').then((m) => ({ default: m.ComponentsPage })))
const StudioPage = lazy(() => import('./pages/StudioPage').then((m) => ({ default: m.StudioPage })))
const PatternsPage = lazy(() => import('./pages/PatternsPage').then((m) => ({ default: m.PatternsPage })))
const ReferenceApp = lazy(() => import('./pages/reference/ReferenceApp').then((m) => ({ default: m.ReferenceApp })))
const EvidencePage = lazy(() => import('./pages/EvidencePage').then((m) => ({ default: m.EvidencePage })))
const ResourcesPage = lazy(() => import('./pages/ResourcesPage').then((m) => ({ default: m.ResourcesPage })))
const RulesPage = lazy(() => import('./pages/RulesPage').then((m) => ({ default: m.RulesPage })))
const EcosystemPage = lazy(() => import('./pages/EcosystemPage').then((m) => ({ default: m.EcosystemPage })))
// The state matrix is a review tool: loaded on demand with its renderers and specs.
const MatrixPage = lazy(() => import('./pages/MatrixPage').then((m) => ({ default: m.MatrixPage })))
// The atomic first proof: loaded on demand with the token engine and the atomic slice.
const ProofPage = lazy(() => import('./pages/ProofPage').then((m) => ({ default: m.ProofPage })))
const ParityPage = lazy(() => import('./pages/ParityPage').then((m) => ({ default: m.ParityPage })))
const TableLabPage = lazy(() => import('./pages/TableLabPage').then((m) => ({ default: m.TableLabPage })))
const ProgressPage = lazy(() => import('./pages/ProgressPage').then((m) => ({ default: m.ProgressPage })))

function Routes({ route }: { route: string[] }) {
  const [section = 'progress'] = route
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [section, route[1]])
  let page
  switch (section) {
    case 'progress':
      page = <Suspense fallback={<p className="p-8 text-fg-2">جارٍ تحميل مختبر التقدم…</p>}><ProgressPage /></Suspense>
      break
    case 'proof':
      page = <Suspense fallback={<p className="p-8 text-fg-2">جارٍ تحميل الإثبات…</p>}><ProofPage /></Suspense>
      break
    case 'parity':
      page = <Suspense fallback={<p className="p-8 text-fg-2">جارٍ تحميل مصفوفة التكافؤ…</p>}><ParityPage /></Suspense>
      break
    case 'table-lab':
      page = <Suspense fallback={<p className="p-8 text-fg-2">جارٍ تحميل معمل الجدول…</p>}><TableLabPage /></Suspense>
      break
    case 'studio':
      page = <StudioPage />
      break
    case 'patterns':
      page = <PatternsPage id={route[1]} />
      break
    case 'app':
      page = <ReferenceApp />
      break
    case 'evidence':
      page = <EvidencePage />
      break
    case 'resources':
      page = <ResourcesPage id={route[1]} />
      break
    case 'rules':
      page = <RulesPage id={route[1]} />
      break
    case 'matrix':
      page = (
        <Suspense fallback={<p className="t-caption text-fg-2">جارٍ تحميل المصفوفة…</p>}>
          <MatrixPage id={route[1]} />
        </Suspense>
      )
      break
    case 'ecosystem':
      page = <EcosystemPage />
      break
    default:
      page = <ComponentsPage id={route[1] ?? 'currency-input'} tab={route[2]} />
  }
  return <Shell route={route}><Suspense fallback={<p className="p-8 text-fg-2">جارٍ تحميل الصفحة…</p>}>{page}</Suspense></Shell>
}

function Workbench({ route }: { route: string[] }) {
  useEffect(() => {
    document.documentElement.lang = 'ar'
    document.documentElement.dir = 'rtl'
    document.title = 'HayzoUI — مختبر التقدم والواجهات العربية'
  }, [])
  return (
    <SettingsProvider>
      <RootLocale>
        <ToastProvider>
          <Routes route={route} />
        </ToastProvider>
      </RootLocale>
    </SettingsProvider>
  )
}

export default function App() {
  const route = useRoute()
  return <Suspense fallback={null}>{isSiteRoute(route) ? <SiteApp route={route} /> : <Workbench route={route} />}</Suspense>
}
