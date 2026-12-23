/** The information of a region: values as a description list, inputs as fields, collections as a table, list or grid. */
import { useId, type ReactNode } from 'react'
import { toDisplayDigits } from '@hayzo/arabic'
import type { Money } from '@hayzo/arabic/money'
import { treatmentOf, type DataType, type InformationItem, type InformationSlot, type ItemField, type RegionNode, type Slot } from '@hayzo/experience'
import { Button } from '../components/button'
import { Checkbox } from '../components/checkbox'
import { CurrencyField } from '../components/currency-field'
import { DateField } from '../components/date-field'
import { PercentField } from '../components/percent-field'
import { PhoneField } from '../components/phone-field'
import { Popover } from '../components/popover'
import { QuantityField } from '../components/quantity-field'
import { SearchField } from '../components/search-field'
import { Table, type TableColumnDef } from '../components/table'
import { AutoText } from '../components/text'
import { TextField } from '../components/text-field'
import { displayNumerals } from '../internal/locale'
import { useExperience } from '../platform/experience'
import { treatmentAttributes, useRuntime, type ExperienceEntry, type ExperienceSlotInfo } from './runtime'
import { ValueText } from './value-text'

type Shape = 'values' | 'block' | 'one-step' | 'overflow'
interface Run {
  readonly shape: Shape
  readonly slots: InformationSlot[]
}

/** Neighbours of one shape are drawn together: values share a list, disclosed items share one disclosure. */
function runsOf(slots: readonly Slot[], region: RegionNode, items: ReadonlyMap<string, InformationItem>, hidden: readonly string[]): Run[] {
  const runs: Run[] = []
  for (const slot of slots) {
    if (slot.type !== 'information' || hidden.includes(slot.item)) continue
    const kind = items.get(slot.item)?.kind
    // Inside an open on-demand region the step has been taken: what is one step away is in view.
    const shown = slot.reach === 'always' || (slot.reach === 'one-step' && region.presence === 'on-demand')
    const shape: Shape = shown ? (kind === 'input' || kind === 'collection' ? 'block' : 'values') : slot.reach === 'overflow' ? 'overflow' : 'one-step'
    const run = shown ? (runs.at(-1)?.shape === shape ? runs.at(-1) : undefined) : runs.find((r) => r.shape === shape)
    if (run) run.slots.push(slot)
    else runs.push({ shape, slots: [slot] })
  }
  return runs
}

export interface InformationProps {
  region: RegionNode
  /** What the surface around it is already called; a collection of that name does not repeat it. */
  title?: string
}

export function Information({ region, title }: InformationProps) {
  const { items, state, text, regionName } = useRuntime()
  return runsOf(region.slots, region, items, state?.hiddenInformation ?? []).map((run) => {
    const key = `${run.shape}:${run.slots[0]!.item}`
    if (run.shape === 'values' || run.shape === 'block') return <Items key={key} slots={run.slots} title={title} lead={region.presence === 'on-demand'} />
    return (
      <details key={key} data-slot="details" data-reach={run.shape}>
        <summary data-slot="details-label">
          {run.shape === 'overflow' ? text.more : run.slots.length === 1 ? <ItemName id={run.slots[0]!.item} /> : text.detailsOf(regionName(region.id))}
        </summary>
        <Items slots={run.slots} />
      </details>
    )
  })
}

function ItemName({ id }: { id: string }) {
  const { items, message } = useRuntime()
  return <AutoText>{message(items.get(id)?.label ?? id)}</AutoText>
}

interface ItemsProps {
  slots: readonly InformationSlot[]
  title?: string
  /** In a drawer: the first entry one can pick takes focus, so a search is answered with Enter. */
  lead?: boolean
}

function Items({ slots, title, lead }: ItemsProps) {
  const { items } = useRuntime()
  const isBlock = (slot: InformationSlot) => ['input', 'collection'].includes(items.get(slot.item)?.kind ?? '')
  const values = slots.filter((slot) => !isBlock(slot))
  return (
    <>
      {slots.filter(isBlock).map((slot) => <Item key={slot.item} slot={slot} title={title} lead={lead} />)}
      {values.length > 0 ? <dl data-slot="values">{values.map((slot) => <Item key={slot.item} slot={slot} />)}</dl> : null}
    </>
  )
}

