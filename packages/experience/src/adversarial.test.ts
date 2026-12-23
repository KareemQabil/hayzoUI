/**
 * Adversarial tests written by an independent review: inputs and profiles the first suite did not reach.
 * Each test states the claim it defends; several pin a defect that was found and fixed (see the README).
 */
import { expect, test } from 'vitest'
import { checkEquivalence, checkExperience, diffExperience } from './check'
import { ExperienceError } from './errors'
import { explain, layersOf } from './explain'
import {
  BALANCED_RESPONSIVE,
  DENSITIES,
  DIRECTIONS,
  EXPERTISES,
  GRAMMAR_IDS,
  INPUT_MODALITIES,
  OPERATOR_DENSE,
  TOUCH_GUIDED,
  VIEWPORTS,
  balancedResponsive,
  compose,
  composeWith,
  defineGrammar,
  operatorDense,
  regionsOf,
  resolveSituation,
  ruleOf,
  touchGuided,
  type ExperienceTree,
  type GrammarProfile,
  type Situation,
} from './grammar'
import { treatmentOf } from './hierarchy'
import {
  ACTION_IMPORTANCES,
  CONFIRMATIONS,
  DATA_TYPES,
  FACETS,
  FREQUENCIES,
  IMPORTANCES,
  INFORMATION_KINDS,
  RISKS,
  SHORTCUT_INTENTS,
  STATE_KINDS,
  VOLATILITIES,
  defineTask,
  validateTask,
  type ActionInput,
  type InformationItemInput,
  type TaskInput,
} from './task'
import { TASKS, TASK_IDS, labelOf, posCheckout, posShiftCloseSample } from './tasks'
import { actSlot, editable, infoSlot, region } from './test-support'

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────

/** A valid task with one value and one action; tests add what they attack. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- hostile input on purpose: tests set fields to values the types forbid
const tiny = (): any => ({
  id: 'demo.tiny',
  version: '1.0.0',
  intent: { goal: 'demo.goal', success: 'demo.success', completedBy: 'go' },
  information: [{ id: 'a', kind: 'value', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.a' }],
  actions: [{ id: 'go', label: 'demo.go', importance: 'primary', frequency: 'often', risk: 'safe' }],
  states: [{ id: 'ready', kind: 'ready', label: 'demo.ready' }],
  initial: 'ready',
})

const collection = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({ id: 'a', kind: 'collection', dataType: 'record', importance: 'primary', volatility: 'session', label: 'demo.a', ...extra })

const field = (id: string, importance: string): Record<string, unknown> => ({ id, dataType: 'text', importance, label: `demo.${id}` })

function thrown(run: () => unknown): ExperienceError {
  try {
    run()
  } catch (error) {
    // Anything but the package's own error (a TypeError, a RangeError) fails the test that called this.
    if (error instanceof ExperienceError) return error
    throw error
  }
  throw new Error('expected an ExperienceError')
}

const codesOf = (input: unknown): string[] => validateTask(input).map((issue) => issue.code)

/** Deterministic PRNG (mulberry32): fixed seed, no dependency. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function generator(seed: number) {
  const next = mulberry32(seed)
  const int = (max: number): number => Math.floor(next() * max)
  const pick = <T>(list: readonly T[]): T => list[int(list.length)] as T
  const chance = (p: number): boolean => next() < p
  const some = <T>(list: readonly T[], p: number): T[] => list.filter(() => chance(p))

  /** Unlike the first suite's generator, dependencies point both ways (a filter may be listed after its collection) and there are up to 14 actions. */
  const task = (n: number): TaskInput => {
    const ids = Array.from({ length: 1 + int(10) }, (_, i) => `item-${i}`)
    const rank = ids.map(() => next())
    const information: InformationItemInput[] = ids.map((id, i) => {
      const others = ids.filter((other) => other !== id)
      const drawn = pick(INFORMATION_KINDS)
      const kind = drawn === 'summary' && others.length === 0 ? 'value' : drawn
      return {
        id,
        kind,
        dataType: kind === 'collection' ? 'record' : pick(DATA_TYPES),
        importance: pick(IMPORTANCES),
        volatility: pick(VOLATILITIES),
        label: `random.t${n}.${id}`,
        group: chance(0.4) ? `group-${int(3)}` : null,
        // A random total order keeps the dependency graph acyclic without tying it to the order of the task.
        dependsOn: ids.filter((_, j) => (rank[j] ?? 0) < (rank[i] ?? 0) && chance(0.25)),
        ...(kind === 'summary' ? { summarises: [pick(others)] } : {}),
        ...(kind === 'collection'
          ? {
              cardinality: chance(0.8) ? { typical: 1 + int(30) } : null,
              fields: Array.from({ length: int(6) }, (_, f) => ({ id: `field-${f}`, dataType: pick(DATA_TYPES), importance: pick(IMPORTANCES), label: `random.t${n}.${id}.field-${f}`, editable: chance(0.2) })),
            }
          : {}),
      }
    })
    const collections = information.filter((item) => item.kind === 'collection').map((item) => item.id)
    const withFeeds = information.map((item) => (item.kind === 'collection' && chance(0.3) ? { ...item, feeds: some(collections.filter((id) => id !== item.id), 0.5) } : item))
    const intents = [...SHORTCUT_INTENTS]
    const actionCount = 1 + int(14)
    const primaryAt = int(actionCount)
    const actions: ActionInput[] = Array.from({ length: actionCount }, (_, i) => {
      const risk = pick(RISKS)
      const shortcut = chance(0.5) && intents.length > 0 ? intents.splice(int(intents.length), 1)[0] : null
      return {
        id: `act-${i}`,
        label: `random.t${n}.act-${i}`,
        importance: i === primaryAt ? 'primary' : pick(ACTION_IMPORTANCES.filter((importance) => importance !== 'primary')),
        frequency: pick(FREQUENCIES),
        risk,
        shortcut: shortcut ?? null,
        confirmation: risk === 'destructive' ? pick(CONFIRMATIONS.filter((c) => c !== 'none')) : pick(CONFIRMATIONS),
      }
    })
    const kinds = ['ready' as const, ...some(STATE_KINDS.filter((kind) => kind !== 'ready'), 0.6)]
    const states = kinds.map((kind, i) => ({ id: `state-${i}`, kind, label: `random.t${n}.state-${i}` }))
    const transitions = states.slice(1).map((state, i) => ({ from: `state-${i}`, to: state.id, on: { event: `random.t${n}.event-${i}` } }))
    return { id: `random.t${n}`, version: '1.0.0', intent: { goal: `random.t${n}.goal`, success: `random.t${n}.success`, completedBy: `act-${primaryAt}` }, information: withFeeds, actions, states, initial: 'state-0', transitions }
  }

  const situation = (): Situation => ({ density: pick(DENSITIES), inputModality: pick(INPUT_MODALITIES), viewport: pick(VIEWPORTS), direction: pick(DIRECTIONS), expertise: pick(EXPERTISES) })

  /** A profile that `defineGrammar` accepts, with every knob drawn at random. It claims nothing about itself. */
  const profile = (n: number): GrammarProfile => {
    const base = pick([OPERATOR_DENSE, TOUCH_GUIDED, BALANCED_RESPONSIVE])
    const targets = ['status', 'command-bar', 'navigator', 'navigator.lookup', 'workspace', 'summary', 'inspector'] as const
    const collapsible = ['summary', 'navigator', 'inspector'] as const
    const order = collapsible.map((key) => ({ key, at: next() })).sort((a, b) => a.at - b.at).map((entry) => entry.key)
    const keepOrder = chance(0.8) ? order : order.slice(0, 2)
    const importance = () => pick(IMPORTANCES)
    const arrangement = () => pick(['grid', 'list', 'table'] as const)
    return defineGrammar({
      ...base,
      id: `random-${n}`,
      prefix: 'X',
      regions: Object.fromEntries(FACETS.map((facet) => [facet, facet === 'filter' && chance(0.4) ? 'with-target' : pick(targets)])) as GrammarProfile['regions'],
      presence: { budget: { wide: int(4), medium: int(4), narrow: int(4) }, keepOrder, alwaysOnDemand: some(keepOrder, 0.3) },
      commandBarAxis: pick(['block', 'inline'] as const),
      collections: { threshold: int(20), fieldsForLarge: chance(0.5) ? int(6) : null, large: { wide: arrangement(), medium: arrangement(), narrow: arrangement() }, small: arrangement(), fieldFloor: { table: importance(), list: importance(), grid: importance() } },
      disclosure: {
        byViewport: chance(0.6) ? { wide: importance(), medium: importance(), narrow: importance() } : null,
        byExpertise: chance(0.6) ? { novice: importance(), intermediate: importance(), expert: importance() } : null,
      },
      actions: { budget: { wide: 1 + int(12), medium: 1 + int(12), narrow: 1 + int(12) }, tertiary: pick(['budget', 'overflow'] as const), rareSecondary: pick(['budget', 'one-step'] as const), guardDestructive: chance(0.5) },
      accelerators: { assign: pick(['all', 'declared'] as const), showWhen: chance(0.5) ? [{ modality: some(INPUT_MODALITIES, 0.5) }] : [] },
      initialFocus: { target: pick(['first-input', 'none'] as const), unlessModality: some(INPUT_MODALITIES, 0.3), unlessViewport: some(VIEWPORTS, 0.3) },
      states: Object.fromEntries(STATE_KINDS.filter((kind) => kind !== 'ready').map((kind) => [kind, { presentation: pick(['placeholder', 'banner', 'inline', 'blocking'] as const), region: pick(['workspace', 'status'] as const) }])) as GrammarProfile['states'],
      claims: [],
    })
  }

  return { task, situation, profile, int, pick, chance }
}

