/**
 * The three shipped grammars, as data. Every number and table below is read by `composeWith`; the sentences
 * in `statements` say the same thing in words and are what `explain` shows.
 */
import { ExperienceError, deepFreeze, show, type Issue } from '../errors'
import { GRAMMAR_RULE_KEYS, rulesOfGrammar, STATIC_RULES, type Rule, type RuleId } from '../rules'
import { FACETS, IMPORTANCES } from '../task'
import {
  DENSITIES,
  DIRECTIONS,
  EXPERTISES,
  GRAMMAR_CLAIMS,
  INPUT_MODALITIES,
  REGION_KEYS,
  VIEWPORTS,
  type GrammarProfile,
  type LayoutTemplate,
  type RegionKey,
} from './types'

const RESERVED_PREFIXES = ['G', 'C', 'E', 'K', 'Q']
/** The prefixes of the shipped grammars. A derived grammar takes another one, or its rule ids would name theirs. */
const SHIPPED_PREFIXES: Readonly<Record<string, string>> = { 'operator-dense': 'D', 'touch-guided': 'T', 'balanced-responsive': 'B' }
const TEMPLATE_KEYS = REGION_KEYS.filter((key) => key !== 'navigator.lookup')
const COLLAPSIBLE = ['navigator', 'summary', 'inspector'] as const
const ARRANGEMENTS = ['grid', 'list', 'table'] as const
const PRESENTATIONS = ['placeholder', 'banner', 'inline', 'blocking'] as const
const STATE_KINDS_PRESENTED = ['empty', 'loading', 'error', 'offline', 'partial'] as const

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isOneOf = (value: unknown, allowed: readonly string[]): boolean => typeof value === 'string' && allowed.includes(value)
/** A list of allowed values with no repeats. */
const isListOf = (value: unknown, allowed: readonly string[]): value is string[] => Array.isArray(value) && value.every((entry) => isOneOf(entry, allowed)) && new Set(value).size === value.length

/** True when the template can be walked: region keys nested in `{ stack: [...] }` and `{ split: { start, end }, ratio: [a, b] }`. */
function isTemplate(template: unknown): template is LayoutTemplate {
  if (typeof template === 'string') return (REGION_KEYS as readonly string[]).includes(template)
  if (!isRecord(template)) return false
  if (Array.isArray(template.stack)) return template.stack.every(isTemplate)
  return isRecord(template.split) && isTemplate(template.split.start) && isTemplate(template.split.end) && Array.isArray(template.ratio) && template.ratio.length === 2
}

function templateKeys(template: LayoutTemplate, into: RegionKey[] = []): RegionKey[] {
  if (typeof template === 'string') into.push(template)
  else if ('stack' in template) template.stack.forEach((child) => templateKeys(child, into))
  else {
    templateKeys(template.split.start, into)
    templateKeys(template.split.end, into)
  }
  return into
}

function templateRatios(template: LayoutTemplate, into: number[] = []): number[] {
  if (typeof template === 'string') return into
  if ('stack' in template) template.stack.forEach((child) => templateRatios(child, into))
  else {
    into.push(...template.ratio)
    templateRatios(template.split.start, into)
    templateRatios(template.split.end, into)
  }
  return into
}

/**
 * Validates a grammar profile and returns a frozen copy. Use it to derive a grammar from a shipped one:
 * `defineGrammar({ ...BALANCED_RESPONSIVE, id: 'my-erp', prefix: 'M', collections: { … } })`.
 *
 * @throws ExperienceError `invalid-grammar`, with every finding in `issues`.
 */
