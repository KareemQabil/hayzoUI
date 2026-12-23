# ADR 0009: Experience is described in layers above the style plane

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

Themes change colour and shape, and context presets change sizes, but two products can differ in information density, grouping and how actions are reached while doing the same task. That difference had no home: forcing it into tokens or forking components were the only options.

## Decision

- A pure package, `@hayzo/experience`, describes a task by intent, information and actions, and turns it into a layout through a composition grammar chosen for the situation (density, input modality, viewport, expertise). Visual hierarchy is expressed as abstract emphasis; the existing style plane turns it into pixels.
- Rules are data that can be inspected and tested, and every placement can be explained by the rule that produced it.
- A different visual treatment is never a second component; a different arrangement is a grammar, not a fork.
- This is new and unproven. Point of sale is the first domain it must hold up in.

## Consequences

"Same meaning, different experience" becomes a testable statement. The model may need to change as real screens push against it, so its API is not stable.
