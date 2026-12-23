# platform

The React adapters every component stands on: the experience scope, controlled state, and a portal that keeps the scope.

```tsx
const [value, setValue] = useControllableState(props.value, props.defaultValue ?? null, props.onValueChange)
```

One line gives a component the `value` / `defaultValue` / `onValueChange` contract. The call is exercised by UCS-01.

Evidence level: **unit-verified only** (`controllable.test.tsx` UCS-01…06, `portal.test.tsx` PTL-01…04, jsdom).

## Public API

| Export | File | What it does |
|---|---|---|
| `useControllableState<T, D>(value, defaultValue, onValueChange?)` | `controllable.ts` | Returns `[current, set(next, details)]`. Controlled when `value !== undefined`. |
| `useScopeSnapshot(ref, open)` | `portal.tsx` | The experience scope around `ref`, read when `open` becomes true; `null` while closed. |
| `ScopedPortal({ snapshot, children, container? })` | `portal.tsx` | Portals into `document.body` (or `container`) inside a wrapper that re-creates the scope. |
| `ExperienceScope`, `useExperience` | `experience.tsx` | Owned by another module; documented there. |

## Invariants

- `useControllableState` never calls `onValueChange` when `next` is `Object.is`-equal to the current value, and never on a prop change. Uncontrolled, two equal sets in the same tick emit once.
- `null` is a controlled value. The default is used only when `value` is `undefined`.
- The portal wrapper carries `dir`, `lang`, numerals, density, motion, the scope key and every inline custom property of the scope. It carries `data-hz-experience`, so a nested portal finds it.
- The wrapper is `display: contents` through an inline style. `portal.tsx` imports no stylesheet and no component.

## Known limits

- Controlled: two sets of the same new value before the owner re-renders emit twice, because the current value has not changed yet.
- The snapshot is taken once per open. A selection change while open is not followed.
- Only inline custom properties are copied. Anything a host sets on the scope by class is not.
- Which attributes are copied is the `SCOPE_ATTRIBUTES` list in `behavior/overlay/layers.ts`, owned by another module.
