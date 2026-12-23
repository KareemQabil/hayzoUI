import type { AtomContract } from '../contracts'

const RECIPE = 'components/form/form.css'
const CONTEXTS = ['erp-compact', 'pos-touch', 'saas-responsive']
const NOT_IN_A_BROWSER_MATRIX = 'Unit-verified in jsdom; looked at in Chromium only. Not checked with a screen reader or on a device'

export const FORM_CONTRACT: AtomContract = {
  id: 'pattern.form',
  version: '0.1.0',
  purpose: 'Collect values, validate them, submit once, and say what stopped the submission.',
  nonGoals: ['Generating fields from a schema', 'Multi-step flows (use the stepper engine around several forms)', 'Saving drafts', 'Native constraint bubbles (the form is noValidate)'],
  element: 'form[noValidate]',
  accessibleName: 'None by default. Pass aria-label or aria-labelledby to make it a landmark.',
  anatomy: ['root'],
  variants: { layout: ['vertical', 'inline'] },
  states: ['idle', 'submitting', 'disabled'],
  keyboard: [
    { key: 'Enter in a one-line field', action: 'Submit (native); ignored while a submission is running' },
  ],
  aria: ['submitting → aria-busy="true"', 'failed submit → focus moves to the first invalid field in page order'],
  direction: 'Logical layout only; no dir prop. Rows of an inline form start at the inline start.',
  recipe: RECIPE,
  supportedContexts: CONTEXTS,
  limitations: [
    NOT_IN_A_BROWSER_MATRIX,
    'Its token layer hz-components-form is unstyled in a scope until the lead registers it',
    'Every store change is offered to every mounted field (only changed ones re-render): fine for hundreds of fields, not measured for thousands',
    'No label-beside-control layout: that belongs to the field recipes',
  ],
  tests: ['FM-01', 'FM-02', 'FM-03', 'FM-04', 'FM-05', 'FM-40', 'FM-41', 'FM-42', 'FM-43', 'FM-44', 'FM-45', 'FM-46', 'FM-47', 'FM-48', 'FM-49', 'FM-50', 'FM-51', 'FM-52', 'FM-53', 'FM-60', 'FM-61'],
}

export const FORM_FIELD_CONTRACT: AtomContract = {
  id: 'pattern.form-field',
  version: '0.1.0',
  purpose: 'Connect one control to a path of the form: value, issue, required, disabled, checking.',
  nonGoals: ['Drawing the control', 'Replacing the label and error of a hayzo field (they stay in that field)'],
  element: 'div',
  accessibleName: 'The control’s own label. For a plain control, the <label for> drawn from `label`.',
  anatomy: ['root', 'label', 'required', 'description', 'error', 'status'],
  variants: {},
  states: ['idle', 'invalid', 'checking', 'disabled'],
  keyboard: [],
  aria: ['plain control: aria-describedby → error, then description; aria-invalid with an error', 'role="status" holds «جارٍ التحقق…» while an asynchronous validator runs'],
  direction: 'Follows the experience; no dir prop.',
  recipe: RECIPE,
  supportedContexts: CONTEXTS,
  limitations: [
    NOT_IN_A_BROWSER_MATRIX,
    'An error that appears after leaving a field is tied to the control but not announced on its own',
    'Switch takes no `error`: the message is drawn under it but its control is not described by it',
    'Plain <input type="radio"> and <input type="file"> are not wired: use RadioGroup, or getFieldProps with a file component',
  ],
  tests: ['FM-06', 'FM-07', 'FM-08', 'FM-09', 'FM-10', 'FM-40', 'FM-42', 'FM-54', 'FM-62'],
}

export const FORM_SUMMARY_CONTRACT: AtomContract = {
  id: 'pattern.form-summary',
  version: '0.1.0',
  purpose: 'List what stopped the last submission, with a link to each field.',
  nonGoals: ['Success messages', 'Errors found while typing (they stay next to their field)'],
  element: 'div[role=alert]',
  accessibleName: 'None; the heading is its first text.',
  anatomy: ['root', 'title', 'list', 'item', 'link', 'message'],
  variants: {},
  states: ['hidden', 'shown'],
  keyboard: [{ key: 'Enter on a link', action: 'Move focus to that field' }],
  aria: ['role="alert" with aria-atomic="false" and aria-relevant="additions": announced when it appears, quiet while it shrinks'],
  direction: 'Labels are rendered through MixedText; values inside sentences are isolated.',
  recipe: RECIPE,
  supportedContexts: CONTEXTS,
  limitations: [NOT_IN_A_BROWSER_MATRIX, 'How each screen reader treats aria-relevant on an alert was not checked', 'The Arabic wording was not reviewed by a native editor'],
  tests: ['FM-11', 'FM-12', 'FM-13', 'FM-40', 'FM-42'],
}
