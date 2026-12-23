/**
 * The rule catalogue: every rule a grammar applies and every rule the checker enforces, as data.
 *
 * A rule has a stable id, the layer it belongs to, one sentence that states it in English and Arabic and,
 * when the checker can report it, how to fix a violation. Traces and violations refer to rules by id, so a
 * Studio page can show the sentence behind any placement. The Arabic wording is not editor-reviewed yet.
 */
import type { Bilingual } from '../errors'

export type RuleLayer = 'information-architecture' | 'interaction' | 'composition' | 'visual-hierarchy'

/**
 * `generic`: holds for every tree, checked by `checkExperience`. `composition`: applied by every grammar.
 * `hierarchy`: how emphasis is computed. `grammar`: one grammar's own rule. `task`: a constraint a task
 * declares. `equivalence`: what two trees of one task must share.
 */
export type RuleScope = 'generic' | 'composition' | 'hierarchy' | 'grammar' | 'task' | 'equivalence'

export interface Rule {
  readonly id: RuleId
  readonly scope: RuleScope
  /** The grammar a `grammar` rule belongs to; null otherwise. */
  readonly grammar: string | null
  readonly layer: RuleLayer
  readonly statement: Bilingual
  /** How to repair a violation; null for rules that only explain a placement. */
  readonly fix: Bilingual | null
}

type StaticRule = Omit<Rule, 'id' | 'grammar'>

const rule = (scope: RuleScope, layer: RuleLayer, en: string, ar: string, fixEn?: string, fixAr?: string): StaticRule => ({
  scope,
  layer,
  statement: { en, ar },
  fix: fixEn !== undefined && fixAr !== undefined ? { en: fixEn, ar: fixAr } : null,
})

