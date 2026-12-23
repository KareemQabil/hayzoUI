# hayzoUI — working guide for contributors and coding agents

hayzoUI is an Arabic-native interface system. Arabic is treated as a language in its own right (numbers, money, calendars, search, mixed-direction text, typography, plurals, wording), never as mirrored English. It is two things at once, and both matter:

1. **Infrastructure any project can adopt piece by piece** — a developer on shadcn/ui, MUI or Ant Design can install one package (number parsing, money, phone, search, bidi, input hooks, the audit CLI) without changing their component library.
2. **A full component system** built on that same infrastructure, where behaviour, visual language and product context are separate layers that compose without forks.

Product promise: *Build once. Compose many experiences. Arabic by construction. Prove every claim.*

This file is the current source of truth for how to work in the repo. Older documents (`docs/MASTER_PLAN.md`, `CONTRACTS.md`, `docs/architecture/*`, `docs/history/*`) are kept as history; where they disagree with this file or with `docs/adr/`, this file and the ADRs win.

## Layout

pnpm workspace. The repo root is the private workbench app (docs, labs, legacy reference); the product lives in `packages/`.

| Package | Path | What it is | May import |
|---|---|---|---|
| `@hayzo/arabic` | `packages/arabic` | Pure language and data logic: digits, numbers, money, phone, IBAN, dates and calendars, plural and messages, search, bidi, text. | nothing |
| `@hayzo/headless` | `packages/headless` | Pure behaviour engines: collection, selection, keyboard, typeahead, virtual, table, form, and newer engines. | `@hayzo/arabic` |
| `@hayzo/tokens` | `packages/tokens` | Token engine (layers, resolution, validation, provenance, CSS variables), context and style foundations, integration port. | nothing |
| `@hayzo/styles` | `packages/styles` | Token layer catalogue (primitives, semantics, component tokens, brands, visual systems, contexts, appearances), CSS recipes, typography. | `@hayzo/tokens` |
| `@hayzo/experience` | `packages/experience` | Pure experience grammar: task specs (intent, information, actions) and composition grammars. | `@hayzo/arabic` |
| `@hayzo/react` | `packages/react` | React bindings: hooks, behaviour, platform (`ExperienceScope`), components. | all of the above |
| `@hayzo/audit` | `packages/audit` | CLI and library that scans an existing project for Arabic/RTL defects. Node only. | `@hayzo/arabic` |
| `@hayzo/probe` | `packages/probe` | CLI and library that opens a running app in Chromium, uses it as an Arabic reader would, and proves what breaks. Node only, `playwright-core` as a peer. | nothing |
| workbench | `src/`, `scripts/`, `spec/` | Docs and lab pages, the legacy reference components (`src/system`, kept until each is replaced), evidence scripts. | anything |
| knowledge | `knowledge/` | Curated research corpus (facts, rules, fixtures, sources), validator, compilers. Build-time only. | — |

Rules that are checked or will be checked by tests:

- Imports across packages use the package name (`@hayzo/arabic`), never a relative path that leaves the package. Dependencies only point the way the table shows. No cycles.
- `@hayzo/arabic`, `@hayzo/headless`, `@hayzo/tokens`, `@hayzo/experience` are **pure**: no React, no DOM, no `window`/`document`, no timers (inject a clock or scheduler), no network, no `Date.now()` in logic (inject `now`). They compile with `lib: ES2022` only and `noUncheckedIndexedAccess`. They must run in plain Node.
- No new runtime dependencies in packages without the lead's approval. The default answer is "write it". Dev-only tooling needs a reason.
- The corpus under `knowledge/` never reaches a runtime bundle. Runtime tables are **generated** small TypeScript files (`…/generated/*.ts`) with a header naming the source file, corpus commit and generator; never edit them by hand.

## Language and region model

Direction is not language. These are independent and each is explicit: interface direction, content direction, language (`ar`, `en`), region (`EG`, `SA` first; others must report *unsupported*, never guess), numbering system (`latn`, `arab`, `arabext` accepted on input always; display is a preference), calendar (`gregory`, `islamic-umalqura`), week start, time zone, currency.

