import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { CALENDARS, HOUR_CYCLES, LANGUAGES, LOCALES, NUMERALS, REGION_DEFAULTS, REGION_DEFAULTS_SOURCE, SUPPORTED_REGIONS, resolveEnvironment, type Environment, type EnvironmentResult } from './index'

const env = (selection: Parameters<typeof resolveEnvironment>[0]): Environment => {
  const result = resolveEnvironment(selection)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.environment
}
const codes = (result: EnvironmentResult) => (result.ok ? [] : result.issues.map((issue) => issue.code))

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('environment: language, locale, region, preferences', () => {
  test('ENV-01 the language shorthand maps ar → ar-EG (rtl) and en → en-US (ltr); a locale alone implies its language', () => {
    expect(env({ language: 'ar' })).toMatchObject({ language: 'ar', locale: 'ar-EG', context: { direction: 'rtl', region: 'EG' } })
    expect(env({ language: 'en' })).toMatchObject({ language: 'en', locale: 'en-US', context: { direction: 'ltr', region: 'US' } })
    expect(env({ locale: 'ar-SA' })).toMatchObject({ language: 'ar', locale: 'ar-SA', context: { direction: 'rtl', region: 'SA' } })
    expect(env({ language: 'ar', locale: 'ar-SA' }).locale).toBe('ar-SA')
    expect(Object.keys(LOCALES)).toEqual(['ar-EG', 'ar-SA', 'en-US'])
    expect(Object.keys(LANGUAGES)).toEqual(['ar', 'en'])
  })

  test('ENV-02 Egypt and Saudi Arabia get their defaults from the generated corpus table, each with its confidence and source path', () => {
    const eg = env({ language: 'ar' })
    expect(eg.context).toMatchObject({ numberingSystem: 'arab', defaultCurrency: 'EGP', firstDayOfWeek: 6, timeZone: 'Africa/Cairo', calendar: 'gregory' })
    expect(eg.hourCycle).toBe('h12')
    expect(eg.regional).toMatchObject({
      status: 'supported',
      region: 'EG',
      fileConfidence: 'needs-review',
      needsReview: ['dialectGroup'],
      applied: {
        numerals: { value: 'arab', confidence: 'verified', path: 'locales[0].defaultNumberingSystem' },
        currency: { value: 'EGP', confidence: 'verified', path: 'currency.primary' },
        firstDayOfWeek: { value: 6, confidence: 'verified', path: 'week.firstDay' },
        hourCycle: { value: 'h12', confidence: 'verified', path: 'locales[0].hourCycle' },
        timeZone: { value: 'Africa/Cairo', confidence: 'verified', path: 'timeZones[0]' },
      },
    })
    const sa = env({ locale: 'ar-SA' })
    expect(sa.context).toMatchObject({ numberingSystem: 'arab', defaultCurrency: 'SAR', firstDayOfWeek: 7, timeZone: 'Asia/Riyadh', calendar: 'gregory' })
    expect(sa.hourCycle).toBe('h12')
    expect(sa.regional).toMatchObject({ status: 'supported', region: 'SA', source: { corpusCommit: 'b833d48', generator: 'knowledge/compile/styles-foundation.mjs' } })
  })

  test('ENV-03 a stated preference wins over the regional default and is then not reported as applied', () => {
    const custom = env({ locale: 'ar-SA', numerals: 'latn', currency: 'USD', firstDayOfWeek: 1, timeZone: 'UTC', hourCycle: 'h23', calendar: 'islamic-umalqura' })
    expect(custom.context).toMatchObject({ numberingSystem: 'latn', defaultCurrency: 'USD', firstDayOfWeek: 1, timeZone: 'UTC', calendar: 'islamic-umalqura' })
    expect(custom.hourCycle).toBe('h23')
    expect(custom.regional.applied).toEqual({})
    expect(Object.keys(env({ locale: 'ar-SA', currency: 'USD' }).regional.applied).sort()).toEqual(['firstDayOfWeek', 'hourCycle', 'numerals', 'timeZone'])
  })

  test('ENV-04 en-US has no compiled regional defaults: the result says unsupported and leaves currency, week start, hour cycle and time zone unset', () => {
    const en = env({ language: 'en' })
    expect(en.regional).toMatchObject({ status: 'unsupported', region: 'US', applied: {} })
    expect(en.regional.status === 'unsupported' && en.regional.reason).toMatch(/EG and SA/)
    expect(en.context.numberingSystem).toBe('latn')
    for (const field of ['defaultCurrency', 'firstDayOfWeek', 'timeZone'] as const) expect(field in en.context).toBe(false)
    expect('hourCycle' in en).toBe(false)
    // …unless the selection states them itself.
    expect(env({ language: 'en', currency: 'USD', firstDayOfWeek: 7 }).context).toMatchObject({ defaultCurrency: 'USD', firstDayOfWeek: 7 })
  })

  test('ENV-05 region is independent of language: an English interface for Egypt takes the Egyptian defaults but keeps Latin digits', () => {
    const enEg = env({ language: 'en', region: 'EG' })
    expect(enEg.context).toMatchObject({ locale: 'en-US', direction: 'ltr', region: 'EG', numberingSystem: 'latn', defaultCurrency: 'EGP', firstDayOfWeek: 6, timeZone: 'Africa/Cairo' })
    expect(Object.keys(enEg.regional.applied).sort()).toEqual(['currency', 'firstDayOfWeek', 'hourCycle', 'timeZone'])
    // An Arabic interface in the other region: the locale is not that region's own, so numerals come from the language.
    const arEgInSa = env({ locale: 'ar-EG', region: 'SA' })
    expect(arEgInSa.context).toMatchObject({ locale: 'ar-EG', region: 'SA', numberingSystem: 'arab', defaultCurrency: 'SAR', firstDayOfWeek: 7 })
    expect('numerals' in arEgInSa.regional.applied).toBe(false)
  })

  test('ENV-06 an unknown region or locale is an issue with a code, a fix and Arabic text — never a neighbour’s data', () => {
    for (const region of ['AE', 'US', 'eg', 'XX', '']) {
      const result = resolveEnvironment({ language: 'ar', region })
      expect(codes(result), region).toEqual(['unsupported-region'])
      if (result.ok) continue
      expect(result.issues[0]).toMatchObject({ path: 'selection.region', received: region })
      expect(result.issues[0]!.fix).toMatch(/'EG', 'SA'/)
      expect(result.issues[0]!.ar).toMatch(/[\u0600-\u06FF]/)
    }
    for (const locale of ['ar-AE', 'ar', 'en-GB', 'fr-FR', 'AR-eg']) {
      const result = resolveEnvironment({ locale })
      expect(codes(result), locale).toEqual(['unsupported-locale'])
      if (!result.ok) expect(result.issues[0]!.fix).toMatch(/'ar-EG', 'ar-SA', 'en-US'/)
    }
    expect(codes(resolveEnvironment({ language: 'fr' }))).toEqual(['unknown-language'])
    expect(codes(resolveEnvironment({}))).toEqual(['unknown-language'])
  })

  test('ENV-07 a language and a locale that disagree are rejected, not silently resolved one way', () => {
    expect(codes(resolveEnvironment({ language: 'en', locale: 'ar-SA' }))).toEqual(['locale-language-mismatch'])
    expect(codes(resolveEnvironment({ language: 'ar', locale: 'en-US' }))).toEqual(['locale-language-mismatch'])
  })

  test('ENV-08 every invalid preference has its own code, and all problems are reported together', () => {
    const cases: [Parameters<typeof resolveEnvironment>[0], string][] = [
      [{ language: 'ar', appearance: 'sepia' as never }, 'unsupported-appearance'],
      [{ language: 'ar', numerals: 'thai' as never }, 'unsupported-numerals'],
      [{ language: 'ar', calendar: 'islamic' as never }, 'unsupported-calendar'],
      [{ language: 'ar', currency: 'egp' }, 'invalid-currency'],
      [{ language: 'ar', currency: 'POUND' }, 'invalid-currency'],
      [{ language: 'ar', timeZone: 'Cairo time' }, 'invalid-time-zone'],
      [{ language: 'ar', firstDayOfWeek: 0 as never }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: 8 as never }, 'invalid-first-day-of-week'],
      [{ language: 'ar', hourCycle: 'h13' as never }, 'unsupported-hour-cycle'],
      [{ language: 'ar', motion: 'slow' as never }, 'unsupported-motion'],
      [{ language: 'ar', contrast: 'max' as never }, 'unsupported-contrast'],
      [{ language: 'ar', mixedScriptAlignment: 'auto' as never }, 'unsupported-mixed-script-alignment'],
    ]
    for (const [selection, code] of cases) {
      const result = resolveEnvironment(selection)
      expect(codes(result), JSON.stringify(selection)).toEqual([code])
      if (!result.ok) {
        expect(result.issues[0]!.fix.length).toBeGreaterThan(10)
        expect(result.issues[0]!.ar).toMatch(/[\u0600-\u06FF]/)
      }
    }
    expect(codes(resolveEnvironment({ language: 'ar', region: 'AE', currency: 'x', numerals: 'thai' as never }))).toEqual(['unsupported-region', 'unsupported-numerals', 'invalid-currency'])
  })

  test('ENV-09 the three numbering systems are display preferences and arrive as stated, including Extended Arabic-Indic', () => {
    expect(NUMERALS).toEqual(['arab', 'latn', 'arabext'])
    for (const numerals of NUMERALS) {
      expect(env({ language: 'ar', numerals }).context.numberingSystem).toBe(numerals)
      expect(env({ language: 'en', numerals }).context.numberingSystem).toBe(numerals)
    }
    expect(CALENDARS).toEqual(['gregory', 'islamic-umalqura'])
  })

  test('ENV-10 the generated table holds exactly EG and SA, names its source, corpus commit and generator, and keeps needs-review marked', () => {
    expect(SUPPORTED_REGIONS).toEqual(['EG', 'SA'])
    expect(Object.keys(REGION_DEFAULTS)).toEqual(['EG', 'SA'])
    expect(REGION_DEFAULTS_SOURCE).toMatchObject({ corpusCommit: 'b833d48', generator: 'knowledge/compile/styles-foundation.mjs', files: ['data/regions/EG.json', 'data/regions/SA.json'] })
    const text = fs.readFileSync(fileURLToPath(new URL('./generated/region-defaults.ts', import.meta.url)), 'utf8')
    expect(text).toMatch(/GENERATED FILE — do not edit by hand/)
    expect(text).toMatch(/Corpus {4}: hayzo-kb @ b833d48/)
    expect(text).toMatch(/data\/regions\/EG\.json {2}sha256 [0-9a-f]{64}/)
    expect(text).toMatch(/data\/regions\/SA\.json {2}sha256 [0-9a-f]{64}/)
    for (const region of SUPPORTED_REGIONS) {
      const entry = REGION_DEFAULTS[region]
      expect(entry.fileConfidence).toBe('needs-review')
      expect(entry.needsReview).toEqual(['dialectGroup'])
      expect(entry.locale.value).toBe(`ar-${region}`)
      expect(entry.timeZones.value).toHaveLength(1)
      expect(entry.calendars.value[0]).toBe('gregorian')
      expect(entry.weekend.value).toEqual([5, 6])
      for (const fact of [entry.locale, entry.numberingSystem, entry.hourCycle, entry.currency, entry.firstDayOfWeek, entry.weekend, entry.calendars, entry.timeZones]) {
        expect(fact.confidence).toBe('verified')
        expect(fact.path.length).toBeGreaterThan(0)
      }
    }
  })

  test('ENV-11 seed 7719: 1000 random valid selections resolve, echo every stated preference and take the rest from the region or the language', () => {
    const random = mulberry32(7719)
    const maybe = <T>(values: readonly T[]): T | undefined => (random() < 0.5 ? undefined : values[Math.floor(random() * values.length)])
    const locales = Object.keys(LOCALES) as (keyof typeof LOCALES)[]
    for (let index = 0; index < 1000; index += 1) {
      const locale = locales[Math.floor(random() * locales.length)]!
      const useShorthand = random() < 0.4 && LANGUAGES[LOCALES[locale].language].locale === locale
      const stated = {
        region: maybe(SUPPORTED_REGIONS),
        numerals: maybe(NUMERALS),
        calendar: maybe(CALENDARS),
        currency: maybe(['EGP', 'SAR', 'USD', 'KWD']),
        timeZone: maybe(['Africa/Cairo', 'Asia/Riyadh', 'UTC']),
        firstDayOfWeek: maybe([1, 2, 3, 4, 5, 6, 7] as const),
        hourCycle: maybe(HOUR_CYCLES),
        motion: maybe(['full', 'reduced'] as const),
        contrast: maybe(['normal', 'more', 'forced'] as const),
        mixedScriptAlignment: maybe(['ui', 'content'] as const),
        appearance: maybe(['light', 'dark'] as const),
      }
      const selection = Object.fromEntries(Object.entries({ ...(useShorthand ? { language: LOCALES[locale].language } : { locale }), ...stated }).filter(([, value]) => value !== undefined))
      const result = env(selection)

      // Naive model, written from the rules rather than from the implementation.
      const region = stated.region ?? LOCALES[locale].region
      const table = region === 'EG' || region === 'SA' ? REGION_DEFAULTS[region] : undefined
      const expected = {
        locale,
        direction: locale.startsWith('ar') ? 'rtl' : 'ltr',
        region,
        numberingSystem: stated.numerals ?? (table && table.locale.value === locale ? table.numberingSystem.value : locale.startsWith('ar') ? 'arab' : 'latn'),
        calendar: stated.calendar ?? 'gregory',
        motion: stated.motion ?? 'full',
        contrast: stated.contrast ?? 'normal',
        mixedScriptAlignment: stated.mixedScriptAlignment ?? 'ui',
        defaultCurrency: stated.currency ?? table?.currency.value,
        timeZone: stated.timeZone ?? table?.timeZones.value[0],
        firstDayOfWeek: stated.firstDayOfWeek ?? table?.firstDayOfWeek.value,
      }
      expect(result.context, JSON.stringify(selection)).toEqual(Object.fromEntries(Object.entries(expected).filter(([, value]) => value !== undefined)))
      expect(result.hourCycle).toBe(stated.hourCycle ?? table?.hourCycle.value)
      expect(result.appearance).toBe(stated.appearance ?? 'light')
      expect(result.regional.status).toBe(table ? 'supported' : 'unsupported')
    }
  })
})