/** The profile fields the tests below break one at a time. */
const derived = (patch: Record<string, unknown>): GrammarProfile => ({ ...(editable(BALANCED_RESPONSIVE) as GrammarProfile), id: 'mine', prefix: 'M', ...patch }) as GrammarProfile

// ── grammars as data: any profile defineGrammar accepts ──────────────────────────────────────────────────────

test('EXP-91 (seed 0xA11CE, 600 random profiles × random tasks) every profile defineGrammar accepts composes a tree that breaks no generic rule, is equivalent to a shipped grammar’s tree, and ignores direction', () => {
  const random = generator(0xa11ce)
  const seen = { monotone: 0, pinned: 0, separator: 0, lateFilter: 0 }
  for (let n = 0; n < 600; n += 1) {
    const input = random.task(n)
    expect(validateTask(input).map((issue) => `${issue.path} ${issue.message}`)).toEqual([])
    const task = defineTask(input)
    const profile = random.profile(n)
    const situation = random.situation()
    const tree = composeWith(profile, task, situation)
    const violations = checkExperience(task, tree, { grammars: [profile] })
    expect(violations.map((v) => `t${n} ${JSON.stringify(profile.actions)} ${JSON.stringify(situation)}: ${v.code} ${v.message}`)).toEqual([])

    const shipped = compose(task, { grammar: random.pick(GRAMMAR_IDS), situation: random.situation() })
    expect(checkExperience(task, shipped).map((v) => `t${n} ${shipped.grammar.id}: ${v.code} ${v.message}`)).toEqual([])
    expect(checkEquivalence(task, tree, shipped, { grammars: [profile] }).differences.map((d) => `t${n}: ${d.code} ${d.message}`)).toEqual([])

    const flipped = composeWith(profile, task, { ...situation, direction: situation.direction === 'rtl' ? 'ltr' : 'rtl' })
    expect({ ...flipped, situation: tree.situation }).toEqual(tree)

    const text = JSON.stringify(tree)
    if (text.includes('"rule":"G-REACH-MONOTONE"')) seen.monotone += 1
    if (text.includes('"id":"summary.pinned"')) seen.pinned += 1
    if (text.includes('"type":"separator"')) seen.separator += 1
    const inputs = task.information.map((item, at) => ({ item, at }))
    if (inputs.some(({ item, at }) => item.kind === 'input' && task.information.some((other, otherAt) => other.kind === 'collection' && other.dependsOn.includes(item.id) && otherAt < at))) seen.lateFilter += 1
  }
  // The property did reach the interesting corners, so it cannot pass by never getting there.
  for (const [what, count] of Object.entries(seen)) expect(count, what).toBeGreaterThan(10)
})

test('EXP-92 the generic rule wins over the profile: rare secondary actions sent one step away pull safe tertiary actions with them, and the trace says which rule did it', () => {
  // Both knobs are legal on their own; together they used to leave a tertiary action easier to reach than a secondary one.
  const profile = defineGrammar(derived({ actions: { ...BALANCED_RESPONSIVE.actions, tertiary: 'budget', rareSecondary: 'one-step' } }))
  const input = tiny()
  input.actions.push(
    { id: 'archive', label: 'demo.archive', importance: 'secondary', frequency: 'rare', risk: 'safe' },
    { id: 'help', label: 'demo.help', importance: 'tertiary', frequency: 'often', risk: 'safe' },
    { id: 'purge', label: 'demo.purge', importance: 'tertiary', frequency: 'often', risk: 'destructive', confirmation: 'explicit' },
  )
  const tree = composeWith(profile, input)
  expect(checkExperience(input, tree, { grammars: [profile] })).toEqual([])
  expect(actSlot(tree, 'archive').reach).toBe('one-step')
  expect(actSlot(tree, 'help').reach).toBe('one-step')
  expect(actSlot(tree, 'help').trace.at(-2)).toEqual({ aspect: 'reach', rule: 'G-REACH-MONOTONE', value: 'one-step' })
  // The rule speaks of safe actions only: a destructive one keeps the reach its profile gave it.
  expect(actSlot(tree, 'purge').reach).toBe('always')
  expect(actSlot(tree, 'purge').trace.map((t) => t.rule)).not.toContain('G-REACH-MONOTONE')

  // Without a rare secondary action nothing moves, and a shipped grammar never needs the correction.
  const calm = composeWith(profile, tiny())
  expect(JSON.stringify(calm)).not.toContain('G-REACH-MONOTONE')
  for (const id of TASK_IDS) for (const grammar of GRAMMAR_IDS) expect(JSON.stringify(compose(TASKS[id], { grammar }))).not.toContain('G-REACH-MONOTONE')
})

