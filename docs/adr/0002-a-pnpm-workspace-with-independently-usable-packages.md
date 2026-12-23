# ADR 0002: A pnpm workspace with independently usable packages

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

The code was one private Vite application. The goal is twofold: a full component system, and infrastructure that a project on another component library can adopt one piece at a time.

## Decision

- The product lives in `packages/`: `@hayzo/arabic`, `@hayzo/headless`, `@hayzo/tokens`, `@hayzo/styles`, `@hayzo/experience`, `@hayzo/react`, `@hayzo/audit`. The repository root remains the private workbench (labs, docs, legacy reference).
- Dependencies point one way only (see the table in `AGENTS.md`). The language, behaviour, token and experience packages are pure TypeScript with no DOM and no React.
- Package exports point at source during development. A build to ESM and type declarations, and an install test from packed tarballs in a clean Vite and a clean Next.js project, come before anything is published.
- The package names are a working choice. Nothing is published to npm until the owner decides to.

## Consequences

A developer can take number parsing or the audit tool without taking the components. Boundaries are enforced by the compiler instead of by convention. The cost is workspace tooling and a build step that the single app did not need.
