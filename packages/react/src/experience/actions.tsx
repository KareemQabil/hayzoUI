/** The actions of the command bar: in view, one step away, in overflow; and the questions some of them ask first. */
import type { ReactNode } from 'react'
import { treatmentOf, type ActionSlot, type RegionNode, type SeparatorSlot, type Treatment } from '@hayzo/experience'
import { Button, type ButtonProps } from '../components/button'
import { Dialog } from '../components/dialog'
import { DropdownMenu } from '../components/menu'
import { Separator } from '../components/separator'
import { AutoText, Kbd } from '../components/text'
import { ariaShortcut } from './shortcuts'
import { treatmentAttributes, useRuntime, type ExperienceSlotInfo } from './runtime'

/** The button that realises a treatment. There is no soft button yet, so `tinted` is an outline in the accent tone. */
export function buttonLook(treatment: Treatment): Required<Pick<ButtonProps, 'variant' | 'tone' | 'size'>> {
  const { containment, tone, sizeStep } = treatment
  return {
    variant: containment === 'filled' || containment === 'surface' ? 'solid' : containment === 'none' ? 'ghost' : 'outline',
    tone: tone === 'danger' ? 'danger' : tone === 'accent' ? 'accent' : 'neutral',
    size: sizeStep > 0 ? 'lg' : 'md',
  }
}

export function Actions({ region }: { region: RegionNode }) {
  const { actions, text, message } = useRuntime()
  const slots = region.slots.filter((slot): slot is ActionSlot | SeparatorSlot => slot.type !== 'information')
  const placed = slots.filter((slot): slot is ActionSlot => slot.type === 'action')
  if (placed.length === 0) return null
  const away = placed.filter((slot) => slot.reach === 'one-step')
  const overflow = placed.filter((slot) => slot.reach === 'overflow')
  const inView = slots.filter((slot) => slot.type === 'separator' || slot.reach === 'always')
  // What is further away comes first, so the primary action stays the last thing at the logical end.
  return (
    <div data-slot="actions" data-axis={region.axis}>
      <ActionMenu slots={overflow} label={text.more} />
      <ActionMenu slots={away} label={away.length === 1 ? message(actions.get(away[0]!.action)?.label ?? '') : text.otherActions} />
      {inView.map((slot, i) => (slot.type === 'separator' ? <span key={`separator-${i}`} data-slot="gap"><Separator decorative orientation={region.axis === 'inline' ? 'vertical' : 'horizontal'} /></span> : <Action key={slot.action} slot={slot} primary={actions.get(slot.action)?.importance === 'primary'} />))}
    </div>
  )
}

function ActionMenu({ slots, label }: { slots: readonly ActionSlot[]; label: string }) {
  const { actions, state, message, shortcut, act, busy } = useRuntime()
  if (slots.length === 0) return null
  return (
    <div data-slot="menu" data-reach={slots[0]!.reach}>
      <DropdownMenu
        label={label}
        items={slots.map((slot) => {
          const spec = actions.get(slot.action)
          const keys = slot.accelerator?.shown ? shortcut(slot) : null
          return { key: slot.action, label: message(spec?.label ?? slot.action), tone: spec?.risk === 'destructive' ? ('danger' as const) : ('neutral' as const), disabled: (state?.unavailableActions.includes(slot.action) ?? false) || busy.has(slot.action), ...(keys === null ? {} : { shortcut: keys }) }
        })}
        onSelect={(id) => act(id, 'menu')}
      />
    </div>
  )
}

function Action({ slot, primary }: { slot: ActionSlot; primary: boolean }) {
  const runtime = useRuntime()
  const { actions, state, text, message, slots, maxSizeStep, act, busy, armed, disarm } = runtime
  const spec = actions.get(slot.action)
  const label = message(spec?.label ?? slot.action)
  const treatment = treatmentOf('action', slot.emphasis, { maxSizeStep, destructive: spec?.risk === 'destructive' })
  const disabled = state?.unavailableActions.includes(slot.action) ?? false
  const keys = runtime.shortcut(slot)
  const run = () => act(slot.action, 'button')
  const waiting = armed === slot.action
  const fallback: ReactNode = (
    <Button
      {...buttonLook(treatment)}
      disabled={disabled}
      loading={busy.has(slot.action)}
      onPress={run}
      onBlur={waiting ? disarm : undefined}
      onKeyDown={waiting ? (event) => {
        if (event.key === 'Escape') disarm()
        // A key held down is one press, not the second.
        else if (event.key === 'Enter' && event.repeat) event.preventDefault()
      } : undefined}
      aria-keyshortcuts={keys === null ? undefined : ariaShortcut(keys)}
      iconEnd={keys !== null && slot.accelerator?.shown ? <Kbd>{keys}</Kbd> : undefined}
    >
      {waiting ? text.pressAgain(label) : <AutoText>{label}</AutoText>}
    </Button>
  )
  const info: ExperienceSlotInfo = { type: 'action', id: slot.action, label, value: null, emphasis: slot.emphasis, reach: slot.reach, treatment, arrangement: null, disabled, stale: false, entry: null, index: null, setValue: () => {}, act: run, fallback }
  return (
    <div data-slot="action" data-action={slot.action} data-primary={primary ? '' : undefined} data-reach={slot.reach} {...treatmentAttributes(slot.emphasis, treatment)}>
      {Object.hasOwn(slots, slot.action) ? slots[slot.action]!(info) : fallback}
    </div>
  )
}

export interface ConfirmActionProps {
  /** The action that asked; null while there is no question. */
  action: string | null
  onAnswer: (confirmed: boolean) => void
}

export function ConfirmAction({ action, onAnswer }: ConfirmActionProps) {
  const { actions, text, message } = useRuntime()
  const spec = action === null ? undefined : actions.get(action)
  if (!spec) return null
  const label = message(spec.label)
  const destructive = spec.risk === 'destructive'
  return (
    <Dialog
      open
      size="sm"
      onOpenChange={() => onAnswer(false)}
      title={text.confirmTitle(label)}
      description={destructive ? text.confirmDestructive : text.confirmBody}
      footer={
        <>
          <Button variant="outline" tone="neutral" onPress={() => onAnswer(false)}>{text.goBack}</Button>
          <Button tone={destructive ? 'danger' : 'accent'} onPress={() => onAnswer(true)}>{label}</Button>
        </>
      }
    />
  )
}
