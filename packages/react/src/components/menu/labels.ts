/** Internal strings of the menus. Override any of them through `labels`. */
export const MENU_LABELS = {
  ar: { empty: 'لا توجد إجراءات متاحة', contextHint: 'لفتح قائمة الإجراءات اضغط Shift+F10' },
  en: { empty: 'No actions available', contextHint: 'Press Shift+F10 to open the actions menu' },
} as const

export type MenuLabels = { [K in keyof (typeof MENU_LABELS)['ar']]: string }
