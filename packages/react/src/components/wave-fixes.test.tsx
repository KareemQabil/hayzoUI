// @vitest-environment jsdom
// Defects found by the reviews of the component wave (2026-12-23). Each test failed before its fix.
import fs from 'node:fs'
import path from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useRef, useState, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { blockingLayerCount, layerCount } from '../behavior/overlay'
import { useExperienceShortcuts } from '../experience/shortcuts'
import { ExperienceScope } from '../platform/experience'
import { warnOnce } from '../internal/warn-once'
import { inScope, readStyles } from '../testing'
import { Checkbox } from './checkbox'
import { Combobox, useCombobox, type UseComboboxOptions } from './combobox'
import { DateField } from './date-field'
import { DateRangePicker } from './date-range-picker'
import { IbanField } from './iban-field'
import { Listbox } from './listbox'
import { NumberField } from './number-field'
import { PhoneField } from './phone-field'
import { Popover } from './popover'
import { RadioGroup } from './radio-group'
import { SegmentedControl } from './segmented-control'
import { Select } from './select'
import { Switch } from './switch'
import { TextArea } from './text-area'
import { TextField } from './text-field'
import { ToastProvider, useToast, type ToastApi } from './toast'
import { Tooltip } from './tooltip'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const Scoped = ({ children }: { children: ReactNode }) => <ExperienceScope>{children}</ExperienceScope>
const slots = (name: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(`[data-slot='${name}']`)]

describe('Names of required fields', () => {
  const OPTIONS = [{ value: 'a', label: 'نقدًا' }, { value: 'b', label: 'بطاقة' }]
  const FIELDS: Record<string, ReactNode> = {
    TextField: <TextField label="اسم العميل" required />,
    Checkbox: <Checkbox label="اسم العميل" required />,
    Switch: <Switch label="اسم العميل" required />,
    RadioGroup: <RadioGroup label="اسم العميل" options={OPTIONS} required />,
    SegmentedControl: <SegmentedControl label="اسم العميل" options={OPTIONS} required />,
    PhoneField: <PhoneField label="اسم العميل" required />,
    IbanField: <IbanField label="اسم العميل" required />,
    TextArea: <TextArea label="اسم العميل" required />,
    NumberField: <NumberField label="اسم العميل" required />,
    DateField: <DateField label="اسم العميل" required />,
    Listbox: <Listbox label="اسم العميل" options={OPTIONS} required />,
    Select: <Select label="اسم العميل" options={OPTIONS} required />,
    Combobox: <Combobox label="اسم العميل" options={OPTIONS} required />,
  }
  test.each(Object.keys(FIELDS))('WF-01 the label and «(مطلوب)» are two words in the accessible name: %s', (name) => {
    inScope(FIELDS[name])
    const mark = slots('required')[0]!
    expect(mark.parentElement!.textContent).toMatch(/^اسم العميل \(مطلوب\)/)
  })
})