/** Everything a renderer and the default drawing need about one item. */
function useItem(slot: InformationSlot) {
  const runtime = useRuntime()
  const item = runtime.items.get(slot.item)!
  const treatment = treatmentOf('information', slot.emphasis, { maxSizeStep: runtime.maxSizeStep })
  const stale = runtime.state?.staleInformation.includes(item.id) ?? false
  const info: Omit<ExperienceSlotInfo, 'fallback'> = {
    type: 'information',
    id: item.id,
    label: runtime.message(item.label),
    value: runtime.valueOf(item.id),
    emphasis: slot.emphasis,
    reach: slot.reach,
    treatment,
    arrangement: slot.arrangement,
    disabled: false,
    stale,
    entry: null,
    index: null,
    setValue: (value) => runtime.setValue(item.id, value),
    act: () => {},
  }
  const attributes = { 'data-slot': 'item', 'data-item': item.id, 'data-kind': item.kind, 'data-reach': slot.reach, 'data-stale': stale ? '' : undefined, ...treatmentAttributes(slot.emphasis, treatment) }
  const draw = (fallback: ReactNode): ReactNode => (Object.hasOwn(runtime.slots, item.id) ? runtime.slots[item.id]!({ ...info, fallback }) : fallback)
  return { runtime, item, info, attributes, draw }
}

function Item({ slot, title, lead = false }: { slot: InformationSlot; title?: string; lead?: boolean }) {
  const { runtime, item, info, attributes, draw } = useItem(slot)
  const { text } = runtime
  const stale = info.stale ? <span data-slot="stale">{text.stale}</span> : null
  if (item.kind === 'input') {
    return (
      <div {...attributes}>
        {draw(<Input item={item} info={info} />)}
        {stale}
      </div>
    )
  }
  if (item.kind === 'collection') {
    return (
      <div {...attributes} data-arrangement={slot.arrangement ?? 'list'}>
        {title === info.label ? null : <div data-slot="label"><AutoText>{info.label}</AutoText></div>}
        {stale}
        {draw(<Collection slot={slot} item={item} label={info.label} lead={lead} />)}
      </div>
    )
  }
  return (
    <div {...attributes}>
      <dt data-slot="label"><AutoText>{info.label}</AutoText></dt>
      <dd data-slot="value">
        {draw(<ValueText dataType={item.dataType} value={info.value} labels={text} />)}
        {stale}
      </dd>
    </div>
  )
}

/** A collection filtered by one of these is narrowed by a value (a day, a minimum), not searched by words. */
const NOT_A_QUERY: ReadonlySet<DataType> = new Set(['money', 'quantity', 'percent', 'boolean', 'date', 'datetime'])

interface ControlProps {
  dataType: DataType
  label: string
  value: unknown
  onValueChange: (value: unknown) => void
  size?: 'sm'
}

/** The field that edits a data type, in its canonical value: an input of the task, or an editable field of a row. */
function Control({ dataType, label, value: given, onValueChange, size }: ControlProps) {
  const value = given ?? null
  if (dataType === 'money') return <CurrencyField size={size} clearable={size !== 'sm'} label={label} value={value as Money<number> | null} onValueChange={(next) => onValueChange(next)} />
  if (dataType === 'quantity') return <QuantityField size={size} label={label} value={value as number | null} onValueChange={(next) => onValueChange(next)} />
  if (dataType === 'percent') return <PercentField size={size} label={label} value={value as number | null} onValueChange={(_, { number }) => onValueChange(number?.value ?? null)} />
  if (dataType === 'date') return <DateField label={label} value={value as string | null} onValueChange={(next) => onValueChange(next)} />
  if (dataType === 'phone') return <PhoneField label={label} value={value as string | null} onValueChange={(next) => onValueChange(next)} />
  if (dataType === 'boolean') return <Checkbox label={label} checked={value === true} onCheckedChange={onValueChange} />
  return <TextField label={label} value={value as string | null} onValueChange={onValueChange} contentDirection={dataType === 'identifier' || dataType === 'datetime' ? 'ltr' : undefined} />
}

