/**
 * Every module README opens with its smallest usage. Each test here checks that the first code block of one
 * README is exactly the snippet below, then runs the same calls. READMEs import from the package subpaths;
 * inside the package the same modules are the folders next to this file.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { checkExperience } from './check'
import { explain } from './explain'
import { compose } from './grammar'
import { treatmentOf } from './hierarchy'
import { STATIC_RULES } from './rules'
import { defineTask } from './task'
import { labelOf, posCheckout } from './tasks'

function firstBlock(module: string): string | undefined {
  const readme = readFileSync(new URL(`./${module}/README.md`, import.meta.url), 'utf8')
  expect(readme.indexOf('```ts'), `${module}: the snippet comes before the first section`).toBeLessThan(readme.indexOf('\n## '))
  expect(readme, `${module}: states its evidence level`).toContain('اختبارات وحدات فقط')
  return /```ts\n([\s\S]*?)\n```/.exec(readme)?.[1]
}

test('EXP-84 task README: the smallest valid task is defined in one call', () => {
  expect(firstBlock('task')).toBe(`import { defineTask } from '@hayzo/experience/task'

const task = defineTask({
  id: 'notes.write',
  version: '1.0.0',
  intent: { goal: 'notes.goal', success: 'notes.saved', completedBy: 'save' },
  information: [{ id: 'note', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'notes.note' }],
  actions: [{ id: 'save', label: 'notes.save', importance: 'primary', frequency: 'every-time', risk: 'safe' }],
  states: [{ id: 'writing', kind: 'ready', label: 'notes.writing' }],
  initial: 'writing',
})`)
  const task = defineTask({
    id: 'notes.write',
    version: '1.0.0',
    intent: { goal: 'notes.goal', success: 'notes.saved', completedBy: 'save' },
    information: [{ id: 'note', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'notes.note' }],
    actions: [{ id: 'save', label: 'notes.save', importance: 'primary', frequency: 'every-time', risk: 'safe' }],
    states: [{ id: 'writing', kind: 'ready', label: 'notes.writing' }],
    initial: 'writing',
  })
  expect(task.id).toBe('notes.write')
  expect(checkExperience(task, compose(task))).toEqual([])
})

test('EXP-85 rules README: a rule is read by id and states itself in Arabic', () => {
  expect(firstBlock('rules')).toBe(`import { STATIC_RULES } from '@hayzo/experience/rules'

STATIC_RULES['G-CRITICAL-EMPHASIS'].statement.ar // 'المعلومة الحرجة لا تنزل درجة إبرازها عن 3.'`)
  expect(STATIC_RULES['G-CRITICAL-EMPHASIS'].statement.ar).toBe('المعلومة الحرجة لا تنزل درجة إبرازها عن 3.')
})

test('EXP-86 hierarchy README: one call gives the abstract treatment of an emphasis level', () => {
  expect(firstBlock('hierarchy')).toBe(`import { treatmentOf } from '@hayzo/experience/hierarchy'

treatmentOf('information', 4) // { sizeStep: 2, weightStep: 2, tone: 'strong', containment: 'surface', positionPriority: 4 }`)
  expect(treatmentOf('information', 4)).toEqual({ sizeStep: 2, weightStep: 2, tone: 'strong', containment: 'surface', positionPriority: 4 })
})

test('EXP-87 check README: a composed tree of a shipped task has no violations', () => {
  expect(firstBlock('check')).toBe(`import { checkExperience } from '@hayzo/experience/check'
import { compose } from '@hayzo/experience/grammar'
import { posCheckout } from '@hayzo/experience/tasks'

checkExperience(posCheckout, compose(posCheckout)) // []`)
  expect(checkExperience(posCheckout, compose(posCheckout))).toEqual([])
})

test('EXP-88 explain README: explain returns one entry per subject with the steps that decided it', () => {
  expect(firstBlock('explain')).toBe(`import { explain } from '@hayzo/experience/explain'
import { compose } from '@hayzo/experience/grammar'
import { posCheckout } from '@hayzo/experience/tasks'

explain(compose(posCheckout)) // [{ subject, region, emphasis, reach, steps: [{ aspect, rule, statement, value }] }, …]`)
  const explained = explain(compose(posCheckout))
  expect(Object.keys(explained[0] ?? {})).toEqual(['subject', 'region', 'emphasis', 'reach', 'steps'])
  expect(Object.keys(explained[0]?.steps[0] ?? {})).toEqual(expect.arrayContaining(['aspect', 'rule', 'statement', 'value']))
})

test('EXP-89 tasks README: a label is a message code, and labelOf gives its Arabic text by default', () => {
  expect(firstBlock('tasks')).toBe(`import { labelOf, posCheckout } from '@hayzo/experience/tasks'

labelOf(posCheckout.intent.goal) // 'بيع الأصناف التي أمام البائع وتحصيل ثمنها'`)
  expect(labelOf(posCheckout.intent.goal)).toBe('بيع الأصناف التي أمام البائع وتحصيل ثمنها')
})

test('EXP-90 grammar README: compose with no options, then with a grammar and part of a situation', () => {
  expect(firstBlock('grammar')).toBe(`import { compose } from '@hayzo/experience/grammar'
import { posCheckout } from '@hayzo/experience/tasks'

compose(posCheckout) // balanced-responsive, right-to-left, wide viewport
compose(posCheckout, { grammar: 'touch-guided', situation: { viewport: 'narrow' } })`)
  expect(compose(posCheckout)).toMatchObject({ grammar: { id: 'balanced-responsive' }, situation: { direction: 'rtl', viewport: 'wide' } })
  expect(compose(posCheckout, { grammar: 'touch-guided', situation: { viewport: 'narrow' } })).toMatchObject({ grammar: { id: 'touch-guided' }, situation: { viewport: 'narrow', inputModality: 'touch' } })
})
