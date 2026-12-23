/**
 * Machine-readable contracts for the first-proof atoms (architecture §5). Tests check the rendered DOM and the
 * recipe CSS against these, so a contract cannot drift from the implementation silently.
 */
export interface AtomContract {
  id: string
  version: string
  purpose: string
  nonGoals: string[]
  element: string
  accessibleName: string
  anatomy: string[]
  variants: Record<string, readonly string[]>
  states: string[]
  keyboard: Array<{ key: string; action: string }>
  aria: string[]
  direction: string
  recipe: string
  supportedContexts: string[]
  limitations: string[]
  tests: string[]
}

export const BUTTON_CONTRACT: AtomContract = {
  id: 'atomic.button',
  version: '0.2.0',
  purpose: 'Trigger one action. The label names the action.',
  nonGoals: ['Navigation (use a link)', 'Toggle state (use a switch or toggle button)', 'Menus'],
  element: 'button',
  accessibleName: 'Visible label; aria-label only when the label is an icon.',
  anatomy: ['root', 'icon-start', 'label', 'icon-end', 'spinner'],
  variants: { tone: ['accent', 'neutral', 'danger'], variant: ['solid', 'outline', 'ghost'], size: ['sm', 'md', 'lg'] },
  states: ['idle', 'hover', 'pressed', 'focus-visible', 'disabled', 'loading'],
  keyboard: [
    { key: 'Enter', action: 'Activate (native)' },
    { key: 'Space', action: 'Activate (native)' },
    { key: 'Enter / Space while loading', action: 'Ignored; never submits twice' },
  ],
  aria: ['disabled → native disabled', 'loading → aria-busy="true" + aria-disabled="true", stays focusable', 'loading label announced with the action name'],
  direction: 'Icons sit on the inline start/end and follow the experience direction; no dir prop.',
  recipe: 'recipes.atomic-core@0.1.0 · button.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Dark appearance: its tokens resolve in unit tests; it was never checked visually',
    'No `soft` variant yet: there is no soft colour for the neutral and danger tones and no soft hover step in the semantic tokens',
    'No icon-only size variant yet',
    'Unit-verified in jsdom at this commit; the browser checks BR-AT-01, BR-AT-02 and BR-AT-04 exist but were last recorded before the prop rename',
    'Not checked with screen readers or on real touch devices',
  ],
  tests: ['AT-BT-01', 'AT-BT-02', 'AT-BT-03', 'AT-BT-04', 'AT-BT-05', 'AT-BT-06', 'AT-BT-07', 'AT-INV-01', 'AT-ST-02', 'AT-CT-01', 'AT-CT-02'],
}

export const TEXT_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.text-field',
  version: '0.2.0',
  purpose: 'Enter one line of free text with a visible label.',
  nonGoals: ['Amounts, phones, dates (dedicated fields parse those)', 'Multi-line text', 'Suggestions (combobox)'],
  element: 'input',
  accessibleName: 'The visible <label for>; never a placeholder.',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'description', 'error', 'error-icon'],
  variants: {},
  states: ['empty', 'filled', 'hover', 'focus-visible', 'invalid', 'disabled', 'readonly'],
  keyboard: [{ key: 'All', action: 'Native text input; no custom key handling' }],
  aria: ['label for → control', 'aria-describedby = error then description', 'aria-invalid with an error message or the `invalid` prop', 'native required'],
  direction: 'Follows the experience direction; contentDirection="ltr" for always-LTR data, "auto" for first-strong. Such content aligns with the interface edge under mixedScriptAlignment "ui", with its own start under "content".',
  recipe: 'recipes.atomic-core@0.1.0 · field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Dark appearance: its tokens resolve in unit tests; it was never checked visually',
    'No prefix/suffix slots yet',
    'Native input attributes beyond the listed props (maxLength, pattern, …) are not forwarded to the <input>; unknown attributes go to the root',
    'Unit-verified in jsdom at this commit; the browser checks BR-AT-01 and BR-AT-03 exist but were last recorded before the prop rename',
    'Not checked with screen readers or on real touch devices',
  ],
  tests: ['AT-TF-01', 'AT-TF-02', 'AT-TF-03', 'AT-TF-04', 'AT-TF-05', 'AT-INV-01', 'AT-ST-02', 'AT-CT-01', 'AT-CT-02'],
}
