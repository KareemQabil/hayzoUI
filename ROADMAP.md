# Roadmap

Ordered by dependency, not by date. A stage is finished when its gate passes, and later work may start early only where it depends on nothing unfinished. What exists today is in the [README status table](README.md#status).

## 0. Foundations — in progress

- Recover and test the seven headless engines: collection, selection, keyboard, typeahead, virtual, table, form.
- Split the source into packages with enforced import boundaries.
- Decide how the research corpus joins the main line, and which small part of it feeds runtime tables first.
- Continuous integration, contribution process, decision records.

**Gate:** a clean checkout installs, typechecks, tests and builds in CI; no known failure is hidden; every package imports only what it may.

## 1. Arabic core and input

- Extend `@hayzo/arabic`: plurals and messages, dates and calendars (Gregorian and Umm al-Qura), IBAN, Saudi phone numbers.
- Check the Egyptian and Saudi facts these depend on against primary sources.
- Input hooks first, components second: number, money, phone, search, name, date.
- Menu, select and combobox on the shared engines.
- Forms: validation, dependent fields, first-error focus, protection from double submission.

**Gate:** canonical values are identical across numeral systems and languages; ambiguous input is rejected with a suggestion; behaviour is the same in every visual system and direction; limits are documented.

## 2. Tables and the first real workflow

- Table: filters, multi-column sort, grouping, pinned columns, selection scope, saved views; virtual scrolling as a separate, separately proven step.
- Point of sale: collect a payment from start to receipt, with errors, retry and Arabic wording.
- `@hayzo/experience`: describe a task once and compose it for touch, compact and responsive contexts.

**Gate:** the payment flow runs on the new components only, by keyboard and by touch, in Arabic and English; performance is reported with its data size and hardware.

## 3. Visual systems

- Dark appearance for the new components, contrast rules, forced colours, reduced motion.
- Visual systems designed by designers. Today's quiet, editorial and soft are proofs of the mechanism, not finished styles.
- Measured Arabic typography: line height, size beside Latin, numerals.
- A token inspector that shows which layer set a value and which override was refused.

**Gate:** human visual review; identical behaviour DOM across styles; unsupported combinations are rejected explicitly.

## 4. Verification

- Browser matrix, automated accessibility checks, manual screen-reader passes in Arabic, real touch devices, printed receipts.

**Gate:** a component may be called *beta* only after passing this, and the record says what was tested, where and when.

## 5. Distribution

- `@hayzo/audit`: a CLI that finds Arabic and RTL defects in an existing project.
- npm packages, and an own-the-code registry generated from the same source.
- Documentation in Arabic first, English second.

**Gate:** a fresh app outside this repository installs, builds and renders from the distributed output; the lead maintainer approves the release.

## 6. Breadth

ERP and SaaS patterns, then ordinary websites. More regions, as people verify them. Further components in the order real products need them, not to reach a count.

## Not planned now

Other frameworks before the pure APIs settle, a general Arabic language-processing engine, and certification of any kind for invoicing, tax or identity.