function Input({ item, info }: { item: InformationItem; info: Omit<ExperienceSlotInfo, 'fallback'> }) {
  const { facets, tree, entriesOf, setOpenRegion } = useRuntime()
  const { facet, via } = facets.get(item.id) ?? { facet: 'detail', via: null }
  if (facet !== 'filter' || NOT_A_QUERY.has(item.dataType)) return <Control dataType={item.dataType} label={info.label} value={info.value} onValueChange={info.setValue} />
  const value = (info.value ?? null) as string | null
  const lookup = tree.onDemand.find((region) => region.slots.some((slot) => slot.type === 'information' && slot.item === via))
  const field = (
    <SearchField
      label={info.label}
      value={value}
      onValueChange={info.setValue}
      resultCount={via !== null && value !== null ? entriesOf(via).entries.length : null}
      // The source is reached by searching instead of browsing: Enter shows what was found.
      onSearch={(_, { reason }) => {
        if (reason === 'submit' && lookup) setOpenRegion(lookup.id)
      }}
    />
  )
  if (!lookup) return field
  // The key that opens the lookup must not also press what takes focus in it.
  return <div onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }}>{field}</div>
}

// ---------------------------------------------------------------------------------------------------- collections

interface Row {
  readonly entry: ExperienceEntry
  readonly index: number
}
interface ShownField {
  readonly field: ItemField
  readonly direction: string
}

const rowKey = ({ entry, index }: Row) => String(entry['id'] ?? index)

function Collection({ slot, item, label, lead }: { slot: InformationSlot; item: InformationItem; label: string; lead: boolean }) {
  const { message, text, entriesOf, selectEntry, facets } = useRuntime()
  const context = useExperience()
  const { entries, filtered } = entriesOf(item.id)
  const spec = new Map(item.fields.map((field) => [field.id, field]))
  const pick = (visibility: 'shown' | 'detail') => slot.fields.filter((placed) => placed.visibility === visibility).flatMap((placed): ShownField[] => (spec.has(placed.field) ? [{ field: spec.get(placed.field)!, direction: placed.content.direction }] : []))
  const shown = pick('shown')
  const detail = pick('detail')
  const facet = facets.get(item.id)?.facet
  const onSelect = selectEntry && (facet === 'source' || facet === 'selector') ? selectEntry : null
  const nameOf = ({ entry, index }: Row) => {
    const first = item.fields.find((field) => field.dataType === 'text') ?? item.fields.find((field) => field.dataType === 'identifier')
    const value = first && entry[first.id]
    return typeof value === 'string' && value !== '' ? value : text.entryFallback(toDisplayDigits(String(index + 1), displayNumerals(context)))
  }
  const cell = (row: Row, field: ItemField) => <Field slot={slot} item={item} field={field} row={row} rowName={nameOf(row)} />
  const details = (row: Row) => (detail.length > 0 ? <EntryDetails name={nameOf(row)}>{detail.map(({ field }) => <FieldPair key={field.id} label={message(field.label)}>{cell(row, field)}</FieldPair>)}</EntryDetails> : null)
  const first = (row: Row) => (lead && row.index === entries[0]?.index ? { 'data-autofocus': '' } : {})
  const empty = filtered ? text.noMatches : text.emptyCollection
  // The button that picks a row holds what is read; a control of the row stands beside it.
  const read = shown.filter(({ field }) => !field.editable)

  // A control and the padding of its cell: with less, a table cuts the plus of a quantity off.
  const controlWidth = context.density === 'touch' ? 240 : 204

  if (slot.arrangement === 'table') {
    // Room for the header word: a figure must not end up under the pinned column, where ٣٤ reads as ٤.
    const least = (field: ItemField) => Math.max(field.editable ? controlWidth : field.dataType === 'text' ? 150 : 112, field.dataType === 'text' ? 0 : message(field.label).length * 8 + 48)
    const columns: TableColumnDef<Row>[] = shown.map(({ field }) => ({
      key: field.id,
      header: message(field.label),
      type: field.dataType === 'money' ? 'money' : field.dataType === 'quantity' || field.dataType === 'percent' ? 'number' : 'text',
      accessor: ({ entry }) => sortValue(entry[field.id]),
      // Shares in proportion to the least width, so no figure is squeezed below it while there is room for all.
      flex: field.dataType === 'text' ? 300 : least(field),
      minWidth: least(field),
      cell: (row) =>
        field === read[0]?.field && onSelect ? (
          <Button variant="ghost" tone="accent" size="sm" data-entry={rowKey(row)} {...first(row)} onPress={() => onSelect(item.id, row.entry, row.index)}>
            {cell(row, field)}
          </Button>
        ) : (
          cell(row, field)
        ),
    }))
    if (detail.length > 0) columns.push({ key: '…', header: text.regions.inspector, accessor: () => null, sortable: false, pin: 'end', width: 96, cell: details })
    return <Table label={label} rows={entries} rowKey={rowKey} columns={columns} empty={empty} />
  }
  if (entries.length === 0) return <p data-slot="empty">{empty}</p>
  return (
    <ul data-slot="entries" data-arrangement={slot.arrangement ?? 'list'} aria-label={label}>
      {entries.map((row) => {
        // Every field keeps its name: on screen for amounts in a list, for assistive technology everywhere.
        const draw = (fields: readonly ShownField[]) => fields.map(({ field }) => (
          <span key={field.id} data-slot="entry-field" data-type={field.dataType} data-importance={field.importance}>
            <span data-slot="entry-label">{message(field.label)}</span> {cell(row, field)}
          </span>
        ))
        return (
          <li key={rowKey(row)} data-slot="entry">
            {onSelect ? (
              <button type="button" data-slot="entry-main" data-entry={rowKey(row)} {...first(row)} onClick={() => onSelect(item.id, row.entry, row.index)}>{read.length > 0 ? draw(read) : nameOf(row)}</button>
            ) : (
              <div data-slot="entry-main">{draw(shown)}</div>
            )}
            {onSelect ? draw(shown.filter(({ field }) => field.editable)) : null}
            {details(row)}
          </li>
        )
      })}
    </ul>
  )
}

