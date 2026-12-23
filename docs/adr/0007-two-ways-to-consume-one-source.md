# ADR 0007: Two ways to consume, one source

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

Some developers want versioned packages; others want to own the component source in their project. Maintaining two libraries is not acceptable.

## Decision

- npm packages and an own-the-code registry are both produced from the same source files and contracts.
- Registry items are emitted in the shadcn registry item format so an existing shadcn CLI can add them, and in a "universal" shape (plain files with explicit targets) for projects without Tailwind. A hayzo CLI consumes the same JSON.
- Hooks that return prop-getters for a plain `<input>` are first-class exports, so the same logic serves our components and somebody else's.

## Consequences

Adoption does not require a migration. The registry output must be generated and tested in CI, or the two routes drift apart.
