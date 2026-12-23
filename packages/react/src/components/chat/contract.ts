import type { AtomContract } from '../contracts'

const ids = (...numbers: number[]) => numbers.map((n) => `CH-${String(n).padStart(2, '0')}`)
const recipe = 'components/chat/chat.css'
const supportedContexts = ['erp-compact', 'pos-touch', 'saas-responsive']
const CHECKED = 'Unit-verified in jsdom and looked at in one Chromium build; not checked with a screen reader, on a device or in another browser'

export const MARKDOWN_MESSAGE_CONTRACT: AtomContract = {
  id: 'molecule.markdown-message',
  version: '0.1.0',
  purpose: 'Draw what a language model wrote: Arabic text with code, numbers, tables and Latin terms, each part in its own direction.',
  nonGoals: ['A complete Markdown renderer', 'HTML, images, footnotes, mathematics', 'Syntax highlighting', 'Editing'],
  element: 'div',
  accessibleName: 'None: it is text. A scrolling table or code block is a named group.',
  anatomy: ['root', 'paragraph', 'line', 'heading', 'list', 'item', 'item-text', 'quote', 'rule', 'link', 'link-host', 'number', 'inline-code', 'code-block', 'code-header', 'code-lang', 'code-scroll', 'code', 'code-warning', 'table-scroll', 'table', 'pending', 'caret'],
  variants: { format: ['markdown', 'plain'] },
  states: ['complete', 'streaming', 'code with hidden characters'],
  keyboard: [
    { key: 'Tab', action: 'To links, copy buttons, and a table or code block that is wider than the message' },
    { key: 'Arrow keys', action: 'Scroll that table or code block (native)' },
  ],
  aria: ['native h3–h6, ul, ol, table with th scope="col", blockquote, pre > code', 'a scrolling part: role="group", aria-label, tabindex="0" only while it is wider than its place', 'the result of copying in an aria-live="polite" region'],
  direction: 'dir on every block, list item and table cell from its own content; list markers and table columns follow the whole list or table; code is always LTR; Latin phrases, phone numbers, signed numbers and ranges are isolated inside Arabic lines.',
  recipe,
  supportedContexts,
  limitations: [
    CHECKED,
    'A small part of Markdown (README): no setext headings, reference links, footnotes, task boxes or mathematics; what is not known stays as text',
    'Nothing is converted: digits stay as the model wrote them, only list numbers follow the scope',
    'The start of a vocalised paragraph decides its line height; marks that only appear later may touch the line above',
  ],
  tests: ids(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 34, 35, 36, 37),
}

export const STREAMING_TEXT_CONTRACT: AtomContract = {
  id: 'molecule.streaming-text',
  version: '0.1.0',
  purpose: 'Draw text while it arrives, without a paragraph ever changing side.',
  nonGoals: ['Fetching, retrying or cancelling the request', 'Animating letters'],
  element: 'div',
  accessibleName: 'None: it is text.',
  anatomy: ['root', 'error'],
  variants: {},
  states: ['streaming', 'done', 'error'],
  keyboard: MARKDOWN_MESSAGE_CONTRACT.keyboard,
  aria: ['aria-busy while streaming', 'role="alert" when the stream fails'],
  direction: 'A block is drawn once its direction is determined and keeps it. Until then its line holds a neutral mark.',
  recipe,
  supportedContexts,
  limitations: [CHECKED, 'An English paragraph appears at its fifth word, because an Arabic one may open with four Latin words (`patience`: how many may follow the first)', 'Unmounting does not cancel the source: stop it where it was started'],
  tests: ids(17, 18, 19, 20, 21, 22, 35, 36, 37),
}

export const CHAT_MESSAGE_CONTRACT: AtomContract = {
  id: 'molecule.chat-message',
  version: '0.1.0',
  purpose: 'One message: who, when, what, and what can be done with it.',
  nonGoals: ['Editing a message', 'Reactions, read receipts', 'Tool calls and citations as parts of their own (pass children)'],
  element: 'article',
  accessibleName: 'The author, and the time when there is one.',
  anatomy: ['root', 'avatar', 'body', 'header', 'author', 'timestamp', 'content', 'error', 'actions'],
  variants: { role: ['user', 'assistant', 'system'] },
  states: ['streaming', 'done', 'error'],
  keyboard: [{ key: 'Tab', action: 'To what is in the message, then to its actions' }],
  aria: ['article labelled by author and time', 'aria-busy while streaming', 'actions in a named group', 'the avatar is hidden: it repeats the name'],
  direction: 'The avatar and the header follow the interface; the text follows its own content.',
  recipe,
  supportedContexts,
  limitations: [CHECKED, 'The time of day comes from the platform’s Intl, because @hayzo/arabic/date has days only'],
  tests: ids(23, 24, 25, 35, 36, 37),
}

export const CHAT_THREAD_CONTRACT: AtomContract = {
  id: 'organism.chat-thread',
  version: '0.1.0',
  purpose: 'Messages in order, followed while the reader is at the end, announced one at a time.',
  nonGoals: ['Virtualised history', 'Loading older messages', 'Day separators (put a Separator between messages)'],
  element: 'div',
  accessibleName: '`label`, «المحادثة» by default.',
  anatomy: ['root', 'viewport', 'messages', 'empty', 'jump', 'announcer'],
  variants: {},
  states: ['at the end', 'scrolled up', 'empty'],
  keyboard: [
    { key: 'Tab', action: 'To the messages as a whole, then to what is inside them' },
    { key: 'Arrow Up / Down, Page Up / Down, Home, End', action: 'Scroll (native)' },
  ],
  aria: ['role="log" with aria-live="off": a reply in progress is not read out piece by piece', 'a polite live region says each message once, when it completes; not history and not the person’s own messages'],
  direction: 'Follows the interface.',
  recipe,
  supportedContexts,
  limitations: [CHECKED, 'Needs a height from its place to scroll', 'An announcement stops after 400 letters'],
  tests: ids(26, 27, 28, 35, 36, 37),
}

export const PROMPT_INPUT_CONTRACT: AtomContract = {
  id: 'molecule.prompt-input',
  version: '0.1.0',
  purpose: 'Write a message and send it; stop the reply.',
  nonGoals: ['Choosing or uploading files (slots are given)', 'Commands and mentions', 'Keeping drafts'],
  element: 'textarea',
  accessibleName: '`label`, a real <label> that is not shown; it is the placeholder too.',
  anatomy: ['root', 'box', 'attachments', 'input', 'toolbar', 'tools', 'counter', 'error', 'description'],
  variants: {},
  states: ['empty', 'filled', 'streaming', 'over the limit', 'invalid', 'disabled', 'focus-visible'],
  keyboard: [
    { key: 'Enter', action: 'Send. With submitOnEnter={false}: a new line' },
    { key: 'Shift+Enter', action: 'A new line' },
    { key: 'Ctrl+Enter / ⌘+Enter', action: 'Send, always' },
    { key: 'Enter during a composition', action: 'Belongs to the input method; nothing is sent' },
  ],
  aria: ['label for → textarea', 'aria-describedby = error, counter, description', 'focus returns to the text after Send and Stop'],
  direction: 'Each paragraph follows what is typed; the interface direction while there is no letter.',
  recipe,
  supportedContexts,
  limitations: [CHECKED, 'Not tried with a phone keyboard or a real input method', 'While a reply arrives Enter does nothing; the text stays in the box'],
  tests: ids(29, 30, 31, 32, 33, 34, 35, 36, 37),
}
