# Vision

> Build once. Compose many experiences. Arabic by construction. Prove every claim.

## The problem

Arabic business software often feels translated because it is. The model underneath is English, and mirroring the layout does not repair it. It does not fix how a typed number is read, how a phone number is ordered inside a sentence, how a name is searched, how a count agrees with its noun, or whether a line has room for vowel marks.

In a shop or an accounts department these are not cosmetic faults. A misread amount is a wrong amount.

hayzoUI exists so that these problems are solved once, in the open, with their sources and tests, and do not have to be patched again in every project.

## What we are building

**Infrastructure anyone can adopt.** A team on shadcn/ui, MUI or Ant Design should be able to take one package and keep everything else. Every input-like component is a thin shell over a hook, and every hook sits on pure logic, so there is always a smaller piece to take.

**A component system on the same infrastructure.** Behaviour, visual language and product context are separate layers. A touch-first till, a dense ERP table and a roomy website can share one button implementation. A visual difference is never a second component.

**A body of knowledge.** Rules, regional facts and test cases, each with its source, licence and confidence. It is useful even to someone who never uses our code.

## Principles

1. **Arabic is the starting point.** Direction, language, region, numerals, calendar, currency and time zone are separate and explicit. None is guessed from another.
2. **The user's input is theirs.** We never silently correct, round or reinterpret it. Ambiguity is an error with suggestions.
3. **Unknown is an answer.** An unverified region or fact is reported as unsupported or unknown.
4. **Every claim has evidence.** A feature is as mature as what was checked, not as what was written.
5. **Other languages are first-class too.** Bilingual work is normal, so English must be as good inside this system as Arabic is.
6. **Easiest by default.** The depth inside should mean less work outside: correct with no configuration, with more control when you ask for it.
7. **Depth before breadth.** One payment flow that is right beats a hundred components that render.

## Who it is for

- React developers building bilingual products who are tired of patch code.
- POS, ERP, CRM and SaaS teams who need tables, forms, search and money to be right.
- Designers who want to change a visual language without breaking behaviour.
- Localisation specialists and UX writers who want rules that can be tested.
- Coding agents and tool authors who need contracts and known limits, not screenshots.

## Where it goes first

Point of sale, because mistakes there are immediate and visible: large touch targets, fast repeated entry, money, receipts. Then ERP and SaaS, then ordinary websites. Egypt and Saudi Arabia come first; other regions follow when someone verifies them.

Distribution will take two forms from the same source: npm packages, and a registry that gives you the code to own.

## What we will not do

- Copy another library's look, or wrap one and call it ours.
- Generate a long list of components without contracts and evidence.
- Present regional, tax or identity data as legal advice.
- Compare ourselves with other libraries without a pinned version, a reproducible test and a date.