export function defineGrammar(profile: GrammarProfile): GrammarProfile {
  const issues: Issue[] = []
  const add = (code: string, path: string, message: string, fix: string, arMessage: string, arFix: string) =>
    void issues.push({ code, path, message, fix, ar: { message: arMessage, fix: arFix } })
  const fail = (): never => {
    const first = issues[0] as Issue
    throw new ExperienceError('invalid-grammar', issues, { message: `${first.path}: ${first.message}`, fix: first.fix }, { message: first.ar.message, fix: first.ar.fix })
  }

  if (!isRecord(profile)) {
    add('grammar.shape', 'profile', `The profile is ${show(profile)}.`, 'Pass a grammar profile object; the easiest start is a copy of a shipped one, for example { ...BALANCED_RESPONSIVE, id, prefix }.', 'وصف نمط التركيب ليس كائنًا.', 'يُمرَّر كائن يصف النمط، وأسهل بداية نسخة من نمط جاهز مع معرِّف وبادئة جديدين.')
    return fail()
  }
  if (typeof profile.id !== 'string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(profile.id)) {
    add('grammar.id', 'id', `id is ${show(profile.id)}.`, 'Use lower-case words joined by hyphens, for example my-erp.', 'معرِّف نمط التركيب غير صالح.', 'يُكتب بحروف لاتينية صغيرة تفصلها شَرطة، مثل my-erp.')
  }
  if (typeof profile.prefix !== 'string' || !/^[A-Z]{1,3}$/.test(profile.prefix) || RESERVED_PREFIXES.includes(profile.prefix)) {
    add(
      'grammar.prefix',
      'prefix',
      `prefix is ${show(profile.prefix)}.`,
      `Use one to three capital letters other than ${RESERVED_PREFIXES.join(', ')}, which name the shared rule families.`,
      'بادئة نمط التركيب غير صالحة.',
      `تُكتب بحرف إلى ثلاثة أحرف لاتينية كبيرة غير ${RESERVED_PREFIXES.join(' و')}، فهذه أسماء عائلات القواعد المشتركة.`,
    )
  } else {
    const owner = Object.keys(SHIPPED_PREFIXES).find((id) => SHIPPED_PREFIXES[id] === profile.prefix)
    if (owner !== undefined && owner !== profile.id) {
      add(
        'grammar.prefix',
        'prefix',
        `prefix is "${profile.prefix}", the prefix of the shipped grammar ${owner}.`,
        `Give a derived grammar its own prefix (for example M), so that its rule ids and sentences are not taken for those of ${owner}.`,
        `البادئة \u2068${profile.prefix}\u2069 هي بادئة النمط الجاهز \u2068${owner}\u2069.`,
        `يأخذ النمط المشتق بادئة خاصة به، مثل M، حتى لا تُنسب معرِّفات قواعده وجملها إلى النمط \u2068${owner}\u2069.`,
      )
    }
  }
  for (const viewport of VIEWPORTS) {
    const template: unknown = profile.layout?.[viewport]
    if (template === undefined) continue
    if (!isTemplate(template)) {
      add(
        'grammar.template',
        `layout.${viewport}`,
        `The ${viewport} template is not a layout template.`,
        "Write region keys nested in { stack: [...] } and { split: { start, end }, ratio: [2, 1] }; a region key is one of the tree's region ids.",
        `قالب النافذة \u2068${viewport}\u2069 ليس قالب تخطيط.`,
        'يُكتب القالب من معرِّفات المناطق داخل { stack: [...] } و{ split: { start, end }, ratio: [2, 1] }.',
      )
      continue
    }
    const keys = templateKeys(template)
    for (const key of TEMPLATE_KEYS) {
      const count = keys.filter((k) => k === key).length
      if (count !== 1) {
        add(
          'grammar.template',
          `layout.${viewport}`,
          `The ${viewport} template mentions the region ${key} ${count} times.`,
          `Mention every region except navigator.lookup exactly once; regions that are empty or on demand are pruned when composing.`,
          `قالب النافذة \u2068${viewport}\u2069 يذكر المنطقة \u2068${key}\u2069 عدد \u2068${count}\u2069 من المرات.`,
          'تُذكر كل منطقة ما عدا navigator.lookup مرة واحدة فقط؛ والمناطق الفارغة أو التي عند الطلب تُحذف عند التركيب.',
        )
      }
    }
    if (keys.includes('navigator.lookup') || templateRatios(template).some((n) => !Number.isInteger(n) || n < 1)) {
      add(
        'grammar.template',
        `layout.${viewport}`,
        `The ${viewport} template places navigator.lookup or has a ratio that is not a positive whole number.`,
        'Leave navigator.lookup out (it is always on demand) and write ratios as small positive integers, for example [2, 1].',
        `قالب النافذة \u2068${viewport}\u2069 يضع navigator.lookup أو فيه نسبة ليست عددًا صحيحًا موجبًا.`,
        'تُترك navigator.lookup خارج القالب لأنها عند الطلب دائمًا، وتُكتب النِّسَب أعدادًا صحيحة موجبة صغيرة، مثل [2, 1].',
      )
    }
  }
  const value = (ok: boolean, path: string, allowed: string) => {
    if (!ok) add('grammar.value', path, `${path} is missing or not allowed.`, `Use ${allowed}.`, `القيمة في \u2068${path}\u2069 ناقصة أو غير مقبولة.`, `القيم المقبولة: \u2068${allowed}\u2069.`)
  }
  const count = (n: unknown): boolean => typeof n === 'number' && Number.isInteger(n) && n >= 0
  value(DENSITIES.includes(profile.defaults?.density), 'defaults.density', DENSITIES.join(', '))
  value(INPUT_MODALITIES.includes(profile.defaults?.inputModality), 'defaults.inputModality', INPUT_MODALITIES.join(', '))
  value(VIEWPORTS.includes(profile.defaults?.viewport), 'defaults.viewport', VIEWPORTS.join(', '))
  value(DIRECTIONS.includes(profile.defaults?.direction), 'defaults.direction', DIRECTIONS.join(', '))
  value(EXPERTISES.includes(profile.defaults?.expertise), 'defaults.expertise', EXPERTISES.join(', '))
  for (const facet of FACETS) value(profile.regions?.[facet] === 'with-target' ? facet === 'filter' : REGION_KEYS.includes(profile.regions?.[facet] as RegionKey) && profile.regions?.[facet] !== ('summary.pinned' as string), `regions.${facet}`, 'a region key (with-target for filter only)')
  for (const viewport of VIEWPORTS) {
    value(profile.layout?.[viewport] !== undefined, `layout.${viewport}`, 'a layout template')
    value(count(profile.presence?.budget?.[viewport]), `presence.budget.${viewport}`, 'a whole number, 0 or more')
    value(count(profile.actions?.budget?.[viewport]) && (profile.actions?.budget?.[viewport] ?? 0) >= 1, `actions.budget.${viewport}`, 'a whole number, 1 or more')
    value(['grid', 'list', 'table'].includes(profile.collections?.large?.[viewport]), `collections.large.${viewport}`, 'grid, list, table')
  }
  value(count(profile.collections?.threshold), 'collections.threshold', 'a whole number, 0 or more')
  for (const arrangement of ['grid', 'list', 'table'] as const) value(IMPORTANCES.includes(profile.collections?.fieldFloor?.[arrangement]), `collections.fieldFloor.${arrangement}`, IMPORTANCES.join(', '))
  for (const key of GRAMMAR_RULE_KEYS) value(typeof profile.statements?.[key]?.en === 'string' && typeof profile.statements?.[key]?.ar === 'string', `statements.${key}`, 'a sentence in English and Arabic')
  value(isListOf(profile.claims, GRAMMAR_CLAIMS), 'claims', `a list of ${GRAMMAR_CLAIMS.join(', ')}; an empty list claims nothing`)

  // Everything composeWith reads. A profile that passes here composes without throwing and without breaking a generic rule.
  const p: Record<string, any> = profile
  value(typeof p.version === 'string' && /^\d+\.\d+\.\d+$/.test(p.version), 'version', 'major.minor.patch, for example 0.1.0')
  for (const key of ['name', 'summary'] as const) value(typeof p[key]?.en === 'string' && typeof p[key]?.ar === 'string', key, 'text in English and Arabic: { en, ar }')
  value(isOneOf(p.commandBarAxis, ['block', 'inline']), 'commandBarAxis', 'block, inline')
  value(isListOf(p.presence?.keepOrder, COLLAPSIBLE), 'presence.keepOrder', `${COLLAPSIBLE.join(', ')}, each at most once`)
  value(isListOf(p.presence?.alwaysOnDemand, COLLAPSIBLE) && p.presence.alwaysOnDemand.every((key: string) => Array.isArray(p.presence?.keepOrder) && p.presence.keepOrder.includes(key)), 'presence.alwaysOnDemand', 'regions that presence.keepOrder also lists')
  value(isOneOf(p.collections?.small, ARRANGEMENTS), 'collections.small', ARRANGEMENTS.join(', '))
  value(p.collections?.fieldsForLarge === null || count(p.collections?.fieldsForLarge), 'collections.fieldsForLarge', 'a whole number, 0 or more, or null to turn the rule off')
  value(isRecord(p.disclosure), 'disclosure', 'an object with byViewport and byExpertise')
  value(p.disclosure?.byViewport === null || VIEWPORTS.every((viewport) => isOneOf(p.disclosure?.byViewport?.[viewport], IMPORTANCES)), 'disclosure.byViewport', `null, or one of ${IMPORTANCES.join(', ')} for each of ${VIEWPORTS.join(', ')}`)
  value(p.disclosure?.byExpertise === null || EXPERTISES.every((expertise) => isOneOf(p.disclosure?.byExpertise?.[expertise], IMPORTANCES)), 'disclosure.byExpertise', `null, or one of ${IMPORTANCES.join(', ')} for each of ${EXPERTISES.join(', ')}`)
  value(isOneOf(p.actions?.tertiary, ['budget', 'overflow']), 'actions.tertiary', 'budget, overflow')
  value(isOneOf(p.actions?.rareSecondary, ['budget', 'one-step']), 'actions.rareSecondary', 'budget, one-step')
  value(typeof p.actions?.guardDestructive === 'boolean', 'actions.guardDestructive', 'true, false')
  value(isOneOf(p.accelerators?.assign, ['all', 'declared']), 'accelerators.assign', 'all, declared')
  value(
    Array.isArray(p.accelerators?.showWhen) &&
      p.accelerators.showWhen.every((clause: unknown) => isRecord(clause) && (clause.modality === undefined || isListOf(clause.modality, INPUT_MODALITIES)) && (clause.expertise === undefined || isListOf(clause.expertise, EXPERTISES))),
    'accelerators.showWhen',
    'a list of clauses { modality?: [...], expertise?: [...] }; an empty list never shows accelerators',
  )
  value(isOneOf(p.initialFocus?.target, ['first-input', 'none']), 'initialFocus.target', 'first-input, none')
  value(isListOf(p.initialFocus?.unlessModality, INPUT_MODALITIES), 'initialFocus.unlessModality', `a list of ${INPUT_MODALITIES.join(', ')}`)
  value(isListOf(p.initialFocus?.unlessViewport, VIEWPORTS), 'initialFocus.unlessViewport', `a list of ${VIEWPORTS.join(', ')}`)
  for (const kind of STATE_KINDS_PRESENTED) {
    value(isOneOf(p.states?.[kind]?.presentation, PRESENTATIONS), `states.${kind}.presentation`, PRESENTATIONS.join(', '))
    // Only these two are persistent in every situation, so a state always has somewhere to be presented.
    value(isOneOf(p.states?.[kind]?.region, ['workspace', 'status']), `states.${kind}.region`, 'workspace, status')
  }
  value(Number.isInteger(p.hierarchy?.maxSizeStep) && p.hierarchy.maxSizeStep >= -1 && p.hierarchy.maxSizeStep <= 2, 'hierarchy.maxSizeStep', 'a whole number from -1 to 2')

  if (issues.length > 0) return fail()
  return deepFreeze(JSON.parse(JSON.stringify(profile)) as GrammarProfile)
}

