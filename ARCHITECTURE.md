# Architecture

This is the map. Working rules and API conventions are in [AGENTS.md](AGENTS.md); history is under `docs/`. Parts marked *planned* do not exist yet.

## Two independent planes

Every piece of hayzoUI answers one of two questions: *what does it do?* or *how does it look here?* The answers live on separate planes and meet only through a contract: named slots, state attributes and component tokens.

### Functional plane

| Layer | Owns | Never owns |
|---|---|---|
| F0 Core | Pure functions, typed values, parsing, formatting, state machines | React, DOM, CSS, browser APIs |
| F1 Platform adapters | React and DOM bindings, lifecycle, refs, event normalisation | Domain rules, visual decisions |
| F2 Behaviour primitives | Focus, keyboard, selection, dismissal, validation, overlays, ARIA | Colour, spacing, type |
| F3 Atoms | Small semantic controls with a stable anatomy | Product workflows |
| F4 Composites | Several atoms and engines working together, such as a combobox | App-specific logic |
| F5 Patterns | A complete reusable task, such as collecting a payment | Brand styling |
| F6 Experiences | Whole reference applications | Hidden overrides of lower layers |

### Style plane

| Layer | Owns | Example |
|---|---|---|
| S0 Primitives | Raw values and scales | a blue, a 4px step |
| S1 Semantics | Meaning, independent of component | primary text, raised surface |
| S2 Component tokens | One component's decisions, as aliases of semantics | button height |
| S3 Recipes | Tokens mapped to slots, variants and states, in plain CSS | the button recipe |
| S4 Visual systems | A coherent visual grammar | quiet, editorial, soft |
| S5 Brand and appearance | Identity; light and dark | a brand palette |
| S6 Contexts | What a product environment demands | touch POS, compact ERP |
| S7 Experience profiles | A tested, versioned combination of the above with a locale | Arabic touch POS |

Each style layer has limited authority, and the token engine rejects a layer that oversteps:

- a brand or theme changes colour;
- a visual system changes shape, treatment, typography and elevation;
- a context changes sizes;
- language changes content, direction and numerals.

So there is one button. "The POS button" is the same behaviour and the same DOM under a different profile. If two experiences need different DOM, that is a composition, not a fork.

## Packages

| Package | Planes | May import |
|---|---|---|
| `@hayzo/arabic` | F0 | nothing |
| `@hayzo/headless` | F0 | `arabic` |
| `@hayzo/tokens` | the engine behind S0–S7 | nothing |
| `@hayzo/styles` | S0–S7 | `tokens` |
| `@hayzo/experience` *(planned)* | F0 grammar for F5–F6 | `arabic` |
| `@hayzo/react` | F1–F4 | all of the above |
| `@hayzo/audit` *(planned)* | Node tool | `arabic` |

Dependencies point only the way the table shows, with no cycles, and imports across packages use the package name.

`arabic`, `headless`, `tokens` and `experience` are **pure**: no React, DOM, timers, network or clock of their own. A clock or scheduler is passed in. This is what lets someone on another library, or on a server, use them, and it is why they can be tested without a browser.

The repository root is a private workbench app. `src/system` holds the legacy reference components, kept until each has a proven replacement.

## Language and region

Direction is not language, and language is not region. Each of these is set separately: interface direction, content direction, language, region, numbering system, calendar, week start, time zone, currency.

Stored values never change when a display preference changes:

| Value | Stored as |
|---|---|
| Empty | `null`, never `''` or `0` |
| Money | integer minor units and an ISO 4217 code; no floats, no implicit rounding |
| Date | Gregorian ISO `YYYY-MM-DD`; the calendar shown is a view |
| Phone | E.164 |
| Text | exactly as written; search normalisation is a separate, lossy view used only to match |

All three digit systems (Latin, Arabic-Indic, Extended Arabic-Indic) are accepted on input. Which one is displayed is a preference. Identifiers, codes and phone numbers are isolated left-to-right; mixed free text is split into isolated runs, never handled by flipping `dir`.

Egypt and Saudi Arabia come first. A region we have not verified reports *unsupported*.

## The knowledge chain

A rule does not enter the code because someone remembers it. It travels:

```text
problem → evidence → UX rule → technical contract → test cases → implementation
```

One real example, from start to finish:

1. **Problem.** A phone number typed in Arabic-Indic digits appears with its groups in reverse order, though the stored value is correct.
2. **Evidence.** Under the Unicode Bidirectional Algorithm (UAX #9), Arabic-Indic digits have class AN, and an ordinary space between two such runs resolves right-to-left. U+00A0 and U+202F have class CS and join them.
3. **UX rule.** `R-BIDI-003`: do not separate Arabic-Indic digit groups with an ordinary space.
4. **Technical contract.** Display helpers in `@hayzo/arabic` group with U+00A0 or U+202F; input accepts the ordinary space as well.
5. **Test cases.** Grouped amounts and phones in both digit systems, plus a scan of the rendered screen.
6. **Implementation.** The grouping functions, and everything that calls them.

You can contribute at any link. A sourced fact or a failing case is as real a contribution as code.

The corpus is on the [`knowledge-base`](https://github.com/KareemQabil/hayzoUI/tree/knowledge-base) branch and is not merged yet. Each entry carries its source, licence and confidence. It is used at build time only: runtime tables are small generated files, never the corpus itself.

## Evidence and maturity

Every component exports a contract (anatomy, states, keyboard, tests, limitations). Maturity is earned: **draft → alpha** (unit-verified, limits documented) **→ beta** (browser matrix, keyboard, automated accessibility checks, a manual pass with assistive technology) **→ stable**. Nothing is beyond alpha today.

## Changing the architecture

Open an issue first. A change to a layer, a package boundary or a public contract needs a decision record; see [GOVERNANCE.md](GOVERNANCE.md#decisions).