describe('Toast', () => {
  let toast: ToastApi
  const Grab = () => {
    toast = useToast()
    return null
  }
  const titles = () => slots('title').map((el) => el.textContent)
  const heard = (role: string) => [...document.querySelectorAll(`[data-hz='toast-announcer'] [role='${role}'] > div`)].map((el) => el.textContent)
  const show = (run: () => void) => act(run)

  test('WF-02 danger is shown and announced at once with the stack full; the others still wait', () => {
    vi.useFakeTimers()
    inScope(<ToastProvider><Grab /></ToastProvider>)
    for (const n of [1, 2, 3, 4]) show(() => toast(`رسالة ${n}`))
    show(() => toast.danger('تعذّر الحفظ'))
    expect([titles(), heard('alert'), slots('queued')[0]?.textContent]).toEqual([['تعذّر الحفظ', 'رسالة 3', 'رسالة 2', 'رسالة 1'], ['خطأ: تعذّر الحفظ'], 'إشعار واحد آخر في الانتظار'])
    // It keeps its place when a slot frees, is said once, and the next in line follows.
    act(() => void vi.advanceTimersByTime(5000))
    expect([titles().sort(), heard('alert').length]).toEqual([['تعذّر الحفظ', 'رسالة 4'], 1])
    act(() => void vi.advanceTimersByTime(5000))
    expect(titles()).toEqual(['تعذّر الحفظ'])
  })

  test('WF-03 a waiting toast that turns into danger appears at once, and does not go back to waiting when it changes again', async () => {
    vi.useFakeTimers()
    inScope(<ToastProvider maxVisible={1}><Grab /></ToastProvider>)
    show(() => toast.danger('الأولى'))
    let fail!: (reason: Error) => void
    let id = ''
    show(() => void (id = toast.promise(new Promise((_, reject) => { fail = reject }), { error: 'فشل الرفع' })))
    expect(titles()).toEqual(['الأولى'])
    await act(async () => fail(new Error('x')))
    expect([titles(), heard('alert').at(-1)]).toEqual([['فشل الرفع', 'الأولى'], 'خطأ: فشل الرفع'])
    show(() => toast.update(id, { title: 'اكتمل الرفع', tone: 'success' }))
    expect(titles()).toEqual(['اكتمل الرفع', 'الأولى'])
    show(() => toast.dismiss())
    show(() => toast('أ'))
    show(() => toast('ب'))
    expect(titles()).toEqual(['أ'])
  })
})

describe('useCombobox on foreign markup', () => {
  type Naming = { label?: 'hook' | 'own' | 'wrap'; input?: Record<string, string>; heading?: boolean }
  function Bare({ naming, ...options }: { naming: Naming } & UseComboboxOptions) {
    const box = useCombobox({ options: ['القاهرة', 'أسوان'], ...options })
    const input = <input {...box.getInputProps({ id: undefined, ...naming.input })} />
    return (
      <>
        {naming.heading ? <h2 id="heading">المدن</h2> : null}
        {naming.label === 'hook' ? <label {...box.getLabelProps()}>المدينة</label> : null}
        {naming.label === 'own' ? <label htmlFor={box.ids.control}>المدينة</label> : null}
        {naming.label === 'wrap' ? <label>المدينة {input}</label> : input}
        {box.open ? <div {...box.getListProps()}>{box.rows.map((row) => (row.kind === 'group' ? null : <div key={row.id} {...box.getOptionProps(row)}>{row.id}</div>))}</div> : null}
      </>
    )
  }
  test.each<[string, Naming, string]>([
    ['the hook’s label', { label: 'hook' }, 'المدينة'],
    ['a label of the application', { label: 'own' }, 'المدينة'],
    ['a label around the input', { label: 'wrap' }, 'المدينة'],
    ['aria-label', { input: { 'aria-label': 'المدينة' } }, 'المدينة'],
    ['aria-labelledby', { heading: true, input: { 'aria-labelledby': 'heading' } }, 'المدن'],
    ['nothing at all', {}, 'الخيارات'],
  ])('WF-04 the listbox is named after the field when the field gets its name from %s', (_, naming, name) => {
    render(<Bare naming={naming} />)
    act(() => screen.getByRole('combobox').focus())
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' })
    expect(screen.getByRole('listbox', { name }).getAttribute('role')).toBe('listbox')
  })
})

