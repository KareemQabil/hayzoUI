// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode, createRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DUPLICATE_CHECK, parseAmount, parsePhoneEG, similarNames } from '@hayzo/arabic'
import { stripIsolates } from '@hayzo/arabic/messages'
import { contrastRatio } from '@hayzo/tokens/color'
import { layer } from '@hayzo/styles/components/form'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer, type ScopeSelection } from '../../testing'
import { Checkbox } from '../checkbox'
import { CurrencyField } from '../currency-field'
import { DateField } from '../date-field'
import { PhoneField } from '../phone-field'
import { RadioGroup } from '../radio-group'
import { TextField } from '../text-field'
import { equalFormValues } from './form-api'
import {
  FORM_CONTRACT, FORM_FIELD_CONTRACT, FORM_SUMMARY_CONTRACT, Form, FormField, FormSubmit, FormSummary, describeFormIssue, formMessages, formRules, useFieldArray, useForm, useFormField, useFormState, useFormValue, useUnsavedChanges,
  type FormApi, type FormErrors, type FormSchema, type FormValidator,
} from './index'

const recipe = readStyles('@hayzo/styles/components/form/form.css')
const AR = { language: 'ar' } as const
const EN = { language: 'en' } as const
const plain = (element: Element | null | undefined) => stripIsolates(element?.textContent ?? '')
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } })
const input = (name: string | RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name })
const submit = async (name: string | RegExp = 'حفظ') => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}
/** Leaves a field the way a person does: focus moves on and React sees a blur with nothing related to the field. */
const leave = async (element: HTMLElement) => {
  await act(async () => {
    element.focus()
    element.blur()
  })
}
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((yes, no) => ((resolve = yes), (reject = no)))
  return { promise, resolve, reject }
}

let quiet: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  // Nothing in this file may make React complain: an unknown DOM prop, a missing key, a controlled switch.
  const complaints = quiet.mock.calls.map((call: unknown[]) => String(call[0])).filter((text: string) => !text.startsWith('[hayzo form]') && !text.includes('ExperienceScope') && !text.includes('not wrapped in act'))
  quiet.mockRestore()
  expect(complaints).toEqual([])
})