test('EXP-93 defineGrammar refuses, with a code, a path, a fix and Arabic text, every field the composer reads when it is missing or outside its vocabulary; it never lets a TypeError through', () => {
  const b = BALANCED_RESPONSIVE
  const broken: Record<string, [patch: Record<string, unknown>, path: string]> = {
    'no states': [{ states: undefined }, 'states.empty.presentation'],
    'one state only': [{ states: { empty: { presentation: 'banner', region: 'status' } } }, 'states.loading.presentation'],
    'a state in a region that can collapse': [{ states: { ...b.states, error: { presentation: 'banner', region: 'inspector' } } }, 'states.error.region'],
    'an unknown presentation': [{ states: { ...b.states, error: { presentation: 'popup', region: 'status' } } }, 'states.error.presentation'],
    'no hierarchy': [{ hierarchy: undefined }, 'hierarchy.maxSizeStep'],
    'a size step off the scale': [{ hierarchy: { maxSizeStep: 3 } }, 'hierarchy.maxSizeStep'],
    'an unknown tertiary policy': [{ actions: { ...b.actions, tertiary: 'hidden' } }, 'actions.tertiary'],
    'an unknown rare-secondary policy': [{ actions: { ...b.actions, rareSecondary: 'never' } }, 'actions.rareSecondary'],
    'a guard that is not a boolean': [{ actions: { ...b.actions, guardDestructive: 'yes' } }, 'actions.guardDestructive'],
    'no accelerators': [{ accelerators: undefined }, 'accelerators.assign'],
    'a clause with an unknown modality': [{ accelerators: { assign: 'all', showWhen: [{ modality: ['mouse'] }] } }, 'accelerators.showWhen'],
    'no initial focus': [{ initialFocus: undefined }, 'initialFocus.target'],
    'the workspace offered for collapsing': [{ presence: { ...b.presence, keepOrder: ['workspace'] } }, 'presence.keepOrder'],
    'a region kept twice': [{ presence: { ...b.presence, keepOrder: ['summary', 'summary'] } }, 'presence.keepOrder'],
    'no keep order': [{ presence: { budget: b.presence.budget } }, 'presence.keepOrder'],
    'always on demand but never collapsible': [{ presence: { ...b.presence, keepOrder: ['summary', 'navigator'], alwaysOnDemand: ['inspector'] } }, 'presence.alwaysOnDemand'],
    'no disclosure': [{ disclosure: undefined }, 'disclosure'],
    'a disclosure floor outside the vocabulary': [{ disclosure: { byViewport: { wide: 'low', medium: 'low', narrow: 'low' }, byExpertise: null } }, 'disclosure.byViewport'],
    'half a disclosure table': [{ disclosure: { byViewport: null, byExpertise: { novice: 'primary' } } }, 'disclosure.byExpertise'],
    'an unknown small arrangement': [{ collections: { ...b.collections, small: 'carousel' } }, 'collections.small'],
    'a field count that is text': [{ collections: { ...b.collections, fieldsForLarge: '3' } }, 'collections.fieldsForLarge'],
    'a physical side as the command bar axis': [{ commandBarAxis: 'left' }, 'commandBarAxis'],
    'claims that are not a list': [{ claims: 'no-grid' }, 'claims'],
    'no claims': [{ claims: undefined }, 'claims'],
    'no version': [{ version: undefined }, 'version'],
    'a name in one language': [{ name: { en: 'Mine' } }, 'name'],
    'a stack that is not a list': [{ layout: { ...b.layout, wide: { stack: 'workspace' } } }, 'layout.wide'],
    'a null template': [{ layout: { ...b.layout, medium: null } }, 'layout.medium'],
    'a split without a ratio': [{ layout: { ...b.layout, wide: { split: { start: 'workspace', end: 'summary' } } } }, 'layout.wide'],
    'a region the tree does not have': [{ layout: { ...b.layout, narrow: { stack: ['status', 'navigator', 'workspace', 'summary', 'inspector', 'summary.pinned', 'command-bar', 'left'] } } }, 'layout.narrow'],
  }
  for (const [what, [patch, path]] of Object.entries(broken)) {
    const error = thrown(() => defineGrammar(derived(patch)))
    expect(error.code, what).toBe('invalid-grammar')
    expect(error.issues.map((issue) => issue.path), what).toContain(path)
    for (const issue of error.issues) {
      expect(issue.code, what).toMatch(/^grammar\./)
      expect(issue.fix.length, what).toBeGreaterThan(5)
      expect(issue.ar.message, what).toMatch(/[\u0621-\u064A]/)
      expect(issue.ar.fix, what).toMatch(/[\u0621-\u064A]/)
    }
  }
  for (const nothing of [null, undefined, 'balanced-responsive', 7, []]) {
    const error = thrown(() => defineGrammar(nothing as never))
    expect(error.issues.map((issue) => issue.code)).toEqual(['grammar.shape'])
    expect(error.fix).toMatch(/BALANCED_RESPONSIVE/)
  }
  // The same derived profile, untouched, is fine: the checks above reject the patch and nothing else.
  expect(defineGrammar(derived({})).id).toBe('mine')
})

test('EXP-94 a derived grammar cannot keep a shipped prefix, and the sentences behind a tree are those of the profile the caller passes', () => {
  // Spreading a shipped profile and forgetting `prefix` used to make explain() quote the shipped grammar's sentences.
  for (const shippedProfile of [OPERATOR_DENSE, TOUCH_GUIDED, BALANCED_RESPONSIVE]) {
    const error = thrown(() => defineGrammar({ ...shippedProfile, id: 'my-till' }))
    expect(error.issues.map((issue) => issue.code)).toEqual(['grammar.prefix'])
    expect(error.issues[0]?.message).toContain(shippedProfile.id)
    expect(error.fix).toMatch(/its own prefix/)
    expect(error.ar.message).toMatch(/[\u0621-\u064A]/)
    // A shipped profile defined again under its own id is still itself.
    expect(defineGrammar(shippedProfile)).toEqual(shippedProfile)
  }

  const sentence = { en: 'More than three entries make a table.', ar: 'ما زاد على ثلاثة عناصر يُعرض جدولًا.' }
  const mine = defineGrammar(derived({ collections: { ...BALANCED_RESPONSIVE.collections, threshold: 3 }, statements: { ...BALANCED_RESPONSIVE.statements, COLLECTIONS: sentence } }))
  const tree = composeWith(mine, posCheckout)
  const step = explain(tree, { grammars: [mine] })
    .find((e) => e.subject.id === 'order-lines')
    ?.steps.find((s) => s.rule === 'M-COLLECTIONS')
  expect(step?.statement).toEqual(sentence)
  expect(step?.scope).toBe('grammar')
  // Without the profile the rule cannot be resolved, and explain says so instead of borrowing a sentence.
  expect(explain(tree).find((e) => e.subject.id === 'order-lines')?.steps.find((s) => s.rule === 'M-COLLECTIONS')?.scope).toBe('unknown')

  // A profile that replaces a shipped grammar under its own id and prefix speaks for itself when passed.
  const replaced = defineGrammar({ ...BALANCED_RESPONSIVE, statements: { ...BALANCED_RESPONSIVE.statements, COLLECTIONS: sentence } })
  expect(ruleOf('B-COLLECTIONS', [replaced])?.statement).toEqual(sentence)
  expect(ruleOf('B-COLLECTIONS')?.statement).toEqual(BALANCED_RESPONSIVE.statements.COLLECTIONS)
  expect(ruleOf('G-COMPLETE', [replaced])?.scope).toBe('generic')
  expect(ruleOf('constructor')).toBeNull()
})

// ── task validation under hostile input ──────────────────────────────────────────────────────────────────────

