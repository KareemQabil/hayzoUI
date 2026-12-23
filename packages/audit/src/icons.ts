// Maps an imported icon component to what is known about its direction.
// Corpus-derived names live in generated/directional-icons.ts. The supplement below is hand-written for
// packages and names the corpus does not cover (Ant Design icons, common MUI and lucide aliases); it has no
// corpus verdict and is labelled as such.
import { DIRECTIONAL_ICONS } from './generated/directional-icons.ts'

export interface IconInfo {
  readonly pkg: string
  readonly name: string
  /** `concept:verdict` pairs from the corpus; empty for hand-written names. */
  readonly concepts: readonly string[]
  readonly source: 'corpus' | 'authored'
}

type SetKey = 'lucide' | 'heroicons' | 'material' | 'tabler' | 'phosphor' | 'antd'

/** Hand-written (not from the corpus, not reviewed): names with an explicit horizontal direction. */
const AUTHORED: Readonly<Record<SetKey, readonly string[]>> = {
  antd: [
    'Left', 'Right', 'ArrowLeft', 'ArrowRight', 'DoubleLeft', 'DoubleRight', 'CaretLeft', 'CaretRight',
    'LeftCircle', 'RightCircle', 'LeftSquare', 'RightSquare', 'VerticalLeft', 'VerticalRight', 'Undo', 'Redo',
    'Rollback', 'Enter', 'Send', 'Login', 'Logout', 'Export', 'Import', 'MenuFold', 'MenuUnfold', 'SwapLeft', 'SwapRight',
    'Backward', 'Forward', 'StepBackward', 'StepForward',
  ],
  material: [
    'ArrowBackIos', 'ArrowBackIosNew', 'ArrowForwardIos', 'NavigateBefore', 'NavigateNext', 'KeyboardArrowLeft',
    'KeyboardArrowRight', 'KeyboardBackspace', 'ArrowLeft', 'ArrowRight', 'ArrowRightAlt', 'FirstPage', 'LastPage',
    'ExitToApp', 'Launch', 'East', 'West', 'TrendingFlat', 'ReplyAll', 'MenuOpen',
  ],
  lucide: [
    'Undo', 'Redo', 'MoveLeft', 'MoveRight', 'ChevronFirst', 'ChevronLast', 'ArrowLeftToLine', 'ArrowRightToLine',
    'ArrowBigLeft', 'ArrowBigRight', 'CircleArrowLeft', 'CircleArrowRight', 'CircleChevronLeft', 'CircleChevronRight',
    'SendHorizontal', 'StepBack', 'StepForward', 'PanelRightClose', 'PanelRightOpen', 'TextQuote',
  ],
  heroicons: ['ArrowLongLeft', 'ArrowLongRight', 'ArrowSmallLeft', 'ArrowSmallRight', 'ArrowLeftCircle', 'ArrowRightCircle'],
  tabler: ['ArrowNarrowLeft', 'ArrowNarrowRight', 'ArrowBarToLeft', 'ArrowBarToRight', 'Send', 'Logout', 'Login'],
  phosphor: ['ArrowCircleLeft', 'ArrowCircleRight', 'ArrowFatLeft', 'ArrowFatRight', 'ArrowLineLeft', 'ArrowLineRight'],
}

const AUTHORED_SETS = new Map<SetKey, Set<string>>(
  (Object.keys(AUTHORED) as SetKey[]).map((k) => [k, new Set(AUTHORED[k])]),
)

function setFor(module: string): SetKey | null {
  if (/^(?:lucide-(?:react|vue|vue-next|svelte|solid|preact|react-native)|@lucide\/\w+)$/.test(module)) return 'lucide'
  if (/^@heroicons\/(?:react|vue)\b/.test(module)) return 'heroicons'
  if (/^@mui\/icons-material\b|^@material-ui\/icons\b/.test(module)) return 'material'
  if (/^@tabler\/icons(?:-\w+)*$/.test(module)) return 'tabler'
  if (/^@phosphor-icons\/\w+|^phosphor-react$/.test(module)) return 'phosphor'
  if (/^@ant-design\/icons(?:-\w+)?\b/.test(module)) return 'antd'
  return null
}

function canonical(set: SetKey, name: string): string {
  let n = name
  if (set === 'lucide') n = n.replace(/^Lucide(?=[A-Z])/, '').replace(/Icon$/, '')
  else if (set === 'heroicons') n = n.replace(/Icon$/, '')
  else if (set === 'material') n = n.replace(/Icon$/, '').replace(/(?:Outlined|Rounded|Sharp|TwoTone)$/, '')
  else if (set === 'tabler') n = n.replace(/^Icon(?=[A-Z])/, '')
  else if (set === 'phosphor') n = n.replace(/Icon$/, '')
  else if (set === 'antd') n = n.replace(/(?:Outlined|Filled|TwoTone)$/, '')
  return n
}

/** True when the module is one of the icon packages the audit knows. */
export function isIconModule(module: string): boolean {
  return setFor(module) !== null
}

/**
 * Looks an import up. `imported` is the exported name, or `default` for
 * `import ArrowBackIcon from '@mui/icons-material/ArrowBack'` (the name is then read from the path).
 */
export function lookupIcon(module: string, imported: string): IconInfo | null {
  const set = setFor(module)
  if (!set) return null
  let name = imported
  if (imported === 'default') {
    const last = module.split('/').pop() ?? ''
    if (!/^[A-Z]/.test(last)) return null
    name = last
  }
  const canon = canonical(set, name)
  const table = set === 'antd' ? undefined : DIRECTIONAL_ICONS[set]
  const fromCorpus = table && Object.hasOwn(table, canon) ? table[canon] : undefined
  if (fromCorpus) return { pkg: module, name: canon, concepts: fromCorpus, source: 'corpus' }
  if (AUTHORED_SETS.get(set)?.has(canon)) return { pkg: module, name: canon, concepts: [], source: 'authored' }
  return null
}