// The numbers the sentences quote. Change one here and the sentence and the behaviour change together.
const DENSE = { threshold: 5, fields: 3, actions: 12, actionsNarrow: 4 }
const TOUCH = { threshold: 8, actions: { wide: 4, medium: 3, narrow: 2 } }
const BALANCED = { threshold: 10, actions: { wide: 6, medium: 4, narrow: 2 } }

/** Keyboard-first, tables, everything in view, accelerators shown: an industrial point of sale, a back office. */
export const OPERATOR_DENSE: GrammarProfile = defineGrammar({
  id: 'operator-dense',
  version: '0.1.0',
  prefix: 'D',
  name: { en: 'Operator, dense', ar: 'تشغيل كثيف' },
  summary: {
    en: 'Keyboard-first: tables, everything in view, every action with an accelerator, sources looked up instead of browsed.',
    ar: 'لوحة المفاتيح أولًا: جداول، وكل شيء ظاهر، ولكل إجراء اختصار، والمصادر تُستدعى بالبحث ولا تُتصفَّح.',
  },
  defaults: { density: 'compact', inputModality: 'keyboard', viewport: 'wide', direction: 'rtl', expertise: 'expert' },
  regions: {
    status: 'status',
    filter: 'command-bar',
    selector: 'navigator',
    source: 'navigator.lookup',
    'working-set': 'workspace',
    subject: 'workspace',
    outcome: 'summary',
    detail: 'inspector',
  },
  presence: { budget: { wide: 3, medium: 3, narrow: 1 }, keepOrder: ['summary', 'navigator', 'inspector'], alwaysOnDemand: [] },
  layout: {
    wide: { stack: ['command-bar', { split: { start: 'navigator', end: { split: { start: 'workspace', end: { stack: ['summary.pinned', 'summary', 'inspector'] } }, ratio: [3, 1] } }, ratio: [1, 4] }, 'status'] },
    medium: { stack: ['command-bar', { split: { start: 'navigator', end: { split: { start: 'workspace', end: { stack: ['summary.pinned', 'summary', 'inspector'] } }, ratio: [2, 1] } }, ratio: [1, 3] }, 'status'] },
    narrow: { stack: ['command-bar', 'summary.pinned', 'navigator', 'workspace', 'summary', 'inspector', 'status'] },
  },
  commandBarAxis: 'inline',
  collections: {
    threshold: DENSE.threshold,
    fieldsForLarge: DENSE.fields,
    large: { wide: 'table', medium: 'table', narrow: 'table' },
    small: 'list',
    fieldFloor: { table: 'tertiary', list: 'secondary', grid: 'secondary' },
  },
  disclosure: { byViewport: null, byExpertise: null },
  actions: { budget: { wide: DENSE.actions, medium: DENSE.actions, narrow: DENSE.actionsNarrow }, tertiary: 'budget', rareSecondary: 'budget', guardDestructive: false },
  accelerators: { assign: 'all', showWhen: [{ modality: ['keyboard', 'pointer', 'assistive', 'unknown'] }] },
  initialFocus: { target: 'first-input', unlessModality: ['touch'], unlessViewport: [] },
  states: {
    empty: { presentation: 'placeholder', region: 'workspace' },
    loading: { presentation: 'inline', region: 'workspace' },
    error: { presentation: 'banner', region: 'status' },
    offline: { presentation: 'banner', region: 'status' },
    partial: { presentation: 'inline', region: 'workspace' },
  },
  hierarchy: { maxSizeStep: 1 },
  statements: {
    REGIONS: {
      en: 'Work happens in the workspace: what is being built or worked on goes there, filters go to the command bar, a source is looked up on demand instead of browsed, selectors go to the navigator, outcomes to the summary and details to the inspector.',
      ar: 'العمل كله في مساحة العمل: ما يُبنى أو يُعمل عليه يوضع فيها، وحقول التصفية في شريط الأوامر، والمصدر الذي يُنتقى منه يُستدعى بالبحث عند الطلب ولا يُتصفَّح، وقوائم الاختيار في المتصفِّح، والنواتج في الملخَّص، والتفاصيل في لوحة التفاصيل.',
    },
    PRESENCE: {
      en: 'Everything stays in view: on wide and medium viewports the navigator, the summary and the inspector are all persistent; on a narrow one only the most important of them is.',
      ar: 'كل شيء يبقى ظاهرًا: في النوافذ الواسعة والمتوسطة تبقى مناطق المتصفِّح والملخَّص ولوحة التفاصيل كلها دائمة، وفي الضيقة لا يبقى منها إلا الأهم.',
    },
    LAYOUT: {
      en: 'The command bar is on top, the navigator at the logical start, the workspace in the middle, the summary and the inspector stacked at the logical end, and the status line at the bottom.',
      ar: 'شريط الأوامر في الأعلى، والمتصفِّح عند البداية المنطقية، ومساحة العمل في الوسط، والملخَّص ولوحة التفاصيل مرصوصان عند النهاية المنطقية، وشريط الحالة في الأسفل.',
    },
    COLLECTIONS: {
      en: `A collection expecting more than ${DENSE.threshold} entries, or with at least ${DENSE.fields} fields, is a table with every field shown; a smaller one is a list. Never a grid of tiles.`,
      ar: `المجموعة التي يُتوقع أن يزيد عدد عناصرها على ${DENSE.threshold}، أو التي لها ${DENSE.fields} حقول فأكثر، تُعرض جدولًا بكل حقوله، والأصغر منها قائمة. ولا تُعرض شبكة بطاقات أبدًا.`,
    },
    DISCLOSURE: { en: 'Nothing is disclosed by importance: all information is in view.', ar: 'لا يُحجب شيء بحسب الأهمية: كل المعلومات ظاهرة.' },
    ACTIONS: {
      en: `Up to ${DENSE.actions} actions are in view (${DENSE.actionsNarrow} on a narrow viewport); beyond that, secondary actions are one step away and tertiary ones go to overflow.`,
      ar: `يظهر حتى ${DENSE.actions} إجراءً (و${DENSE.actionsNarrow} في النافذة الضيقة)، وما زاد فالثانوي منه يبعد خطوة والهامشي يذهب إلى قائمة المزيد.`,
    },
    ACCELERATORS: {
      en: 'Every action has an accelerator: its declared shortcut intent, or a numbered position. Accelerators are shown unless the input is touch.',
      ar: 'لكل إجراء اختصار: غرض الاختصار المعلن في المهمة، أو موضع مرقَّم. وتُعرض الاختصارات ما لم يكن الإدخال باللمس.',
    },
    FOCUS: {
      en: 'Focus starts in the first filter, input or editable collection, so scanning and typing work at once; not when the input is touch.',
      ar: 'يبدأ التركيز في أول حقل تصفية أو إدخال أو مجموعة قابلة للتحرير، فيعمل المسح والكتابة فورًا؛ إلا إذا كان الإدخال باللمس.',
    },
    STATES: {
      en: 'Loading and partial data are shown inline and never take focus or block typing; errors and offline are banners in the status line; empty is a placeholder in the workspace.',
      ar: 'التحميل والبيانات الجزئية يُعرضان في موضعهما ولا يأخذان التركيز ولا يمنعان الكتابة، والأخطاء وانقطاع الاتصال شريطان في شريط الحالة، والفراغ نص بديل في مساحة العمل.',
    },
  },
  claims: ['every-action-accelerated', 'no-grid', 'workspace-persistent'],
})