describe('Form — behaviour', () => {
  test('FM-01 README snippet: a form with one required field and a submit button needs nothing else', async () => {
    const save = vi.fn()
    const { container } = inScope(
      <Form onSubmit={save}>
        <FormField name="name" required><TextField label="اسم العميل" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    expect(container.querySelector('form')!.noValidate).toBe(true)
    await submit()
    expect(save).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(input(/اسم العميل/))
    expect(input(/اسم العميل/).getAttribute('aria-invalid')).toBe('true')
    expect(plain(screen.getByRole('alert'))).toBe('حقل واحد يحتاج إلى تصحيح.اسم العميل: هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.')
    type(input(/اسم العميل/), 'منى')
    expect(screen.queryByRole('alert')).toBeNull()
    await submit()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]![0]).toEqual({ name: 'منى' })
  })

  test('FM-02 one submission at a time: double click, Enter and a direct call while saving save once, and the button is busy', async () => {
    const gate = deferred<void>()
    const save = vi.fn(() => gate.promise)
    let form!: FormApi
    const Page = () => {
      form = useForm({ initialValues: { name: 'منى' }, onSubmit: save })
      return (
        <Form form={form}>
          <FormField name="name"><TextField label="الاسم" /></FormField>
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    const { container } = inScope(<Page />)
    const element = container.querySelector('form')!
    const button = screen.getByRole('button')
    let second!: Promise<unknown>
    await act(async () => {
      fireEvent.click(button)
      fireEvent.click(button)
      fireEvent.submit(element)
      second = form.submit()
    })
    expect(form.submit()).toBe(second)
    expect(save).toHaveBeenCalledTimes(1)
    expect([form.getState().submitting, element.getAttribute('aria-busy'), button.getAttribute('aria-busy'), button.hasAttribute('disabled')]).toEqual([true, 'true', 'true', false])
    await act(async () => gate.resolve())
    expect(await second).toEqual({ ok: true })
    expect(form.getState()).toMatchObject({ submitting: false, submitted: true, dirty: false, submitCount: 1 })
    expect(element.hasAttribute('aria-busy')).toBe(false)
  })

  test('FM-03 a failing onSubmit is reported, never swallowed: a form-level message, onSubmitError, and the values stay', async () => {
    const failed = vi.fn()
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    inScope(
      <Form onSubmit={save} onSubmitError={failed} initialValues={{ name: 'منى' }}>
        <FormField name="name"><TextField label="الاسم" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    await submit()
    expect((failed.mock.calls[0]![0] as Error).message).toBe('offline')
    const alert = screen.getByRole('alert')
    expect(plain(alert)).toBe('لم يكتمل الإرسال.حدث خطأ أثناء الإرسال. ما كُتب باقٍ في النموذج، ويمكن إعادة المحاولة.')
    expect(document.activeElement).toBe(alert) // no field to point at
    expect(input('الاسم').value).toBe('منى')
    await submit()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('FM-04 setErrors from onSubmit: a field error lands on its field, an unknown path on the form; neither goes by looking at it, the first goes when its value changes', async () => {
    inScope(
      <Form
        initialValues={{ phone: '01012345678' }}
        onSubmit={(_values, form) => form.setErrors({ phone: { message: 'الرقم مسجّل لعميل آخر.' }, quota: { message: 'اكتمل عدد العملاء في الباقة.' } })}
      >
        <FormField name="phone"><TextField label="الهاتف" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    await submit()
    const phone = input('الهاتف')
    expect(document.activeElement).toBe(phone)
    expect(within(screen.getByRole('alert')).getAllByRole('listitem').map(plain)).toEqual(['الهاتف: الرقم مسجّل لعميل آخر.', 'اكتمل عدد العملاء في الباقة.'])
    await leave(phone)
    expect(phone.getAttribute('aria-invalid')).toBe('true')
    type(phone, '01112345678')
    expect(phone.hasAttribute('aria-invalid')).toBe(false)
  })

  test('FM-05 root passthrough, layout and disabled: attributes reach the <form>, every field and the button are disabled, own hooks win', () => {
    const ref = createRef<HTMLFormElement>()
    const { container } = inScope(
      <Form ref={ref} className="card" id="customer" data-testid="f" aria-label="عميل جديد" layout="inline" disabled {...{ 'data-hz': 'mine' }}>
        <FormField name="name"><TextField label="الاسم" /></FormField>
        <FormField name="city" label="المدينة"><input /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    const form = screen.getByRole('form', { name: 'عميل جديد' })
    expect(ref.current).toBe(form)
    expect([form.className, form.id, form.dataset.testid, form.dataset.hz, form.dataset.layout, form.hasAttribute('dir')]).toEqual(['card', 'customer', 'f', 'form', 'inline', false])
    expect([...container.querySelectorAll('input, button')].every((element) => element.hasAttribute('disabled'))).toBe(true)
  })

  test('FM-06 plain controls: FormField draws the label and the error, wires input, select, textarea and checkbox, and keeps their own handlers', async () => {
    const typed = vi.fn()
    let form!: FormApi
    const Page = () => {
      form = useForm({ initialValues: { terms: false } })
      return (
        <Form form={form}>
          <FormField name="note" label="ملاحظة" description="تظهر على الفاتورة" required><textarea onChange={(e) => typed(e.target.value)} maxLength={20} /></FormField>
          <FormField name="city" label="المدينة"><select><option value="" /><option value="CAI">القاهرة</option></select></FormField>
          <FormField name="terms" label="أوافق على الشروط" required><input type="checkbox" id="terms" /></FormField>
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    inScope(<Page />)
    await submit()
    const note = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'ملاحظة (مطلوب)' })
    expect(note.maxLength).toBe(20)
    const [error, description] = note.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id))
    expect([plain(error), plain(description)]).toEqual(['هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.', 'تظهر على الفاتورة'])
    type(note, 'توصيل')
    expect(typed).toHaveBeenCalledWith('توصيل')
    fireEvent.change(screen.getByRole('combobox', { name: 'المدينة' }), { target: { value: 'CAI' } })
    const terms = screen.getByRole<HTMLInputElement>('checkbox', { name: 'أوافق على الشروط (مطلوب)' })
    expect([terms.id, terms.getAttribute('aria-invalid')]).toEqual(['terms', 'true'])
    fireEvent.click(terms)
    expect(form.getValues()).toEqual({ note: 'توصيل', city: 'CAI', terms: true })
    type(note, '')
    expect(form.getValue('note')).toBeNull() // empty is null, never ''
  })

  test('FM-07 hayzo fields are wired by being inside: value, checked, radio group; required written on the control counts', async () => {
    let form!: FormApi
    const Page = () => {
      form = useForm({ initialValues: { vip: false } })
      return (
        <Form form={form}>
          <FormField name="name"><TextField label="الاسم" required /></FormField>
          <FormField name="vip"><Checkbox label="عميل مميز" /></FormField>
          <FormField name="kind" required><RadioGroup label="النوع" options={[{ value: 'person', label: 'فرد' }, { value: 'company', label: 'شركة' }]} /></FormField>
          <FormField name="news" kind="checked"><Checkbox label="النشرة" /></FormField>
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    inScope(<Page />)
    await submit()
    expect(form.getState().invalidPaths).toEqual(['name', 'kind'])
    fireEvent.click(screen.getByRole('link', { name: 'النوع' }))
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'فرد' }))
    type(input(/الاسم/), 'منى')
    fireEvent.click(screen.getByRole('checkbox', { name: 'عميل مميز' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'النشرة' }))
    fireEvent.click(screen.getByRole('radio', { name: 'شركة' }))
    expect(form.getValues()).toEqual({ name: 'منى', vip: true, news: true, kind: 'company' })
  })

  test('FM-08 one keystroke re-renders one field: not the page, not the form, not the other fields', () => {
    const renders = { page: 0, a: 0, b: 0, dependent: 0 }
    const Dependent = () => {
      renders.dependent++
      return <output>{useFormValue<string>('a')}</output>
    }
    const Page = () => {
      renders.page++
      return (
        <Form form={useForm()}>
          <FormField name="a">{(field) => (renders.a++, <input aria-label="a" {...field.getInputProps()} />)}</FormField>
          <FormField name="b">{(field) => (renders.b++, <input aria-label="b" {...field.getInputProps()} />)}</FormField>
          <Dependent />
        </Form>
      )
    }
    inScope(<Page />)
    type(input('a'), 'x') // the first one also makes the form dirty
    const before = { ...renders }
    type(input('a'), 'xy')
    expect(renders).toEqual({ page: before.page, a: before.a + 1, b: before.b, dependent: before.dependent + 1 })
  })

  test('FM-09 validation time: an untouched empty field is not scolded on blur, an edited one is; "change" and "submit" are honoured', async () => {
    inScope(
      <Form>
        <FormField name="blur" required><TextField label="blur" /></FormField>
        <FormField name="change" validateOn="change" validate={formRules.minLength(3)}><TextField label="change" /></FormField>
        <FormField name="submit" validateOn="submit" validate={formRules.minLength(3)}><TextField label="submit" /></FormField>
      </Form>,
    )
    const invalid = (name: string) => input(new RegExp(`^${name}`)).hasAttribute('aria-invalid')
    await leave(input(/^blur/))
    expect(invalid('blur')).toBe(false)
    type(input(/^blur/), 'س')
    type(input(/^blur/), '')
    expect(invalid('blur')).toBe(false)
    await leave(input(/^blur/))
    expect(invalid('blur')).toBe(true)
    await act(async () => void type(input('change'), 'اب'))
    expect(invalid('change')).toBe(true)
    type(input('submit'), 'اب')
    await leave(input('submit'))
    expect(invalid('submit')).toBe(false)
  })

  test('FM-10 blur means leaving the field: moving inside it, into a panel it opened, or releasing the pointer late does not validate early', async () => {
    const portal = document.body.appendChild(document.createElement('div'))
    portal.setAttribute('data-hz-portal', '')
    let form!: FormApi
    const Page = () => {
      form = useForm()
      return (
        <Form form={form}>
          <FormField name="date">
            {(field) => (
              <div onBlur={field.getFieldProps().onBlur}>
                <input aria-label="date" value={field.value ?? ''} onChange={(e) => field.setValue(e.target.value)} />
                <button type="button">open</button>
                {createPortal(<button type="button">day</button>, portal)}
              </div>
            )}
          </FormField>
          <button type="button">elsewhere</button>
        </Form>
      )
    }
    inScope(<Page />)
    const touched = () => form.internal.getFieldState('date').touched
    await act(async () => input('date').focus())
    await act(async () => screen.getByRole('button', { name: 'open' }).focus())
    await act(async () => screen.getByRole('button', { name: 'day' }).focus())
    expect(touched()).toBe(false)
    // Pressing something else: focus leaves on pointer down, the field is judged only after the pointer came up.
    const elsewhere = screen.getByRole('button', { name: 'elsewhere' })
    vi.useFakeTimers()
    try {
      act(() => {
        fireEvent.pointerDown(elsewhere)
        elsewhere.focus()
      })
      expect(touched()).toBe(false)
      act(() => {
        fireEvent.pointerUp(elsewhere)
        vi.runAllTimers()
      })
      expect(touched()).toBe(true)
    } finally {
      vi.useRealTimers()
      portal.remove()
    }
  })
})

describe('Form — a failed submit', () => {
  const Three = ({ summary }: { summary?: boolean }) => (
    <Form {...(summary === undefined ? {} : { summary })}>
      <FormField name="c" required><TextField label="اسم الشركة" /></FormField>
      <FormField name="a" required><TextField label="البريد Email" /></FormField>
      <FormField name="b" required><TextField label="المدينة" /></FormField>
      <FormSubmit>حفظ</FormSubmit>
    </Form>
  )

  test('FM-11 the summary is an alert with a counted heading and one link per field in page order; a link moves focus and not the address', async () => {
    inScope(<Three />, { numerals: 'arab' })
    await submit()
    const alert = screen.getByRole('alert')
    expect(plain(alert.querySelector("[data-slot='title']"))).toBe('٣ حقول تحتاج إلى تصحيح.')
    const links = within(alert).getAllByRole('link')
    expect(links.map(plain)).toEqual(['اسم الشركة', 'البريد Email', 'المدينة'])
    expect([...links[1]!.querySelectorAll('bdi bdi')].map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['ltr', 'Email']])
    fireEvent.click(links[2]!)
    expect(document.activeElement).toBe(input(/المدينة/))
    expect(links[2]!.getAttribute('href')).toBe(`#${input(/المدينة/).id}`)
    expect(window.location.hash).toBe('')
    // Fixing fields shrinks the list without re-announcing it.
    expect([alert.getAttribute('aria-atomic'), alert.getAttribute('aria-relevant')]).toEqual(['false', 'additions'])
    type(input(/المدينة/), 'طنطا')
    expect(plain(alert.querySelector("[data-slot='title']"))).toBe('حقلان يحتاجان إلى تصحيح.')
  })

  test('FM-12 the first invalid field is the first on the page, whatever order fields registered in, in Arabic and English', async () => {
    for (const [selection, count] of [[AR, 'حقلان يحتاجان إلى تصحيح.'], [EN, '2 fields need correction.']] as const) {
      const Late = () => {
        const [shown, show] = useState(false)
        return (
          <Form>
            {shown ? <FormField name="late" required><TextField label="late" /></FormField> : null}
            <FormField name="early" required><TextField label="early" /></FormField>
            <button type="button" onClick={() => show(true)}>show</button>
            <FormSubmit>save</FormSubmit>
          </Form>
        )
      }
      inScope(<Late />, selection)
      fireEvent.click(screen.getByRole('button', { name: 'show' }))
      await submit('save')
      expect(document.activeElement).toBe(input(/^late/))
      expect(plain(screen.getByRole('alert').querySelector("[data-slot='title']"))).toBe(count)
      cleanup()
    }
  })

  test('FM-13 counts read correctly in both languages: 1, 2, 3, 10, 11, 100', () => {
    const say = (count: number, locale: 'ar' | 'en') => formMessages.format('form.summary', { count }, { locale, isolate: false })
    expect([1, 2, 3, 10, 11, 100].map((n) => say(n, 'ar'))).toEqual([
      'حقل واحد يحتاج إلى تصحيح.', 'حقلان يحتاجان إلى تصحيح.', '3 حقول تحتاج إلى تصحيح.', '10 حقول تحتاج إلى تصحيح.', '11 حقلًا تحتاج إلى تصحيح.', '100 حقل تحتاج إلى تصحيح.',
    ])
    expect([1, 2].map((n) => say(n, 'en'))).toEqual(['1 field needs correction.', '2 fields need correction.'])
  })

  test('FM-14 the summary can be placed by hand or left out, and useFormField errors stay on their fields', async () => {
    inScope(<Three summary={false} />)
    await submit()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(input(/اسم الشركة/).getAttribute('aria-invalid')).toBe('true')
    cleanup()
    const Page = () => {
      const form = useForm()
      return (
        <>
          <Form form={form} summary={false}><FormField name="name" required><TextField label="الاسم" /></FormField></Form>
          <FormSummary form={form} labels={{ summary: (n) => `راجع ${n}` }} />
          <FormSubmit form={form}>حفظ</FormSubmit>
        </>
      )
    }
    inScope(<Page />)
    await submit() // a button outside the <form>
    expect(plain(screen.getByRole('alert').querySelector("[data-slot='title']"))).toBe('راجع 1')
  })

  test('FM-15 text a field could not read blocks the submission even though the form never saw a value for it', async () => {
    const save = vi.fn()
    // Like an amount or date field: it reports null for what it cannot parse and shows its own reason.
    const Amount = ({ id, value, onValueChange, error, onBlur }: { id?: string; value?: number | null; onValueChange?: (v: number | null) => void; error?: string; onBlur?: () => void; required?: boolean; disabled?: boolean; name?: string; label: string }) => {
      const [text, setText] = useState(value === null || value === undefined ? '' : String(value))
      const bad = text !== '' && !/^\d+$/.test(text)
      return (
        <div id={id} onBlur={onBlur}>
          <label htmlFor={`${id}-control`}>المبلغ</label>
          <input id={`${id}-control`} value={text} aria-invalid={bad || !!error || undefined} aria-describedby={`${id}-error`} onChange={(e) => { setText(e.target.value); const next = /^\d+$/.test(e.target.value) ? Number(e.target.value) : null; if (next !== (value ?? null)) onValueChange?.(next) }} />
          <p id={`${id}-error`}>{error ?? (bad ? 'اكتب المبلغ بالأرقام.' : null)}</p>
        </div>
      )
    }
    inScope(<Form onSubmit={save}><FormField name="amount"><Amount label="المبلغ" /></FormField><FormSubmit>حفظ</FormSubmit></Form>)
    type(input('المبلغ'), 'مية')
    await submit()
    expect(save).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(input('المبلغ'))
    expect(plain(within(screen.getByRole('alert')).getByRole('listitem'))).toBe('المبلغ: اكتب المبلغ بالأرقام.')
    type(input('المبلغ'), '') // cleared: null before, null after, nothing for the form to hear
    await submit()
    expect(save).toHaveBeenCalledTimes(1)
  })

  test('FM-16 focus is not taken from someone who already moved on to another field while the form was checking', async () => {
    const gate = deferred<string | null>()
    inScope(
      <Form>
        <FormField name="a" validate={() => gate.promise}><TextField label="a" /></FormField>
        <FormField name="b"><TextField label="b" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    screen.getByRole('button').focus()
    await submit()
    input('b').focus()
    await act(async () => gate.resolve('pattern'))
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(document.activeElement).toBe(input('b'))
  })
})

describe('Form — validators', () => {
  test('FM-17 codes become sentences in the language and numerals of the scope, with params, custom messages and a safe answer for a missing one', async () => {
    const messages = { 'name.duplicate': { ar: 'يوجد عميل باسم {name}.', en: 'There is a customer named {name}.' } } as const
    const duplicate: FormValidator = () => ({ code: 'name.duplicate', params: { name: 'Ali 2' } })
    const Page = () => (
      <Form messages={messages}>
        <FormField name="short" validateOn="change" validate={formRules.minLength(11)}><TextField label="short" /></FormField>
        <FormField name="dup" validateOn="change" validate={duplicate}><TextField label="dup" /></FormField>
        <FormField name="unknown" validateOn="change" validate={() => 'no.such.code'}><TextField label="unknown" /></FormField>
      </Form>
    )
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errors = async (selection: ScopeSelection) => {
      inScope(<Page />, selection)
      await act(async () => ['short', 'dup', 'unknown'].forEach((name) => type(input(name), 'x')))
      const all = ['short', 'dup', 'unknown'].map((name) => plain(document.getElementById(input(name).getAttribute('aria-describedby')!)))
      cleanup()
      return all
    }
    expect(await errors({ language: 'ar', numerals: 'arab' })).toEqual(['النص أقصر من المطلوب. أقل طول مقبول ١١ حرفًا.', 'يوجد عميل باسم Ali 2.', 'القيمة المكتوبة غير مقبولة. يمكن مراجعتها وكتابتها من جديد.'])
    expect(await errors(EN)).toEqual(['This text is too short. Use at least 11 characters.', 'There is a customer named Ali 2.', 'This value is not accepted. Check it and enter it again.'])
    expect(warn.mock.calls.filter(([text]) => String(text).includes('no.such.code'))).toHaveLength(1)
    warn.mockRestore()
  })

  test('FM-18 rules count and compare the way Arabic is written: tashkeel, Arabic-Indic digits, invisible marks', () => {
    const run = (rule: FormValidator, value: unknown) => rule(value, {}, new AbortController().signal)
    expect(run(formRules.maxLength(4), 'مُحَمَّد')).toBeNull() // four letters with their marks
    expect(run(formRules.minLength(5), 'مُحَمَّد')).toEqual({ code: 'too-short', params: { min: 5 } })
    for (const digits of ['123', '١٢٣', '۱۲۳']) expect(run(formRules.pattern(/^\d+$/g), digits)).toBeNull()
    expect(run(formRules.pattern(/^\d+$/), '12x')).toBe('pattern')
    expect([run(formRules.min(5), 4), run(formRules.max(5), 5), run(formRules.min(5), 'خمسة')]).toEqual([{ code: 'min', params: { min: 5 } }, null, 'invalid-number'])
    for (const empty of [null, undefined, '', '  ', '\u200f']) expect(run(formRules.minLength(3), empty)).toBeNull()
  })

  test('FM-19 an async validator is cancelled by the next keystroke, a late answer changes nothing, and «جارٍ التحقق…» shows only while it runs', async () => {
    const calls: { value: unknown; signal: AbortSignal; answer: ReturnType<typeof deferred<string | null>> }[] = []
    const validate: FormValidator = (value, _all, signal) => {
      const answer = deferred<string | null>()
      calls.push({ value, signal, answer })
      return answer.promise
    }
    const { container } = inScope(<Form><FormField name="name" validateOn="change" validate={[formRules.minLength(2), validate]}><TextField label="الاسم" /></FormField></Form>)
    const status = container.querySelector("[data-slot='status']")!
    expect([status.getAttribute('role'), status.textContent]).toEqual(['status', ''])
    await act(async () => void type(input('الاسم'), 'م'))
    expect(calls).toHaveLength(0) // the synchronous rule failed first
    expect(status.textContent).toBe('')
    await act(async () => void type(input('الاسم'), 'من'))
    expect(status.textContent).toBe('جارٍ التحقق…')
    await act(async () => void type(input('الاسم'), 'منى'))
    expect(calls.map((call) => [call.value, call.signal.aborted])).toEqual([['من', true], ['منى', false]])
    await act(async () => calls[0]!.answer.resolve('pattern'))
    expect([status.textContent, input('الاسم').hasAttribute('aria-invalid')]).toEqual(['جارٍ التحقق…', false])
    await act(async () => calls[1]!.answer.resolve('pattern'))
    expect([status.textContent, input('الاسم').getAttribute('aria-invalid')]).toEqual(['', 'true'])
  })

  test('FM-20 debounce waits for a pause; a submit does not wait and does not check twice', async () => {
    vi.useFakeTimers()
    try {
      const validate = vi.fn(async () => null)
      const save = vi.fn()
      inScope(<Form onSubmit={save}><FormField name="name" validateOn="change" debounceMs={300} validate={validate}><TextField label="الاسم" /></FormField><FormSubmit>حفظ</FormSubmit></Form>)
      for (const text of ['م', 'من', 'منى']) await act(async () => void type(input('الاسم'), text))
      await act(async () => void vi.advanceTimersByTime(299))
      expect(validate).not.toHaveBeenCalled()
      await act(async () => void vi.advanceTimersByTime(1))
      expect(validate).toHaveBeenCalledTimes(1)
      await act(async () => void type(input('الاسم'), 'منال'))
      await submit()
      await act(async () => void vi.advanceTimersByTime(1000))
      expect(validate).toHaveBeenCalledTimes(2)
      expect(save).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  test('FM-21 a value edited while the submission is still checking is checked again before it is saved', async () => {
    const first = deferred<string | null>()
    const validate = vi.fn((value: string) => (value === 'منى' ? first.promise : Promise.resolve(value === 'مكرر' ? 'pattern' : null)))
    const save = vi.fn()
    inScope(<Form onSubmit={save} initialValues={{ name: 'منى' }}><FormField name="name" validate={validate}><TextField label="الاسم" /></FormField><FormSubmit>حفظ</FormSubmit></Form>)
    await submit()
    await act(async () => void type(input('الاسم'), 'مكرر'))
    await waitFor(() => expect(input('الاسم').getAttribute('aria-invalid')).toBe('true'))
    expect(save).not.toHaveBeenCalled()
  })

  test('FM-22 a field that depends on another is checked again when it changes, but an empty untouched one stays quiet', async () => {
    const matches: FormValidator = (value, all) => (value === all.password ? null : { message: 'كلمتا المرور غير متطابقتين.' })
    inScope(
      <Form>
        <FormField name="password"><TextField label="كلمة المرور" /></FormField>
        <FormField name="again" required dependsOn={['password']} validate={matches}><TextField label="تأكيدها" /></FormField>
      </Form>,
    )
    const again = input(/تأكيدها/)
    await act(async () => void type(input('كلمة المرور'), 'a'))
    expect(again.hasAttribute('aria-invalid')).toBe(false)
    type(again, 'ab')
    await leave(again)
    expect(again.getAttribute('aria-invalid')).toBe('true')
    await act(async () => void type(input('كلمة المرور'), 'ab'))
    expect(again.hasAttribute('aria-invalid')).toBe(false)
  })

  test('FM-23 a schema plugs in as one function: README adapter for a safeParse library, errors by path, a path without a field stops the form', async () => {
    // The adapter printed in the README.
    interface SafeParse<V> { safeParse(values: unknown): { success: true; data: V } | { success: false; error: { issues: readonly { path: readonly PropertyKey[]; message: string }[] } } }
    const fromZod = <V extends object>(schema: SafeParse<V>): FormSchema<V> => (values) => {
      const result = schema.safeParse(values)
      if (result.success) return null
      const errors: Record<string, { message: string }> = {}
      for (const { path, message } of result.error.issues) errors[path.map(String).join('.')] ??= { message }
      return errors
    }
    const parsed = vi.fn()
    const schema: SafeParse<{ name: string; items: { qty: number }[] }> = {
      safeParse(values) {
        parsed()
        const { name } = values as { name: string | null }
        return name === 'منى' ? { success: true, data: values as never } : { success: false, error: { issues: [{ path: ['name'], message: 'الاسم قصير.' }, { path: ['name'], message: 'ثانٍ' }, { path: ['items', 0, 'qty'], message: 'الكمية ناقصة.' }, { path: ['plan'], message: 'الباقة منتهية.' }] } }
      },
    }
    const save = vi.fn()
    inScope(
      <Form validate={fromZod(schema)} onSubmit={save} initialValues={{ name: 'x', items: [{ qty: 1 }] }}>
        <FormField name="name"><TextField label="الاسم" /></FormField>
        <FormField name="items.0.qty"><TextField label="الكمية" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    await submit()
    expect(parsed).toHaveBeenCalledTimes(1) // once for the whole form, not once per field
    expect(within(screen.getByRole('alert')).getAllByRole('listitem').map(plain)).toEqual(['الاسم: الاسم قصير.', 'الكمية، السطر ١: الكمية ناقصة.', 'الباقة منتهية.'])
    type(input('الاسم'), 'منى')
    await submit()
    expect(save).toHaveBeenCalledTimes(1)
  })

  test('FM-24 an async schema: a newer value gets the newer answer, and a schema that breaks stops the form once with a general message', async () => {
    const runs: ReturnType<typeof deferred<FormErrors | null>>[] = []
    const schema = vi.fn<FormSchema>(() => {
      const run = deferred<FormErrors | null>()
      runs.push(run)
      return run.promise
    })
    const save = vi.fn()
    inScope(
      <Form validate={schema} onSubmit={save} initialValues={{ a: '1', b: '2' }}>
        <FormField name="a"><TextField label="a" /></FormField>
        <FormField name="b"><TextField label="b" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    await leave(input('a'))
    await act(async () => void type(input('b'), '3')) // the run a is waiting for is now about old values
    await act(async () => runs[0]!.resolve({ a: 'pattern' }))
    expect(input('a').hasAttribute('aria-invalid')).toBe(false)
    await act(async () => runs[1]!.resolve(null))
    expect(input('a').hasAttribute('aria-invalid')).toBe(false)
    await submit()
    await act(async () => runs.at(-1)!.reject(new Error('worker died')))
    expect(within(screen.getByRole('alert')).getAllByRole('listitem').map(plain)).toEqual(['تعذّر التحقق من هذه القيمة. يمكن إعادة المحاولة بعد قليل.'])
    expect(save).not.toHaveBeenCalled()
  })
})

describe('Form — lists', () => {
  const Lines = ({ onForm }: { onForm?: (form: FormApi) => void }) => {
    const form = useForm<Record<string, unknown>>({ initialValues: { items: [{ title: 'أ' }, { title: '' }, { title: 'ج' }] } })
    onForm?.(form)
    return (
      <Form form={form}>
        <Rows />
        <FormSubmit>حفظ</FormSubmit>
      </Form>
    )
  }
  const Rows = () => {
    const items = useFieldArray('items', { required: true, label: 'الأصناف' })
    return (
      <div {...items.getGroupProps()}>
        {items.rows.map((row) => (
          <div key={row.key} data-testid="row">
            <FormField name={`${row.name}.title`} required><TextField label="الصنف" /></FormField>
            <button type="button" onClick={() => items.remove(row.key)}>{`حذف ${row.index + 1}`}</button>
          </div>
        ))}
        {items.error ? <p {...items.getErrorProps()}>{items.error}</p> : null}
        <button type="button" onClick={() => items.append({ title: null })}>إضافة</button>
        <button type="button" onClick={() => items.move(0, 2)}>نقل</button>
      </div>
    )
  }
  const titles = () => screen.getAllByRole<HTMLInputElement>('textbox').map((element) => element.value)

  test('FM-25 rows keep their DOM, their issue and their text when others are removed or moved', async () => {
    inScope(<Lines />)
    await submit()
    const [a, b, c] = screen.getAllByRole('textbox')
    expect(document.activeElement).toBe(b)
    expect(plain(within(screen.getByRole('alert')).getByRole('link'))).toBe('الصنف، السطر ٢')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'حذف 1' })))
    expect(screen.getAllByRole('textbox')).toEqual([b, c])
    expect([b!.getAttribute('aria-invalid'), c!.getAttribute('aria-invalid')]).toEqual(['true', null])
    expect(plain(within(screen.getByRole('alert')).getByRole('link'))).toBe('الصنف، السطر ١')
    expect(a!.isConnected).toBe(false)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'إضافة' })))
    await act(async () => void type(screen.getAllByRole('textbox')[2]!, 'د'))
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'نقل' })))
    expect(titles()).toEqual(['ج', 'د', ''])
    expect(screen.getAllByRole('textbox')[2]).toBe(b)
    expect(b!.getAttribute('aria-invalid')).toBe('true')
  })

  test('FM-26 focus: a new row takes it, a removed row hands it to the next one, and the last one to the group', async () => {
    inScope(<Lines />)
    const click = (name: string) => act(async () => {
      const button = screen.getByRole('button', { name })
      button.focus()
      fireEvent.click(button)
    })
    await click('إضافة')
    expect(document.activeElement).toBe(screen.getAllByRole('textbox')[3])
    await click('حذف 4')
    expect(document.activeElement).toBe(screen.getAllByRole('textbox')[2])
    await click('حذف 1')
    expect(document.activeElement).toBe(screen.getAllByRole('textbox')[0])
    await click('حذف 1')
    await click('حذف 1')
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'الأصناف' }))
    await submit()
    expect(plain(document.getElementById(screen.getByRole('group').getAttribute('aria-describedby')!))).toBe('هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.')
  })

  test('FM-27 a list replaced from outside gets new rows, and an operation after it acts on the right row', async () => {
    let form!: FormApi
    inScope(<Lines onForm={(f) => (form = f)} />)
    const before = screen.getAllByRole('textbox')
    await act(async () => form.setValue('items', [{ title: '1' }, { title: '2' }, { title: '3' }, { title: '4' }]))
    expect(titles()).toEqual(['1', '2', '3', '4'])
    expect(before.some((element) => element.isConnected)).toBe(false)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'حذف 2' })))
    expect(titles()).toEqual(['1', '3', '4'])
    expect(form.getValue('items')).toEqual([{ title: '1' }, { title: '3' }, { title: '4' }])
    await act(async () => form.setValue('items', null))
    expect(screen.queryAllByTestId('row')).toHaveLength(0)
  })

  test('FM-28 600 seeded list operations (mulberry32 seed 28): rows, values, issues and keys always match a plain model', () => {
    let state = 28
    const random = () => {
      state = (state + 0x6d2b79f5) | 0
      let t = Math.imul(state ^ (state >>> 15), 1 | state)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    let form!: FormApi
    const Probe = () => ((form = useForm({ initialValues: { rows: [] } })), null)
    render(<Probe />)
    let model: { id: number; error: string | null; key: string }[] = []
    let serial = 0
    const { internal } = form
    for (let step = 0; step < 600; step++) {
      const at = Math.floor(random() * model.length)
      const kind = random()
      if (kind < 0.35 || model.length === 0) {
        internal.append('rows', { id: serial })
        model.push({ id: serial++, error: null, key: internal.rows('rows').at(-1)!.key })
      } else if (kind < 0.55) {
        internal.remove('rows', random() < 0.5 ? at : model[at]!.key)
        model.splice(at, 1)
      } else if (kind < 0.75) {
        const to = Math.floor(random() * model.length)
        internal.move('rows', at, to)
        model.splice(to, 0, ...model.splice(at, 1))
      } else if (kind < 0.95) {
        const path = `rows.${at}.id`
        const leave = internal.register(path, { controlId: 'x', rootId: 'x', label: '', required: false, disabled: false, validators: [], showsError: false }, { validateOn: 'submit' })
        form.setErrors({ [path]: `e${step}` })
        leave()
        model[at]!.error = `e${step}`
      } else {
        model = model.map((row) => ({ ...row, id: row.id + 1000, error: null }))
        form.setValue('rows', model.map(({ id }) => ({ id })))
        internal.rows('rows').forEach((row, i) => (model[i]!.key = row.key))
      }
      expect(form.getValue('rows') ?? [], `step ${step}`).toEqual(model.map(({ id }) => ({ id })))
      expect(internal.rows('rows').map(({ key, name }) => [key, name]), `step ${step}`).toEqual(model.map(({ key }, i) => [key, `rows.${i}`]))
      expect(model.map((_, i) => internal.getFieldState(`rows.${i}.id`).issue), `step ${step}`).toEqual(model.map((row) => row.error))
    }
    expect(new Set(model.map((row) => row.key)).size).toBe(model.length)
  })
})