const STATIC = {
  // ── generic invariants ─────────────────────────────────────────────────────────────────────────────────────
  'G-COMPLETE': rule(
    'generic',
    'composition',
    'Every information item and every action of the task is placed exactly once, and nothing else is placed.',
    'كل معلومة وكل إجراء في المهمة يوضع مرة واحدة فقط، ولا يوضع شيء من خارجها.',
    'Place the missing entry, remove the duplicate, or remove the slot that points at nothing.',
    'يوضع العنصر الناقص، أو يُحذف المكرَّر، أو تُحذف الخانة التي لا تشير إلى شيء.',
  ),
  'G-WELL-FORMED': rule(
    'generic',
    'composition',
    'The tree is well formed: known values, emphasis from 0 to 4, unique regions, positive whole ratios, persistent regions inside the layout and on-demand regions beside it.',
    'الشجرة سليمة البناء: قيم معروفة، ودرجة إبراز من 0 إلى 4، ومناطق غير مكرَّرة، ونِسَب صحيحة موجبة، والمناطق الدائمة داخل التخطيط والمناطق عند الطلب خارجه.',
    'Build trees with a grammar, or correct the value named in the message.',
    'تُبنى الشجرة بأحد أنماط التركيب، أو تُصحَّح القيمة المذكورة في الرسالة.',
  ),
  'G-CRITICAL-EMPHASIS': rule(
    'generic',
    'visual-hierarchy',
    'Critical information never goes below emphasis 3.',
    'المعلومة الحرجة لا تنزل درجة إبرازها عن 3.',
    'Raise its emphasis to 3 or 4, or lower its importance in the task if it is not critical.',
    'تُرفع درجة الإبراز إلى 3 أو 4، أو تُخفَّض أهمية المعلومة في المهمة إن لم تكن حرجة.',
  ),
  'G-CRITICAL-VISIBLE': rule(
    'generic',
    'interaction',
    'Critical information is always in view: in a persistent region, never one step away and never in overflow.',
    'المعلومة الحرجة ظاهرة دائمًا: في منطقة دائمة، لا على بُعد خطوة ولا في قائمة المزيد.',
    'Move it to a persistent region with reach always; the pinned summary exists for this.',
    'تُنقل إلى منطقة دائمة وتُجعل ظاهرة دائمًا؛ والملخَّص المثبَّت موجود لهذا الغرض.',
  ),
  'G-PRIMARY-UNIQUE': rule(
    'generic',
    'interaction',
    'The primary action is unique and always in view.',
    'الإجراء الأساسي واحد وظاهر دائمًا.',
    'Keep exactly one primary action, in a persistent region, with reach always.',
    'يُبقى إجراء أساسي واحد في منطقة دائمة وظاهرًا دائمًا.',
  ),
  'G-PRIMARY-HIGHEST': rule(
    'generic',
    'visual-hierarchy',
    'The primary action has the highest emphasis in its region, alone.',
    'للإجراء الأساسي أعلى درجة إبراز في منطقته، ولا يشاركه فيها شيء.',
    'Give the primary action emphasis 4 and cap its neighbours at 3.',
    'يُعطى الإجراء الأساسي الدرجة 4 ولا يتجاوز جيرانه الدرجة 3.',
  ),
  'G-DESTRUCTIVE-APART': rule(
    'generic',
    'interaction',
    'A destructive action is never adjacent to the primary action.',
    'الإجراء المُتلِف لا يجاور الإجراء الأساسي.',
    'Put another action or a separator between them, or move the destructive action one step away.',
    'يوضع بينهما إجراء آخر أو فاصل، أو يُبعد الإجراء المُتلِف خطوة.',
  ),
  'G-REACH-MONOTONE': rule(
    'generic',
    'interaction',
    'Among actions that are not destructive, a more important action is never harder to reach than a less important one.',
    'بين الإجراءات غير المُتلِفة، لا يكون الإجراء الأهم أبعد منالًا من الأقل أهمية.',
    'Bring the more important action closer, or move the less important one further away.',
    'يُقرَّب الإجراء الأهم أو يُبعد الأقل أهمية.',
  ),
  'G-LOGICAL-ONLY': rule(
    'generic',
    'composition',
    'The tree speaks only of logical start and end; physical sides never appear.',
    'الشجرة لا تعرف إلا البداية والنهاية المنطقيتين، ولا ترد فيها جهة فعلية.',
    'Use start and end; turn them into a physical side at render time with physicalSide().',
    'تُستعمل البداية والنهاية، وتُحوَّلان إلى جهة فعلية وقت العرض بالدالة physicalSide().',
  ),
  'G-STATES-PRESENTED': rule(
    'generic',
    'interaction',
    'Every state other than ready is presented in a persistent region.',
    'كل حالة غير حالة الجاهزية تُعرض في منطقة دائمة.',
    'Add a state placement that points at a persistent region of the tree.',
    'يُضاف موضع للحالة يشير إلى منطقة دائمة في الشجرة.',
  ),
  'G-ACCELERATOR-UNIQUE': rule(
    'generic',
    'interaction',
    'No two actions share an accelerator.',
    'لا يشترك إجراءان في اختصار واحد.',
    'Give one of them another shortcut intent or position.',
    'يُعطى أحدهما غرض اختصار أو موضعًا آخر.',
  ),

  // ── rules every grammar applies ────────────────────────────────────────────────────────────────────────────
  'C-FACET': rule(
    'composition',
    'information-architecture',
    'The facet of an item comes from its kind and relationships, by the decision table of analyseTask.',
    'دور المعلومة في المهمة يُستنتج من نوعها وعلاقاتها وفق جدول القرار في analyseTask.',
  ),
  'C-GROUP-FOLLOWS-LEAD': rule(
    'composition',
    'information-architecture',
    "Values, summaries and inputs of one group follow the group's lead into its region.",
    'القيم والملخَّصات وحقول الإدخال في المجموعة الواحدة تتبع قائد المجموعة إلى منطقته.',
  ),
  'C-FILTER-BEFORE-TARGET': rule(
    'composition',
    'composition',
    'A filter placed with its collection sits immediately before it.',
    'حقل التصفية الموضوع مع مجموعته يسبقها مباشرة.',
  ),
  'C-ORDER-SPEC': rule('composition', 'composition', 'Inside a region, information keeps the order of the task.', 'تحتفظ المعلومات داخل المنطقة بترتيبها في المهمة.'),
  'C-ACTION-ORDER': rule(
    'composition',
    'composition',
    'Among actions in view, destructive ones come first at the logical start, the primary one comes last at the logical end, and the rest sit between them, the more important nearer the primary; actions further away follow.',
    'في الإجراءات الظاهرة، تأتي المُتلِفة أولًا عند البداية المنطقية، ويأتي الأساسي آخرًا عند النهاية المنطقية، وما بينهما يقترب من الأساسي كلما زادت أهميته؛ ثم تليها الإجراءات الأبعد.',
  ),
  'C-SEPARATOR': rule(
    'composition',
    'composition',
    'When ordering alone would leave a destructive action next to the primary one, a separator goes between them.',
    'إذا لم يكفِ الترتيب لإبعاد إجراء مُتلِف عن الأساسي وُضع بينهما فاصل.',
  ),
  'C-DISCLOSURE-DISTANCE': rule(
    'composition',
    'interaction',
    'Information one importance level below the floor is one step away; two or more levels below, it goes to overflow.',
    'المعلومة التي تقل عن الحد بمستوى أهمية واحد تبعد خطوة، والتي تقل بمستويين أو أكثر تذهب إلى قائمة المزيد.',
  ),
  'C-ON-DEMAND-REACH': rule('composition', 'interaction', 'Whatever sits in an on-demand region is one step away at best.', 'ما يوضع في منطقة عند الطلب يبعد خطوة على الأقل.'),
  'C-WORKSPACE-STAYS': rule(
    'composition',
    'composition',
    'The workspace, the command bar, the status region and the pinned summary are persistent in every situation.',
    'مساحة العمل وشريط الأوامر وشريط الحالة والملخَّص المثبَّت مناطق دائمة في كل ظرف.',
    'Keep the workspace persistent; collapse the navigator, the summary or the inspector instead.',
    'تبقى مساحة العمل دائمة، ويُطوى بدلًا منها المتصفِّح أو الملخَّص أو لوحة التفاصيل.',
  ),
  'C-CONTENT-DIRECTION': rule(
    'composition',
    'composition',
    'Identifiers and phone numbers are isolated left-to-right, free text follows its first strong character, formatted values inherit; numbers align to the logical end of a table column.',
    'المعرِّفات وأرقام الهاتف تُعزل باتجاه الكتابة اللاتينية، والنص الحر يتبع أول حرف قوي الاتجاه فيه، والقيم المنسَّقة ترث الاتجاه؛ والأعداد تُحاذى إلى النهاية المنطقية لعمود الجدول.',
  ),
  'C-LAYOUT-PRUNE': rule(
    'composition',
    'composition',
    'Empty and on-demand regions leave the template; a stack or split left with one child becomes that child.',
    'المناطق الفارغة والمناطق عند الطلب تخرج من القالب، وما بقي له فرع واحد من الرصّات والتقسيمات يحل ذلك الفرع محله.',
  ),
  'C-STATE-FALLBACK': rule(
    'composition',
    'interaction',
    'A state whose target region is empty or not persistent is presented in the status region.',
    'الحالة التي تكون منطقتها المقصودة فارغة أو غير دائمة تُعرض في شريط الحالة.',
  ),
  'C-FOCUS-FIRST-INPUT': rule(
    'composition',
    'interaction',
    'Initial focus goes to the first filter in view or, failing that, to the first input or editable collection in view, in reading order.',
    'يبدأ التركيز عند أول حقل تصفية ظاهر، فإن لم يوجد فعند أول حقل إدخال أو مجموعة قابلة للتحرير ظاهرة، بترتيب القراءة.',
  ),

  // ── emphasis ───────────────────────────────────────────────────────────────────────────────────────────────
  'E-BASE': rule(
    'hierarchy',
    'visual-hierarchy',
    'Emphasis of information starts from importance: critical 4, primary 3, secondary 2, tertiary 1.',
    'تبدأ درجة إبراز المعلومة من أهميتها: الحرجة 4، والأساسية 3، والثانوية 2، والهامشية 1.',
  ),
  'E-STATIC-TERTIARY': rule('hierarchy', 'visual-hierarchy', 'Tertiary information that never changes is muted to 0.', 'المعلومة الهامشية التي لا تتغير تُخفَّض إلى 0.'),
  'E-ACTION-BASE': rule(
    'hierarchy',
    'visual-hierarchy',
    'Emphasis of an action starts from importance: primary 4, secondary 2, tertiary 1.',
    'تبدأ درجة إبراز الإجراء من أهميته: الأساسي 4، والثانوي 2، والهامشي 1.',
  ),
  'E-FREQUENCY': rule(
    'hierarchy',
    'visual-hierarchy',
    'A secondary or tertiary action taken every time gains one level and a rare one loses one; the result stays between 0 and 3.',
    'الإجراء الثانوي أو الهامشي الذي يُستعمل في كل مرة يرتفع درجة، والنادر ينخفض درجة، وتبقى النتيجة بين 0 و3.',
  ),
  'E-DESTRUCTIVE-CAP': rule(
    'hierarchy',
    'visual-hierarchy',
    'A destructive action other than the primary never goes above 2.',
    'الإجراء المُتلِف غير الأساسي لا تتجاوز درجة إبرازه 2.',
  ),

  // ── constraints a task declares ────────────────────────────────────────────────────────────────────────────
  'K-ALWAYS-VISIBLE': rule(
    'task',
    'interaction',
    'The task requires this item to be in view at all times in the listed states.',
    'تشترط المهمة أن تبقى هذه المعلومة ظاهرة دائمًا في الحالات المذكورة.',
    'Keep the item in a persistent region with reach always, and do not hide it in those states.',
    'تبقى المعلومة في منطقة دائمة وظاهرة دائمًا، ولا تُخفى في تلك الحالات.',
  ),
  'K-ACTION-REACH': rule(
    'task',
    'interaction',
    'The task limits how far away this action may be.',
    'تحدد المهمة أقصى بُعد مسموح لهذا الإجراء.',
    'Bring the action within the required reach, or choose a grammar or a situation that does.',
    'يُقرَّب الإجراء إلى الحد المطلوب، أو يُختار نمط تركيب أو ظرف يحقق ذلك.',
  ),
  'K-TOGETHER': rule(
    'task',
    'information-architecture',
    'The task requires these items to share one region.',
    'تشترط المهمة أن تجتمع هذه المعلومات في منطقة واحدة.',
    'Place them in the same region; giving them one group and the same importance makes grammars keep them together.',
    'توضع في المنطقة نفسها؛ وجمعها في مجموعة واحدة بأهمية واحدة يجعل أنماط التركيب تُبقيها معًا.',
  ),
  'K-BEFORE': rule(
    'task',
    'information-architecture',
    'The task requires the first item to come before the second in reading order when both are in view.',
    'تشترط المهمة أن تسبق المعلومة الأولى الثانية في ترتيب القراءة ما دامتا ظاهرتين.',
    'Reorder them, or reorder the information list of the task.',
    'يُعاد ترتيبهما، أو يُعاد ترتيب قائمة المعلومات في المهمة.',
  ),
  'K-NOT-ADJACENT': rule(
    'task',
    'interaction',
    'The task forbids these two actions from being next to each other.',
    'تمنع المهمة تجاور هذين الإجراءين.',
    'Put another action or a separator between them.',
    'يوضع بينهما إجراء آخر أو فاصل.',
  ),
  'K-MIN-EMPHASIS': rule(
    'task',
    'visual-hierarchy',
    'The task sets a minimum emphasis for this item.',
    'تحدد المهمة حدًّا أدنى لدرجة إبراز هذه المعلومة.',
    "Raise the emphasis, or raise the item's importance in the task.",
    'تُرفع درجة الإبراز، أو تُرفع أهمية المعلومة في المهمة.',
  ),
  'K-ACTION-AVAILABILITY': rule(
    'task',
    'interaction',
    "The task states whether this action is available in this state, and the state's own list disagrees.",
    'تنص المهمة على إتاحة هذا الإجراء أو منعه في هذه الحالة، وقائمة الحالة تخالف ذلك.',
    "Add the action to the state's unavailableActions, or remove it, to match the constraint.",
    'يُضاف الإجراء إلى unavailableActions في الحالة أو يُحذف منها ليوافق القيد.',
  ),

  // ── equivalence of two trees ───────────────────────────────────────────────────────────────────────────────
  'Q-SAME-TASK': rule(
    'equivalence',
    'information-architecture',
    'Both trees compose the same task at the same version.',
    'الشجرتان تركيبان للمهمة نفسها بالإصدار نفسه.',
    'Compose both trees from the task you pass to checkEquivalence.',
    'تُركَّب الشجرتان من المهمة نفسها الممرَّرة إلى checkEquivalence.',
  ),
  'Q-INFORMATION': rule(
    'equivalence',
    'information-architecture',
    'The same information is reachable in both trees.',
    'المعلومات نفسها يمكن الوصول إليها في الشجرتين.',
    'Place the missing item in the tree that lacks it; it may be further away, but it must exist.',
    'توضع المعلومة الناقصة في الشجرة التي تخلو منها؛ يجوز أن تكون أبعد، لكن يجب أن توجد.',
  ),
  'Q-ACTIONS': rule(
    'equivalence',
    'interaction',
    'The same actions are available in both trees.',
    'الإجراءات نفسها متاحة في الشجرتين.',
    'Place the missing action in the tree that lacks it.',
    'يوضع الإجراء الناقص في الشجرة التي تخلو منه.',
  ),
  'Q-PRIMARY': rule(
    'equivalence',
    'interaction',
    'Both trees have the same primary action, in view.',
    'للشجرتين الإجراء الأساسي نفسه، وهو ظاهر فيهما.',
    "Give the task's primary action the highest action emphasis and reach always in both trees.",
    'يُعطى الإجراء الأساسي في المهمة أعلى درجة إبراز بين الإجراءات ويُجعل ظاهرًا دائمًا في الشجرتين.',
  ),
  'Q-CRITICAL': rule(
    'equivalence',
    'interaction',
    'Every critical item is in view in both trees.',
    'كل معلومة حرجة ظاهرة في الشجرتين.',
    'Move the critical item to a persistent region with reach always.',
    'تُنقل المعلومة الحرجة إلى منطقة دائمة وتُجعل ظاهرة دائمًا.',
  ),
} as const satisfies Record<string, StaticRule>

