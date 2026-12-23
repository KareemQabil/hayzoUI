# @hayzo/react

React components and hooks of hayzoUI. Arabic behaviour is the default, not an option.

```tsx
import { Button, ExperienceScope, TextField } from '@hayzo/react'

<ExperienceScope>
  <TextField label="اسم العميل" />
  <Button onPress={save}>حفظ</Button>
</ExperienceScope>
```

That is a right-to-left Arabic form: with no props the scope is Arabic (`ar-EG`), quiet, SaaS-sized and light. The field has a real label, an empty value of `null` and no `dir` to manage. If `save` returns a promise, the button is busy until it settles and a double click saves once. The snippet is run as written by `src/readme.test.tsx` (RDM-01).

Evidence level: **unit-verified only** (jsdom). Nothing here was re-run in a browser, with a screen reader or on a device after the changes described below.

## What is in the package

| Folder | What it is | Entry |
|---|---|---|
| `src/components/` | Button, TextField, Checkbox, RadioGroup, Switch, Tabs, Popover, Tooltip, Dialog, Drawer, Table. New components live in `src/components/<name>/` (Separator is the first). | `@hayzo/react` |
| `src/platform/` | `ExperienceScope`, `useExperience`, `useControllableState`, `ScopedPortal`, `useScopeSnapshot` | `@hayzo/react` (scope), relative imports inside the package for the rest |
| `src/behavior/` | `usePress`, field ids and ARIA, roving focus, overlay layers, focus scope, anchored positioning | relative imports |
| `src/internal/` | Shared pieces for component authors: `VisuallyHidden`, `MixedText`, locale helpers, `mergeProps` | `src/internal/index.ts` |
| `src/testing/` | The four component gates as functions | `src/testing/index.tsx` (tests only) |

## Props every component shares

| Purpose | Names |
|---|---|
| Value | `value` / `defaultValue` / `onValueChange(value, details)`. `null` is empty and is a controlled value. Never called when the value did not change. |
| On/off | `checked` / `defaultChecked` / `onCheckedChange` |
| Open | `open` / `defaultOpen` / `onOpenChange(open, { reason })` |
| States | `disabled`, `readOnly`, `required`, `loading`, `invalid`. No `is*` props. |
| Messages | `label` (required on anything interactive), `description`, `error`. A non-empty `error` implies `invalid`; `invalid` alone marks the control without a message of its own. |
| Button | `variant: 'solid' \| 'outline' \| 'ghost'`, `tone: 'accent' \| 'neutral' \| 'danger'`, `size: 'sm' \| 'md' \| 'lg'`, `onPress` |
| Strings | `labels` overrides the built-in Arabic and English strings |

No component takes `dir`. Direction, language, numerals and density come from the scope.

`onPress` is kept because of what it does: a returned promise makes the button `loading` (focusable, `aria-busy`, `data-loading`) until it settles. Native handlers pass through as well. `onClick` runs before `onPress`, never while the button is disabled or loading, and `event.preventDefault()` inside it skips `onPress`.

### Root passthrough

- `ref` goes to the **primary element**: the `<input>` of a field or checkbox, the `<button>` of a button or switch, the `role="dialog"` panel, the `<table>`.
- `className`, `style`, `id`, `data-*` and every DOM attribute the component does not declare go to the **root**, the element that carries `data-hz`.
- The component's own `data-*` hooks, role and ARIA are written after the caller's, so they cannot be overwritten. Event handlers are composed, caller first.
- Field-like components put `id="x"` on the root and name their parts `x-control`, `x-label`, `x-description`, `x-error`.

Attributes of the inner `<input>` that are not listed as props (`maxLength`, `pattern`, …) are not forwarded yet. See Known limits.

## Styling

Recipes are plain CSS inside `@layer hayzo`. Each component imports `@hayzo/styles/recipes/layer.css` and then its own recipe. Host CSS that is not in a layer always wins over a recipe.

A host that uses cascade layers itself decides where `hayzo` sits, in its first stylesheet. With Tailwind v4 the order that keeps the reset below the recipes and the utilities above them is:

```css
@layer theme, base, hayzo, components, utilities;
```

Without that line `hayzo` is ordered by when its CSS loads. If it loads after Tailwind, recipes win over utilities.

## Adding a component

Separator is the worked example. Copy its shape.

```
packages/react/src/components/<name>/
  <name>.tsx          the component
  contract.ts         <NAME>_CONTRACT: AtomContract
  <name>.test.tsx     the four gates
  index.ts            exports the component, its props type and the contract
  README.md
packages/styles/src/components/<name>/
  tokens.ts           export const layer: TokenLayer   (id 'hz-components-<name>')
  <name>.css          the recipe, inside @layer hayzo
  index.ts            export { layer } from './tokens'
```

Do not add the component to `components/index.ts`, and do not add the layer to `BASE_LAYERS`. The lead's generator does both. Until then the component renders unstyled in a scope and its test resolves tokens with `resolveWithComponentLayer`, which passes the layer to `resolveExperienceStyle` as a catalogue addition.

The `index.ts` in the styles folder exists because `@hayzo/styles/components/<name>` resolves to `src/components/<name>/index.ts`. Without it a test in this package cannot import the layer by package name.

### The component file