describe('PhoneField', () => {
  test('WF-08 a new region reads the same text again and tells the application once', () => {
    const onValueChange = vi.fn()
    const ui = (region: string) => <PhoneField label="الهاتف" region={region} onValueChange={onValueChange} name="phone" />
    function Host() {
      const [region, setRegion] = useState('EG')
      return <>{ui(region)}<button onClick={() => setRegion('SA')}>SA</button><button onClick={() => setRegion('EG')}>EG</button></>
    }
    const { container } = inScope(<Host />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '0512345678' } })
    fireEvent.blur(input)
    expect(onValueChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('SA'))
    const sent = () => container.querySelector<HTMLInputElement>('input[name="phone"]')!.value
    expect([onValueChange.mock.calls.map(([value, details]) => [value, details.region]), sent(), slots('error').length]).toEqual([[['+966512345678', 'SA']], '+966512345678', 0])
    fireEvent.click(screen.getByText('EG'))
    expect([onValueChange.mock.calls.length, onValueChange.mock.calls.at(-1)![0], sent()]).toEqual([2, null, ''])
  })

  test('WF-09 a stored number is a number of its country: another region changes how it is drawn, never the value', () => {
    const onValueChange = vi.fn()
    const { rerender } = render(<Scoped><PhoneField label="الهاتف" region="EG" defaultValue="+201012345678" onValueChange={onValueChange} /></Scoped>)
    rerender(<Scoped><PhoneField label="الهاتف" region="SA" defaultValue="+201012345678" onValueChange={onValueChange} /></Scoped>)
    expect([onValueChange.mock.calls, screen.getByRole<HTMLInputElement>('textbox').value.startsWith('+')]).toEqual([[], true])
  })
})

describe('DateField: a Gregorian field and a year that looks Hijri', () => {
  const part = (segment: string, root: ParentNode = document) => root.querySelector<HTMLInputElement>(`[data-segment='${segment}']`)!
  const fill = (day: string, month: string, year: string, root?: ParentNode) => {
    for (const [segment, value] of [['day', day], ['month', month], ['year', year]] as const) {
      act(() => part(segment, root).focus())
      fireEvent.change(part(segment, root), { target: { value } })
    }
  }
  const parts = () => ['day', 'month', 'year'].map((segment) => part(segment).value)

  test('WF-10 it asks and keeps no value until it is answered; «هجري» stores the day that was meant', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="تاريخ العقد" onValueChange={onValueChange} name="date" />)
    fill('01', '09', '1447')
    const question = screen.getByRole('group', { name: /١٤٤٧/ })
    const answers = within(question).getAllByRole('button').map((b) => b.textContent!.replace(/[\u2066-\u2069]/g, ''))
    expect([onValueChange.mock.calls, answers]).toEqual([[], ['١ رمضان ١٤٤٧ هـ', '١ سبتمبر ١٤٤٧ م']])
    fireEvent.click(within(question).getAllByRole('button')[0]!)
    expect([onValueChange.mock.calls.map(([value]) => value), parts(), slots('question').length]).toEqual([['2026-02-18'], ['١٨', '٠٢', '٢٠٢٦'], 0])
    expect(document.activeElement).toBe(part('year'))
  })

  test('WF-11 «ميلادي» keeps the year as written and is not asked again until the year changes; a pasted date is asked about too', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="تاريخ الوثيقة" onValueChange={onValueChange} />)
    act(() => part('day').focus())
    fireEvent.paste(part('day'), { clipboardData: { getData: () => '١/٩/١٤٤٧' } })
    expect([onValueChange.mock.calls.length, slots('question').length]).toEqual([0, 1])
    fireEvent.click(within(slots('question')[0]!).getAllByRole('button')[1]!)
    expect([onValueChange.mock.calls.map(([value]) => value), slots('question').length]).toEqual([['1447-09-01'], 0])
    fill('02', '09', '1447')
    expect(slots('question').length).toBe(0)
    fill('02', '09', '1448')
    expect([slots('question').length, onValueChange.mock.calls.at(-1)![0]]).toEqual([1, null])
  })

  test('WF-12 no question where there is no doubt: a stated era, a Hijri field, a value from the application, a day no Hijri month has', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="أ" onValueChange={onValueChange} />)
    fireEvent.paste(part('day'), { clipboardData: { getData: () => '١/٩/١٤٤٧ هـ' } })
    expect([slots('question').length, onValueChange.mock.calls.at(-1)![0]]).toEqual([0, '2026-02-18'])
    fill('31', '10', '1447')
    expect([slots('question').length, onValueChange.mock.calls.at(-1)![0]]).toEqual([0, '1447-10-31'])
    cleanup()
    inScope(<><DateField label="ب" defaultValue="1447-09-01" /></>)
    expect([slots('question').length, parts()]).toEqual([0, ['٠١', '٠٩', '١٤٤٧']])
    cleanup()
    inScope(<DateField label="ج" defaultCalendar="islamic-umalqura" />)
    fill('01', '09', '1447')
    expect(slots('question').length).toBe(0)
  })

  test('WF-13 each end of a range asks for itself and the range waits for the answers', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="المدة" onValueChange={onValueChange} />)
    const [start, end] = [...document.querySelectorAll("[data-hz='date-field']")] as [Element, Element]
    fill('01', '09', '1447', start)
    fill('29', '09', '1447', end)
    expect([slots('question').length, onValueChange.mock.calls.length]).toEqual([2, 0])
    fireEvent.click(within(slots('question', start)[0]!).getAllByRole('button')[0]!)
    fireEvent.click(within(slots('question', end)[0]!).getAllByRole('button')[0]!)
    expect(onValueChange.mock.calls.at(-1)![0]).toEqual({ start: '2026-02-18', end: '2026-03-18' })
  })
})