describe('Form — reset, dirty and leaving', () => {
  test('FM-29 reset: type="reset" restores the initial values, clears issues and half-typed text, and whoever was typing keeps their place', async () => {
    let form!: FormApi
    const Page = () => {
      form = useForm({ initialValues: { name: 'منى' } })
      return (
        <Form form={form}>
          <FormField name="name" validateOn="change" validate={formRules.minLength(3)}><TextField label="الاسم" /></FormField>
          <FormField name="raw">{() => <input aria-label="raw" defaultValue="" />}</FormField>
          <button type="reset">مسح</button>
        </Form>
      )
    }
    inScope(<Page />)
    await act(async () => void type(input('الاسم'), 'م'))
    type(input('raw'), 'نصف')
    expect(form.getState()).toMatchObject({ dirty: true, valid: false })
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'مسح' })))
    expect([input('الاسم').value, input('الاسم').hasAttribute('aria-invalid'), input('raw').value]).toEqual(['منى', false, ''])
    expect(form.getState()).toMatchObject({ dirty: false, valid: true, submitCount: 0 })
    input('الاسم').focus()
    await act(async () => form.reset({ name: 'سارة' }))
    expect(document.activeElement).toBe(input('الاسم'))
    expect([input('الاسم').value, form.getState().dirty]).toEqual(['سارة', false])
    await act(async () => void type(input('الاسم'), 'x'))
    await act(async () => form.reset())
    expect(input('الاسم').value).toBe('سارة') // the new record is the one to go back to
  })

  test('FM-30 dirty: typing and undoing is clean, clearing a field that never had a value is clean, and a save makes the saved values the clean ones', async () => {
    let form!: FormApi
    const Page = () => {
      form = useForm({ initialValues: { name: 'منى' } })
      return (
        <Form form={form}>
          <FormField name="name"><TextField label="الاسم" /></FormField>
          <FormField name="note"><TextField label="ملاحظة" /></FormField>
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    inScope(<Page />)
    const dirty = (label: string, text: string) => (type(input(label), text), form.getState().dirty)
    expect([dirty('الاسم', 'م'), dirty('الاسم', 'منى'), dirty('ملاحظة', 'x'), dirty('ملاحظة', '')]).toEqual([true, false, true, false])
    type(input('الاسم'), 'سارة')
    await submit()
    expect(form.getState()).toMatchObject({ dirty: false, submitted: true })
    expect([dirty('الاسم', 'منى'), dirty('الاسم', 'سارة')]).toEqual([true, false])
    expect(equalFormValues({ a: null, items: [] }, {})).toBe(true)
    expect(equalFormValues({ a: 0 }, {})).toBe(false)
  })

  test('FM-31 onSubmit may reset the form for the next entry: the submission succeeded and the form is clean', async () => {
    let result: unknown
    let form!: FormApi
    const Page = () => {
      form = useForm({ onSubmit: (_values, self) => self.reset() })
      return <Form form={form}><FormField name="name" required><TextField label="الاسم" /></FormField></Form>
    }
    inScope(<Page />)
    type(input(/الاسم/), 'منى')
    await act(async () => void (result = await form.submit()))
    expect(result).toEqual({ ok: true })
    expect([input(/الاسم/).value, form.getState().dirty, form.getState().submitCount]).toEqual(['', false, 0])
  })

  test('FM-32 leaving with unsaved changes: the tab asks only while dirty, and any navigation can be guarded', async () => {
    const go = vi.fn()
    let form!: FormApi
    const Page = () => {
      form = useForm()
      const leaving = useUnsavedChanges(form)
      return (
        <>
          <Form form={form}><FormField name="name"><TextField label="الاسم" /></FormField><FormSubmit>حفظ</FormSubmit></Form>
          <button type="button" onClick={() => leaving.guard(go)}>خروج</button>
          {leaving.pending ? <div role="dialog" aria-label={leaving.title}>{leaving.description}<button type="button" onClick={leaving.leave}>مغادرة</button><button type="button" onClick={leaving.stay}>بقاء</button></div> : null}
        </>
      )
    }
    inScope(<Page />)
    const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    expect(asks()).toBe(false)
    type(input('الاسم'), 'منى')
    expect(asks()).toBe(true)
    press('خروج')
    expect(go).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'توجد تغييرات لم تُحفظ' })).toBeTruthy()
    press('بقاء')
    expect(screen.queryByRole('dialog')).toBeNull()
    press('خروج')
    press('مغادرة')
    expect(go).toHaveBeenCalledTimes(1)
    await submit()
    expect(asks()).toBe(false)
    press('خروج')
    expect(go).toHaveBeenCalledTimes(2)
    cleanup()
    expect(asks()).toBe(false)
  })
})

