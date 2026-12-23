/**
 * Property tests over random task specs. The generator builds valid specs by construction; the checker is the
 * oracle, and it shares no code path with the composer beyond the tree it reads.
 */
import { expect, test } from 'vitest'
import { checkEquivalence, checkExperience } from './check'
import { DENSITIES, DIRECTIONS, EXPERTISES, GRAMMAR_IDS, INPUT_MODALITIES, VIEWPORTS, actionSlots, compose, informationSlots, type ExperienceTree, type Situation } from './grammar'
import {
  ACTION_IMPORTANCES,
  CONFIRMATIONS,
  DATA_TYPES,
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
  type TaskSpec,
} from './task'
import { TASKS, TASK_IDS } from './tasks'
import { editable } from './test-support'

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

  const task = (n: number): TaskInput => {
    const itemCount = 1 + int(10)
    const information: InformationItemInput[] = []
    for (let i = 0; i < itemCount; i += 1) {
      const earlier = information.map((item) => item.id)
      // A summary needs something to summarise, so the first item is never one.
      const kind = pick(i === 0 ? INFORMATION_KINDS.filter((k) => k !== 'summary') : INFORMATION_KINDS)
      const item: InformationItemInput = {
        id: `item-${i}`,
        kind,
        dataType: kind === 'collection' ? 'record' : pick(DATA_TYPES),
        importance: pick(IMPORTANCES),
        volatility: pick(VOLATILITIES),
        label: `random.t${n}.item-${i}`,
        group: chance(0.4) ? `group-${int(3)}` : null,
        // Only earlier items, so the dependency graph has no cycle.
        dependsOn: some(earlier, 0.2),
        ...(kind === 'summary' ? { summarises: [pick(earlier), ...some(earlier, 0.2)].filter((id, at, all) => all.indexOf(id) === at) } : {}),
        ...(kind === 'collection'
          ? {
              cardinality: chance(0.8) ? { typical: 1 + int(400) } : null,
              fields: Array.from({ length: int(6) }, (_, f) => ({ id: `field-${f}`, dataType: pick(DATA_TYPES), importance: pick(IMPORTANCES), label: `random.t${n}.item-${i}.field-${f}`, editable: chance(0.2) })),
            }
          : {}),
        ...(kind === 'input' && chance(0.5) ? { capture: [pick(['type', 'scan', 'pick'] as const)] } : {}),
      }
      information.push(item)
    }
    // A collection may feed other collections, in either direction.
    const collections = information.filter((item) => item.kind === 'collection').map((item) => item.id)
    const withFeeds = information.map((item) => (item.kind === 'collection' && chance(0.3) ? { ...item, feeds: some(collections.filter((id) => id !== item.id), 0.5) } : item))

    const itemIds = information.map((item) => item.id)
    const intents = [...SHORTCUT_INTENTS]
    const actionCount = 1 + int(9)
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
        needs: some(itemIds, 0.2),
        shortcut: shortcut ?? null,
        confirmation: risk === 'destructive' ? pick(CONFIRMATIONS.filter((c) => c !== 'none')) : pick(CONFIRMATIONS),
      }
    })

    const kinds = ['ready' as const, ...some(STATE_KINDS.filter((kind) => kind !== 'ready'), 0.6)]
    const actionIds = actions.map((action) => action.id)
    const states = kinds.map((kind, i) => ({ id: `state-${i}`, kind, label: `random.t${n}.state-${i}`, unavailableActions: some(actionIds, 0.2), staleInformation: some(itemIds, 0.1) }))
    // A chain from the first state reaches every state.
    const transitions = states.slice(1).map((state, i) => ({ from: `state-${i}`, to: state.id, on: chance(0.5) ? { event: `random.t${n}.event-${i}` } : { action: pick(actionIds) } }))

    return { id: `random.t${n}`, version: '1.0.0', intent: { goal: `random.t${n}.goal`, success: `random.t${n}.success`, completedBy: `act-${primaryAt}` }, information: withFeeds, actions, states, initial: 'state-0', transitions }
  }

  const situation = (): Situation => ({ density: pick(DENSITIES), inputModality: pick(INPUT_MODALITIES), viewport: pick(VIEWPORTS), direction: pick(DIRECTIONS), expertise: pick(EXPERTISES) })

  return { task, situation, int, pick }
}

const placedIds = (tree: ExperienceTree): string[] => [...informationSlots(tree).map((p) => p.slot.item), ...actionSlots(tree).map((p) => p.slot.action)].sort()

