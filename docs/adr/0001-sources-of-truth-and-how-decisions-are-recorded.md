# ADR 0001: Sources of truth and how decisions are recorded

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

The repository accumulated planning documents from several stages (a design-tool prototype, a contract draft, an architecture proposal, a research branch). They disagree in places, and nothing said which one wins.

## Decision

- `AGENTS.md` is the working guide for people and coding agents. `docs/adr/` records decisions. Where an older document disagrees with either, the older document is history.
- Older documents stay in the repository (`docs/MASTER_PLAN.md`, `docs/architecture/`, `docs/reviews/`, `docs/history/`, `CONTRACTS.md`) because they explain why things are the way they are. They are not edited to look current.
- A change to a public contract, a package boundary or a rule in `AGENTS.md` needs an ADR in the same pull request.
- Every claim about what works is tied to a test run at a commit. `docs/STATUS.md` is generated, not typed.

## Consequences

New contributors read two places instead of ten. Historical documents can be wrong about today without misleading anyone.
