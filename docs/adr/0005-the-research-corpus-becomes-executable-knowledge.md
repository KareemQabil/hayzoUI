# ADR 0005: The research corpus becomes executable knowledge

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

An independent branch holds a research corpus: defect reports from other libraries, regional facts, rules, fixture cases, font measurements, extracted APIs. It shares no history with the code, and its rules and fixtures had never been run against anything.

## Decision

- A curated subset is imported into `knowledge/` at a pinned corpus commit, with its schema, validator, sources and licences. The two large catalogues (other libraries' APIs, icon sources) stay on the `knowledge-base` branch.
- Runtime code never imports the corpus. Small typed tables are generated from it into the packages, each carrying its source and confidence.
- The chain is explicit and checked: a reported problem, its evidence, the rule it yields, the technical contract, the fixture cases, and the module that claims to implement it. A conformance run executes every fixture that has a machine-checkable expectation and reports the rest as skipped with a reason.
- A fact marked "needs review" in the corpus stays marked in the generated table and in the documentation. Regulatory and identity data is reference material, not a compliance claim.

## Consequences

Arabic behaviour is specified by cases anyone can run, including maintainers of other libraries. The corpus needs a refresh routine and a licence review per source before values derived from it are distributed.
