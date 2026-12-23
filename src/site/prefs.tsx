/**
 * The site's display preferences. They change how the page LOOKS and READS; they never reach a stored value.
 * Every string on the site is a `Bi` (both languages side by side), so a missing translation is a type error.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { localizeNumbers } from '@hayzo/arabic'
import { formatNumber, type DecimalInput } from '@hayzo/arabic/number'

export interface Bi {
  readonly ar: string
  readonly en: string
}
export type SiteLanguage = 'ar' | 'en'

export interface SitePrefs {
  language: SiteLanguage
  numerals: 'arab' | 'latn'
  calendar: 'gregory' | 'islamic-umalqura'
  appearance: 'light' | 'dark'
  density: 'comfortable' | 'compact'
  motion: 'full' | 'reduced'
}

export const DEFAULT_PREFS: SitePrefs = { language: 'ar', numerals: 'latn', calendar: 'gregory', appearance: 'light', density: 'comfortable', motion: 'full' }
const KEY = 'hz.site.v1'
/** The workbench's own preferences: its numerals choice carries over until the site has one of its own. */
const WORKBENCH_KEY = 'ax.prefs.v0'

const CHOICES: { [K in keyof SitePrefs]: readonly SitePrefs[K][] } = {
  language: ['ar', 'en'],
  numerals: ['arab', 'latn'],
  calendar: ['gregory', 'islamic-umalqura'],
  appearance: ['light', 'dark'],
  density: ['comfortable', 'compact'],
  motion: ['full', 'reduced'],
}

/** Keeps only known values from stored text; anything else falls back to `base`. */
export function readPrefs(stored: string | null, base: SitePrefs = DEFAULT_PREFS): SitePrefs {
  let raw: unknown = null
  try {
    raw = stored === null ? null : JSON.parse(stored)
  } catch {
    raw = null
  }
  if (typeof raw !== 'object' || raw === null) return base
  const next: Record<string, unknown> = { ...base }
  for (const [key, allowed] of Object.entries(CHOICES)) {
    const value = (raw as Record<string, unknown>)[key]
    if ((allowed as readonly unknown[]).includes(value)) next[key] = value
  }
  return next as unknown as SitePrefs
}

function initialPrefs(): SitePrefs {
  const dark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
  const base: SitePrefs = { ...DEFAULT_PREFS, appearance: dark ? 'dark' : 'light' }
  try {
    const shared = readPrefs(localStorage.getItem(WORKBENCH_KEY), base)
    return readPrefs(localStorage.getItem(KEY), { ...base, numerals: shared.numerals })
  } catch {
    return base
  }
}

/** One string in the chosen language, with its numbers in the chosen numerals (codes and versions keep theirs). */
export function pickText(text: Bi, prefs: Pick<SitePrefs, 'language' | 'numerals'>): string {
  return localizeNumbers(text[prefs.language], prefs.numerals)
}

export interface SiteValue {
  prefs: SitePrefs
  setPrefs: (patch: Partial<SitePrefs>) => void
  dir: 'rtl' | 'ltr'
  /** The operating system asks for reduced motion. It wins over the page's own choice. */
  systemStill: boolean
  /** What the page actually does: `reduced` when either the system or the visitor asks for it. */
  motion: SitePrefs['motion']
  /** Locale of the regional examples: Egypt in Arabic, US English for the interface language. */
  locale: 'ar-EG' | 'en-US'
  t: (text: Bi) => string
  n: (value: DecimalInput) => string
}

const SiteContext = createContext<SiteValue | null>(null)

export function useSite(): SiteValue {
  const value = useContext(SiteContext)
  if (!value) throw new Error('useSite() must be used inside <SiteProvider>.')
  return value
}

const STILL = '(prefers-reduced-motion: reduce)'
function useSystemStill(): boolean {
  const query = () => typeof window.matchMedia === 'function' && window.matchMedia(STILL).matches
  const [still, setStill] = useState(query)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(STILL)
    const on = () => setStill(media.matches)
    media.addEventListener('change', on)
    return () => media.removeEventListener('change', on)
  }, [])
  return still
}

export function SiteProvider({ children, initial }: { children: ReactNode; initial?: Partial<SitePrefs> }) {
  const [prefs, set] = useState<SitePrefs>(() => ({ ...initialPrefs(), ...initial }))
  const systemStill = useSystemStill()
  const motion = systemStill ? 'reduced' : prefs.motion
  const setPrefs = useCallback((patch: Partial<SitePrefs>) => set((old) => ({ ...old, ...patch })), [])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs))
    } catch {
      /* private mode: the choice lasts for this visit */
    }
    const root = document.documentElement
    root.lang = prefs.language
    root.dir = prefs.language === 'ar' ? 'rtl' : 'ltr'
    root.dataset.siteAppearance = prefs.appearance
    root.dataset.siteMotion = motion
    document.title = prefs.language === 'ar' ? 'hayzoUI — لكلّ منتجٍ حيّزُه' : 'hayzoUI — a space of its own for every product'
    return () => {
      delete root.dataset.siteAppearance
      delete root.dataset.siteMotion
    }
  }, [prefs, motion])

  const value = useMemo<SiteValue>(
    () => ({
      prefs,
      setPrefs,
      dir: prefs.language === 'ar' ? 'rtl' : 'ltr',
      systemStill,
      motion,
      locale: prefs.language === 'ar' ? 'ar-EG' : 'en-US',
      t: (text) => pickText(text, prefs),
      n: (v) => formatNumber(v, { numerals: prefs.numerals }),
    }),
    [prefs, setPrefs, systemStill, motion],
  )
  return (
    <SiteContext.Provider value={value}>
      <div className="hzs" lang={prefs.language} dir={value.dir} data-numerals={prefs.numerals} data-appearance={prefs.appearance} data-density={prefs.density} data-calendar={prefs.calendar} data-motion={motion}>
        {children}
      </div>
    </SiteContext.Provider>
  )
}
