import type { RegionKey } from '@hayzo/experience'

/** Strings of <Experience> itself. The names of items, actions and states come from the task's message codes. */
export interface ExperienceLabels {
  /** Accessible names of the regions. */
  regions: Readonly<Record<RegionKey, string>>
  /** Menu of the actions one step away. A single one is named by its own label. */
  otherActions: string
  /** Menu and disclosure of what is in overflow. */
  more: string
  /** Disclosure of the information one step away in a region. */
  detailsOf: (region: string) => string
  /** Button that shows the remaining fields of one entry. */
  entryDetails: (entry: string) => string
  entryFallback: (position: string) => string
  emptyCollection: string
  noMatches: string
  noValue: string
  yes: string
  no: string
  /** Next to a value that may be out of date in the current state. */
  stale: string
  confirmTitle: (action: string) => string
  confirmBody: string
  confirmDestructive: string
  /** Leaves a question without acting. Never «إلغاء»: an action may itself be called «إلغاء الطلب». */
  goBack: string
  /** A button whose action asks for a second press in place. */
  pressAgain: (action: string) => string
  blockingTitle: string
  dismiss: string
}

export const EXPERIENCE_LABELS: { readonly ar: ExperienceLabels; readonly en: ExperienceLabels } = {
  ar: {
    regions: {
      status: 'الحالة',
      'command-bar': 'الإجراءات',
      navigator: 'الاختيار',
      'navigator.lookup': 'الاختيار من القائمة',
      workspace: 'مساحة العمل',
      summary: 'الملخص',
      'summary.pinned': 'أهم المعلومات',
      inspector: 'التفاصيل',
    },
    otherActions: 'إجراءات أخرى',
    more: 'المزيد',
    detailsOf: (region) => `تفاصيل أكثر: ${region}`,
    entryDetails: (entry) => `تفاصيل ${entry}`,
    entryFallback: (position) => `البند ${position}`,
    emptyCollection: 'لا توجد بيانات بعد.',
    noMatches: 'لا توجد نتائج مطابقة.',
    noValue: 'لا توجد قيمة',
    yes: 'نعم',
    no: 'لا',
    stale: 'قد لا يكون محدَّثًا',
    confirmTitle: (action) => `تأكيد: ${action}`,
    confirmBody: 'لن يُنفَّذ الإجراء إلا بعد التأكيد.',
    confirmDestructive: 'لا يمكن التراجع عن هذا الإجراء بعد تنفيذه.',
    goBack: 'رجوع',
    pressAgain: (action) => `ضغطة ثانية للتأكيد: ${action}`,
    blockingTitle: 'تنبيه',
    dismiss: 'متابعة',
  },
  en: {
    regions: {
      status: 'Status',
      'command-bar': 'Actions',
      navigator: 'Selection',
      'navigator.lookup': 'Pick from the list',
      workspace: 'Workspace',
      summary: 'Summary',
      'summary.pinned': 'Key information',
      inspector: 'Details',
    },
    otherActions: 'Other actions',
    more: 'More',
    detailsOf: (region) => `More details: ${region}`,
    entryDetails: (entry) => `Details of ${entry}`,
    entryFallback: (position) => `Entry ${position}`,
    emptyCollection: 'Nothing here yet.',
    noMatches: 'No matching results.',
    noValue: 'No value',
    yes: 'Yes',
    no: 'No',
    stale: 'May be out of date',
    confirmTitle: (action) => `Confirm: ${action}`,
    confirmBody: 'Nothing happens until you confirm.',
    confirmDestructive: 'This action cannot be undone.',
    goBack: 'Go back',
    pressAgain: (action) => `Press again to confirm: ${action}`,
    blockingTitle: 'Attention',
    dismiss: 'Continue',
  },
}
