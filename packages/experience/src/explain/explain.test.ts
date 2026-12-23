import { describe, expect, test } from 'vitest'
import { GRAMMARS, GRAMMAR_IDS, RULES, VIEWPORTS, balancedResponsive, compose, operatorDense, slotsOf, touchGuided } from '../grammar'
import { erpCustomerLedger, labelOf, posCheckout, posShiftClose } from '../tasks'
import { ARABIC_LETTER } from '../test-support'
import { explain, layersOf, type EmbodiedNode, type EmbodiedSlot, type StructureNode, type StructureSlot } from './index'

const structureSlots = (node: StructureNode): StructureSlot[] => (node.type === 'region' ? [...node.slots] : node.type === 'stack' ? node.children.flatMap(structureSlots) : [...structureSlots(node.start), ...structureSlots(node.end)])
const embodiedSlots = (node: EmbodiedNode): EmbodiedSlot[] => (node.type === 'region' ? [...node.slots] : node.type === 'stack' ? node.children.flatMap(embodiedSlots) : [...embodiedSlots(node.start), ...embodiedSlots(node.end)])

describe('explain', () => {
  test('EXP-64 explain covers every region, slot and state and the initial focus, and each decision names a known rule in both languages', () => {
    for (const task of [posCheckout, posShiftClose, erpCustomerLedger]) {
      for (const grammar of GRAMMAR_IDS) {
        const tree = compose(task, { grammar })
        const explained = explain(tree)
        const of = (type: string): string[] => explained.filter((e) => e.subject.type === type).map((e) => e.subject.id).sort()
        expect(of('information')).toEqual(task.information.map((item) => item.id).sort())
        expect(of('action')).toEqual(task.actions.map((action) => action.id).sort())
        expect(of('state')).toEqual(task.states.filter((state) => state.kind !== 'ready').map((state) => state.id).sort())
        expect(of('focus')).toHaveLength(1)
        for (const entry of explained) {
          expect(entry.steps.length, `${entry.subject.type} ${entry.subject.id}`).toBeGreaterThan(0)
          for (const step of entry.steps) {
            expect(RULES[step.rule], step.rule).toBeDefined()
            expect(step.statement).toEqual(RULES[step.rule]?.statement)
            expect(step.statement.ar).toMatch(ARABIC_LETTER)
            expect(step.value.length).toBeGreaterThan(0)
          }
        }
        // Every placed item explains at least where it is, how far and how emphatic.
        for (const entry of explained.filter((e) => e.subject.type === 'information' || e.subject.type === 'action')) {
          const aspects = entry.steps.map((step) => step.aspect)
          expect(aspects).toEqual(expect.arrayContaining(['region', 'reach', 'emphasis', 'order']))
        }
      }
    }
  })

  test('EXP-65 the trace of the total on a phone reads as a chain: outcome, summary, collapsed, pinned by the critical rule, emphasis 4', () => {
    const total = explain(balancedResponsive(posCheckout, { viewport: 'narrow' })).find((e) => e.subject.type === 'information' && e.subject.id === 'total')
    expect(total?.region).toEqual({ id: 'summary.pinned', role: 'summary', presence: 'persistent' })
    expect(total?.emphasis).toBe(4)
    expect(total?.reach).toBe('always')
    expect(total?.steps.map((step) => [step.aspect, step.rule, step.value])).toEqual([
      ['facet', 'C-FACET', 'outcome (summarises: subtotal)'],
      ['region', 'B-REGIONS', 'summary'],
      ['reach', 'B-DISCLOSURE', 'always'],
      ['region', 'G-CRITICAL-VISIBLE', 'summary.pinned'],
      ['reach', 'G-CRITICAL-VISIBLE', 'always'],
      ['emphasis', 'E-BASE', '4'],
      ['order', 'C-ORDER-SPEC', 'task position 7'],
      ['content', 'C-CONTENT-DIRECTION', 'inherit'],
    ])
    const subtotal = explain(touchGuided(posCheckout)).find((e) => e.subject.id === 'subtotal')
    expect(subtotal?.steps.slice(0, 4).map((step) => [step.rule, step.value])).toEqual([
      ['C-GROUP-FOLLOWS-LEAD', 'outcome (follows-group-lead: total)'],
      ['T-REGIONS', 'summary'],
      ['T-DISCLOSURE', 'below the floor (primary)'],
      ['C-DISCLOSURE-DISTANCE', 'one-step'],
    ])
  })

  test('EXP-66 a tree only cites shared rules and the rules of its own grammar, never another grammar’s', () => {
    for (const grammar of GRAMMAR_IDS) {
      const prefix = GRAMMARS[grammar].prefix
      for (const viewport of VIEWPORTS) {
        for (const entry of explain(compose(erpCustomerLedger, { grammar, situation: { viewport } }))) {
          for (const step of entry.steps) {
            if (step.scope === 'grammar') expect(step.rule.startsWith(`${prefix}-`), `${grammar}: ${step.rule}`).toBe(true)
            else expect(['generic', 'composition', 'hierarchy']).toContain(step.scope)
          }
        }
      }
    }
    // A rule that cannot be resolved is shown by id instead of failing.
    const custom = explain({ ...operatorDense(posCheckout), focusTrace: [{ aspect: 'focus', rule: 'Z-FOCUS', value: 'x' }] })
    expect(custom[custom.length - 1]?.steps[0]).toMatchObject({ scope: 'unknown', statement: { en: 'Z-FOCUS', ar: 'Z-FOCUS' } })
  })
})

