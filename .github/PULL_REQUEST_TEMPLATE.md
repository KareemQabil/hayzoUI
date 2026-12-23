## What this changes, and why

<!-- The specific problem, in one or two sentences. Arabic or English. Link the issue: Closes #… -->

## How it was checked

<!-- What you ran and what you saw. "Unit-verified" is not browser-, screen-reader- or device-verified: say which. -->

## Review checklist

Tick what holds. If a line does not apply, write "n/a" and a reason beside it.

- [ ] The change is needed and solves a specific problem.
- [ ] It respects the atomic layered architecture ([ARCHITECTURE.md](https://github.com/KareemQabil/hayzoUI/blob/main/ARCHITECTURE.md)).
- [ ] It does not duplicate logic that already exists in another layer.
- [ ] It does not hard-code a direction or a numbering system.
- [ ] It supports native Arabic behaviour and mixed-direction text.
- [ ] It does not break the API or change a contract without a recorded decision (ADR).
- [ ] It keeps accessibility and keyboard behaviour.
- [ ] It includes tests for normal and edge cases, each with a unique ID.
- [ ] New dependencies and assets are trustworthy and licence-compatible (or there are none).
- [ ] It does not weaken existing tests or change CI to get around them.
- [ ] The documentation matches the implementation.
- [ ] All acceptance checks pass: `pnpm typecheck`, `pnpm test`, `pnpm build`.

## Declarations

- [ ] Every commit is signed off (`git commit -s`) under the [DCO](https://developercertificate.org/).
- [ ] **AI use** ([policy](https://github.com/KareemQabil/hayzoUI/blob/main/AI_POLICY.md)): none / assisted / substantially generated — <!-- keep one; if substantial, name the tool and which parts -->
