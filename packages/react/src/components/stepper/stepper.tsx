/**
 * F3 molecule: Stepper — atomic.stepper@0.1.0. Contract: ./contract.ts (STEPPER_CONTRACT).
 * An ordered list of steps with the current one marked. Give the steps `content` and it is a whole wizard: the content
 * of the current step, previous / next / finish, and the reason when a move is refused. Behaviour: `useStepper`.
 */
import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import { formatCount } from '@hayzo/arabic'
import type { StepDefinition } from '@hayzo/headless/stepper'
import { pickLabels } from '../../internal/locale'
import { useMergedRefs, type RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import { Button } from '../button'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/stepper/stepper.css'
import { Chevron, content } from '../../internal/nav-kit'
import { useStepper, type UseStepperOptions } from './use-stepper'

export interface StepperStep extends StepDefinition {
  label: ReactNode
  description?: ReactNode
  /** What the person fills in on this step. */
  content?: ReactNode
}

/** Internal strings of Stepper. Override any of them through `labels`. */
export const STEPPER_LABELS = {
  ar: { previous: 'السابق', next: 'التالي', finish: 'إنهاء', optional: 'اختيارية', done: 'اكتملت', error: 'فيها خطأ', upcoming: 'لم تبدأ' },
  en: { previous: 'Previous', next: 'Next', finish: 'Finish', optional: 'optional', done: 'done', error: 'has an error', upcoming: 'not started' },
}
export type StepperLabels = (typeof STEPPER_LABELS)['ar']

interface StepperOwnProps extends Omit<UseStepperOptions, 'steps' | 'locale' | 'numerals' | 'direction'> {
  /** What the steps lead to («إتمام الطلب»). Names the list. */
  label: string
  /** A string is a step whose key and label are the same. */
  steps: readonly (string | StepperStep)[]
  /** Horizontal turns vertical by itself where there is no room for it. */
  orientation?: 'horizontal' | 'vertical'
  /** Previous, next and finish. Default: shown when the steps have content. */
  showActions?: boolean
  labels?: Partial<StepperLabels>
  ref?: Ref<HTMLDivElement>
}
export type StepperProps = StepperOwnProps & RootDomProps<'div', StepperOwnProps>

const Mark = ({ d }: { d: string }) => (
  <svg data-slot="mark" aria-hidden="true" focusable="false" width="1em" height="1em" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
)

export function Stepper(props: StepperProps) {
  const {
    label, steps, value: _value, defaultValue: _default, onValueChange: _change, linear: _linear, validity: _validity, canAdvance: _can, onBlocked: _blocked, onComplete: _complete,
    readOnly = false, orientation = 'horizontal', showActions, labels, ref, ...rest
  } = props
  const text = { ...pickLabels(useExperience().locale, STEPPER_LABELS), ...labels }
  const items = steps.map((step): StepperStep => (typeof step === 'string' ? { key: step, label: step } : step))
  const state = useStepper({ ...props, steps: items })
  const panel = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const merged = useMergedRefs(root, ref)
  const pressedAt = useRef<string | null>(null)
  const current = items.find((step) => step.key === state.value)
  const hasContent = items.some((step) => step.content !== undefined)
  const actions = !readOnly && !state.completed && (showActions ?? hasContent)

  // After «التالي» the new step is what matters: focus goes to it, so it is read out and Tab continues inside it.
  const place = `${state.value}${state.completed ? ' completed' : ''}`
  useEffect(() => {
    const from = pressedAt.current
    pressedAt.current = null
    if (from !== null && from !== place) (panel.current ?? root.current?.querySelector(`[id='${state.getStepLabelProps(state.value ?? '').id}']`)?.closest('button'))?.focus()
  })
  const press = (move: () => void) => () => {
    pressedAt.current = place
    move()
  }
  const previous = state.getPreviousProps()
  const next = state.getNextProps()

  return (
    <div {...rest} ref={merged} data-hz="stepper" data-orientation={orientation} data-completed={state.completed ? '' : undefined} data-readonly={readOnly ? '' : undefined}>
      <ol data-slot="list" role="list" aria-label={label}>
        {state.steps.map((step, index) => {
          const item = items[index]!
          const shown = state.completed && step.state === 'current' ? 'complete' : step.state
          const invalid = step.validity === 'invalid'
          const status = invalid ? text.error : shown === 'complete' ? text.done : shown === 'upcoming' ? text.upcoming : null
          const inner = (
            <>
              <span data-slot="marker" aria-hidden="true">
                {invalid ? <Mark d="M8 3.5v5M8 12v.1" /> : shown === 'complete' ? <Mark d="m3.5 8.5 3 3 6-7" /> : formatCount(step.position, state.numerals)}
              </span>
              <span data-slot="text">
                <span data-slot="label" {...state.getStepLabelProps(step.key)}>
                  {content(item.label)}
                  {step.optional ? <>{' '}<span data-slot="optional">({text.optional})</span></> : null}
                </span>
                {item.description ? <span data-slot="description">{content(item.description)}</span> : null}
                {status ? <VisuallyHidden>{` (${status})`}</VisuallyHidden> : null}
              </span>
            </>
          )
          return (
            <li key={step.key} data-slot="item" data-state={shown} data-invalid={invalid ? '' : undefined} data-disabled={step.disabled ? '' : undefined}>
              {readOnly ? (
                <span data-slot="step" aria-current={step.current && !state.completed ? 'step' : undefined}>{inner}</span>
              ) : (
                <button {...state.getStepProps(step.key)} data-slot="step">{inner}</button>
              )}
            </li>
          )
        })}
      </ol>
      {state.blocked ? <p data-slot="message" role="alert">{state.blocked.message}</p> : null}
      {hasContent ? <div {...state.getPanelProps()} ref={panel} data-slot="panel">{current?.content}</div> : null}
      {actions ? (
        <div data-slot="actions">
          <Button variant="outline" tone="neutral" disabled={previous.disabled} onPress={press(previous.onClick)} iconStart={<Chevron slot="action-icon" point={state.chevrons.previous} />}>{text.previous}</Button>
          <Button disabled={next.disabled} onPress={press(next.onClick)} iconEnd={state.view.isLast ? undefined : <Chevron slot="action-icon" point={state.chevrons.next} />}>{state.view.isLast ? text.finish : text.next}</Button>
        </div>
      ) : null}
    </div>
  )
}