Values are canonical and never change when display preferences change:

- Empty is `null` — never `''`, `0` or `undefined`.
- Money: integer minor units plus an ISO 4217 code. Never floats, never implicit rounding.
- Dates: ISO 8601 Gregorian `YYYY-MM-DD` strings; the displayed calendar is a view.
- Phones: E.164. Search: the original string is kept; normalisation is a labelled lossy view used only for matching.
- User input is never silently "corrected". Ambiguity is an explicit error with suggestions.
- Unknown or unverified regional facts are reported as unknown. Nothing here is legal, tax or compliance advice.

Bidi: an ASCII space between digit groups can reverse their visual order; use U+00A0 / U+202F as the existing code does. Identifiers, codes, phone numbers and typed values are isolated LTR. Mixed-script free text is rendered through the run-isolation helpers, not by flipping `dir`.

## Easiest by default

The engine's depth has to show up as *less* work for the developer, not more. This is an acceptance rule, not a slogan:

- **Correct with zero configuration.** `<CurrencyField label="المبلغ" />` on its own accepts Arabic-Indic, Extended and Latin digits, stores exact minor units, formats for the scope's region and numerals, is bidi-safe and announces errors. The developer never writes a line of bidi, normalisation or separator handling. Every option has a default taken from the experience context; nothing required beyond `label`.
- **One import, one line for the common case.** Pure functions have a short form with good defaults (`parseNumber('١٢٫٥')`, `formatMoney(m)`) and an options object for the rest. No builders, no mandatory providers for pure functions, no setup call.
- **Progressive disclosure.** Simple first, full control second: component → hook (prop-getters for any `<input>`) → pure function → engine. Each level is usable alone and documented with a three-line example.
- **Errors that teach.** A typed error code plus a message that says what is wrong and how to fix it, in Arabic and English. Development-time misuse (missing label, uncontrolled→controlled, unsupported region) warns once with the fix.
- **Names a React developer already knows** (`value`, `onValueChange`, `disabled`, `required`, `label`, `error`). Arabic-specific power is additive and optional.
- Every README starts with the smallest correct usage, and every public module has a test that exercises exactly that snippet.

## Public API conventions (all React components and hooks)

- Value: `value` / `defaultValue` / `onValueChange(value, details)`. Controlled when `value !== undefined` (so `null` is controlled). Never emit on a prop change, never emit when the value did not change.
- Booleans: `checked` / `defaultChecked` / `onCheckedChange`. Open state: `open` / `defaultOpen` / `onOpenChange(open, { reason })`.
- States: `disabled`, `readOnly`, `required`, `loading`, `invalid`. **No `is*` props.** `error` (a message) implies invalid. `description` for help text. `label` is required for anything interactive; icon-only controls require `label` too.
- `size: 'sm' | 'md' | 'lg'`. Buttons: `variant: 'solid' | 'soft' | 'outline' | 'ghost'`, `tone: 'accent' | 'neutral' | 'danger'`. Message tones: `info | success | warning | danger`. Density never comes from a prop; it comes from the experience context.
- No component takes `dir`. Direction, language, numerals, calendar, currency come from `useExperience()`. A component may take a prop describing its *data* (`contentDirection`, `currency`, `calendar`).
- Every component forwards `ref` (React 19 ref-as-prop) to its primary element, and passes `className`, `style`, `id`, `data-*` and unknown DOM attributes to the root. Internal strings come from a `labels` prop with Arabic and English defaults.
- Every input-like component is a thin shell over a **hook** exported on its own (`useNumberField`, `useCurrencyField`, …) that returns prop-getters for a plain `<input>`. The hook is what a shadcn/MUI/AntD user adopts; the component is what our users adopt. Same logic, one implementation.
- Every component exports `<Name>Props` and an `AtomContract` (id, version, anatomy, states, keyboard, tests, limitations).

## Styling

