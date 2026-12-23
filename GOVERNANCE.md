# Governance

How decisions are made, who makes them, and how that changes as people join.

## Roles

| Role | May do | May not do |
|---|---|---|
| **Founder & Lead Maintainer** — Kareem Qabil ([@KareemQabil](https://github.com/KareemQabil)) | Sets direction, has the final word on architecture and scope, merges, releases, appoints maintainers | Bypass the pull-request and CI rules below |
| **Core Maintainer** (of an area) | Review and merge within that area, triage its issues, propose decisions | Release, change repository settings, or merge outside the area without that area's agreement |
| **Reviewer** | Review pull requests; their review counts as advice the author must answer | Merge |
| **Contributor** | Anyone with a merged contribution of any kind: code, knowledge, design, docs, testing | — |
| **Community Member** | Discuss, report, propose, open pull requests from a fork | — |

Today the Founder is the only maintainer. Every other named role is open.

## Areas

| Area | Covers |
|---|---|
| Core | `@hayzo/arabic`, `@hayzo/headless`, `@hayzo/experience`; language and data rules |
| UI | `@hayzo/react`; behaviour and interaction |
| Design | `@hayzo/tokens`, `@hayzo/styles`; visual systems and typography |
| Quality | Tests, CI, accessibility, security, `@hayzo/audit` |
| Documentation | Docs in both languages, the knowledge corpus |
| Community | Triage, discussions, onboarding, conduct |

[CODEOWNERS](.github/CODEOWNERS) records who reviews what.

## Earning responsibility

Review and merge rights follow from work people can see. They are never given on request alone, nor for a job title, a following or a donation.

- **Reviewer:** several merged contributions in one area, and helpful comments on other people's.
- **Core Maintainer:** a sustained period as a reviewer, sound judgement about what *not* to merge, and respect for the architecture even when arguing to change it.

A maintainer nominates, the Lead Maintainer decides, and the reason is recorded publicly. Access is the least the role needs, requires two-factor authentication, and is removed when someone steps back or after a long absence. That is housekeeping, and it can be reversed.

## Merging

1. Every change reaches `main` through a pull request, including the Founder's.
2. CI must be green, and review threads must be resolved.
3. **While there is one maintainer**, required approvals are set to zero, because GitHub does not let anyone approve their own pull request. The Founder's changes still go through a pull request with green CI, open for others to read and comment on.
4. **As soon as there is a second maintainer**, required approvals rise to one, for everyone.
5. AI reviewers advise. They never count as an approval.

## Decisions

Most decisions happen in the issue or pull request, by discussion. If agreement does not come, the area's maintainer decides, and the Lead Maintainer decides across areas.

A change to a public contract, a package boundary, a layer's authority, a runtime dependency or a stated principle needs an **Architecture Decision Record** in `docs/adr/`:

1. Open an issue labelled `architecture` that states the problem.
2. Propose the record in a pull request: context, options, decision, consequences, migration cost, evidence.
3. Leave time for comment, in proportion to how hard the decision is to reverse.
4. The Lead Maintainer accepts or declines it, with reasons.

Accepted records are not rewritten. A later record supersedes an earlier one and links to it.

## Releases

Only the Lead Maintainer publishes releases. None has been published.

## Changing this document

By pull request, with time for comment. As the group grows, the final word should rest with more than one person, and this page should change to say how.