describe('Shortcuts and overlays', () => {
  function Task({ run, children }: { run: (id: string) => void; children?: ReactNode }) {
    const root = useRef<HTMLDivElement>(null)
    useExperienceShortcuts(root, new Map([['Ctrl+Enter', 'pay']]), run)
    return <div ref={root}><Tooltip content="ينهي البيع" delay={0}><button>دفع</button></Tooltip>{children}</div>
  }
  test('WF-14 a tooltip on screen does not stop the shortcuts; a dialog layer does', async () => {
    const run = vi.fn()
    inScope(<Task run={run} />)
    act(() => screen.getByRole('button').focus())
    expect([screen.getByRole('tooltip').textContent, layerCount(), blockingLayerCount()]).toEqual(['ينهي البيع', 1, 0])
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter', ctrlKey: true })
    expect(run.mock.calls).toEqual([['pay']])
    const { pushLayer } = await import('../behavior/overlay')
    const dialog = pushLayer({ element: () => null })
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter', ctrlKey: true })
    expect([blockingLayerCount(), run.mock.calls.length]).toEqual([1, 1])
    dialog.remove()
  })
})

describe('Room on a small screen', () => {
  const anchorAt = (top: number, height: number) => {
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(740)
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(375)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.matches("[data-hz='popover']") ? new DOMRect(0, 0, 260, height) : new DOMRect(20, top, 100, 40)
    })
  }

  test('WF-18 a popover is never taller than the room beside its trigger, and what has the focus is brought into view', () => {
    anchorAt(200, 540)
    const scrolled: Array<Element> = []
    Element.prototype.scrollIntoView = function () { scrolled.push(this) }
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(540)
    try {
      inScope(<Popover defaultOpen title="موعد" trigger={<button>فتح</button>}><button>آخر</button></Popover>)
      const panel = document.querySelector<HTMLElement>("[data-hz='popover']")!
      // 740 − 8 of padding − (200 + 40 + 8 of offset)
      expect([panel.style.top, panel.style.maxHeight]).toEqual(['248px', '484px'])
      expect(scrolled).toEqual([screen.getByText('آخر')])
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView
    }
    expect(readStyles('@hayzo/styles/recipes/overlay.css')).toMatch(/\[data-hz='popover'\] \{[^}]*overflow: auto/)
    expect(readStyles('@hayzo/styles/components/date-picker/date-picker.css')).toMatch(/\[data-slot='footer'\] \{[^}]*position: sticky;[^}]*background: var\(--hz-component-date-picker-panel-background\)/)
  })

  test('WF-19 in a narrow order the name has the line to itself and the total sits beside the unit price', () => {
    const css = readStyles('@hayzo/styles/components/order-line/order-line.css')
    const narrow = /@container hz-order \(inline-size < 28em\) \{([\s\S]*?)\n  \}/.exec(css)![1]!
    expect(narrow).toMatch(/\[data-slot='name'\] \{ grid-column: 2 \/ -1; \}/)
    expect(narrow).toMatch(/\[data-slot='total'\] \{ grid-row: 2; \}/)
    // The list is the container of its lines: a line that contained itself could not share the list's columns.
    expect(css).toMatch(/grid-template-columns: subgrid; container-type: normal; \}/)
  })

  test('WF-20 a total too wide for its row goes under its label, inside the width of the receipt', () => {
    const css = readStyles('@hayzo/styles/components/tax-summary/tax-summary.css')
    expect(css).toMatch(/\[data-hz='tax-summary'\] \{[^}]*grid-template-columns: minmax\(0, 1fr\)/)
    expect(css).toMatch(/\[data-slot='row'\] \{[^}]*flex-wrap: wrap/)
    expect(css).toMatch(/\[data-slot='amount'\] \{[^}]*max-inline-size: 100%;[^}]*margin-inline-start: auto/)
  })
})