/** Large tiles, one primary action anchored at the logical end and bottom, progressive disclosure: hospitality, kiosks, tablets. */
export const TOUCH_GUIDED: GrammarProfile = defineGrammar({
  id: 'touch-guided',
  version: '0.1.0',
  prefix: 'T',
  name: { en: 'Touch, guided', ar: 'لمس موجَّه' },
  summary: {
    en: 'Touch-first: tiles to pick from, one primary action anchored at the logical end and bottom, the rest disclosed step by step.',
    ar: 'اللمس أولًا: بطاقات يُنتقى منها، وإجراء أساسي واحد مثبَّت عند النهاية المنطقية في الأسفل، وما عداه يُفصَح عنه خطوة خطوة.',
  },
  defaults: { density: 'touch', inputModality: 'touch', viewport: 'medium', direction: 'rtl', expertise: 'novice' },
  regions: {
    status: 'status',
    filter: 'with-target',
    selector: 'navigator',
    source: 'workspace',
    'working-set': 'summary',
    subject: 'workspace',
    outcome: 'summary',
    detail: 'inspector',
  },
  presence: { budget: { wide: 2, medium: 1, narrow: 0 }, keepOrder: ['summary', 'navigator', 'inspector'], alwaysOnDemand: ['inspector'] },
  layout: {
    wide: { stack: ['status', { split: { start: { split: { start: 'navigator', end: 'workspace' }, ratio: [1, 2] }, end: { stack: ['summary.pinned', 'summary', 'inspector', 'command-bar'] } }, ratio: [3, 2] }] },
    medium: { stack: ['status', { split: { start: { split: { start: 'navigator', end: 'workspace' }, ratio: [1, 2] }, end: { stack: ['summary.pinned', 'summary', 'inspector', 'command-bar'] } }, ratio: [1, 1] }] },
    narrow: { stack: ['status', 'navigator', 'workspace', 'summary', 'inspector', 'summary.pinned', 'command-bar'] },
  },
  commandBarAxis: 'block',
  collections: {
    threshold: TOUCH.threshold,
    fieldsForLarge: null,
    large: { wide: 'grid', medium: 'grid', narrow: 'grid' },
    small: 'list',
    fieldFloor: { table: 'primary', list: 'primary', grid: 'primary' },
  },
  disclosure: {
    byViewport: { wide: 'secondary', medium: 'secondary', narrow: 'primary' },
    byExpertise: { novice: 'primary', intermediate: 'secondary', expert: 'secondary' },
  },
  actions: { budget: TOUCH.actions, tertiary: 'overflow', rareSecondary: 'one-step', guardDestructive: true },
  accelerators: { assign: 'declared', showWhen: [] },
  initialFocus: { target: 'none', unlessModality: [], unlessViewport: [] },
  states: {
    empty: { presentation: 'placeholder', region: 'workspace' },
    loading: { presentation: 'placeholder', region: 'workspace' },
    error: { presentation: 'blocking', region: 'workspace' },
    offline: { presentation: 'banner', region: 'status' },
    partial: { presentation: 'banner', region: 'status' },
  },
  hierarchy: { maxSizeStep: 2 },
  statements: {
    REGIONS: {
      en: 'What the person picks from or works on fills the workspace, with its filter directly before it; what is being built and its outcome sit in the summary; selectors go to the navigator and details to the inspector.',
      ar: 'ما يُنتقى منه أو يُعمل عليه يملأ مساحة العمل ويسبقه حقل تصفيته مباشرة، وما يُبنى وناتجه في الملخَّص، وقوائم الاختيار في المتصفِّح، والتفاصيل في لوحة التفاصيل.',
    },
    PRESENCE: {
      en: 'The inspector is always one step away. The navigator and the summary both stay on a wide viewport, the more important one on a medium one and neither on a narrow one; critical information of a collapsed region is pinned.',
      ar: 'لوحة التفاصيل تبعد خطوة دائمًا. والمتصفِّح والملخَّص يبقيان معًا في النافذة الواسعة، ويبقى الأهم منهما في المتوسطة، ولا يبقى أيٌّ منهما في الضيقة؛ والمعلومة الحرجة في منطقة مطوية تُثبَّت في الملخَّص المثبَّت.',
    },
    LAYOUT: {
      en: 'The command bar closes the layout: at the bottom of the logical-end column, or at the bottom of the screen on a narrow viewport, with the primary action last.',
      ar: 'شريط الأوامر يختم التخطيط: في أسفل عمود النهاية المنطقية، أو في أسفل الشاشة في النافذة الضيقة، والإجراء الأساسي آخر ما فيه.',
    },
    COLLECTIONS: {
      en: `A collection expecting more than ${TOUCH.threshold} entries is a grid of tiles; a smaller one is a list. A tile or a row shows only primary and critical fields. Never a table.`,
      ar: `المجموعة التي يُتوقع أن يزيد عدد عناصرها على ${TOUCH.threshold} تُعرض شبكة بطاقات، والأصغر منها قائمة. ولا يظهر على البطاقة أو السطر إلا الحقول الأساسية والحرجة. ولا تُعرض جدولًا أبدًا.`,
    },
    DISCLOSURE: {
      en: 'Progressive disclosure: a novice, and anyone on a narrow viewport, sees critical and primary information; secondary information is one step away and tertiary goes to overflow. Everyone else also sees secondary information.',
      ar: 'إفصاح تدريجي: المبتدئ، وكل مستخدم في نافذة ضيقة، يرى المعلومات الحرجة والأساسية، والثانوية تبعد خطوة والهامشية تذهب إلى قائمة المزيد. وغيرهما يرى الثانوية أيضًا.',
    },
    ACTIONS: {
      en: `At most ${TOUCH.actions.wide} actions are in view (${TOUCH.actions.medium} on a medium viewport, ${TOUCH.actions.narrow} on a narrow one). Rare secondary actions and destructive actions are one step away; tertiary actions go to overflow.`,
      ar: `يظهر ${TOUCH.actions.wide} إجراءات على الأكثر (${TOUCH.actions.medium} في النافذة المتوسطة و${TOUCH.actions.narrow} في الضيقة). والإجراءات الثانوية النادرة والإجراءات المُتلِفة تبعد خطوة، والهامشية تذهب إلى قائمة المزيد.`,
    },
    ACCELERATORS: {
      en: 'Declared shortcut intents stay bound for a hardware keyboard but are never shown.',
      ar: 'تبقى أغراض الاختصار المعلنة فعّالة للوحة مفاتيح خارجية، لكنها لا تُعرض.',
    },
    FOCUS: {
      en: 'Nothing takes focus on open, so no on-screen keyboard covers the tiles.',
      ar: 'لا يأخذ شيء التركيز عند الفتح، فلا تغطي لوحة المفاتيح الظاهرة على الشاشة البطاقات.',
    },
    STATES: {
      en: 'Empty and loading are placeholders in the workspace; an error takes over until it is answered; offline and partial data are banners in the status region.',
      ar: 'الفراغ والتحميل نصّان بديلان في مساحة العمل، والخطأ يستولي على الشاشة حتى يُجاب عنه، وانقطاع الاتصال والبيانات الجزئية شريطان في شريط الحالة.',
    },
  },
  claims: ['no-table', 'primary-anchored-end', 'destructive-guarded', 'workspace-persistent'],
})