export type StaticRuleId = keyof typeof STATIC

/** The rules a grammar states about itself. Each profile gives one sentence per key. */
export const GRAMMAR_RULE_KEYS = ['REGIONS', 'PRESENCE', 'LAYOUT', 'COLLECTIONS', 'DISCLOSURE', 'ACTIONS', 'ACCELERATORS', 'FOCUS', 'STATES'] as const
export type GrammarRuleKey = (typeof GRAMMAR_RULE_KEYS)[number]
export type GrammarRuleId = `${string}-${GrammarRuleKey}`

export type RuleId = StaticRuleId | GrammarRuleId

const GRAMMAR_RULE_LAYER: Readonly<Record<GrammarRuleKey, RuleLayer>> = {
  REGIONS: 'composition',
  PRESENCE: 'composition',
  LAYOUT: 'composition',
  COLLECTIONS: 'composition',
  DISCLOSURE: 'interaction',
  ACTIONS: 'interaction',
  ACCELERATORS: 'interaction',
  FOCUS: 'interaction',
  STATES: 'interaction',
}

/** How to repair a tree that breaks what a grammar claims about itself. */
const GRAMMAR_RULE_FIX: Readonly<Partial<Record<GrammarRuleKey, Bilingual>>> = {
  LAYOUT: {
    en: 'Compose the tree with this grammar instead of editing it, or record another grammar id on the tree.',
    ar: 'تُركَّب الشجرة بهذا النمط بدل تعديلها يدويًّا، أو يُسجَّل عليها معرِّف نمط آخر.',
  },
  COLLECTIONS: {
    en: 'Use an arrangement this grammar allows for collections, or record another grammar id on the tree.',
    ar: 'يُستعمل ترتيب يجيزه هذا النمط للمجموعات، أو يُسجَّل على الشجرة معرِّف نمط آخر.',
  },
  ACTIONS: {
    en: 'Move the destructive action one step away, as this grammar requires.',
    ar: 'يُبعد الإجراء المُتلِف خطوة كما يشترط هذا النمط.',
  },
  ACCELERATORS: {
    en: 'Give the action an accelerator: a shortcut intent in the task, or a position.',
    ar: 'يُعطى الإجراء اختصارًا: غرض اختصار في المهمة أو موضعًا مرقَّمًا.',
  },
}

/** All rules that do not depend on a grammar, by id. */
export const STATIC_RULES: Readonly<Record<StaticRuleId, Rule>> = Object.freeze(
  Object.fromEntries(Object.entries(STATIC).map(([id, value]) => [id, Object.freeze({ id: id as StaticRuleId, grammar: null, ...value })])) as Record<StaticRuleId, Rule>,
)

export function grammarRuleId(prefix: string, key: GrammarRuleKey): GrammarRuleId {
  return `${prefix}-${key}`
}

/** The rules of one grammar, built from the sentences its profile carries. */
export function rulesOfGrammar(grammar: { readonly id: string; readonly prefix: string; readonly statements: Readonly<Record<GrammarRuleKey, Bilingual>> }): Rule[] {
  return GRAMMAR_RULE_KEYS.map((key) => ({
    id: grammarRuleId(grammar.prefix, key),
    scope: 'grammar' as const,
    grammar: grammar.id,
    layer: GRAMMAR_RULE_LAYER[key],
    statement: grammar.statements[key],
    fix: GRAMMAR_RULE_FIX[key] ?? null,
  }))
}
