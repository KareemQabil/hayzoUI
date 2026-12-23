/**
 * Information architecture, derived: the facet of every information item and the primary action.
 * Pure and total for a defined task; grammars never look at ids or labels, only at this.
 */
import type { InformationItem, TaskSpec } from './types'
import { IMPORTANCE_RANK, type Facet } from './vocabulary'

/** Why an item has its facet. One reason per row of the decision table below, plus the group rule. */
export type FacetReason =
  | 'status-kind'
  | 'filters-a-collection'
  | 'feeds-a-collection'
  | 'fed-by-a-source'
  | 'others-depend-on-it'
  | 'summarises'
  | 'worked-on'
  | 'plain-value'
  | 'follows-group-lead'

export interface ItemAnalysis {
  readonly id: string
  readonly facet: Facet
  readonly reason: FacetReason
  /** The other item that decided it: the filtered collection, the source, a dependant, the group lead. */
  readonly via: string | null
}

export interface TaskAnalysis {
  readonly task: { readonly id: string; readonly version: string }
  /** The one action marked primary. */
  readonly primaryAction: string
  /** One entry per information item, in task order. */
  readonly items: readonly ItemAnalysis[]
}

/**
 * The facet decision table, first match wins:
 *
 * 1. kind `status`                                              → status
 * 2. an input that a collection depends on                      → filter (of the first such collection)
 * 3. a collection that feeds another                            → source
 * 4. a collection fed by a source                               → working-set
 * 5. a collection that another item depends on                  → selector
 * 6. kind `summary`                                             → outcome
 * 7. any other collection or input                              → subject
 * 8. anything else (a plain value)                              → detail
 *
 * Then the group rule: values, summaries and non-filter inputs of one group take the facet of the group's
 * lead, which is its most important outcome, or failing that its most important such member (first wins ties).
 */
export function analyseTask(task: TaskSpec): TaskAnalysis {
  const items = task.information
  const base = items.map((item): ItemAnalysis => {
    if (item.kind === 'status') return row(item, 'status', 'status-kind')
    if (item.kind === 'input') {
      const target = items.find((other) => other.kind === 'collection' && other.dependsOn.includes(item.id))
      if (target) return row(item, 'filter', 'filters-a-collection', target.id)
    }
    if (item.kind === 'collection') {
      if (item.feeds.length > 0) return row(item, 'source', 'feeds-a-collection', item.feeds[0])
      const source = items.find((other) => other.feeds.includes(item.id))
      if (source) return row(item, 'working-set', 'fed-by-a-source', source.id)
      const dependant = items.find((other) => other.dependsOn.includes(item.id))
      if (dependant) return row(item, 'selector', 'others-depend-on-it', dependant.id)
    }
    if (item.kind === 'summary') return row(item, 'outcome', 'summarises', item.summarises[0])
    if (item.kind === 'collection' || item.kind === 'input') return row(item, 'subject', 'worked-on')
    return row(item, 'detail', 'plain-value')
  })

  const follows = (item: InformationItem, analysis: ItemAnalysis): boolean =>
    item.group !== null && (item.kind === 'value' || item.kind === 'summary' || (item.kind === 'input' && analysis.facet !== 'filter'))

  const leads = new Map<string, ItemAnalysis>()
  items.forEach((item, i) => {
    const analysis = base[i]
    if (analysis === undefined || item.group === null || !follows(item, analysis)) return
    const current = leads.get(item.group)
    if (current === undefined || leadScore(item, analysis) > leadScore(byId(items, current.id), current)) leads.set(item.group, analysis)
  })

  const analysed = items.map((item, i): ItemAnalysis => {
    const analysis = base[i] as ItemAnalysis
    const lead = item.group === null ? undefined : leads.get(item.group)
    if (lead === undefined || lead.id === item.id || !follows(item, analysis) || lead.facet === analysis.facet) return analysis
    return { id: item.id, facet: lead.facet, reason: 'follows-group-lead', via: lead.id }
  })

  const primary = task.actions.find((action) => action.importance === 'primary')
  return {
    task: { id: task.id, version: task.version },
    primaryAction: primary ? primary.id : task.intent.completedBy,
    items: analysed,
  }
}

function row(item: InformationItem, facet: Facet, reason: FacetReason, via: string | undefined | null = null): ItemAnalysis {
  return { id: item.id, facet, reason, via: via ?? null }
}

function byId(items: readonly InformationItem[], id: string): InformationItem {
  return items.find((item) => item.id === id) as InformationItem
}

/** Outcomes outrank everything; then importance. Earlier items win ties because only a strictly higher score replaces. */
function leadScore(item: InformationItem, analysis: ItemAnalysis): number {
  return (analysis.facet === 'outcome' ? 10 : 0) + IMPORTANCE_RANK[item.importance]
}