test('EXP-95 validateTask walks a dependsOn chain of 20,000 items without recursion, finds the cycle at its far end, and visits each item of a 2^60-path ladder once', () => {
  const chain = (closed: boolean): Record<string, any> => {
    const input = tiny()
    input.information = Array.from({ length: 20000 }, (_, i) => ({ id: `i${i}`, kind: 'value', dataType: 'text', importance: 'tertiary', volatility: 'static', label: 'demo.a', dependsOn: i + 1 < 20000 ? [`i${i + 1}`] : closed ? ['i19998'] : [] }))
    return input
  }
  const started = performance.now()
  expect(validateTask(chain(false))).toEqual([])
  const issues = validateTask(chain(true))
  expect(issues.map((issue) => issue.code)).toEqual(['task.dependency-cycle'])
  expect(issues[0]?.message).toContain('i19998 → i19999 → i19998')
  // A ladder of 60 rungs has 2^60 paths from top to bottom; each item is still visited once.
  const ladder = tiny()
  ladder.information = Array.from({ length: 120 }, (_, i) => {
    const rung = Math.floor(i / 2)
    return { id: `r${rung}-${i % 2}`, kind: 'value', dataType: 'text', importance: 'tertiary', volatility: 'static', label: 'demo.a', dependsOn: rung < 59 ? [`r${rung + 1}-0`, `r${rung + 1}-1`] : [] }
  })
  expect(validateTask(ladder)).toEqual([])
  expect(performance.now() - started).toBeLessThan(5000)
})

test('EXP-96 (seed 0xD06F00D, 800 random graphs) the cycle finder agrees with a naive reachability model, and every path it reports is a real cycle', () => {
  const next = mulberry32(0xd06f00d)
  let cyclic = 0
  for (let n = 0; n < 800; n += 1) {
    const size = 1 + Math.floor(next() * 8)
    const ids = Array.from({ length: size }, (_, i) => `n${i}`)
    const edges = new Map(ids.map((id) => [id, ids.filter((other) => other !== id && next() < 0.18)]))
    const input = tiny()
    input.information = ids.map((id) => ({ id, kind: 'value', dataType: 'text', importance: 'tertiary', volatility: 'static', label: 'demo.a', dependsOn: edges.get(id) }))

    // Naive model: a node is on a cycle when it can reach itself (transitive closure by repeated squaring of nothing clever).
    const reach = new Map(ids.map((id) => [id, new Set(edges.get(id))]))
    for (let round = 0; round < size; round += 1) for (const id of ids) for (const mid of [...(reach.get(id) ?? [])]) for (const far of reach.get(mid) ?? []) reach.get(id)?.add(far)
    const expected = ids.some((id) => reach.get(id)?.has(id))

    const found = validateTask(input).filter((issue) => issue.code === 'task.dependency-cycle')
    expect(found.length, `graph ${n}`).toBe(expected ? 1 : 0)
    if (!expected) continue
    cyclic += 1
    const path = (found[0]?.message.match(/cycle: (.*)\.$/)?.[1] ?? '').split(' → ')
    expect(path.length).toBeGreaterThan(2)
    expect(path[0]).toBe(path.at(-1))
    for (let i = 0; i + 1 < path.length; i += 1) expect(edges.get(path[i] as string), `graph ${n}: ${path.join(' → ')}`).toContain(path[i + 1])
  }
  expect(cyclic).toBeGreaterThan(100)
  expect(800 - cyclic).toBeGreaterThan(100)
})

test('EXP-97 a misspelt optional field is reported where it stands, never taken for “left out”; constraints carry exactly the fields of their kind, with `while` explicit', () => {
  const full = (): any => {
    const input = tiny()
    input.information = [collection({ cardinality: { typical: 5 }, fields: [field('name', 'primary')] })]
    input.actions.push({ id: 'stop', label: 'demo.stop', importance: 'secondary', frequency: 'rare', risk: 'safe' })
    input.states.push({ id: 'offline', kind: 'offline', label: 'demo.offline' })
    input.transitions = [{ from: 'ready', to: 'offline', on: { event: 'demo.lost' } }]
    input.constraints = [{ kind: 'always-visible', id: 'a-visible', label: 'demo.rule', item: 'a' }]
    return input
  }
  expect(validateTask(full())).toEqual([])

  // Each typo would have changed the meaning silently: a dependency dropped, a constraint widened to every state.
  const typos: [path: string, write: (input: any) => void][] = [
    ['transition', (input) => void (input.transition = [])],
    ['intent.sucess', (input) => void (input.intent.sucess = 'demo.success')],
    ['information[0].dependOn', (input) => void (input.information[0].dependOn = ['a'])],
    ['information[0].cardinality.min', (input) => void (input.information[0].cardinality.min = 1)],
    ['information[0].fields[0].editble', (input) => void (input.information[0].fields[0].editble = true)],
    ['actions[1].shortcuts', (input) => void (input.actions[1].shortcuts = 'help')],
    ['states[1].unavailable', (input) => void (input.states[1].unavailable = ['go'])],
    ['transitions[0].when', (input) => void (input.transitions[0].when = 'later')],
    ['transitions[0].on.action', (input) => void (input.transitions[0].on = { event: 'demo.lost', action: 'go' })],
    ['constraints[0].whlie', (input) => void (input.constraints[0].whlie = ['ready'])],
    ['constraints[0].level', (input) => void (input.constraints[0].level = 4)],
    ['information[0].الأهمية', (input) => void (input.information[0]['الأهمية'] = 'critical')],
  ]
  for (const [path, write] of typos) {
    const input = full()
    write(input)
    const issues = validateTask(input)
    // A trigger with both an action and an event is read as an action; the stray half is what gets reported.
    const expected = path === 'transitions[0].on.action' ? 'transitions[0].on.event' : path
    expect(issues.map((issue) => [issue.code, issue.path]), path).toEqual([['task.unknown-field', expected]])
    expect(issues[0]?.fix).toMatch(/Fields allowed here: /)
    expect(issues[0]?.ar.message).toContain(`\u2068${expected}\u2069`)
    expect(thrown(() => defineTask(input)).code).toBe('invalid-task')
  }

  // A stray value that points back at the spec is reported like any other; nothing recurses into it.
  const circular = full()
  circular.constraints[0].self = circular
  circular.information[0].owner = circular.information
  expect(validateTask(circular).map((issue) => issue.path)).toEqual(['information[0].owner', 'constraints[0].self'])
  expect(thrown(() => defineTask(circular)).issues).toHaveLength(2)

  // What comes out is exactly the fields of each kind; a constraint with no `while` names every state.
  const input = full()
  input.constraints.push({ kind: 'always-visible', id: 'a-while', label: 'demo.rule', item: 'a', while: ['offline'] }, { kind: 'not-adjacent', id: 'apart', label: 'demo.rule', actions: ['go', 'stop'] })
  const task = defineTask(input)
  expect(task.constraints).toEqual([
    { kind: 'always-visible', id: 'a-visible', label: 'demo.rule', item: 'a', while: ['ready', 'offline'] },
    { kind: 'always-visible', id: 'a-while', label: 'demo.rule', item: 'a', while: ['offline'] },
    { kind: 'not-adjacent', id: 'apart', label: 'demo.rule', actions: ['go', 'stop'] },
  ])
  expect(Object.isFrozen(task.constraints[0])).toBe(true)
  // The author's objects are neither frozen nor changed, and a spec read back from JSON is the same spec.
  expect(Object.isFrozen(input.constraints[0])).toBe(false)
  expect(input.constraints[0]).toEqual({ kind: 'always-visible', id: 'a-visible', label: 'demo.rule', item: 'a' })
  expect(defineTask(JSON.parse(JSON.stringify(task)))).toEqual(task)
  for (const id of TASK_IDS) expect(defineTask(JSON.parse(JSON.stringify(TASKS[id])))).toEqual(TASKS[id])
})

