# Separator

A line between two groups of content, with an optional short label.

```tsx
import { Separator } from '@hayzo/react/components/separator'

<Separator />
```

That is a horizontal `role="separator"` with nothing to configure. It must be inside an `ExperienceScope`. The JSX line is run by SEP-01.

```tsx
<Separator label="أو" />
<Separator orientation="vertical" />
<Separator decorative />
```

Evidence level: **unit-verified only** (`separator.test.tsx`, SEP-01…08, jsdom). Not checked in a browser or with a screen reader.

## Public API

| Prop | Type | Default | Notes |
|---|---|---|---|
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | Vertical sets `aria-orientation="vertical"`. |
| `label` | `ReactNode` | — | Shown in the middle of the line and used as the accessible name. A string may mix scripts; it is isolated through `MixedText`. |
| `decorative` | `boolean` | `false` | `role="none"`: not announced as a separator. A label stays readable as text. |
| `ref` | `Ref<HTMLDivElement>` | — | The root. |
| any other DOM attribute | | | Goes to the root. Without a `label`, a caller's own `aria-labelledby` or `aria-label` names the separator. |

Exports: `Separator`, `SeparatorProps`, `SeparatorOrientation`, `SEPARATOR_CONTRACT`.

Style files: `packages/styles/src/components/separator/` (`tokens.ts`, layer id `hz-components-separator`; `separator.css`).

## Invariants

- Not focusable and has no keyboard behaviour.
- The same DOM in every experience selection (SEP-05).
- The recipe reads only `--hz-component-separator-*`; the line uses logical borders, so RTL needs nothing (SEP-06).
- Must render inside an `ExperienceScope`; outside one it throws with the reason (SEP-08).

## Known limits


- No inset or spacing variants. Spacing around it belongs to the layout.
- A resizable splitter (a focusable separator with a value) is a different component.
