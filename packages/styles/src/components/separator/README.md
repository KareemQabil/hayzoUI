# styles/components/separator

Style assets of the Separator component: its component token layer and its recipe.

```ts
import { layer } from '@hayzo/styles/components/separator'
```

`layer` is a `TokenLayer` with id `hz-components-separator`. The import is exercised by SEP-06 in `packages/react/src/components/separator/separator.test.tsx`.

Evidence level: **unit-verified only** (SEP-06, SEP-07).

## Public API

| File | What it is |
|---|---|
| `tokens.ts` | `export const layer: TokenLayer`. Six tokens, each an alias of a semantic token with `overridableBy: []`. |
| `separator.css` | The recipe, inside `@layer hayzo`. Import: `@hayzo/styles/components/separator/separator.css`. |
| `index.ts` | Re-exports `layer`, so the folder resolves as `@hayzo/styles/components/separator`. |

| Token | Aliases | Changes with |
|---|---|---|
| `component.separator.color` | `color.border.default` | brand, visual system |
| `component.separator.thickness` | `shape.border.width` | visual system |
| `component.separator.gap` | `control.gap` | context |
| `component.separator.label-color` | `color.text.secondary` | brand, visual system |
| `component.separator.label-size` | `control.help-size` | context |
| `component.separator.font-family` | `typography.family.ui` | visual system |

## Invariants

- The recipe reads exactly these six variables and nothing else.
- Logical properties only; no colour literal; no `letter-spacing`.
- The names follow the ownership rule: `gap` and `label-size` follow the context, the others do not.

## Known limits

- The layer is not in `BASE_LAYERS`, so `ExperienceScope` does not emit these variables yet. Registration is the lead's step.
- The recipe uses relative units (`1em`, `100%`) and a unitless `line-height: 1.7` chosen to leave room for tashkeel; that value is not a token.