describe('layersOf', () => {
  const tree = touchGuided(posCheckout)
  const layers = layersOf(posCheckout, tree)

  test('EXP-67 the information layer is the task and its facets with no place and no look', () => {
    expect(layers.information.items.map((item) => [item.id, item.facet]).slice(0, 3)).toEqual([['product-search', 'filter'], ['catalogue', 'source'], ['order-lines', 'working-set']])
    expect(layers.information.intent).toEqual(posCheckout.intent)
    expect(layers.information.actions).toEqual(posCheckout.actions)
    expect(layers.information.constraints).toHaveLength(posCheckout.constraints.length)
    expect(JSON.stringify(layers.information)).not.toMatch(/"(region|emphasis|reach|treatment|presence|arrangement)"/)
    // It does not depend on the grammar at all.
    expect(layersOf(posCheckout, operatorDense(posCheckout)).information).toEqual(layers.information)
  })

  test('EXP-68 the structure layer has regions and ordered slots and nothing visual; the embodied layer adds reach, emphasis and treatment to the same slots', () => {
    expect(JSON.stringify(layers.structure)).not.toMatch(/"(emphasis|reach|treatment|accelerator|trace|fields)"/)
    const structure = [...structureSlots(layers.structure.root), ...layers.structure.onDemand.flatMap((r) => r.slots)]
    const embodied = [...embodiedSlots(layers.embodied.root), ...layers.embodied.onDemand.flatMap((r) => r.slots)]
    const ids = (list: readonly (StructureSlot | EmbodiedSlot)[]): string[] => list.map((slot) => (slot.type === 'separator' ? '|' : `${slot.type}:${slot.id}`))
    expect(ids(embodied)).toEqual(ids(structure))
    expect(ids(structure)).toEqual(slotsOf(tree).map((p) => (p.slot.type === 'separator' ? '|' : p.slot.type === 'information' ? `information:${p.slot.item}` : `action:${p.slot.action}`)))
    for (const slot of embodied) {
      if (slot.type === 'separator') continue
      expect(Object.keys(slot.treatment).sort()).toEqual(['containment', 'positionPriority', 'sizeStep', 'tone', 'weightStep'])
      expect(slot.treatment.positionPriority).toBe(slot.emphasis)
    }
    expect(JSON.stringify(layers.embodied)).not.toMatch(/"trace"/)
    expect(layers.embodied.states.map((s) => s.state)).toEqual(tree.states.map((s) => s.state))
  })

  test('EXP-69 all three layers speak about the same items, and every label is a message code the catalogue resolves in Arabic and English', () => {
    const embodied = [...embodiedSlots(layers.embodied.root), ...layers.embodied.onDemand.flatMap((r) => r.slots)].filter((slot): slot is Exclude<EmbodiedSlot, { type: 'separator' }> => slot.type !== 'separator')
    expect(embodied.map((slot) => slot.id).sort()).toEqual([...layers.information.items.map((i) => i.id), ...layers.information.actions.map((a) => a.id)].sort())
    for (const slot of embodied) {
      expect(labelOf(slot.label), slot.label).toMatch(ARABIC_LETTER)
      expect(labelOf(slot.label, 'en')).toMatch(/[A-Za-z]/)
      if (slot.type === 'information') for (const field of slot.fields) expect(labelOf(field.label), field.label).toMatch(ARABIC_LETTER)
    }
    for (const state of layers.embodied.states) expect(labelOf(state.label)).toMatch(ARABIC_LETTER)
    const total = embodied.find((slot) => slot.id === 'total')
    expect(total).toMatchObject({ label: 'pos.checkout.total', emphasis: 4, treatment: { sizeStep: 2, weightStep: 2, tone: 'strong', containment: 'surface' } })
    expect(labelOf('pos.checkout.total')).toBe('الإجمالي المستحق')
  })

  test('EXP-70 the embodied plan follows the grammar’s hierarchy: a dense grammar caps the size step, and a destructive action takes the danger tone', () => {
    const dense = layersOf(posCheckout, operatorDense(posCheckout)).embodied
    const slots = [...embodiedSlots(dense.root), ...dense.onDemand.flatMap((r) => r.slots)].filter((slot): slot is Exclude<EmbodiedSlot, { type: 'separator' }> => slot.type !== 'separator')
    expect(Math.max(...slots.map((slot) => slot.treatment.sizeStep))).toBe(1)
    expect(slots.find((slot) => slot.id === 'total')?.treatment).toMatchObject({ sizeStep: 1, weightStep: 2 })
    expect(slots.find((slot) => slot.id === 'void-order')?.treatment.tone).toBe('danger')
    expect(slots.find((slot) => slot.id === 'pay')?.treatment).toMatchObject({ tone: 'accent', containment: 'filled' })
    expect(dense.initialFocus).toEqual({ type: 'information', id: 'product-search' })
    expect(dense.situation.direction).toBe('rtl')
  })
})