describe('Form — adopting only the hook', () => {
  test('FM-33 useForm and useFormField drive a bare <form> and <input> with no hayzo component and no ExperienceScope', async () => {
    const save = vi.fn()
    const Name = ({ form }: { form: FormApi<any> }) => {
      const name = useFormField('name', { form, required: true, description: 'hint' })
      return (
        <>
          <label {...name.getLabelProps()}>الاسم</label>
          <input {...name.getInputProps({ autoFocus: true, 'aria-describedby': 'extra', className: 'mui' })} />
          <p {...name.getDescriptionProps()}>كما في البطاقة</p>
          {name.error ? <p {...name.getErrorProps()}>{name.error}</p> : null}
        </>
      )
    }
    const Page = ({ locale }: { locale?: string }) => {
      const form = useForm({ onSubmit: save, locale })
      const { submitting } = useFormState(form)
      return <form {...form.getFormProps()}><Name form={form} /><button disabled={submitting}>حفظ</button></form>
    }
    const { rerender } = render(<StrictMode><Page /></StrictMode>)
    const box = input('الاسم')
    expect([box.className, document.activeElement === box, box.required]).toEqual(['mui', true, true])
    await submit()
    const described = () => box.getAttribute('aria-describedby')!.split(' ').map((id) => plain(document.getElementById(id)))
    expect(described()).toEqual(['هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.', 'كما في البطاقة', ''])
    expect(document.activeElement).toBe(box)
    rerender(<StrictMode><Page locale="en" /></StrictMode>)
    expect(described()[0]).toBe('This field is required. Fill it in to continue.')
    type(box, 'منى')
    await submit()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]![0]).toEqual({ name: 'منى' })
  })

  test('FM-34 mistakes explain themselves: a field without a form, a field without a control', () => {
    expect(() => inScope(<FormField name="x"><input /></FormField>)).toThrow(/useForm\(\)/)
    expect(() => inScope(<Form><FormField name="x">{'text' as never}</FormField></Form>)).toThrow(/one control/)
    expect(describeFormIssue({ code: 'too-short' }, { locale: 'en', numerals: 'latn' })).toBe('This value is not accepted. Check it and enter it again.')
  })

  test('FM-35 a form inside a dialog inside a form submits alone', async () => {
    const outer = vi.fn()
    const inner = vi.fn()
    inScope(
      <Form onSubmit={outer}>
        {createPortal(<Form onSubmit={inner}><FormSubmit>داخلي</FormSubmit></Form>, document.body)}
        <FormSubmit>خارجي</FormSubmit>
      </Form>,
    )
    await submit('داخلي')
    expect([inner.mock.calls.length, outer.mock.calls.length]).toEqual([1, 0])
  })

  test('FM-36 a field that leaves the page stops being validated, keeps its value, and a disabled field is never judged', async () => {
    const save = vi.fn()
    const Page = () => {
      const company = useFormValue<boolean>('company')
      return (
        <>
          <FormField name="company" kind="checked"><Checkbox label="شركة" /></FormField>
          {company ? <FormField name="tax" required><TextField label="الرقم الضريبي" /></FormField> : null}
          <FormField name="off" required disabled><TextField label="موقوف" /></FormField>
          <FormSubmit>حفظ</FormSubmit>
        </>
      )
    }
    inScope(<Form onSubmit={save} initialValues={{ company: true, name: 'منى' }}><Page /></Form>)
    await submit()
    expect(save).not.toHaveBeenCalled()
    expect(within(screen.getByRole('alert')).getAllByRole('link').map(plain)).toEqual(['الرقم الضريبي'])
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.queryByRole('alert')).toBeNull()
    await submit()
    expect(save.mock.calls[0]![0]).toMatchObject({ company: false, name: 'منى' })
  })
})

