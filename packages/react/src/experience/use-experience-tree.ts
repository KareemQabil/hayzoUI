/**
 * useExperienceTree — the layout tree of a task in the current experience, checked while developing.
 *
 *   const { tree, layers } = useExperienceTree({ task: posCheckout, grammar: 'touch-guided' })
 *
 * Density, input modality and direction come from the scope; the viewport class from the caller or the grammar.
 * <Experience> draws the same result; use the hook to draw it yourself or to explain it (`explain(tree)`).
 */
import { useEffect, useMemo } from 'react'
import { GRAMMARS, checkExperience, composeWith, defineTask, layersOf, type ExperienceLayers, type ExperienceTree, type GrammarId, type GrammarProfile, type Situation, type TaskInput, type TaskSpec, type Violation, compose } from '@hayzo/experience'
import { useExperience } from '../platform/experience'

export interface UseExperienceTreeOptions {
  /** A task spec. Define it once, outside the component. */
  task: TaskSpec | TaskInput
  /** A shipped grammar by id, or your own from `defineGrammar`. Default `balanced-responsive`. */
  grammar?: GrammarId | GrammarProfile
  /** Any part of the situation. What is left out comes from the scope, then from the grammar. */
  situation?: Partial<Situation>
}

export interface UseExperienceTreeResult {
  task: TaskSpec
  tree: ExperienceTree
  layers: ExperienceLayers
  /** Broken rules. Checked in development only; empty in production. */
  violations: readonly Violation[]
}

const DEVELOPMENT = process.env.NODE_ENV !== 'production'

const warned = new Set<string>()
export function warnOnce(message: string): void {
  if (!DEVELOPMENT || warned.has(message)) return
  warned.add(message)
  console.warn(message)
}

export function useExperienceTree({ task: input, grammar = 'balanced-responsive', situation = {} }: UseExperienceTreeOptions): UseExperienceTreeResult {
  const context = useExperience()
  const stated: Partial<Situation> = {
    density: situation.density ?? context.density,
    direction: situation.direction ?? context.direction,
    // `unknown` states nothing: the grammar's own default is the better guess.
    inputModality: situation.inputModality ?? (context.inputModality === 'unknown' ? undefined : context.inputModality),
    viewport: situation.viewport,
    expertise: situation.expertise,
  }
  const key = JSON.stringify(stated)
  const result = useMemo<UseExperienceTreeResult>(() => {
    const task = defineTask(input)
    const known = JSON.parse(key) as Partial<Situation>
    const tree = typeof grammar === 'string' ? compose(task, { grammar, situation: known }) : composeWith(grammar, task, known)
    const options = typeof grammar === 'string' || Object.values<GrammarProfile>(GRAMMARS).includes(grammar) ? {} : { grammars: [grammar] }
    return { task, tree, layers: layersOf(task, tree, options), violations: DEVELOPMENT ? checkExperience(task, tree, options) : [] }
  }, [input, grammar, key])
  const { violations } = result
  useEffect(() => {
    for (const { code, constraint, message, fix, ar } of violations) {
      warnOnce(`[hz] Experience breaks the rule ${code}${constraint === null ? '' : ` (${constraint})`} — ${message} ${fix}\n${ar.message} ${ar.fix}`)
    }
  }, [violations])
  return result
}
