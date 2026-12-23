# Security policy

## Supported versions

None has been released. Only the current `main` branch receives fixes, and nothing here is recommended for production yet.

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private form: the repository's **Security** tab → **Report a vulnerability** ([direct link](https://github.com/KareemQabil/hayzoUI/security/advisories/new)). Arabic and English are both fine.

Include the affected package or file, the commit, the smallest input or steps that show the problem, and what an attacker gains. Do not include real personal or payment data.

## What counts

- **Text that deceives the reader.** Bidirectional control characters or look-alike characters that make a rendered amount, name, file name, address or identifier read differently from its stored value, where our code should have isolated or removed them.
- **Values that change silently.** Input that our parsers accept as a different number, amount, phone or date from the one written.
- Script injection through a component, hook or generated CSS.
- Prototype pollution, or input that makes a parser or engine hang.
- A vulnerable or malicious dependency that actually reaches our code or build.
- Weaknesses in CI or repository configuration that could let someone change what is merged or published.

An ordinary display bug with no way to mislead or harm is a normal [defect report](https://github.com/KareemQabil/hayzoUI/issues/new/choose). If unsure, report it privately.

## What to expect

One person maintains the project, so these are aims, not guarantees: an acknowledgement within a week, an assessment after that, and updates until it is settled. We will agree on when to publish, and credit you in the advisory unless you prefer otherwise. There is no bounty programme.

Good-faith research on your own copy of the code is welcome. Please do not test against other people's systems or data.