```tsx
import { useId, type ReactNode, type Ref } from 'react'
import { MixedText } from '../../internal/mixed-text'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/separator/separator.css'

interface SeparatorOwnProps {
  orientation?: 'horizontal' | 'vertical'
  label?: ReactNode
  decorative?: boolean
  ref?: Ref<HTMLDivElement>
}
export type SeparatorProps = SeparatorOwnProps & RootDomProps<'div', SeparatorOwnProps>

export function Separator({ orientation = 'horizontal', label, decorative = false, ref, ...rest }: SeparatorProps) {
  useExperience()
  // …
  return (
    <div {...rest} ref={ref} data-hz="separator" data-orientation={orientation} role={decorative ? 'none' : 'separator'}>
      {/* parts carry data-slot */}
    </div>
  )
}
```

Rules the example follows:

1. Own props in one interface. `Props = Own & RootDomProps<'<root element>', Own>`. `ref` is an own prop typed to the primary element.
2. Spread `rest` first, then write `data-hz`, the axis attributes (`data-orientation`, `data-size`, `data-variant`, `data-tone`), the state attributes (`data-invalid`, `data-disabled`, `data-loading`, `data-selected`, `data-state`) and ARIA.
3. When the root has its own handlers or style, use `mergeProps(rest, own)` instead of a plain spread. An ARIA attribute the component writes only sometimes must not erase the caller's when it is absent: fall back to `rest['aria-…']` (Separator's `aria-labelledby`) or append to it (RadioGroup's `aria-describedby`).
4. Call hooks unconditionally. `id ?? useId()` breaks the hook order when `id` appears or disappears between renders; call `useId()` first, then choose.
5. When the component needs the element too, combine the refs with `useMergedRefs(ownRef, ref)`.
6. Every part is `data-slot="<part>"`. No class names.
7. Read direction, locale and numerals from `useExperience()`. Use `displayNumerals(context)`, `isArabicLocale(locale)` and `pickLabels(locale, { ar, en })`.
8. Free text that may mix scripts goes through `<MixedText text={…} />`. Text for assistive technology only goes in `<VisuallyHidden>`.
9. State through `useControllableState`. Field wiring through `useFieldIds`, `fieldControlAria` and `hasMessage`.
10. Portaled content goes through `ScopedPortal` and `useScopeSnapshot` from `platform/portal`. Lists and menus use `useAnchoredPosition` with `matchAnchorWidth` and `maxHeight`.

### The style files

```ts
// packages/styles/src/components/separator/tokens.ts
export const layer: TokenLayer = {
  id: 'hz-components-separator',
  type: 'component',
  tokens: [
    alias('component.separator.color', 'color', 'color.border.default'),
    alias('component.separator.gap', 'dimension', 'control.gap'),
    // …
  ],
}
```

Every token is `{ $ref }` to a semantic token with `overridableBy: []`. A token that follows the context is named `height`, `padding`, `font-size`, `gap`, `target-min` or ends in `size`. A token that follows the visual system is not.

The recipe is wrapped in `@layer hayzo { … }`, selects `[data-hz='<name>']` and `[data-slot='<part>']`, reads only `--hz-component-<name>-*`, keeps its private variables as `--_name`, and uses logical properties.

### The test file

```tsx
// @vitest-environment jsdom
import { layer } from '@hayzo/styles/components/separator'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'

const recipe = readStyles('@hayzo/styles/components/separator/separator.css')

test('SEP-01 …', () => { inScope(<Separator />) /* gate 1: behaviour */ })
test('SEP-05 …', { timeout: EVERY_SELECTION_TIMEOUT }, () => { expectIdenticalBehaviorDom(<Sample />) })   // gate 2
test('SEP-06 …', () => { expectRecipeReadsOnlyOwnTokens(recipe, 'separator', layer)      // gate 3
                         expectTokenNamesFollowOwnership(layer) })
test('SEP-07 …', () => { expectContractMatchesDom(SEPARATOR_CONTRACT, roots) })          // gate 4
```

Take a test-id prefix nobody uses (grep first), state the claim in the title, and add a test that runs the first snippet of the component's README.

## Invariants

- `useControllableState` never calls `onValueChange` with a value that is `Object.is`-equal to the current one, and never on a prop change.
- A component renders the same behaviour DOM in every experience selection. Sizes, colours and direction never change elements, roles or ARIA.
- A recipe reads only its component's tokens, and each of them resolves in every selection.
- A contract's anatomy is exactly the set of slots the component renders.
- `platform/portal.tsx` imports no stylesheet and no component.

## Known limits

- **No `soft` button variant.** The semantic tokens have a soft colour for the accent tone only (`color.action.primary-soft`), nothing for neutral or danger, and no soft hover step. `variant` is `solid | outline | ghost` until those tokens exist.
- **Input attributes.** `TextField` forwards the listed input props only. Other native input attributes are typed as root attributes and land on the root `<div>`.
- **Dark appearance.** The token gates resolve every recipe in light and dark. The shared behaviour gate renders both for Button, TextField, the choice atoms, Tabs and Separator; the overlay and table invariance tests still render the 18 light selections. Nothing dark was looked at in a browser.
- **`arabext` display.** `displayNumerals` returns `latn` for `arabext`, because `@hayzo/arabic` has no `arabext` display system. Input in any of the three systems is unaffected.
- **Layer order in a host.** The recipes cannot place `hayzo` between a host's reset and its utilities. The host declares that order.
- **Token variable names.** The accent tone still reads `--hz-component-button-primary-*`. The token paths belong to `@hayzo/styles` and were not renamed.
- **Testing entry.** `src/testing/index.tsx` is imported relatively inside this package. `@hayzo/react/testing` does not resolve, because the package `exports` map points subpaths at `index.ts`.
- **Browser evidence.** The browser checks (`BR-AT-*`, `BR-TB-*`) were recorded before the prop rename and before recipes moved into `@layer hayzo`. They were not re-run.
