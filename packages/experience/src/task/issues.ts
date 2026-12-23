/** The findings `validateTask` can report: a stable code, what is wrong and the fix, in both languages. */
import { fill, isolate, type Bilingual, type Issue } from '../errors'

interface IssueText {
  readonly en: readonly [message: string, fix: string]
  readonly ar: readonly [message: string, fix: string]
}

export const TASK_ISSUE_TEXT = {
  'task.shape': {
    en: ['{path} must be {expected}.', 'Pass a task spec object; see the README of @hayzo/experience/task for the shape.'],
    ar: ['القيمة في {path} يجب أن تكون {expected}.', 'يُمرَّر وصف المهمة كائنًا بالشكل المبيَّن في دليل الوحدة.'],
  },
  'task.unknown-field': {
    en: ['{path} is not a field of a task spec.', 'Remove it or correct its spelling; a misspelt optional field would otherwise be ignored. Fields allowed here: {allowed}.'],
    ar: ['الحقل {path} ليس من حقول وصف المهمة.', 'يُحذف الحقل أو يُصحَّح إملاؤه، وإلا أُهمل الحقل الاختياري المكتوب خطأً. الحقول المقبولة هنا: {allowed}.'],
  },
  'task.empty': {
    en: ['{path} is empty.', 'A task needs at least one information item, one action and one state.'],
    ar: ['القائمة {path} فارغة.', 'تحتاج المهمة إلى معلومة واحدة وإجراء واحد وحالة واحدة على الأقل.'],
  },
  'task.id': {
    en: ['{path} is {value}, which is not a valid id.', 'Use lower-case words joined by hyphens (order-lines); a task id adds dots (pos.checkout).'],
    ar: ['المعرِّف {value} في {path} غير صالح.', 'يُكتب المعرِّف بحروف لاتينية صغيرة تفصلها شَرطة، مثل order-lines، ويُضاف إلى معرِّف المهمة نقطة، مثل pos.checkout.'],
  },
  'task.version': {
    en: ['{path} is {value}, which is not a version.', 'Use major.minor.patch, for example 0.1.0.'],
    ar: ['القيمة {value} في {path} ليست رقم إصدار.', 'يُكتب الإصدار على صورة ثلاثة أعداد تفصلها نقطتان، مثل 0.1.0.'],
  },
  'task.label': {
    en: ['{path} is {value}, which is display text or malformed; labels are message codes.', 'Put the Arabic and English text in a message catalogue and write its code here, for example pos.checkout.total.'],
    ar: ['القيمة {value} في {path} نص معروض أو رمز غير صالح، والتسميات هنا رموز رسائل.', 'يوضع النص العربي والإنجليزي في فهرس الرسائل ويُكتب هنا رمزه، مثل pos.checkout.total.'],
  },
  'task.value': {
    en: ['{path} is {value}.', 'Use one of: {allowed}.'],
    ar: ['القيمة {value} في {path} غير مقبولة.', 'القيم المقبولة: {allowed}.'],
  },
  'task.duplicate-id': {
    en: ['{path} repeats the id {value}.', 'Give every information item, action, field, state and constraint its own id; items and actions share one namespace.'],
    ar: ['المعرِّف {value} مكرَّر في {path}.', 'يأخذ كل عنصر معرِّفًا خاصًّا به، والمعلومات والإجراءات تتشاركان فضاء أسماء واحدًا.'],
  },
  'task.unknown-reference': {
    en: ['{path} refers to {value}, which is not {expected} of this task.', 'Fix the id or add the missing entry.'],
    ar: ['يشير {path} إلى {value}، وهو ليس {expected} في هذه المهمة.', 'يُصحَّح المعرِّف أو يُضاف العنصر الناقص.'],
  },
  'task.self-reference': {
    en: ['{path} refers to its own item {value}.', 'Remove the reference; an item cannot depend on, summarise or feed itself.'],
    ar: ['يشير {path} إلى العنصر نفسه {value}.', 'تُحذف الإشارة؛ فلا يعتمد العنصر على نفسه ولا يلخِّصها ولا يغذِّيها.'],
  },
  'task.dependency-cycle': {
    en: ['dependsOn forms a cycle: {value}.', 'Break the cycle; dependencies must lead back to items that depend on nothing.'],
    ar: ['علاقة الاعتماد تشكِّل حلقة: {value}.', 'تُكسر الحلقة؛ فسلسلة الاعتماد يجب أن تنتهي عند عناصر لا تعتمد على شيء.'],
  },
  'task.summary-sources': {
    en: ['{path} is a summary that summarises nothing.', 'List the items it is computed from in summarises, or change its kind to value.'],
    ar: ['العنصر في {path} ملخَّص لا يلخِّص شيئًا.', 'تُذكر في summarises العناصر التي يُحسب منها، أو يُغيَّر نوعه إلى value.'],
  },
  'task.collection-only': {
    en: ['{path} is only allowed on a collection (and feeds must point at collections).', 'Remove it, or change the kind to collection.'],
    ar: ['الحقل {path} لا يُقبل إلا في المجموعات، ولا يشير feeds إلا إلى مجموعات.', 'يُحذف الحقل أو يُغيَّر النوع إلى collection.'],
  },
  'task.input-only': {
    en: ['{path} is only allowed on an input.', 'Remove capture, or change the kind to input.'],
    ar: ['الحقل {path} لا يُقبل إلا في حقول الإدخال.', 'يُحذف capture أو يُغيَّر النوع إلى input.'],
  },
  'task.cardinality': {
    en: ['{path} is {value}.', 'typical must be a positive integer and max, when given, an integer not below typical.'],
    ar: ['القيمة {value} في {path} غير مقبولة.', 'يجب أن يكون typical عددًا صحيحًا موجبًا، وألّا يقل max عنه إن ذُكر.'],
  },
  'task.primary-action': {
    en: ['The task has {value} primary actions.', 'Mark exactly one action as primary: the one that completes the task. Make the others secondary.'],
    ar: ['عدد الإجراءات الأساسية في المهمة {value}.', 'يُجعل إجراء واحد فقط أساسيًّا، وهو الذي يُتم المهمة، وتُجعل البقية ثانوية.'],
  },
  'task.intent-action': {
    en: ['intent.completedBy is {value}, which is not the primary action.', 'Point completedBy at the primary action, or make that action primary.'],
    ar: ['القيمة {value} في intent.completedBy ليست الإجراء الأساسي.', 'يشير completedBy إلى الإجراء الأساسي، أو يُجعل ذلك الإجراء أساسيًّا.'],
  },
  'task.destructive-unconfirmed': {
    en: ['{path} is destructive and has no confirmation.', 'Set confirmation to inline or explicit; if the action can be undone, its risk is reversible.'],
    ar: ['الإجراء في {path} مُتلِف ولا تأكيد له.', 'يُضبط confirmation على inline أو explicit؛ وإن أمكن التراجع عن الإجراء فخطورته reversible.'],
  },
  'task.shortcut-duplicate': {
    en: ['{path} reuses the shortcut intent {value}.', 'Give each action its own shortcut intent, or leave it out.'],
    ar: ['غرض الاختصار {value} مكرَّر في {path}.', 'يأخذ كل إجراء غرض اختصار خاصًّا به، أو يُترك بلا اختصار.'],
  },
  'task.initial-state': {
    en: ['initial is {value}, which is not a state of this task.', 'Set initial to the id of the state the task opens in.'],
    ar: ['القيمة {value} في initial ليست حالة من حالات المهمة.', 'يُضبط initial على معرِّف الحالة التي تبدأ بها المهمة.'],
  },
  'task.unreachable-state': {
    en: ['The state {value} cannot be reached from the initial state.', 'Add a transition that leads to it, or remove the state.'],
    ar: ['لا يمكن الوصول إلى الحالة {value} من الحالة الأولى.', 'يُضاف انتقال يؤدي إليها أو تُحذف الحالة.'],
  },
  'task.constraint': {
    en: ['{path} is not a usable constraint: {value}.', 'See the constraint kinds in the README of @hayzo/experience/task.'],
    ar: ['القيد في {path} غير صالح: {value}.', 'تُراجع أنواع القيود في دليل الوحدة.'],
  },
} as const satisfies Record<string, IssueText>

export type TaskIssueCode = keyof typeof TASK_ISSUE_TEXT
export type TaskIssue = Issue<TaskIssueCode>

type IssueParam = string | number | Bilingual

export function taskIssue(code: TaskIssueCode, path: string, params: Readonly<Record<string, IssueParam>> = {}): TaskIssue {
  const text: IssueText = TASK_ISSUE_TEXT[code]
  const en: Record<string, string | number> = { path }
  const ar: Record<string, string | number> = { path: isolate(path) }
  for (const [name, value] of Object.entries(params)) {
    // A bilingual parameter is a phrase in each language; anything else is an identifier, isolated in Arabic.
    en[name] = typeof value === 'object' ? value.en : value
    ar[name] = typeof value === 'object' ? value.ar : isolate(value)
  }
  return {
    code,
    path,
    message: fill(text.en[0], en),
    fix: fill(text.en[1], en),
    ar: { message: fill(text.ar[0], ar), fix: fill(text.ar[1], ar) },
  }
}