describe('Form — add customer', () => {
  const CUSTOMERS = ['أحمد عبد الله', 'فاطمة الزهراء', 'Khaled Mansour']
  interface Customer { name: string | null; phone: string | null; amount: string | null; date: string | null }
  const messages = {
    'customer.duplicate': { ar: 'يوجد عميل مسجّل باسم «{name}».', en: 'A customer named “{name}” already exists.' },
  } as const
  const COPY = {
    ar: { name: 'اسم العميل', phone: 'رقم المحمول', amount: 'الرصيد الافتتاحي', date: 'تاريخ التعاقد', save: 'إضافة العميل' },
    en: { name: 'Customer name', phone: 'Mobile number', amount: 'Opening balance', date: 'Contract date', save: 'Add customer' },
  }
  const amountIssue: FormValidator = (value: string | null) => {
    const { error } = parseAmount(value ?? '', { currency: 'EGP' })
    return error ? { code: `amount.${error.code}`, params: { currency: 'EGP', ...(error.char === undefined ? {} : { char: error.char }) } } : null
  }
  const phoneIssue: FormValidator = (value: string | null) => {
    const { error } = parsePhoneEG(value ?? '')
    return error ? { code: `phone.${(error as { code: string }).code ?? error}`, params: { char: (error as { char?: string }).char ?? '' } } : null
  }

  function AddCustomer({ copy, lookup, save }: { copy: (typeof COPY)['ar']; lookup: (name: string, signal: AbortSignal) => Promise<string[]>; save: (values: Customer) => unknown }) {
    const duplicate: FormValidator = async (value: string | null, _all, signal) => {
      if (!value) return null
      const [match] = await lookup(value, signal)
      return match ? { code: 'customer.duplicate', params: { name: match } } : null
    }
    return (
      <Form<Customer> onSubmit={save} messages={messages} initialValues={{ name: null, phone: null, amount: null, date: null }}>
        <FormField name="name" required validate={[formRules.minLength(3), duplicate]}><TextField label={copy.name} /></FormField>
        <FormField name="phone" required validate={phoneIssue}><TextField label={copy.phone} type="tel" contentDirection="ltr" /></FormField>
        <FormField name="amount" validate={amountIssue}><TextField label={copy.amount} inputMode="decimal" contentDirection="ltr" /></FormField>
        <FormField name="date" required label={copy.date}><input type="date" /></FormField>
        <FormSubmit>{copy.save}</FormSubmit>
      </Form>
    )
  }

  for (const language of ['ar', 'en'] as const) {
    test(`FM-${language === 'ar' ? 37 : 38} add customer in ${language}: duplicate search the way Arabic is typed, every error in ${language}, then one save with what was typed`, async () => {
      const copy = COPY[language]
      const lookup = vi.fn(async (name: string) => similarNames(name, CUSTOMERS, (customer) => customer, DUPLICATE_CHECK))
      const save = vi.fn(async (_values: Customer) => {})
      inScope(<AddCustomer copy={copy} lookup={lookup} save={save} />, { language })
      const field = (key: keyof typeof copy) => screen.getByLabelText<HTMLInputElement>(new RegExp(`^${copy[key]}`))
      const errorOf = (key: keyof typeof copy) => plain(document.getElementById(field(key).getAttribute('aria-describedby') ?? '')).trim()

      await submit(copy.save)
      expect(document.activeElement).toBe(field('name'))
      const alert = screen.getByRole('alert')
      expect(within(alert).getAllByRole('link').map(plain)).toEqual([copy.name, copy.phone, copy.date])
      expect(plain(alert.querySelector("[data-slot='title']"))).toBe(language === 'ar' ? '٣ حقول تحتاج إلى تصحيح.' : '3 fields need correction.')
      expect(lookup).not.toHaveBeenCalled() // an empty name is not searched for

      // No hamza, no space, tatweel: the same person.
      type(field('name'), 'احمد عبدالله')
      await leave(field('name'))
      await waitFor(() => expect(errorOf('name')).toBe(language === 'ar' ? 'يوجد عميل مسجّل باسم «أحمد عبد الله».' : 'A customer named “أحمد عبد الله” already exists.'))
      type(field('name'), 'منى الشاذلي')
      type(field('phone'), '٠١٠١٢٣')
      type(field('amount'), '١٢٫٥٥٥')
      fireEvent.change(field('date'), { target: { value: '2026-12-23' } })
      await submit(copy.save)
      expect(save).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(field('phone'))
      expect(errorOf('name')).toBe('')
      expect(errorOf('phone')).toMatch(language === 'ar' ? /^الرقم أقصر من رقم المحمول المصري/ : /^This number is shorter/)
      expect(errorOf('amount')).toMatch(language === 'ar' ? /لم نقرّب المبلغ/ : /was not rounded/)

      type(field('phone'), '٠١٠١٢٣٤٥٦٧٨')
      type(field('amount'), '١٢٫٥٠')
      await submit(copy.save)
      await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
      expect(save.mock.calls[0]![0]).toEqual({ name: 'منى الشاذلي', phone: '٠١٠١٢٣٤٥٦٧٨', amount: '١٢٫٥٠', date: '2026-12-23' })
      expect(screen.queryByRole('alert')).toBeNull()
    })
  }
})