test('EXP-98 a message shows what the author cannot see: zero-width and direction-override characters are spelled out, long values are cut, and Arabic text is quoted as written', () => {
  const messageFor = (key: 'id' | 'label', value: string) => {
    const input = tiny()
    input.information[0][key] = value
    const issues = validateTask(input)
    expect(issues.map((issue) => issue.code)).toEqual([key === 'id' ? 'task.id' : 'task.label'])
    return issues[0]!
  }
  // ZERO WIDTH SPACE, RIGHT-TO-LEFT OVERRIDE, BOM, ARABIC LETTER MARK, LINE SEPARATOR: each invalid, each visible in the message.
  for (const [hidden, escape] of [['\u200b', '\\u200b'], ['\u202e', '\\u202e'], ['\ufeff', '\\ufeff'], ['\u061c', '\\u061c'], ['\u2028', '\\u2028'], ['\u200f', '\\u200f']] as const) {
    for (const key of ['id', 'label'] as const) {
      const issue = messageFor(key, `total${hidden}`)
      expect(issue.message).toContain(`"total${escape}"`)
      expect(issue.message).not.toContain(hidden)
      // The Arabic sentence isolates the value (FSI … PDI) and holds no stray control either.
      expect(issue.ar.message).toContain(`\u2068"total${escape}"\u2069`)
      expect(issue.ar.message.replace(/[\u2068\u2069]/g, '')).not.toMatch(/[\u200b-\u200f\u202a-\u202e\u2066\u2067\ufeff\u061c\u2028]/)
    }
  }
  // Display text is rejected as a label and quoted exactly: tashkeel, tatweel, Arabic-Indic and Extended digits, an emoji.
  for (const prose of ['الإجمالي', 'الإِجْمَالِيّ', 'الإجمـــالي', '١٢٣', '۱۲۳', 'total.١', 'total 😀', '   ', '\t', 'total\n']) {
    const issue = messageFor('label', prose)
    expect(issue.message).toContain(JSON.stringify(prose))
    expect(issue.fix).toMatch(/message catalogue/)
  }
  // 100,000 characters do not become a 100,000-character message, and a cut inside a surrogate pair stays printable.
  const long = messageFor('id', `A${'😀'.repeat(50000)}`)
  expect(long.message.length).toBeLessThan(400)
  expect(long.message).toContain('(100001 characters)')
  expect(long.message).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/)
  expect(long.ar.message.length).toBeLessThan(400)
  // The situation and the grammar name are shown the same way.
  expect(thrown(() => compose(posCheckout, { situation: { direction: 'rtl\u200f' as never } })).message).toContain('"rtl\\u200f"')
  expect(thrown(() => compose(posCheckout, { grammar: 'touch-guided\u200b' as never })).message).toContain('"touch-guided\\u200b"')
})

test('EXP-99 ids and versions are ASCII by rule: Arabic-Indic and Extended digits, full-width letters, combining marks and trailing newlines are rejected, never normalised; prototype names are ordinary ids', () => {
  for (const id of ['total١', 'total۱', '١', 'ｔotal', 'tota\u0301l', 'total\n', ' total', 'total ', 'Total', 'total--x', '-total', 'total-', 'to tal', 'total.x', '', '\u0640', '__proto__']) {
    const input = tiny()
    input.information[0].id = id
    expect(codesOf(input), JSON.stringify(id)).toEqual(['task.id'])
  }
  for (const version of ['١.٠.٠', '۱.۰.۰', '1.0', '1.0.0\n', ' 1.0.0', '1.0.0-beta', 'v1.0.0', '', 1, null]) {
    expect(codesOf({ ...tiny(), version }), JSON.stringify(version)).toEqual(['task.version'])
  }
  // Names that exist on Object.prototype are just names: no lookup in the package goes through a plain object.
  const input = tiny()
  input.information[0].id = 'constructor'
  input.information.push({ id: 'tostring', kind: 'summary', dataType: 'money', importance: 'critical', volatility: 'session', label: 'demo.b', summarises: ['constructor'], group: 'valueof' })
  input.actions[0].id = 'hasownproperty'
  input.intent.completedBy = 'hasownproperty'
  input.states[0].id = 'isprototypeof'
  input.initial = 'isprototypeof'
  expect(validateTask(input)).toEqual([])
  for (const grammar of GRAMMAR_IDS) {
    const tree = compose(input as never, { grammar, situation: { viewport: 'narrow' } })
    expect(checkExperience(input as never, tree)).toEqual([])
    expect(layersOf(input as never, tree).information.items.map((item) => item.id)).toEqual(['constructor', 'tostring'])
    expect(explain(tree).some((e) => e.subject.id === 'tostring')).toBe(true)
  }
})

test('EXP-100 cardinality is a positive safe integer and never parsed from text: the boundaries are reported one by one', () => {
  const check = (cardinality: unknown): string[] =>
    validateTask({ ...tiny(), information: [collection({ cardinality })] }).map((issue) => `${issue.code}@${issue.path}`)
  const typical = 'task.cardinality@information[0].cardinality.typical'
  const max = 'task.cardinality@information[0].cardinality.max'
  for (const bad of [0, -1, 1.5, NaN, Infinity, 2 ** 53, '5', '٥', null, undefined, true]) expect(check({ typical: bad }), String(bad)).toEqual([typical])
  for (const good of [1, 5, 2 ** 53 - 1]) expect(check({ typical: good }), String(good)).toEqual([])
  expect(check({ typical: 5, max: 5 })).toEqual([])
  expect(check({ typical: 5, max: null })).toEqual([])
  for (const bad of [4, 5.5, Infinity, NaN, '9', '٩']) expect(check({ typical: 5, max: bad }), String(bad)).toEqual([max])
  for (const shape of [0, '', false, [], 'many']) expect(check(shape), JSON.stringify(shape)).toEqual(['task.shape@information[0].cardinality'])
  expect(check(null)).toEqual([])
  // What is stored is what was written: an integer, and null when there is no upper bound.
  expect(defineTask({ ...tiny(), information: [collection({ cardinality: { typical: 5 } })] } as never).information[0]?.cardinality).toEqual({ typical: 5, max: null })
})

// ── boundaries of the grammar rules ──────────────────────────────────────────────────────────────────────────

test('EXP-101 “more than N” means more than N: a collection of exactly N entries stays small in every grammar, N + 1 is large, and a field exactly at the floor is shown', () => {
  const arrangementOf = (grammar: (typeof GRAMMAR_IDS)[number], typical: number | null, fields: Record<string, unknown>[] = []) =>
    infoSlot(compose({ ...tiny(), information: [collection({ cardinality: typical === null ? null : { typical }, fields })] } as never, { grammar, situation: { viewport: 'wide' } }), 'a').arrangement
  const expectations = [
    ['operator-dense', OPERATOR_DENSE, 'table'],
    ['touch-guided', TOUCH_GUIDED, 'grid'],
    ['balanced-responsive', BALANCED_RESPONSIVE, 'table'],
  ] as const
  for (const [id, profile, large] of expectations) {
    const n = profile.collections.threshold
    expect(arrangementOf(id, n - 1), `${id} ${n - 1}`).toBe('list')
    expect(arrangementOf(id, n), `${id} ${n}`).toBe('list')
    expect(arrangementOf(id, n + 1), `${id} ${n + 1}`).toBe(large)
    // Unknown size counts as small.
    expect(arrangementOf(id, null), `${id} unknown`).toBe('list')
  }
  // Dense only: three fields make a table whatever the size; two do not.
  const two = [field('one', 'primary'), field('two', 'primary')]
  expect(arrangementOf('operator-dense', 2, two)).toBe('list')
  expect(arrangementOf('operator-dense', 2, [...two, field('three', 'primary')])).toBe('table')
  expect(arrangementOf('balanced-responsive', 2, [...two, field('three', 'primary')])).toBe('list')

  // Field floors: balanced shows a table's fields down to secondary and a list's down to primary; critical is always shown.
  const fields = [field('crit', 'critical'), field('prim', 'primary'), field('sec', 'secondary'), field('ter', 'tertiary')]
  const visibility = (typical: number) =>
    Object.fromEntries(infoSlot(balancedResponsive({ ...tiny(), information: [collection({ cardinality: { typical }, fields })] } as never), 'a').fields.map((f) => [f.field, f.visibility]))
  expect(visibility(50)).toEqual({ crit: 'shown', prim: 'shown', sec: 'shown', ter: 'detail' })
  expect(visibility(3)).toEqual({ crit: 'shown', prim: 'shown', sec: 'detail', ter: 'detail' })
})