test('EXP-80 (seed 0xC0FFEE, 600 random tasks × 3 grammars) every grammar yields a tree that passes every generic invariant and its own claims', () => {
  const random = generator(0xc0ffee)
  let trees = 0
  // What the random specs exercised, so the property cannot pass by never reaching the interesting rules.
  const seen = { pinned: 0, lookup: 0, separator: 0, onDemand: 0, statusFallback: 0, overflow: 0 }
  for (let n = 0; n < 600; n += 1) {
    const input = random.task(n)
    expect(validateTask(input).map((issue) => `${issue.path} ${issue.message}`)).toEqual([])
    const task = defineTask(input)
    // The naive model of completeness: the ids in the task, nothing more and nothing less.
    const expected = [...task.information.map((item) => item.id), ...task.actions.map((action) => action.id)].sort()
    for (const grammar of GRAMMAR_IDS) {
      const situation = random.situation()
      const tree = compose(task, { grammar, situation })
      const violations = checkExperience(task, tree)
      expect(violations.map((v) => `t${n}/${grammar}/${JSON.stringify(situation)}: ${v.code} ${v.message}`)).toEqual([])
      expect(placedIds(tree)).toEqual(expected)
      trees += 1
      const text = JSON.stringify(tree)
      if (text.includes('"id":"summary.pinned"')) seen.pinned += 1
      if (text.includes('"id":"navigator.lookup"')) seen.lookup += 1
      if (text.includes('"type":"separator"')) seen.separator += 1
      if (tree.onDemand.length > 0) seen.onDemand += 1
      if (text.includes('C-STATE-FALLBACK')) seen.statusFallback += 1
      if (text.includes('"reach":"overflow"')) seen.overflow += 1
    }
  }
  expect(trees).toBe(1800)
  for (const [what, count] of Object.entries(seen)) expect(count, what).toBeGreaterThan(20)
})

test('EXP-81 (seed 0x5EED5, 500 random tasks) trees of different grammars are equivalent, and direction changes nothing but situation.direction', () => {
  const random = generator(0x5eed5)
  for (let n = 0; n < 500; n += 1) {
    const task = defineTask(random.task(n))
    const a = random.pick(GRAMMAR_IDS)
    const b = random.pick(GRAMMAR_IDS.filter((id) => id !== a))
    const situationA = random.situation()
    const situationB = random.situation()
    const first = compose(task, { grammar: a, situation: situationA })
    const second = compose(task, { grammar: b, situation: situationB })
    const report = checkEquivalence(task, first, second)
    expect(report.differences.map((d) => `t${n} ${a}/${b}: ${d.code} ${d.message}`)).toEqual([])

    const flipped = compose(task, { grammar: a, situation: { ...situationA, direction: situationA.direction === 'rtl' ? 'ltr' : 'rtl' } })
    expect({ ...flipped, situation: first.situation }).toEqual(first)
    expect(JSON.stringify({ ...first, situation: null })).not.toMatch(/left|right/i)
  }
})

test('EXP-82 (seed 0xBADC0DE, 500 mutations) the checker notices a random slot removed from a valid tree, and names exactly that slot', () => {
  const random = generator(0xbadc0de)
  for (let n = 0; n < 500; n += 1) {
    const task: TaskSpec = defineTask(random.task(n))
    const tree = editable(compose(task, { grammar: random.pick(GRAMMAR_IDS), situation: random.situation() })) as ExperienceTree
    const regions: { slots: { type: string; item?: string; action?: string }[] }[] = []
    const collect = (node: unknown): void => {
      const value = node as { type: string; children?: unknown[]; start?: unknown; end?: unknown; slots?: [] }
      if (value.type === 'region') regions.push(value as never)
      else if (value.type === 'stack') value.children?.forEach(collect)
      else (collect(value.start), collect(value.end))
    }
    collect(tree.root)
    tree.onDemand.forEach(collect)
    const candidates = regions.flatMap((region) => region.slots.map((slot, index) => ({ region, slot, index }))).filter((c) => c.slot.type !== 'separator')
    const victim = candidates[random.int(candidates.length)]!
    victim.region.slots.splice(victim.index, 1)
    const id = victim.slot.item ?? victim.slot.action
    const complete = checkExperience(task, tree).filter((v) => v.code === 'G-COMPLETE')
    expect(complete.map((v) => v.subjects)).toEqual([[id]])
  }
})

test('EXP-83 budget: composing and checking the three shipped tasks under every grammar 100 times takes well under five seconds', () => {
  const started = performance.now()
  let checked = 0
  for (let round = 0; round < 100; round += 1) {
    for (const id of TASK_IDS) {
      for (const grammar of GRAMMAR_IDS) {
        const tree = compose(TASKS[id], { grammar })
        checked += checkExperience(TASKS[id], tree).length === 0 ? 1 : 0
      }
    }
  }
  expect(checked).toBe(900)
  expect(performance.now() - started).toBeLessThan(5000)
})
