import { expect, test } from 'vitest'
import { GRAMMARS, GRAMMAR_IDS, RULES, ruleOf } from '../grammar'
import { ARABIC_LETTER } from '../test-support'
import { GRAMMAR_RULE_KEYS, STATIC_RULES, rulesOfGrammar } from './index'

test('EXP-17 every rule states itself in English and in Arabic, and every rule the checker can report says how to fix it', () => {
  const rules = Object.values(RULES)
  expect(rules.length).toBeGreaterThanOrEqual(60)
  for (const rule of rules) {
    expect(rule.statement.en.length, rule.id).toBeGreaterThan(20)
    expect(rule.statement.ar, rule.id).toMatch(ARABIC_LETTER)
    if (rule.scope === 'generic' || rule.scope === 'task' || rule.scope === 'equivalence') {
      expect(rule.fix?.en.length, rule.id).toBeGreaterThan(10)
      expect(rule.fix?.ar, rule.id).toMatch(ARABIC_LETTER)
    }
  }
  // The generic rules of the brief are all present by id.
  for (const id of ['G-COMPLETE', 'G-CRITICAL-EMPHASIS', 'G-CRITICAL-VISIBLE', 'G-PRIMARY-UNIQUE', 'G-PRIMARY-HIGHEST', 'G-DESTRUCTIVE-APART', 'G-REACH-MONOTONE', 'G-LOGICAL-ONLY'] as const) {
    expect(STATIC_RULES[id].scope).toBe('generic')
  }
})

test('EXP-18 each shipped grammar contributes nine rules under its own prefix, and no two rules share an id', () => {
  const prefixes = GRAMMAR_IDS.map((id) => GRAMMARS[id].prefix)
  expect(prefixes).toEqual(['D', 'T', 'B'])
  for (const id of GRAMMAR_IDS) {
    const own = rulesOfGrammar(GRAMMARS[id])
    expect(own.map((rule) => rule.id)).toEqual(GRAMMAR_RULE_KEYS.map((key) => `${GRAMMARS[id].prefix}-${key}`))
    for (const rule of own) {
      expect(rule.grammar).toBe(id)
      expect(ruleOf(rule.id)).toEqual(rule)
    }
  }
  expect(Object.keys(RULES)).toHaveLength(Object.keys(STATIC_RULES).length + 3 * GRAMMAR_RULE_KEYS.length)
  expect(ruleOf('X-NOPE')).toBeNull()
  expect(ruleOf('constructor')).toBeNull()
})

test('EXP-19 a grammar’s sentences quote the numbers of its own data, so words and behaviour cannot drift apart', () => {
  for (const id of GRAMMAR_IDS) {
    const g = GRAMMARS[id]
    const threshold = String(g.collections.threshold)
    expect(g.statements.COLLECTIONS.en).toContain(`more than ${threshold} entries`)
    expect(g.statements.COLLECTIONS.ar).toContain(threshold)
    expect(g.statements.ACTIONS.en).toContain(String(g.actions.budget.wide))
    expect(g.statements.ACTIONS.ar).toContain(String(g.actions.budget.narrow))
  }
})
