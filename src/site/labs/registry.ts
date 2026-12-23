/**
 * Component labs. The convention is one file: `export const lab = { id, title: { ar, en }, component }`.
 *   src/pages/labs/*.lab.tsx  — labs written with the component families (discovered, never listed here)
 *   src/site/labs/*.lab.tsx   — small demos of the first atoms, owned by the site
 * A lab renders inside an ExperienceScope the site provides, so it takes no direction, language or appearance itself.
 */
import type { ComponentType } from 'react'
import type { Bi } from '../prefs'

export interface Lab {
  id: string
  title: Bi
  component: ComponentType
}
export interface LoadedLab extends Lab {
  path: string
  origin: 'family' | 'site'
}
type LabModule = { lab: Lab }
type LabFiles = Record<string, () => Promise<LabModule>>

const FILES: LabFiles = { ...import.meta.glob<LabModule>('../../pages/labs/*.lab.tsx'), ...import.meta.glob<LabModule>('./*.lab.tsx') }

/** Loads each lab on its own. One that fails is reported by path; a family lab replaces a site demo with the same id. */
export async function loadLabs(files: LabFiles = FILES): Promise<{ labs: readonly LoadedLab[]; broken: readonly string[] }> {
  const paths = Object.keys(files).sort((a, b) => Number(a.startsWith('./')) - Number(b.startsWith('./')) || a.localeCompare(b, 'en'))
  const loaded = await Promise.allSettled(paths.map((p) => files[p]!()))
  const labs = new Map<string, LoadedLab>()
  const broken: string[] = []
  loaded.forEach((r, i) => {
    const path = paths[i]!
    if (r.status === 'rejected' || !r.value.lab?.component) broken.push(path)
    else if (!labs.has(r.value.lab.id)) labs.set(r.value.lab.id, { ...r.value.lab, path, origin: path.startsWith('./') ? 'site' : 'family' })
  })
  return { labs: [...labs.values()], broken }
}
