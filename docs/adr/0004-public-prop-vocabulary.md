# ADR 0004: Public prop vocabulary

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

Two vocabularies existed. The contract draft and the spec gate used `disabled`, `readOnly`, `loading`, `variant`, `tone` and forbade `is*`. The newer atomic components used `isDisabled`, `isPending`, `intent`, `emphasis`. One had to give way before more components were written.

## Decision

- The contract vocabulary wins: `disabled`, `readOnly`, `required`, `loading`, `invalid`; `variant` and `tone`; `size`; `value`/`onValueChange`; `checked`/`onCheckedChange`; `open`/`onOpenChange`. No `is*` props.
- Two deliberate departures from the old contract, both for familiarity: fields are optional unless `required` is set (the draft had it the other way round), and every component passes `ref`, `className`, `style` and unknown DOM attributes to its root (the draft forbade `style`). Recipes sit in a CSS cascade layer so host styles can override them.
- `onPress` stays where it carries behaviour a click handler does not (a returned promise puts the control in the loading state); native handlers pass through as well.

## Consequences

Names match what a React developer already knows, which lowers the cost of adopting one component. Existing atomic components are renamed once, now, while the project has no users.