test('EXP-102 on touch a rare secondary action is one step away even when the budget has room, and an often-used one stays in view', () => {
  const input = tiny()
  input.actions.push({ id: 'archive', label: 'demo.archive', importance: 'secondary', frequency: 'rare', risk: 'safe' }, { id: 'note', label: 'demo.note', importance: 'secondary', frequency: 'often', risk: 'safe' })
  const touch = touchGuided(input as never, { viewport: 'wide' })
  expect(TOUCH_GUIDED.actions.budget.wide).toBeGreaterThan(input.actions.length)
  expect(actSlot(touch, 'archive').reach).toBe('one-step')
  expect(actSlot(touch, 'note').reach).toBe('always')
  expect(checkExperience(input as never, touch)).toEqual([])
  // The same action stays in view where the profile does not say so.
  expect(actSlot(balancedResponsive(input as never), 'archive').reach).toBe('always')
  expect(actSlot(operatorDense(input as never), 'archive').reach).toBe('always')
})

test('EXP-103 when only one region may stay, the most important one stays, whatever the tie-break order says', () => {
  const input = tiny()
  input.information = [
    collection({ id: 'people', cardinality: { typical: 30 } }),
    { id: 'name', kind: 'value', dataType: 'text', importance: 'secondary', volatility: 'session', label: 'demo.name', dependsOn: ['people'] },
    { id: 'count', kind: 'summary', dataType: 'quantity', importance: 'secondary', volatility: 'session', label: 'demo.count', summarises: ['people'] },
  ]
  // The tie-break order lists the summary first; the navigator holds the more important item and wins.
  expect(BALANCED_RESPONSIVE.presence.keepOrder[0]).toBe('summary')
  const medium = balancedResponsive(input as never, { viewport: 'medium' })
  expect(region(medium, 'navigator').presence).toBe('persistent')
  expect(region(medium, 'summary').presence).toBe('on-demand')
  expect(region(medium, 'inspector').presence).toBe('on-demand')
  expect(infoSlot(medium, 'people').reach).toBe('always')
  expect(infoSlot(medium, 'count').reach).toBe('one-step')
  // With equal importance the order decides: the summary stays.
  input.information[0] = collection({ id: 'people', importance: 'secondary', cardinality: { typical: 30 } })
  const tie = balancedResponsive(input as never, { viewport: 'medium' })
  expect(region(tie, 'summary').presence).toBe('persistent')
  expect(region(tie, 'navigator').presence).toBe('on-demand')
})

