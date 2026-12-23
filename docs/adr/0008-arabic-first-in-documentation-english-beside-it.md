# ADR 0008: Arabic first in documentation, English beside it

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

The audience is Arabic-speaking developers and designers first, and the international RTL and accessibility community second.

## Decision

- User-facing documentation leads with Arabic and carries an English version. API references, contracts, ADRs and code comments are in English.
- Component strings ship with Arabic and English defaults. Arabic wording is neutral and explains what went wrong and how to fix it.
- Issues and pull requests are welcome in either language.

## Consequences

Two languages to keep in step for prose. Reference material stays single-language to limit that cost.