/** The SaaS and ERP default: regions collapse by importance as the viewport narrows. */
export const BALANCED_RESPONSIVE: GrammarProfile = defineGrammar({
  id: 'balanced-responsive',
  version: '0.1.0',
  prefix: 'B',
  name: { en: 'Balanced, responsive', ar: 'متوازن متجاوب' },
  summary: {
    en: 'The default for business software: tables and lists, a toolbar, and regions that collapse by importance as the viewport narrows.',
    ar: 'الاختيار الافتراضي لبرامج الأعمال: جداول وقوائم وشريط أدوات، ومناطق تُطوى بحسب الأهمية كلما ضاقت النافذة.',
  },
  defaults: { density: 'default', inputModality: 'pointer', viewport: 'wide', direction: 'rtl', expertise: 'intermediate' },
  regions: {
    status: 'status',
    filter: 'with-target',
    selector: 'navigator',
    source: 'workspace',
    'working-set': 'summary',
    subject: 'workspace',
    outcome: 'summary',
    detail: 'inspector',
  },
  presence: { budget: { wide: 3, medium: 1, narrow: 0 }, keepOrder: ['summary', 'navigator', 'inspector'], alwaysOnDemand: [] },
  layout: {
    wide: { stack: ['status', 'command-bar', { split: { start: 'navigator', end: { split: { start: 'workspace', end: { stack: ['summary.pinned', 'summary', 'inspector'] } }, ratio: [2, 1] } }, ratio: [1, 4] }] },
    medium: { stack: ['status', 'command-bar', { split: { start: { stack: ['navigator', 'workspace'] }, end: { stack: ['summary.pinned', 'summary', 'inspector'] } }, ratio: [3, 2] }] },
    narrow: { stack: ['status', 'navigator', 'workspace', 'summary', 'inspector', 'summary.pinned', 'command-bar'] },
  },
  commandBarAxis: 'inline',
  collections: {
    threshold: BALANCED.threshold,
    fieldsForLarge: null,
    large: { wide: 'table', medium: 'table', narrow: 'list' },
    small: 'list',
    fieldFloor: { table: 'secondary', list: 'primary', grid: 'primary' },
  },
  disclosure: { byViewport: { wide: 'tertiary', medium: 'secondary', narrow: 'primary' }, byExpertise: null },
  actions: { budget: BALANCED.actions, tertiary: 'budget', rareSecondary: 'budget', guardDestructive: false },
  accelerators: { assign: 'declared', showWhen: [{ modality: ['keyboard'] }, { expertise: ['expert'], modality: ['pointer', 'assistive', 'unknown'] }] },
  initialFocus: { target: 'first-input', unlessModality: ['touch', 'unknown'], unlessViewport: ['narrow'] },
  states: {
    empty: { presentation: 'placeholder', region: 'workspace' },
    loading: { presentation: 'placeholder', region: 'workspace' },
    error: { presentation: 'banner', region: 'status' },
    offline: { presentation: 'banner', region: 'status' },
    partial: { presentation: 'inline', region: 'workspace' },
  },
  hierarchy: { maxSizeStep: 2 },
  statements: {
    REGIONS: {
      en: 'What the person picks from or works on fills the workspace, with its filter directly before it; what is being built and its outcome sit in the summary; selectors go to the navigator and details to the inspector.',
      ar: 'ما يُنتقى منه أو يُعمل عليه يملأ مساحة العمل ويسبقه حقل تصفيته مباشرة، وما يُبنى وناتجه في الملخَّص، وقوائم الاختيار في المتصفِّح، والتفاصيل في لوحة التفاصيل.',
    },
    PRESENCE: {
      en: 'Regions collapse by importance as the viewport narrows: the navigator, the summary and the inspector all stay on a wide viewport, only the most important of them on a medium one and none on a narrow one; critical information of a collapsed region is pinned.',
      ar: 'تُطوى المناطق بحسب الأهمية كلما ضاقت النافذة: يبقى المتصفِّح والملخَّص ولوحة التفاصيل كلها في النافذة الواسعة، والأهم منها فقط في المتوسطة، ولا شيء منها في الضيقة؛ والمعلومة الحرجة في منطقة مطوية تُثبَّت في الملخَّص المثبَّت.',
    },
    LAYOUT: {
      en: 'Status and command bar on top, navigator at the logical start, workspace in the middle, summary and inspector at the logical end; on a narrow viewport everything is one column and the command bar moves to the bottom.',
      ar: 'شريط الحالة وشريط الأوامر في الأعلى، والمتصفِّح عند البداية المنطقية، ومساحة العمل في الوسط، والملخَّص ولوحة التفاصيل عند النهاية المنطقية؛ وفي النافذة الضيقة يصير كل شيء عمودًا واحدًا وينتقل شريط الأوامر إلى الأسفل.',
    },
    COLLECTIONS: {
      en: `A collection expecting more than ${BALANCED.threshold} entries is a table, and a list on a narrow viewport; a smaller one is a list. A table shows fields down to secondary importance.`,
      ar: `المجموعة التي يُتوقع أن يزيد عدد عناصرها على ${BALANCED.threshold} تُعرض جدولًا، وقائمةً في النافذة الضيقة، والأصغر منها قائمة. ويُظهر الجدول الحقول حتى الأهمية الثانوية.`,
    },
    DISCLOSURE: {
      en: 'All information is in view on a wide viewport; on a medium one tertiary information is one step away; on a narrow one only critical and primary information stays in view.',
      ar: 'كل المعلومات ظاهرة في النافذة الواسعة، وفي المتوسطة تبعد الهامشية خطوة، وفي الضيقة لا يبقى ظاهرًا إلا الحرجة والأساسية.',
    },
    ACTIONS: {
      en: `Up to ${BALANCED.actions.wide} actions are in view on a wide viewport, ${BALANCED.actions.medium} on a medium one and ${BALANCED.actions.narrow} on a narrow one, the most important and most frequent first; beyond that, secondary actions are one step away and tertiary ones go to overflow.`,
      ar: `يظهر حتى ${BALANCED.actions.wide} إجراءات في النافذة الواسعة و${BALANCED.actions.medium} في المتوسطة و${BALANCED.actions.narrow} في الضيقة، الأهم والأكثر استعمالًا أولًا؛ وما زاد فالثانوي منه يبعد خطوة والهامشي يذهب إلى قائمة المزيد.`,
    },
    ACCELERATORS: {
      en: 'Only declared shortcut intents become accelerators; they are shown to keyboard users and, away from touch, to experts.',
      ar: 'لا تصير اختصاراتٍ إلا أغراضُ الاختصار المعلنة، وتُعرض لمستخدمي لوحة المفاتيح، وللخبراء ما لم يكن الإدخال باللمس.',
    },
    FOCUS: {
      en: 'Focus starts in the first filter, input or editable collection for keyboard, pointer and assistive input on medium and wide viewports; nowhere otherwise.',
      ar: 'يبدأ التركيز في أول حقل تصفية أو إدخال أو مجموعة قابلة للتحرير عند الإدخال بلوحة المفاتيح أو المؤشر أو التقنيات المساعدة في النوافذ المتوسطة والواسعة، ولا يبدأ في شيء فيما عدا ذلك.',
    },
    STATES: {
      en: 'Empty and loading are placeholders in the workspace; partial data is marked inline; errors and offline are banners in the status region.',
      ar: 'الفراغ والتحميل نصّان بديلان في مساحة العمل، والبيانات الجزئية تُعلَّم في موضعها، والأخطاء وانقطاع الاتصال شريطان في شريط الحالة.',
    },
  },
  claims: ['workspace-persistent'],
})