describe('One copy of a helper', () => {
  const source = path.resolve('packages/react/src')
  const files = fs.readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'))
  const read = (file: string) => fs.readFileSync(path.join(source, file), 'utf8')

  test('WF-21 the scope is optional through useOptionalExperience and misuse is said through warnOnce: nobody keeps a copy', () => {
    expect(files.filter((file) => /try \{[^}]*useExperience\(\)/.test(read(file)))).toEqual([])
    expect(files.filter((file) => /function useOptionalExperience/.test(read(file)))).toEqual(['platform/experience.tsx'])
    expect(files.filter((file) => /(?:function|const) warnOnce|new Set<string>\(\)\n[\s\S]{0,400}console\.(?:warn|error)/.test(read(file)))).toEqual(['internal/warn-once.ts'])
  })

  test('WF-22 a component imports another through its folder or a file of its own name, and what several share is in internal/', () => {
    const kits = /from '(?:\.\.?\/)+(?:[a-z-]+\/)*(?:field-kit|nav-kit|root-props|message-text)'/
    expect(files.filter((file) => /field-kit|nav-kit|root-props|message-text/.test(path.basename(file))).filter((file) => !file.startsWith('internal/'))).toEqual([])
    expect(files.filter((file) => file.startsWith('components/')).flatMap((file) => read(file).split('\n').filter((line) => kits.test(line) && !line.includes("'../../internal/")))).toEqual([])
  })

  test('WF-23 text that marks nothing does not load the character tables', () => {
    const reach = (file: string, seen = new Set<string>()): Set<string> => {
      if (seen.has(file)) return seen
      seen.add(file)
      for (const [, from] of read(file).matchAll(/^(?:import|export) (?!type)[^\n]*from '(\.[^']*)'/gm)) {
        const base = path.join(path.dirname(file), from!)
        const next = [`${base}.tsx`, `${base}.ts`, `${base}/index.ts`].find((name) => files.includes(name))
        if (next) reach(next, seen)
      }
      return seen
    }
    const loads = (file: string) => [...reach(file)].filter((name) => read(name).includes('graphemes('))
    expect(loads('internal/mixed-text.tsx')).toEqual([])
    expect(loads('components/text/highlight.tsx')).toEqual(['internal/mark-ranges.ts'])
  })

  test('WF-24 warnOnce says a message once, or once per key, at the level it is given', () => {
    const [warn, error] = [vi.spyOn(console, 'warn').mockImplementation(() => {}), vi.spyOn(console, 'error').mockImplementation(() => {})]
    for (let i = 0; i < 2; i++) warnOnce('[hz] WF-24 one')
    warnOnce('[hz] WF-24 two', { key: 'WF-24' })
    warnOnce('[hz] WF-24 three', { key: 'WF-24' })
    warnOnce('[hz] WF-24 four', { level: 'error' })
    expect([warn.mock.calls, error.mock.calls]).toEqual([[['[hz] WF-24 one'], ['[hz] WF-24 two']], [['[hz] WF-24 four']]])
  })
})
