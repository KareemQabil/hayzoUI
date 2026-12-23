/**
 * F1 platform adapter: applies one resolved experience to a subtree.
 *
 *   <ExperienceScope>…</ExperienceScope>                                   // quiet · SaaS · Arabic (ar-EG) · light
 *   <ExperienceScope selection={{ appearance: 'dark' }}>…</ExperienceScope>
 *   <ExperienceScope catalogue={{ brands: [acme] }} brand="acme">…</ExperienceScope>
 *
 * The scope element carries everything downstream needs, so components never take `dir`, sizes or colors:
 *   dir, lang               — from the experience context (direction is explicit, never inferred from locale)
 *   data-numerals           — the display numbering system, exactly as selected: arab | latn | arabext
 *   data-appearance, data-contrast, data-brand, data-calendar, data-density, data-motion, data-mixed-script,
 *   data-region, data-currency, data-time-zone, data-week-start, data-hour-cycle (the last five only when known)
 *   data-hz-experience      — the style key; also the selector of the stylesheet form (`experienceCss`)
 *   data-hz-layers          — the exact layers, for evidence
 *   data-hz-paint           — present when the scope paints its own canvas and text colour (default: dark only)
 *   style                   — the CSS custom properties that differ between experiences, and nothing else (inline
 *                             delivery). Component tokens are constant aliases: one shared rule holds them (`componentAliasCss`)
 *
 * `color-scheme` and the paint are attribute rules (`EXPERIENCE_BASE_CSS`), rendered once as a hoisted, de-duplicated
 * `<style href precedence>` in inline delivery and included in `experienceCss` for stylesheet delivery. Being
 * attribute rules, they also reach portals, which copy the scope's attributes. They are unlayered on purpose: a
 * hoisted style is inserted before the host's stylesheets and must not be the first to name the `hayzo` layer.
 *
 * A nested scope inherits the parent's selection and catalogue and overrides only what it is given.
 * Resolution is pure and memoized per selection; a composition that fails is shown as an error with its typed
 * issues, never styled by a fallback.
 */
import { createContext, useContext, useMemo, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type Ref } from 'react'
import type { ExperienceContext } from '@hayzo/tokens/foundations'
import {
  DEFAULT_SELECTION,
  EXPERIENCE_BASE_CSS,
  componentAliasCss,
  mergeSelection,
  resolveExperienceStyle,
  selectionKey,
  type Appearance,
  type ExperienceCatalogue,
  type ExperienceStyle,
  type HourCycle,
  type OpenExperienceSelection,
  type RegionalDefaults,
} from '@hayzo/styles'

/**
 * What `useExperience()` returns: the resolved experience context (locale, direction, numberingSystem, calendar,
 * density, motion, contrast, region, defaultCurrency, timeZone, firstDayOfWeek, …) plus the facts that are not part
 * of the environment contract.
 */
export interface ExperienceValue extends ExperienceContext {
  appearance: Appearance
  /** Brand id. */
  brand: string
  /** The region's or the selection's hour cycle; undefined when the region is unsupported and nothing was stated. */
  hourCycle?: HourCycle
  /** Which defaults came from the regional table and with what confidence — or that the region is unsupported. */
  regional: RegionalDefaults
}

interface ScopeState {
  value: ExperienceValue
  selection: OpenExperienceSelection
  catalogue: ExperienceCatalogue | undefined
}

const ExperienceContextReact = createContext<ScopeState | null>(null)

/** `useExperience()` for a hook that also works without a scope: null instead of an error outside one. */
export function useOptionalExperience(): ExperienceValue | null {
  return useContext(ExperienceContextReact)?.value ?? null
}

/** The resolved context of the nearest scope. Components read locale and direction here, never from props. */
export function useExperience(): ExperienceValue {
  const state = useContext(ExperienceContextReact)
  if (!state) throw new Error('Atomic components must be rendered inside an <ExperienceScope>.')
  return state.value
}

export type ExperienceDelivery = 'inline' | 'stylesheet'

export interface ExperienceScopeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'dir' | 'lang' | 'children'> {
  /**
   * What this scope states. Anything left out comes from the parent scope, or from the defaults at the root
   * (`quiet`, `saas`, Arabic `ar-EG`, light, the default brand).
   */
  selection?: Partial<OpenExperienceSelection>
  /** Brand id; shorthand for `selection.brand`. */
  brand?: string
  /** Additions to the built-in catalogue (brands, visual systems, contexts, component layers). Inherited by nested scopes. */
  catalogue?: ExperienceCatalogue
  /**
   * `inline` (default): the variables are written on the element. `stylesheet`: the host already loaded
   * `experienceCss(selection)`, so only the attributes are written and the stylesheet supplies the variables.
   */
  delivery?: ExperienceDelivery
  /**
   * Paint the scope's own background (canvas token) and text colour. Default: only for dark, where an unpainted
   * scope on a light page would be unreadable; light scopes keep showing the host's background.
   */
  paint?: boolean
  children?: ReactNode
  ref?: Ref<HTMLDivElement>
}