test('EXP-104 initial focus goes to the filter in view even when a plain input comes before it in reading order', () => {
  const input = tiny()
  input.information = [
    { id: 'note', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.note' },
    { id: 'search', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.search' },
    collection({ id: 'results', dependsOn: ['search'] }),
  ]
  const tree = balancedResponsive(input as never)
  expect(region(tree, 'workspace').slots.map((slot) => (slot.type === 'information' ? slot.item : slot.type))).toEqual(['note', 'search', 'results'])
  expect(tree.initialFocus).toEqual({ type: 'information', id: 'search' })
  // Without a filter the first input takes it.
  input.information[2] = collection({ id: 'results' })
  expect(balancedResponsive(input as never).initialFocus).toEqual({ type: 'information', id: 'note' })
  // A filter listed after its collection is still placed directly before it.
  input.information = [collection({ id: 'results', dependsOn: ['search'] }), { id: 'search', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'demo.search' }]
  for (const grammar of ['touch-guided', 'balanced-responsive'] as const) {
    const late = compose(input as never, { grammar })
    expect(region(late, 'workspace').slots.map((slot) => (slot.type === 'information' ? slot.item : slot.type))).toEqual(['search', 'results'])
    expect(checkExperience(input as never, late)).toEqual([])
  }
})

// ── the checker on hand-made trees ───────────────────────────────────────────────────────────────────────────

test('EXP-105 what is not in view separates nothing: disclosed information between a destructive action and the primary one does not make them apart', () => {
  const input = tiny()
  input.information.push({ id: 'b', kind: 'value', dataType: 'text', importance: 'tertiary', volatility: 'session', label: 'demo.b' })
  input.actions.push({ id: 'purge', label: 'demo.purge', importance: 'secondary', frequency: 'often', risk: 'destructive', confirmation: 'explicit' })
  const composed = operatorDense(input as never)
  expect(region(composed, 'command-bar').slots.map((slot) => slot.type)).toEqual(['action', 'separator', 'action'])
  expect(checkExperience(input as never, composed)).toEqual([])

  const codes = (reach: 'always' | 'one-step' | 'overflow'): string[] => {
    const tree = editable(composed) as ExperienceTree
    const bar = region(tree, 'command-bar')
    const home = regionsOf(tree).find((r) => r.slots.some((slot) => slot.type === 'information' && slot.item === 'b'))!
    const b = infoSlot(tree, 'b')
    ;(home.slots as unknown[]).splice(home.slots.indexOf(b as never), 1)
    b.reach = reach
    // The separator is replaced by the information slot.
    ;(bar.slots as unknown[]).splice(1, 1, b)
    return checkExperience(input as never, tree).map((v) => v.code)
  }
  expect(codes('always')).not.toContain('G-DESTRUCTIVE-APART')
  expect(codes('one-step')).toContain('G-DESTRUCTIVE-APART')
  expect(codes('overflow')).toContain('G-DESTRUCTIVE-APART')

  // The same reading for a grammar's anchoring claim: disclosed information after the primary action does not unseat it.
  const anchored = (reach: 'always' | 'overflow'): string[] => {
    const tree = editable(touchGuided(input as never)) as ExperienceTree
    const home = regionsOf(tree).find((r) => r.slots.some((slot) => slot.type === 'information' && slot.item === 'b'))!
    const b = infoSlot(tree, 'b')
    ;(home.slots as unknown[]).splice(home.slots.indexOf(b as never), 1)
    b.reach = reach
    const bar = region(tree, 'command-bar')
    const primaryAt = bar.slots.findIndex((slot) => slot.type === 'action' && slot.action === 'go')
    ;(bar.slots as unknown[]).splice(primaryAt + 1, 0, b)
    return checkExperience(input as never, tree).map((v) => v.code)
  }
  expect(anchored('overflow')).not.toContain('T-LAYOUT')
  expect(anchored('always')).toContain('T-LAYOUT')
})

test('EXP-106 G-WELL-FORMED covers every closed vocabulary of the tree: an unknown arrangement, axis or state presentation is reported', () => {
  const break_ = (edit: (tree: ExperienceTree) => void): { code: string; subjects: readonly string[] }[] => {
    const tree = editable(compose(posCheckout)) as ExperienceTree
    edit(tree)
    return checkExperience(posCheckout, tree).map((v) => ({ code: v.code, subjects: v.subjects }))
  }
  expect(break_((tree) => void ((infoSlot(tree, 'catalogue') as { arrangement: string }).arrangement = 'carousel'))).toEqual([{ code: 'G-WELL-FORMED', subjects: ['catalogue'] }])
  expect(break_((tree) => void ((region(tree, 'workspace') as { axis: string }).axis = 'diagonal'))).toEqual([{ code: 'G-WELL-FORMED', subjects: ['workspace'] }])
  expect(break_((tree) => void ((tree.states[0] as { presentation: string }).presentation = 'popup'))).toEqual([{ code: 'G-WELL-FORMED', subjects: [posCheckout.states.find((s) => s.kind !== 'ready')!.id] }])
  // A value that is not a collection keeps a null arrangement, and that is well formed.
  expect(infoSlot(compose(posCheckout), 'total').arrangement).toBeNull()
})

test('EXP-107 G-LOGICAL-ONLY looks inside slots too: a physical alignment or field treatment is reported, while ids chosen by the author are left alone', () => {
  const sides = (edit: (tree: ExperienceTree) => void): string[] => {
    const tree = editable(operatorDense(posCheckout)) as ExperienceTree
    edit(tree)
    return checkExperience(posCheckout, tree).filter((v) => v.code === 'G-LOGICAL-ONLY').map((v) => v.subjects[0] ?? '')
  }
  expect(sides(() => undefined)).toEqual([])
  expect(sides((tree) => void ((infoSlot(tree, 'total').content as { align: string }).align = 'right'))).toHaveLength(1)
  expect(sides((tree) => void ((infoSlot(tree, 'order-lines').fields[1]!.content as { align: string }).align = 'Left'))[0]).toMatch(/fields\[1\]\.content\.align$/)
  expect(sides((tree) => void ((actSlot(tree, 'pay') as Record<string, unknown>).marginLeft = 4))[0]).toMatch(/marginLeft$/)
  // A word that merely contains the letters is not a side, and neither is an author's id.
  expect(sides((tree) => void ((infoSlot(tree, 'total').content as { align: string }).align = 'upright'))).toEqual([])
  const input = tiny()
  input.information[0].id = 'left-over'
  input.information.push(collection({ id: 'right', fields: [field('left', 'primary')] }))
  for (const grammar of GRAMMAR_IDS) for (const direction of DIRECTIONS) expect(checkExperience(input as never, compose(input as never, { grammar, situation: { direction } }))).toEqual([])
})

// ── values, defaults and repetition ──────────────────────────────────────────────────────────────────────────

test('EXP-108 treatmentOf never returns a step that is not a number: infinities are clamped, NaN counts as nothing, and a NaN size cap is ignored', () => {
  expect(treatmentOf('information', Infinity)).toEqual(treatmentOf('information', 4))
  expect(treatmentOf('information', -Infinity)).toEqual(treatmentOf('information', 0))
  expect(treatmentOf('action', NaN)).toEqual(treatmentOf('action', 0))
  expect(treatmentOf('action', '3' as never)).toEqual(treatmentOf('action', 0))
  expect(treatmentOf('information', 99)).toEqual(treatmentOf('information', 4))
  expect(treatmentOf('information', -0.4).positionPriority).toBe(0)
  expect(treatmentOf('information', 2.5)).toEqual(treatmentOf('information', 3))
  expect(treatmentOf('information', 4, { maxSizeStep: NaN }).sizeStep).toBe(2)
  expect(treatmentOf('information', 4, { maxSizeStep: null as never }).sizeStep).toBe(2)
  expect(treatmentOf('information', 4, { maxSizeStep: Infinity }).sizeStep).toBe(2)
  expect(treatmentOf('information', 4, { maxSizeStep: -Infinity }).sizeStep).toBe(-1)
  expect(treatmentOf('information', 4, { maxSizeStep: 0 }).sizeStep).toBe(0)
  for (const kind of ['information', 'action'] as const) {
    for (const emphasis of [NaN, Infinity, -Infinity, -1, 0, 1.49, 2, 3.5, 4, 5]) {
      for (const maxSizeStep of [undefined, NaN, Infinity, -Infinity, -3, 0, 1, 1.5, 2, 9]) {
        const t = treatmentOf(kind, emphasis, maxSizeStep === undefined ? {} : { maxSizeStep })
        expect([-1, 0, 1, 2]).toContain(t.sizeStep)
        expect([0, 1, 2]).toContain(t.weightStep)
        expect(JSON.parse(JSON.stringify(t))).toEqual(t)
      }
    }
  }
})

test('EXP-109 labelOf answers in Arabic or English only: another language, or a name from Object.prototype, is null and never a guess', () => {
  expect(labelOf('pos.checkout.total')).toBe(labelOf('pos.checkout.total', 'ar'))
  expect(labelOf('pos.checkout.total')).toMatch(/[\u0621-\u064A]/)
  expect(labelOf('pos.checkout.total', 'en')).toMatch(/^[A-Za-z ]+$/)
  for (const locale of ['fr', 'AR', 'ar-EG', 'ar-SA', '', 'constructor', 'toString', '__proto__']) expect(labelOf('pos.checkout.total', locale as never), locale).toBeNull()
  for (const code of ['', 'constructor', '__proto__', 'toString', 'pos.checkout', 'pos.checkout.total ', 'POS.CHECKOUT.TOTAL', 'pos.checkout.الإجمالي']) expect(labelOf(code), code).toBeNull()
})

test('EXP-110 no situation is the default situation, written as undefined, null or {}; anything that is not an object is refused with a fix', () => {
  const byDefault = compose(posCheckout)
  expect(byDefault.situation).toEqual({ density: 'default', inputModality: 'pointer', viewport: 'wide', direction: 'rtl', expertise: 'intermediate' })
  expect(compose(posCheckout, null)).toEqual(byDefault)
  expect(compose(posCheckout, {})).toEqual(byDefault)
  expect(compose(posCheckout, { situation: null })).toEqual(byDefault)
  expect(compose(posCheckout, { situation: {} })).toEqual(byDefault)
  expect(compose(posCheckout, { situation: { viewport: undefined } })).toEqual(byDefault)
  expect(resolveSituation(TOUCH_GUIDED, null)).toEqual(TOUCH_GUIDED.defaults)
  expect(touchGuided(posCheckout, null as never)).toEqual(touchGuided(posCheckout))
  for (const wrong of ['rtl', 7, true, ['rtl'], []]) {
    const error = thrown(() => compose(posCheckout, { situation: wrong as never }))
    expect(error.code).toBe('invalid-situation')
    expect(error.issues.map((issue) => issue.code)).toEqual(['situation.shape'])
    expect(error.fix).toMatch(/direction/)
    expect(error.ar.message).toMatch(/[\u0621-\u064A]/)
  }
  // Values are matched exactly: no trimming, no case folding, no Arabic word for a direction.
  for (const direction of ['RTL', 'rtl ', ' ltr', 'يمين', 'auto', '', null, 0]) {
    expect(thrown(() => compose(posCheckout, { situation: { direction: direction as never } })).issues.map((issue) => issue.code)).toEqual(['situation.value'])
  }
  expect(thrown(() => compose(posCheckout, { situation: JSON.parse('{"__proto__":"x","region":"EG"}') })).issues.map((issue) => issue.path)).toEqual(['situation.__proto__', 'situation.region'])
})

test('EXP-111 every operation is repeatable: composing, checking, explaining and layering twice give equal results, nothing mutates its input, and a tree survives JSON', () => {
  for (const id of TASK_IDS) {
    const task = TASKS[id]
    const before = JSON.stringify(task)
    for (const grammar of GRAMMAR_IDS) {
      for (const viewport of VIEWPORTS) {
        const tree = compose(task, { grammar, situation: { viewport } })
        const again = compose(task, { grammar, situation: { viewport } })
        expect(again).toEqual(tree)
        expect(again).not.toBe(tree)
        const text = JSON.stringify(tree)
        const revived = JSON.parse(text) as ExperienceTree
        expect(checkExperience(task, revived)).toEqual([])
        expect(checkExperience(task, tree)).toEqual(checkExperience(task, tree))
        expect(explain(revived)).toEqual(explain(tree))
        expect(layersOf(task, revived)).toEqual(layersOf(task, tree))
        expect(diffExperience(tree, revived)).toEqual([])
        expect(checkEquivalence(task, tree, revived)).toEqual({ equivalent: true, differences: [] })
        // Reading a tree leaves it as it was.
        expect(JSON.stringify(tree)).toBe(text)
        expect(JSON.stringify(revived)).toBe(text)
      }
    }
    expect(defineTask(defineTask(task))).toBe(task)
    expect(JSON.stringify(task)).toBe(before)
  }
})

test('EXP-112 direction reaches no further than situation.direction: explanations and all three layers of an RTL and an LTR tree are the same', () => {
  for (const id of TASK_IDS) {
    for (const grammar of GRAMMAR_IDS) {
      for (const viewport of VIEWPORTS) {
        const rtl = compose(TASKS[id], { grammar, situation: { viewport, direction: 'rtl' } })
        const ltr = compose(TASKS[id], { grammar, situation: { viewport, direction: 'ltr' } })
        expect(explain(ltr)).toEqual(explain(rtl))
        const a = layersOf(TASKS[id], rtl)
        const b = layersOf(TASKS[id], ltr)
        expect(b.information).toEqual(a.information)
        expect(b.structure).toEqual(a.structure)
        expect({ ...b.embodied, situation: a.embodied.situation }).toEqual(a.embodied)
        expect(b.embodied.situation.direction).toBe('ltr')
        expect(JSON.stringify([a.structure, { ...a.embodied, situation: null }])).not.toMatch(/\b(left|right)\b/i)
      }
    }
  }
})

test('EXP-113 density is carried, not read: the three densities give the same tree apart from situation.density', () => {
  // Sizes belong to the context layer of @hayzo/styles; a grammar is chosen by id, not inferred from density.
  for (const id of TASK_IDS) {
    for (const grammar of GRAMMAR_IDS) {
      const base = compose(TASKS[id], { grammar, situation: { density: 'default' } })
      for (const density of DENSITIES) {
        const tree = compose(TASKS[id], { grammar, situation: { density } })
        expect(tree.situation.density).toBe(density)
        expect({ ...tree, situation: base.situation }).toEqual(base)
      }
    }
  }
})

test('EXP-114 a task constraint is checked, not solved: when a grammar does not satisfy it the checker says so, with the constraint id, instead of the composer bending a generic rule', () => {
  const input = tiny()
  input.information.push({ id: 'b', kind: 'value', dataType: 'text', importance: 'tertiary', volatility: 'session', label: 'demo.b' })
  input.actions.push({ id: 'help', label: 'demo.help', importance: 'tertiary', frequency: 'rare', risk: 'safe' })
  input.constraints = [
    { kind: 'min-emphasis', id: 'b-loud', label: 'demo.rule', item: 'b', level: 4 },
    { kind: 'action-reach', id: 'help-near', label: 'demo.rule', action: 'help', atMost: 'always' },
  ]
  const dense = checkExperience(input as never, operatorDense(input as never))
  expect(dense.map((v) => [v.code, v.constraint, v.scope])).toEqual([['K-MIN-EMPHASIS', 'b-loud', 'task']])
  const touch = checkExperience(input as never, touchGuided(input as never))
  expect(touch.map((v) => [v.code, v.constraint])).toEqual([
    ['K-MIN-EMPHASIS', 'b-loud'],
    ['K-ACTION-REACH', 'help-near'],
  ])
  for (const violation of [...dense, ...touch]) {
    expect(violation.fix.length).toBeGreaterThan(10)
    expect(violation.ar.message).toMatch(/[\u0621-\u064A]/)
  }
})

// ── the shipped specs and their sample ───────────────────────────────────────────────────────────────────────

test('EXP-115 the shipped specs do not contradict themselves: no transition is fired by an action its source state disables, and what an action needs exists', () => {
  for (const id of TASK_IDS) {
    const task = TASKS[id]
    const states = new Map(task.states.map((state) => [state.id, state]))
    const items = new Set(task.information.map((item) => item.id))
    for (const transition of task.transitions) {
      if (!('action' in transition.on)) continue
      expect(states.get(transition.from)?.unavailableActions, `${id}: ${transition.from} → ${transition.to}`).not.toContain(transition.on.action)
    }
    for (const action of task.actions) for (const need of action.needs) expect(items.has(need), `${id}: ${action.id} needs ${need}`).toBe(true)
    // The task can be completed: some transition is fired by the primary action.
    expect(task.transitions.some((transition) => 'action' in transition.on && transition.on.action === task.intent.completedBy), id).toBe(true)
    // Nothing is both hidden and required to be visible, and a stale item is still an item of the task.
    for (const state of task.states) for (const stale of [...state.staleInformation, ...state.hiddenInformation]) expect(items.has(stale)).toBe(true)
  }
})

test('EXP-116 the shift-close sample is exact integer arithmetic in one currency: every row is denomination × count, and nothing is a float or an empty string', () => {
  const sample = posShiftCloseSample
  const all = [sample.expectedCash, sample.countedCash, sample.variance, ...sample.denominations.flatMap((row) => [row.denomination, row.amount])]
  for (const money of all) {
    expect(Number.isSafeInteger(money.minor)).toBe(true)
    expect(money.currency).toBe('EGP')
  }
  for (const row of sample.denominations) {
    expect(Number.isSafeInteger(row.count)).toBe(true)
    expect(row.count).toBeGreaterThan(0)
    expect(row.amount.minor).toBe(row.denomination.minor * row.count)
  }
  expect(sample.countedCash.minor).toBe(sample.denominations.reduce((sum, row) => sum + row.amount.minor, 0))
  expect(sample.variance.minor).toBe(sample.countedCash.minor - sample.expectedCash.minor)
  // A shortage is a negative integer, not a formatted string and not a rounded major-unit amount.
  expect(sample.variance.minor).toBe(-1500)
  expect(Object.isFrozen(sample)).toBe(true)
})

test('EXP-117 budget: a task of 1,500 items and 400 actions is composed and checked under all three grammars in well under ten seconds', () => {
  const input = tiny()
  input.information = Array.from({ length: 1500 }, (_, i) => ({
    id: `item-${i}`,
    kind: i % 3 === 0 ? 'collection' : 'value',
    dataType: i % 3 === 0 ? 'record' : 'money',
    importance: IMPORTANCES[i % 4],
    volatility: 'session',
    label: 'demo.a',
  }))
  input.actions = Array.from({ length: 400 }, (_, i) => ({ id: `act-${i}`, label: 'demo.go', importance: i === 0 ? 'primary' : i % 2 === 1 ? 'secondary' : 'tertiary', frequency: FREQUENCIES[i % 3], risk: i % 7 === 3 ? 'destructive' : 'safe', confirmation: 'explicit' }))
  input.intent.completedBy = 'act-0'
  const task = defineTask(input as never)
  const started = performance.now()
  for (const grammar of GRAMMAR_IDS) {
    const tree = compose(task, { grammar, situation: { viewport: 'narrow' } })
    expect(checkExperience(task, tree)).toEqual([])
  }
  expect(performance.now() - started).toBeLessThan(10000)
})
