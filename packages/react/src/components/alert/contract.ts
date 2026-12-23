import type { AtomContract } from '../contracts'

const TESTS = ['AL-01', 'AL-02', 'AL-03', 'AL-04', 'AL-05', 'AL-06', 'AL-07', 'AL-08', 'AL-09', 'AL-10', 'AL-11', 'AL-12', 'AL-13', 'AL-14', 'AL-15']

export const ALERT_CONTRACT: AtomContract = {
  id: 'atomic.alert',
  version: '0.1.0',
  purpose: 'Say something about the page or one part of it, in the flow of the content, until it no longer applies.',
  nonGoals: ['A short confirmation that goes away (Toast)', 'The error of one field (the field shows it)', 'A decision that blocks the page (Dialog)'],
  element: 'div[role=alert] for danger, div[role=status] otherwise',
  accessibleName: 'None: a live region is read by its content. The close button is named by its label and described by the message.',
  anatomy: ['root', 'icon', 'content', 'tone', 'title', 'description', 'body', 'actions', 'dismiss'],
  variants: { tone: ['info', 'success', 'warning', 'danger'], variant: ['box', 'banner', 'inline'] },
  states: ['open', 'closed (nothing is rendered)', 'dismissible'],
  keyboard: [
    { key: 'Enter / Space on the close button', action: 'Close; focus continues at the next focusable element of the page' },
  ],
  aria: [
    'live="assertive" → role="alert"; "polite" → role="status"; "off" → no role',
    'success, warning and danger are also written as hidden text before the message',
    'the icon is aria-hidden',
  ],
  direction: 'Icon at the inline start, close button at the inline end; string content is isolated and keeps the direction of the interface when it starts in its script. No dir prop.',
  recipe: 'components/alert/alert.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'A live region inserted together with its text is announced by most screen readers for role="alert" and less reliably for role="status"; use a toast when the announcement matters',
    'No semantic colour exists for success and warning: both use the primary text colour and are told apart by icon and text',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}