/** Same additions: the same object, or the same fields holding the same entries (by identity) in the same order. */
function sameCatalogue(a: ExperienceCatalogue | undefined, b: ExperienceCatalogue | undefined): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const fields = Object.keys(left)
  if (fields.length !== Object.keys(right).length) return false
  return fields.every((field) => {
    const x = left[field]
    const y = right[field]
    if (x === y) return true
    return Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((entry, index) => entry === y[index])
  })
}

/**
 * Keeps the first of a run of equal catalogue objects, so `catalogue={{ brands: [acme] }}` written inline does not
 * re-resolve the experience (and re-render every `useExperience()` reader) on each render of the host. The entries
 * themselves must be stable: define brands, visual systems and contexts once, outside the component.
 */
function useStableCatalogue(catalogue: ExperienceCatalogue | undefined): ExperienceCatalogue | undefined {
  const [kept, setKept] = useState(catalogue)
  if (kept === catalogue) return kept
  if (sameCatalogue(kept, catalogue)) return kept
  setKept(catalogue)
  return catalogue
}

export function ExperienceScope({ selection, brand, catalogue, delivery = 'inline', paint, children, style: hostStyle, ...rest }: ExperienceScopeProps) {
  const parent = useContext(ExperienceContextReact)
  const ownCatalogue = useStableCatalogue(catalogue)
  const effectiveCatalogue = ownCatalogue ?? parent?.catalogue
  const override = brand === undefined ? selection : { ...selection, brand }
  // The key states every field of both selections, so the identity of the `selection` object does not matter:
  // an inline `selection={{ … }}` does not re-resolve on every render.
  const key = `${parent ? selectionKey(parent.selection) : ''}>${override ? selectionKey(override) : ''}`
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const merged = useMemo(() => mergeSelection(parent?.selection ?? DEFAULT_SELECTION, override), [key])
  const result = useMemo(() => resolveExperienceStyle(merged, effectiveCatalogue), [merged, effectiveCatalogue])
  const state = useMemo<ScopeState | null>(() => {
    if (!result.ok) return null
    const { style } = result
    const value: ExperienceValue = {
      ...style.context,
      appearance: style.appearance,
      brand: style.brand,
      ...(style.hourCycle !== undefined ? { hourCycle: style.hourCycle } : {}),
      regional: style.regional,
    }
    return { value, selection: merged, catalogue: effectiveCatalogue }
  }, [result, merged, effectiveCatalogue])

  if (!result.ok || !state) {
    const stage = result.ok ? 'unknown' : result.stage
    const issues = result.ok ? [] : result.issues
    return (
      <div role="alert" data-hz-experience-error={stage}>
        <strong>Experience could not be composed ({stage}).</strong>
        <ul>
          {issues.slice(0, 12).map((issue, index) => (
            <li key={index} data-code={issue.code}>
              <code dir="ltr">{issue.code}</code> <span dir="ltr">{issue.path} — {issue.message}{issue.fix ? ` ${issue.fix}` : ''}</span>
              {issue.ar ? <span dir="rtl" lang="ar"> {issue.ar}</span> : null}
            </li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <ExperienceContextReact.Provider value={state}>
      <Scope experience={result.style} delivery={delivery} paint={paint} hostStyle={hostStyle} {...rest}>{children}</Scope>
    </ExperienceContextReact.Provider>
  )
}

interface ScopeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'style' | 'dir' | 'lang'> {
  experience: ExperienceStyle
  delivery: ExperienceDelivery
  paint: boolean | undefined
  hostStyle: CSSProperties | undefined
  ref?: Ref<HTMLDivElement>
}

function Scope({ experience, delivery, paint, hostStyle, children, ref, ...rest }: ScopeProps) {
  const { context } = experience
  // Only custom properties are written inline (so a portal that copies `--*` copies everything). `color-scheme` and
  // paint come from attribute rules; stylesheet delivery writes nothing: the host's experienceCss supplies it all.
  const inline = useMemo<CSSProperties | undefined>(
    () => (delivery === 'stylesheet' ? hostStyle : { ...(experience.scopeVariables as CSSProperties), ...hostStyle }),
    [experience, delivery, hostStyle],
  )
  return (
    <>
      {delivery === 'inline' ? <style href="hayzo-experience-base" precedence="hayzo">{EXPERIENCE_BASE_CSS}</style> : null}
      {delivery === 'inline' ? <style href="hayzo-component-aliases" precedence="hayzo">{componentAliasCss()}</style> : null}
      <div
        {...rest}
        ref={ref}
        dir={context.direction}
        lang={context.locale}
        data-numerals={context.numberingSystem}
        data-calendar={context.calendar}
        data-appearance={experience.appearance}
        data-contrast={context.contrast}
        data-brand={experience.brand}
        data-density={context.density}
        data-motion={context.motion}
        data-mixed-script={context.mixedScriptAlignment}
        data-region={context.region}
        data-currency={context.defaultCurrency}
        data-time-zone={context.timeZone}
        data-week-start={context.firstDayOfWeek}
        data-hour-cycle={experience.hourCycle}
        data-hz-experience={experience.key}
        data-hz-layers={experience.layers.join(' ')}
        data-hz-delivery={delivery}
        data-hz-paint={(paint ?? experience.appearance === 'dark') ? '' : undefined}
        style={inline}
      >
        {children}
      </div>
    </>
  )
}