/** Money sorts by its minor units; everything else by itself. */
const sortValue = (value: unknown): unknown => (typeof value === 'object' && value !== null && 'minor' in value ? Number((value as { minor: number | bigint }).minor) : value)

function Field({ slot, item, field, row, rowName }: { slot: InformationSlot; item: InformationItem; field: ItemField; row: Row; rowName: string }) {
  const { slots, message, text, setValue, maxSizeStep } = useRuntime()
  const id = `${item.id}.${field.id}`
  const value = row.entry[field.id]
  const label = message(field.label)
  const set = (next: unknown) => setValue(item.id, next, { field: field.id, entry: row.entry, index: row.index })
  const fallback =
    field.editable ? (
      <span data-cell="control"><Control size="sm" dataType={field.dataType} label={`${label}: ${rowName}`} value={value} onValueChange={set} /></span>
    ) : (
      <ValueText dataType={field.dataType} value={value} labels={text} />
    )
  if (!Object.hasOwn(slots, id)) return fallback
  return slots[id]!({ type: 'field', id, label, value, emphasis: slot.emphasis, reach: slot.reach, treatment: treatmentOf('information', slot.emphasis, { maxSizeStep }), arrangement: slot.arrangement, disabled: false, stale: false, entry: row.entry, index: row.index, setValue: set, act: () => {}, fallback })
}

/** The fields one step away inside an entry. */
function EntryDetails({ name, children }: { name: string; children: ReactNode }) {
  const { text } = useRuntime()
  const titleId = useId()
  return (
    <Popover
      aria-label={text.entryDetails(name)}
      trigger={
        <Button variant="ghost" tone="neutral" size="sm" aria-label={text.entryDetails(name)}>
          <svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" focusable="false">
            <path d="M3 8h.01M8 8h.01M13 8h.01" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </Button>
      }
    >
      <div data-hz="experience" data-surface="panel">
        <div data-slot="label" id={titleId}><AutoText>{name}</AutoText></div>
        <dl data-slot="values" aria-labelledby={titleId}>{children}</dl>
      </div>
    </Popover>
  )
}

function FieldPair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div data-slot="item">
      <dt data-slot="label">{label}</dt>
      <dd data-slot="value">{children}</dd>
    </div>
  )
}
