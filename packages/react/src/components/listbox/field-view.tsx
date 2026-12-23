/** Label, description and error of Listbox and Select: the same parts, the same slots. Internal. */
import type { ReactNode } from 'react'

export function RequiredMark({ required, text }: { required: boolean; text: string }) {
  return required ? <span data-slot="required">({text})</span> : null
}

interface FieldMessagesProps {
  error: ReactNode
  description: ReactNode
  errorProps: { id: string }
  descriptionProps: { id: string }
}

export function FieldMessages({ error, description, errorProps, descriptionProps }: FieldMessagesProps) {
  return (
    <>
      {error ? (
        <p data-slot="error" {...errorProps}>
          <svg data-slot="error-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M10 5.5v5.5M10 13.6v.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{error}</span>
        </p>
      ) : null}
      {description ? <p data-slot="description" {...descriptionProps}>{description}</p> : null}
    </>
  )
}
