export interface ChatLabels {
  /** Author names when a message has none. */
  user: string
  assistant: string
  system: string
  writing: string
  failed: string
  copy: string
  copyCode: string
  copyMessage: string
  copied: string
  copyFailed: string
  /** Under a code block that holds invisible characters. */
  hiddenCharacters: string
  code: string
  table: string
  newTab: string
  messageActions: string
  thread: string
  jump: string
}

export const CHAT_LABELS: { readonly ar: ChatLabels; readonly en: ChatLabels } = {
  ar: {
    user: 'أنت',
    assistant: 'المساعد',
    system: 'النظام',
    writing: 'يكتب الرد',
    failed: 'انقطع الرد قبل أن يكتمل.',
    copy: 'نسخ',
    copyCode: 'نسخ الشيفرة',
    copyMessage: 'نسخ الرسالة',
    copied: 'نُسخ',
    copyFailed: 'تعذّر النسخ',
    hiddenCharacters: 'في الشيفرة محارف مخفية قد تغيّر ترتيب ما تراه. كُشفت هنا، وتُحذف عند النسخ.',
    code: 'مقطع شيفرة',
    table: 'جدول',
    newTab: 'يُفتح في لسان جديد',
    messageActions: 'إجراءات الرسالة',
    thread: 'المحادثة',
    jump: 'آخر الرسائل',
  },
  en: {
    user: 'You',
    assistant: 'Assistant',
    system: 'System',
    writing: 'Writing a reply',
    failed: 'The reply stopped before it was complete.',
    copy: 'Copy',
    copyCode: 'Copy code',
    copyMessage: 'Copy message',
    copied: 'Copied',
    copyFailed: 'Could not copy',
    hiddenCharacters: 'This code holds hidden characters that can change the order of what you see. They are shown here and left out when copied.',
    code: 'Code block',
    table: 'Table',
    newTab: 'opens in a new tab',
    messageActions: 'Message actions',
    thread: 'Conversation',
    jump: 'Latest messages',
  },
}
