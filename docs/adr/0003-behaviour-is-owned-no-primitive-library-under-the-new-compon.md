# ADR 0003: Behaviour is owned: no primitive library under the new components

- Status: accepted
- Date: 2026-12-23
- Decided by: Kareem Qabil (owner)

## Context

The first prototype put Combobox and DatePicker on React Aria behind an adapter, after a spike on 2026-11-05. The later direction was to own behaviour from the core up, and the owner confirmed it on 2026-12-23.

## Decision

- New components bind to this repository's own pure engines (`@hayzo/headless`) and language logic (`@hayzo/arabic`). No third-party primitive or component library is a runtime dependency of any package, including for dates: calendar arithmetic and the Umm al-Qura table are implemented here.
- The legacy components in `src/system`, including the React Aria adapter, stay in the workbench as a behavioural reference until each has a replacement with equal or better evidence. They are not part of any package.
- The spike's findings remain valid evidence about those libraries at those versions; they are not a reason to wrap one.

## Consequences

Full control over Arabic behaviour (digits in every field, logical keys, calendars) and a smaller bundle, at the price of implementing and proving accessibility patterns ourselves. Browser, keyboard and assistive-technology evidence is therefore a release gate, not a nice-to-have.
