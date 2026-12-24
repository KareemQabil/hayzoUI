/**
 * Where a site hash leads. The home page is one long page, so `#/site/<section>` scrolls to a section; a third
 * segment opens a deep page, and `#/site/pos` is a page of its own:  #/site/blind-spots/all · #/site/blind-spots/D11 · #/site/engines/<demo> · #/site/evidence/status
 */
import { SECTION_IDS, type SectionId } from './sections/registry'

export type SitePage =
  | { page: 'home'; section: SectionId | null }
  | { page: 'blind-spots'; entry: string | null }
  | { page: 'engine'; id: string }
  | { page: 'status' }
  | { page: 'pos' }
  | { page: 'receipt'; number: string }

export function isSiteRoute(route: readonly string[]): boolean {
  return route.length === 0 || route[0] === 'site'
}

export function sitePage(route: readonly string[]): SitePage {
  const [, section, detail, number] = route
  if (section === 'pos') return detail === 'receipt' && number ? { page: 'receipt', number } : { page: 'pos' }
  if (detail !== undefined) {
    if (section === 'blind-spots') return { page: 'blind-spots', entry: detail === 'all' ? null : detail }
    if (section === 'engines') return { page: 'engine', id: detail }
    if (section === 'evidence') return { page: 'status' }
  }
  return { page: 'home', section: SECTION_IDS.find((id) => id === section) ?? null }
}

/** `#/site?mount=all` mounts every lazy section and every demo at once: for scans and printing. */
export function mountsAll(hash: string): boolean {
  return new URLSearchParams(hash.split('?')[1] ?? '').get('mount') === 'all'
}

export const REPO_URL = 'https://github.com/KareemQabil/hayzoUI'
export const repoFile = (path: string) => `${REPO_URL}/blob/main/${path}`
export const issueForm = (template: string) => `${REPO_URL}/issues/new?template=${template}`
