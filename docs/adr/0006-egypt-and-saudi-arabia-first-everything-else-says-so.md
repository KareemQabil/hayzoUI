# ADR 0006: Egypt and Saudi Arabia first; everything else says so

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

The corpus has data for 22 countries, most of it unreviewed. Supporting all of them at once would mean shipping guesses.

## Decision

- The first supported regions are Egypt and Saudi Arabia, plus English as a first-class interface language.
- For any other region, functions return an explicit "unsupported" result (or a structurally valid result labelled with its confidence where an international standard applies, such as IBAN length). They never fall back silently to another country's rules.
- A region is added when its facts are verified against current sources and covered by tests.

## Consequences

A smaller surface that can be trusted. The data model already holds the other regions, so adding one is verification work, not redesign.