describe('Form — with the hayzo fields', () => {
  test('FM-39 phone, amount, date and search-as-you-type fields need nothing but FormField: canonical values, and typed text that is not a value yet stops the form instead of being lost', async () => {
    const save = vi.fn()
    inScope(
      <Form onSubmit={save}>
        <FormField name="phone"><PhoneField label="المحمول" /></FormField>
        <FormField name="balance"><CurrencyField label="الرصيد" /></FormField>
        <FormField name="since"><DateField label="تاريخ التعاقد" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    const phone = input(/المحمول/)
    const balance = input(/الرصيد/)
    type(phone, '٠١٠١٢') // Enter, without ever leaving the field: it has not judged itself yet
    await act(async () => void fireEvent.submit(phone.form!))
    expect(save).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(phone)
    expect(within(screen.getByRole('alert')).getAllByRole('link').map(plain)).toEqual(['المحمول'])
    type(phone, '٠١٠١٢٣٤٥٦٧٨')
    type(balance, '١٢٫٥٠')
    const [day, month, year] = within(screen.getByRole('group', { name: /تاريخ التعاقد/ })).getAllByRole<HTMLInputElement>('spinbutton')
    type(month!, '12') // the first part is still empty
    await submit()
    expect(save).not.toHaveBeenCalled()
    expect(within(screen.getByRole('alert')).getAllByRole('link').map(plain)).toEqual(['تاريخ التعاقد'])
    type(day!, '23')
    type(year!, '2026')
    await submit()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]![0]).toEqual({ phone: '+201012345678', balance: { minor: 1250, currency: 'EGP' }, since: '2026-12-23' })
  })
})

