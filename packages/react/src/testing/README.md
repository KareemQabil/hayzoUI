# testing

The four component gates as functions. Test-only: it imports vitest and `@testing-library/react`.

```tsx
import { expectIdenticalBehaviorDom } from '../../testing'

expectIdenticalBehaviorDom(<Separator label="أو" />)
```

That renders the component in every experience selection (3 visual systems × 3 contexts × Arabic/English × light/dark = 36) and fails if elements, roles, ARIA or `data-*` hooks differ between any two. The call is exercised by SEP-05 and RTU-04.

Evidence level: **unit-verified only** (`testing.test.tsx`, RTU-01…13, including the cases each function must reject).

## Public API

| Export | Gate | What it does |
|---|---|---|
| `inScope(ui, selection?)` | 1 | Renders inside an `ExperienceScope`. Default selection: `quiet` · `saas` · `ar`. |
| `scopeElement(container)` | 1 | The scope element of that render. |
| `behaviorShape(root, extraAttributes?)` | 2 | The behaviour-relevant DOM as a string: element names, roles, every `aria-*`, every `data-*` hook, native state attributes, checked and indeterminate of inputs. |
| `expectIdenticalBehaviorDom(ui, { roots, extraAttributes, selections })` | 2 | Renders in every selection and expects one shape. Compares the scope's children and every portal by default. Returns the shape. |
| `EVERY_SELECTION_TIMEOUT` | 2 | The timeout to give a test that renders every selection: `test(title, { timeout: EVERY_SELECTION_TIMEOUT }, fn)`. One scope render in jsdom costs about 0.1 s and several times that on a busy machine; 36 of them do not fit the suite's default per-test timeout when workers share a CPU. |
| `resolveWithComponentLayer(layer)` | 3 | For every selection: the CSS variables from `resolveExperienceStyle` with this one component layer added as a catalogue addition, and the issues. Works before the layer is registered, and after. |
| `expectRecipeReadsOnlyOwnTokens(cssText, prefix, layer)` | 3 | Every rule of the recipe is inside `@layer hayzo` (nothing beside the block), it declares no custom property except its private `--_name` variables, has no colour literal, reads only `--hz-component-<prefix>-*`, and each resolves everywhere with no issues. The layer is a component layer of pure aliases. Returns the variables read. |
| `expectTokenNamesFollowOwnership(layer)` | 3 | Tokens that change with the context are named as sizes; tokens that change with the visual system are not. |
| `expectContractMatchesDom(contract, root, { notRendered })` | 4 | The slots rendered under the root, or several roots combined, are exactly the contract anatomy. |
| `readStyles(specifier)` | — | Reads a stylesheet through the package exports, from any cwd. |
| `recipeVariables(cssText)`, `renderedSlots(root)` | — | The building blocks of gates 3 and 4. |
| `DEFAULT_SELECTION`, `ALL_SELECTIONS`, `ALL_APPEARANCE_SELECTIONS` | — | Re-exported from `@hayzo/styles`: the default, the 18 light selections, and the 36 with dark. |

## Invariants

- `behaviorShape` ignores `style`, `class`, `dir`, `lang`, ids and text. An element that carries a scope (the scope itself, a portal wrapper) contributes only its tag and `data-hz-portal`. Id-list attributes compare by how many ids they hold. Copy attributes (`aria-label`…) compare by presence.
- `renderedSlots` gives a nested `[data-hz]` component its own slots: they are not counted for the outer one.
- `resolveWithComponentLayer` returns issues instead of throwing. A different layer under an id that is already registered is an issue (`duplicate-component-layer`), not a replacement.
- `expectIdenticalBehaviorDom` cleans up after every render.

## Known limits

- `resolveWithComponentLayer` covers the built-in catalogue with the default brand. Other brands, regions and preference layers are not enumerated.
- The colour-literal check finds hex and functional notations. It does not find named colours.
- `expectRecipeReadsOnlyOwnTokens` checks `var(…)` reads. It does not check that every token of the layer is used.
- jsdom has no layout: these gates say nothing about pixels, focus rings or real direction rendering.
- Imported relatively inside `@hayzo/react`. The subpath `@hayzo/react/testing` does not resolve (`index.tsx`, and the exports map expects `index.ts`).
