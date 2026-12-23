import { expect, test } from 'vitest'
import { ACTION_TREATMENTS, HIERARCHY_CHANNELS, INFORMATION_TREATMENTS, treatmentOf, type Treatment } from './index'

const LEVELS = [0, 1, 2, 3, 4] as const
const TONE_ORDER = ['muted', 'subtle', 'default', 'strong', 'accent']
const CONTAINMENT_ORDER = ['none', 'outlined', 'tinted', 'filled', 'surface']

test('EXP-20 treatments are monotone: a higher emphasis never gets less size, weight, tone, containment or position priority', () => {
  for (const table of [INFORMATION_TREATMENTS, ACTION_TREATMENTS]) {
    for (const level of LEVELS.slice(1)) {
      const lower: Treatment = table[(level - 1) as 0 | 1 | 2 | 3]
      const higher: Treatment = table[level]
      expect(higher.sizeStep).toBeGreaterThanOrEqual(lower.sizeStep)
      expect(higher.weightStep).toBeGreaterThanOrEqual(lower.weightStep)
      expect(TONE_ORDER.indexOf(higher.tone)).toBeGreaterThanOrEqual(TONE_ORDER.indexOf(lower.tone))
      expect(CONTAINMENT_ORDER.indexOf(higher.containment)).toBeGreaterThanOrEqual(CONTAINMENT_ORDER.indexOf(lower.containment))
      expect(higher.positionPriority).toBe(level)
      // Two neighbouring levels are never indistinguishable.
      expect(JSON.stringify({ ...higher, positionPriority: 0 })).not.toBe(JSON.stringify({ ...lower, positionPriority: 0 }))
    }
  }
})

test('EXP-21 a treatment is abstract: five channels, no colours, no units, and no channel Arabic script lacks', () => {
  expect(HIERARCHY_CHANNELS).toEqual(['size', 'weight', 'tone', 'containment', 'position'])
  const everything = JSON.stringify([INFORMATION_TREATMENTS, ACTION_TREATMENTS])
  expect(everything).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl|oklch|px|rem|\bem\b/i)
  expect(everything).not.toMatch(/italic|uppercase|letter-?spacing|tracking|case/i)
  expect(everything).not.toMatch(/button|solid|ghost|card|badge/i)
  for (const level of LEVELS) expect(Object.keys(INFORMATION_TREATMENTS[level]).sort()).toEqual(['containment', 'positionPriority', 'sizeStep', 'tone', 'weightStep'])
})

test('EXP-22 treatmentOf: one call with defaults; a destructive action turns danger; a dense grammar caps the size step', () => {
  expect(treatmentOf('information', 4)).toEqual({ sizeStep: 2, weightStep: 2, tone: 'strong', containment: 'surface', positionPriority: 4 })
  expect(treatmentOf('action', 4)).toEqual({ sizeStep: 1, weightStep: 1, tone: 'accent', containment: 'filled', positionPriority: 4 })
  expect(treatmentOf('action', 2, { destructive: true }).tone).toBe('danger')
  expect(treatmentOf('information', 2, { destructive: true }).tone).toBe('default')
  expect(treatmentOf('information', 4, { maxSizeStep: 1 }).sizeStep).toBe(1)
  expect(treatmentOf('information', 0, { maxSizeStep: 1 }).sizeStep).toBe(-1)
  // Out-of-range input is clamped to the table, never extrapolated.
  expect(treatmentOf('information', 99)).toEqual(INFORMATION_TREATMENTS[4])
  expect(treatmentOf('action', -3)).toEqual(ACTION_TREATMENTS[0])
  expect(treatmentOf('action', Number.NaN)).toEqual(ACTION_TREATMENTS[0])
})
