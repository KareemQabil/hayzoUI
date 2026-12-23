# internal

Shared pieces for component authors inside `@hayzo/react`, so no component copies a helper again.

```tsx
import { MixedText } from '../../internal'

<MixedText text="أحمد Khaled" />
```

The Arabic line keeps its direction and `Khaled` is isolated in its own `<bdi dir="ltr">`. The snippet is exercised by RIN-01.

Evidence level: **unit-verified only** (`internal.test.tsx`, RIN-01…11, jsdom).

## Public API

| Export | What it does |
|---|---|
| `MixedText({ text, ...bdiProps })` | Renders free text that may mix scripts. Line direction from the dominant script by words; every foreign-script run in its own `<bdi dir>`. Built on `scriptRuns` from `@hayzo/arabic`. Empty text renders nothing. |
| `VisuallyHidden(spanProps)` / `visuallyHiddenStyle` | Text for assistive technology only. Inline style, no class. |
| `isArabicLocale(locale)` | True for `ar`, `ar-EG`, `AR_sa`. Language subtag only. |
| `labelLanguage(locale)` / `pickLabels(locale, { ar, en })` | Which of the two label tables a locale reads. Anything that is not Arabic reads English. |
| `displayNumerals(context)` | `'arab'` when the scope's numbering system is `arab`, otherwise `'latn'`. |
| `listSeparator(locale)` | `'، '` or `', '`, for a status appended to a label. |
| `mergeProps(theirs, ours)` | Merges a caller's passthrough props with a component's own props for one element. |
| `composeEventHandlers(theirs, ours, { checkDefaultPrevented })` | Caller's handler first, then the component's, unless the caller prevented default. |
| `mergeRefs(...refs)` / `useMergedRefs(...refs)` | One ref callback for several refs. The hook keeps a stable identity. |
| `RootDomProps<E, Own>` | The DOM attributes a component passes to its root: those of element `E` minus the own props, `dir` and `children`. |
| `ScopedPortal`, `useScopeSnapshot` | Re-exported from `../platform/portal`. |

## Invariants

- `MixedText` never changes the logical string: `textContent` equals `text`.
- `MixedText` never forces a direction on text with no strong character.
- `mergeProps`: handlers are composed, `className` joined, `style` merged with the component's keys winning. A component's `data-*` value always wins, even `undefined`. For other keys the component's value wins when defined; otherwise the caller's stays.
- `VisuallyHidden` cannot be made visible by a caller's `style`, and never uses `display: none`, `hidden` or `aria-hidden`.
- The locale helpers are pure and never read a provider.

## Known limits

- `displayNumerals` maps `arabext` to `latn`: `@hayzo/arabic` has no `arabext` display system yet.
- `pickLabels` knows two languages. A third needs a wider table type.
- `MixedText` isolates by script runs as `scriptRuns` defines them. It does not shape, truncate or wrap.
- Not part of the public API of `@hayzo/react`. Names may change.