describe('Form — gates', () => {
  const Broken = () => {
    const form = useForm({ initialValues: { items: [{ title: null }] } })
    return (
      <Form form={form}>
        <FormField name="name" required><TextField label="الاسم" /></FormField>
        <FormField name="note" label="ملاحظة" description="وصف" required><input /></FormField>
        <FormField name="items.0.title" required><TextField label="الصنف" /></FormField>
        <Fail form={form} />
      </Form>
    )
  }
  /** Puts the form in its failed state without a submission, so that one synchronous render shows every part. */
  const Fail = ({ form }: { form: FormApi<any> }) => {
    const [done, set] = useState(false)
    return <button type="button" ref={(element) => { if (element && !done) { set(true); form.setErrors({ name: 'required', note: 'required', 'items.0.title': 'required', nowhere: { message: 'x' } }) } }} />
  }

  test('FM-40 identical behaviour DOM in every experience selection, with every part shown', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Broken />)
    for (const hook of ['data-hz=form ', 'data-layout=vertical', 'data-hz=form-field', 'data-invalid=', 'data-hz=form-summary', 'role=alert', 'role=status', 'aria-describedby=# #', 'data-slot=link', 'data-slot=message', 'data-slot=title']) expect(shape, hook).toContain(hook)
  })

  test('FM-41 form.css is layered, colour-free and reads exactly the form tokens; they resolve in every selection and follow the naming rule', () => {
    expect(layer.id).toBe('hz-components-form')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'form', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing|overflow: hidden/)
  })

  test('FM-42 the anatomy of each contract is exactly what is rendered, and every slot has a selector in the recipe', () => {
    const { container } = inScope(<Broken />)
    const roots = (name: string) => container.querySelectorAll(`[data-hz='${name}']`)
    expectContractMatchesDom(FORM_CONTRACT, roots('form'))
    expect(expectContractMatchesDom(FORM_FIELD_CONTRACT, roots('form-field'))).toEqual(['description', 'error', 'label', 'required', 'status'])
    expect(expectContractMatchesDom(FORM_SUMMARY_CONTRACT, roots('form-summary'))).toEqual(['item', 'link', 'list', 'message', 'title'])
    for (const contract of [FORM_FIELD_CONTRACT, FORM_SUMMARY_CONTRACT]) for (const slot of contract.anatomy.filter((s) => s !== 'root')) expect(recipe).toContain(`[data-slot='${slot}']`)
    for (const layout of FORM_CONTRACT.variants.layout!) expect(recipe).toContain(`[data-layout='${layout}']`)
  })

  test('FM-43 colour pairs of the recipe: text 4.5:1, border and focus ring 3:1, on every surface, in every selection, light and dark', () => {
    const pairs: [string, readonly string[], number][] = [
      ['component-form-label-color', ['color-surface-canvas', 'color-surface-raised'], 4.5],
      ['component-form-help-color', ['color-surface-canvas', 'color-surface-raised'], 4.5],
      ['component-form-error-color', ['color-surface-canvas', 'color-surface-raised'], 4.5],
      ['component-form-summary-title-color', ['component-form-summary-background'], 4.5],
      ['component-form-summary-text-color', ['component-form-summary-background'], 4.5],
      ['component-form-summary-border-color', ['color-surface-canvas', 'color-surface-raised', 'component-form-summary-background'], 3],
      ['component-form-focus-color', ['color-surface-canvas', 'color-surface-raised', 'component-form-summary-background'], 3],
    ]
    for (const { variables, selection } of resolveWithComponentLayer(layer)) {
      for (const [text, surfaces, least] of pairs) for (const surface of surfaces) {
        expect(contrastRatio(variables[`--hz-${text}`]!, variables[`--hz-${surface}`]!), `${text} on ${surface} ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(least)
      }
    }
  })

  test('FM-44 line heights leave room for tashkeel in every interface font', () => {
    const heights = [...recipe.matchAll(/line-height:\s*([\d.]+)/g)].map((m) => Number(m[1]))
    expect(heights.length).toBeGreaterThan(0)
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) for (const height of heights) expect(height, font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
  })
})
