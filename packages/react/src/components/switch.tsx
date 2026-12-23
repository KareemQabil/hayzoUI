/**
 * F3 atom: Switch — atomic.switch@0.2.0. Contract: ./choice-contracts.ts (SWITCH_CONTRACT).
 * A native <button role="switch" aria-checked>: Space and Enter toggle through the native button click, and an
 * on/off change takes effect immediately (use a Checkbox for a choice that is submitted later).
 *
 * State contract: `checked` / `defaultChecked` / `onCheckedChange(checked)`.
 * Name: the visible label, referenced by aria-labelledby; it is also a <label for> so clicking it toggles.
 * Direction: the thumb travels toward the inline end when on — right in LTR, left in RTL — from the recipe alone.
 *
 * Root passthrough: `ref` goes to the <button role="switch">; `className`, `style`, `id`, `data-*` and other DOM
 * attributes go to the root [data-hz='switch'].
 */
import type { ReactNode, Ref } from 'react'
import { useFieldIds } from '../behavior/field'
import type { RootDomProps } from '../internal/props'
import { useControllableState } from '../platform/controllable'
import { useExperience } from '../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/recipes/choice.css'

interface SwitchOwnProps {
  label: ReactNode
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  description?: ReactNode
  disabled?: boolean
  /** Placed on the root; the parts derive their ids from it. */
  id?: string
  ref?: Ref<HTMLButtonElement>
}

export type SwitchProps = SwitchOwnProps & RootDomProps<'div', SwitchOwnProps>

export function Switch({ label, checked, defaultChecked = false, onCheckedChange, description, disabled, id, ref, ...rest }: SwitchProps) {
  useExperience() // must render inside a scope: direction comes from it, never from a prop
  const ids = useFieldIds(id)
  const [current, setCurrent] = useControllableState<boolean>(checked, defaultChecked, onCheckedChange ? (next) => onCheckedChange(next) : undefined)

  return (
    <div {...rest} id={id} data-hz="switch" data-disabled={disabled ? '' : undefined}>
      <button
        ref={ref}
        data-slot="control"
        type="button"
        role="switch"
        id={ids.control}
        aria-checked={current}
        aria-labelledby={ids.label}
        aria-describedby={description ? ids.description : undefined}
        disabled={disabled}
        onClick={() => setCurrent(!current, undefined)}
      >
        <span data-slot="track" aria-hidden="true">
          <span data-slot="thumb" />
        </span>
      </button>
      <span data-slot="text">
        <label data-slot="label" id={ids.label} htmlFor={ids.control}>{label}</label>
        {description ? <span data-slot="description" id={ids.description}>{description}</span> : null}
      </span>
    </div>
  )
}