export const GRAMMAR_IDS = ['operator-dense', 'touch-guided', 'balanced-responsive'] as const
export type GrammarId = (typeof GRAMMAR_IDS)[number]

export const GRAMMARS: Readonly<Record<GrammarId, GrammarProfile>> = Object.freeze({
  'operator-dense': OPERATOR_DENSE,
  'touch-guided': TOUCH_GUIDED,
  'balanced-responsive': BALANCED_RESPONSIVE,
})

/** Every rule: the shared ones and those of the three shipped grammars, by id. */
export const RULES: Readonly<Record<string, Rule>> = Object.freeze(
  Object.fromEntries([...Object.values(STATIC_RULES), ...GRAMMAR_IDS.flatMap((id) => rulesOfGrammar(GRAMMARS[id]))].map((rule) => [rule.id, rule])),
)

/** The rule with this id, or null. Pass your own profiles to resolve the rules of a custom grammar. */
export function ruleOf(id: RuleId | string, grammars: readonly GrammarProfile[] = []): Rule | null {
  // A profile the caller passes speaks for itself, also when it replaces a shipped grammar under the same id.
  for (const grammar of grammars) {
    const found = rulesOfGrammar(grammar).find((rule) => rule.id === id)
    if (found) return found
  }
  return Object.hasOwn(RULES, id) ? (RULES[id] ?? null) : null
}
