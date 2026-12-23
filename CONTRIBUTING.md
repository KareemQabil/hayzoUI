# Contributing to hayzoUI

Thank you for considering it. اكتب بالعربية أو الإنجليزية كما يناسبك: issues, pull requests and discussions are welcome in either. Code, commit messages and test titles are in English so that everyone can search them.

The project is in its founding stage. Things move, some areas are unfinished, and honest reports about what confused you are useful.

## Your first contribution

| You are a… | A good place to start |
|---|---|
| Developer | A missing edge case for an existing function in `@hayzo/arabic`: one input, the expected result, a test. |
| Designer | A review of one component's tokens in one visual system: what is off, where, and the value you would use. |
| Localisation specialist or UX writer | One plural, error message or label that reads as translated, with better wording and the reason. |
| Accessibility specialist | One component with a real screen reader in Arabic: what it announced, what it should have, and the exact setup. |
| POS or ERP developer | One workflow as it really happens, including what goes wrong and what the operator does then. No customer data. |
| Technical writer | One page followed from start to finish, with every place you got stuck fixed. |

Look for [`good first issue`](https://github.com/KareemQabil/hayzoUI/labels/good%20first%20issue) and [`ready-to-work`](https://github.com/KareemQabil/hayzoUI/labels/ready-to-work). Comment on the issue before you begin, so two people do not do the same work.

## Step by step

1. **Open or find an issue.** For a typo or a missing test, go straight to a pull request. For anything architectural (a new component, dependency or package, a public API, a token, a layer boundary), agree on an issue first. It protects your time.
2. **Fork** the repository and clone your fork. You do not need write access.
3. **Set up.** Node 22 and pnpm 10:

   ```bash
   pnpm install
   pnpm test
   pnpm dev
   ```

4. **Branch** from `main`: `fix/…`, `feat/…`, `docs/…` or `test/…`.
5. **Read** [ARCHITECTURE.md](ARCHITECTURE.md) for where your change belongs, and [AGENTS.md](AGENTS.md) for API and styling conventions.
6. **Write the test first** when you can, then the change.
7. **Check it:**

   ```bash
   pnpm typecheck
   pnpm test
   pnpm build
   ```

8. **Commit with a sign-off** (`git commit -s`) and open a pull request. Fill in the template; it is the same list the reviewer uses.

A first-time contributor's CI run may wait for a maintainer's approval. That is a GitHub safeguard, not a judgement of your work.

## Tests

- Every test title begins with a unique ID and states a claim: `NF-01 accepts Extended Arabic-Indic digits`. Search for the prefix first; do not reuse someone else's.
- Use `test`, not `it`.
- Cover the normal case, the edges and at least one input that must be rejected. For text, include Arabic-Indic and Extended digits, vowel marks, tatweel and mixed script where they apply.
- Pure modules also need a seeded property test; [AGENTS.md](AGENTS.md) describes the format.
- **Never weaken, skip or delete a test to get a green run.** If a test is wrong, say so in the pull request and explain why.
- **Never update a visual baseline yourself.** Attach the before and after; a person decides.
- Use invented data. Never a real person's name with their phone, ID, IBAN or address.

## Commits and pull requests

- Commit messages follow `type(scope): what changed`, for example `fix(arabic): reject a second decimal separator`. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`. Scope is usually the package.
- One pull request, one purpose. Small ones are reviewed sooner.
- Describe the problem before the solution, and say exactly what you verified. "Unit tests pass" and "tried with NVDA" are different claims.
- New runtime dependencies in packages are declined by default. Dev dependencies need a reason.
- AI tools are allowed under the [AI policy](AI_POLICY.md).

## Contributing knowledge

A rule or regional fact needs a source, the date you read it and the source's licence. Prefer primary sources: the standard, the regulator, the central bank. State the fact in your own words. If two sources disagree, report both. Use the *Knowledge contribution* form; no code is needed.

## Licensing and the sign-off

Contributions are accepted under the project's [MIT licence](LICENSE), using the [Developer Certificate of Origin](https://developercertificate.org/). By adding `Signed-off-by: Your Name <address>` to a commit you state that you wrote the change or otherwise have the right to submit it, and that it may be distributed under MIT. You keep the copyright in your work; there is no contributor licence agreement.

`git commit -s` adds the line from your Git settings. It becomes public, so if you prefer, set Git to the no-reply address GitHub gives you under *Settings → Emails*.

## Review

A maintainer reads every contribution, and there is only one today, so replies can take a while. A polite nudge after a week is fine. Expect questions about edge cases; they are about the change, not about you. If a proposal is declined, you will be told why.

Be kind: the [Code of Conduct](CODE_OF_CONDUCT.md) applies everywhere in the project. Report vulnerabilities [privately](SECURITY.md).