- Plain CSS in recipes, inside `@layer hayzo`, so host utilities can override. Selectors are `[data-hz='<root>']`, `[data-slot='<part>']`, `[data-<axis>='<value>']` and state attributes (`data-disabled`, `data-invalid`, `data-loading`, `data-selected`, `data-state="open|closed"`, …). No class names, no runtime CSS-in-JS, no Tailwind in packages.
- Logical properties only. No colour literals and no raw sizes in recipes: a recipe reads only its own `--hz-component-<name>-*` variables; recipe-private variables are `--_name`. Hover inside `@media (hover: hover)`. Motion honours both `prefers-reduced-motion` and `[data-motion='reduced']`. Never `letter-spacing` on Arabic text. Line heights must leave room for tashkeel.
- Component tokens are pure aliases (`{ $ref }`, `overridableBy: []`) of semantic tokens. Who may change what: brand/theme → colour; visual system → shape, treatment, typography, elevation; context → sizes; appearance → light/dark colour values. A token whose value varies by context must be named with `height`, `padding`, `font-size`, `gap`, `target-min` or end in `size`; a token that varies by visual system must not.
- A visual difference is never a second component. If two experiences need different DOM, that is a composition grammar (`@hayzo/experience`), not a fork.

## Tests and evidence

- Vitest, run from the repo root: `pnpm test` (all), `pnpm exec vitest run <path>` (yours). Typecheck: `pnpm typecheck`. Build: `pnpm build`.
- Every test title starts with a unique ID: `PREFIX-NN sentence stating the claim`. Use `test`, not `it`. Take a prefix nobody else uses (grep first) and keep it to two parts (`NF-01`), not three.
- Pure modules: unit tests under node, including at least one seeded property test (inline mulberry32, fixed seed stated in the title, ≥ 500 cases) against a naive model, explicit Arabic cases (Arabic-Indic and Extended digits, tashkeel, tatweel, mixed script) and failure cases. Budgets asserted with generous margins.
- React components: `// @vitest-environment jsdom` first line; render inside `ExperienceScope`; four gates per component — behaviour, identical behaviour DOM across all experience selections, recipe reads only its own tokens and they resolve everywhere, contract anatomy matches rendered slots.
- Never weaken, skip or delete a test to get green. Never update a visual baseline without a human. If something fails for a reason outside your scope, report it.
- Say only what was run. "Unit-verified" is not browser-, screen-reader- or device-verified. A reconstruction is not a recovery. A number from the research corpus is not a shipped feature.

## Working in parallel

Several agents usually work in this tree at once.

- Edit only the directories your brief gives you. If you need a change elsewhere (a shared type, a semantic token, an export), put the request in your report; the integration lead applies it.
- Do not run state-changing git commands (`add`, `commit`, `checkout`, `stash`, `reset`, `clean`). The lead commits.
- Do not edit `package.json`, lockfiles, tsconfig files, generated barrels, `AGENTS.md` or ADRs unless your brief says so.
- Other agents' half-written files can make repo-wide `tsc` or `vitest` fail for a moment. Judge your work by your own files: run your tests by path and filter typecheck output to your paths. Do not "fix" someone else's file.
- New modules are added as new folders with their own `index.ts`, `README.md` and tests. Barrels and registries are generated by `pnpm gen` (lead only).

## Documentation language

Human-facing documentation (READMEs including package and module READMEs, guides, ADRs, templates) is written in Arabic only; the root `README.md` is the one bilingual document (Arabic first, English second). Code, identifiers, API names, test titles, commit messages and this file stay in English. See [ADR 0010](docs/adr/0010-arabic-is-the-language-of-the-repository.md).

## What is honest to claim

- `docs/STATUS.md` holds the current, generated truth about what exists and what was verified, and at which commit.
- Maturity is earned: draft → alpha (unit-verified, documented limits) → beta (browser matrix, keyboard, axe, manual assistive-technology pass) → stable. Nothing in this repo is beyond alpha today.
- Competitor comparisons need a pinned version, a reproducible probe and a date. Issue counts are not defect rates.
