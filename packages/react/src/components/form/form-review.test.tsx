// @vitest-environment jsdom
/** Second pass over the form by a reviewer: what happens to a submission when the page moves under it. */
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { stripIsolates } from '@hayzo/arabic/messages'
import { inScope } from '../../testing'
import { Checkbox } from '../checkbox'
import { PhoneField } from '../phone-field'
import { Switch } from '../switch'
import { TextField } from '../text-field'
import { Form, FormField, FormSubmit, formRules, useFieldArray, useForm, useFormState, useUnsavedChanges, type FormApi, type FormValidator } from './index'

const plain = (element: Element | null | undefined) => stripIsolates(element?.textContent ?? '')
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } })
const input = (name: string | RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name })
const press = (name: string | RegExp = 'حفظ') => act(async () => void fireEvent.click(screen.getByRole('button', { name })))
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((yes) => (resolve = yes))
  return { promise, resolve }
}

let quiet: ReturnType<typeof vi.spyOn>
beforeEach(() => void (quiet = vi.spyOn(console, 'error').mockImplementation(() => {})))
afterEach(() => {
  cleanup()
  const complaints = quiet.mock.calls.map((call: unknown[]) => String(call[0])).filter((text: string) => !text.startsWith('[hayzo form]') && !text.includes('not wrapped in act'))
  quiet.mockRestore()
  expect(complaints).toEqual([])
})

describe('Form — a submission while the page moves', () => {
  test('FM-45 disabled={submitting} does not switch validation off: an empty required field still stops the submission and shows why', async () => {
    const save = vi.fn()
    let form!: FormApi
    const Page = () => {
      form = useForm({ onSubmit: save })
      const { submitting } = useFormState(form)
      return (
        <Form form={form} disabled={submitting}>
          <FormField name="name" required><TextField label="الاسم" /></FormField>
          <FormField name="phone"><PhoneField label="المحمول" /></FormField>
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    inScope(<Page />)
    await press()
    expect(save).not.toHaveBeenCalled()
    expect(form.getState()).toMatchObject({ submitted: false, invalidPaths: ['name'] })
    expect(input(/الاسم/).getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input(/الاسم/))
    type(input(/الاسم/), 'منى')
    type(input(/المحمول/), '٠١٠١٢') // not a number yet, in an optional field
    await press()
    expect(save).not.toHaveBeenCalled()
    expect(form.getState().invalidPaths).toEqual(['phone'])
    type(input(/المحمول/), '٠١٠١٢٣٤٥٦٧٨')
    await press()
    expect(save).toHaveBeenCalledTimes(1)
  })

  test('FM-46 fields replaced by a spinner while submitting are still validated, and their errors are there when they come back', async () => {
    const save = vi.fn()
    const Page = () => {
      const form = useForm({ onSubmit: save })
      const { submitting } = useFormState(form)
      return (
        <Form form={form}>
          {submitting ? <p>spinner</p> : <><FormField name="name" required><TextField label="الاسم" /></FormField><FormField name="phone"><PhoneField label="المحمول" /></FormField></>}
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    inScope(<StrictMode><Page /></StrictMode>)
    await press()
    expect(save).not.toHaveBeenCalled()
    expect(input(/الاسم/).getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input(/الاسم/))
    type(input(/الاسم/), 'منى')
    type(input(/المحمول/), '٠١٠١٢') // never became a value, and its input is gone while the form checks
    await press()
    expect(save).not.toHaveBeenCalled()
    expect(within(screen.getByRole('alert')).getAllByRole('link').map(plain)).toEqual(['المحمول'])
    type(input(/المحمول/), '٠١٠١٢٣٤٥٦٧٨')
    await press()
    expect(save).toHaveBeenCalledTimes(1)
  })

  test('FM-47 leaving a field while its submission is being checked does not let the submission through', async () => {
    const answers: ReturnType<typeof deferred<string | null>>[] = []
    const validate = vi.fn(() => (answers.push(deferred<string | null>()), answers.at(-1)!.promise))
    const save = vi.fn()
    inScope(
      <Form onSubmit={save} initialValues={{ name: 'منى' }}>
        <FormField name="name" validate={validate}><TextField label="الاسم" /></FormField>
        <FormField name="other"><TextField label="آخر" /></FormField>
      </Form>,
    )
    await act(async () => input('الاسم').focus())
    await act(async () => void fireEvent.submit(input('الاسم').form!)) // Enter
    await act(async () => input('آخر').focus()) // Tab
    expect(save).not.toHaveBeenCalled()
    await act(async () => answers.forEach((answer) => answer.resolve('pattern')))
    expect(save).not.toHaveBeenCalled()
    expect(input('الاسم').getAttribute('aria-invalid')).toBe('true')
    expect(validate).toHaveBeenCalledTimes(1)
  })

  test('FM-48 a form that leaves the page while checking never submits a value its validator refused, and submits one it accepted', async () => {
    for (const [answer, times] of [['pattern', 0], [null, 1]] as const) {
      const gate = deferred<string | null>()
      const save = vi.fn()
      let form!: FormApi
      const Page = () => {
        const [open, setOpen] = useState(true)
        form = useForm({ onSubmit: save, initialValues: { name: 'منى' } })
        return (
          <>
            {open ? <Form form={form}><FormField name="name" validate={() => gate.promise}><TextField label="الاسم" /></FormField><FormSubmit>حفظ</FormSubmit></Form> : null}
            <button type="button" onClick={() => setOpen(false)}>إغلاق</button>
          </>
        )
      }
      inScope(<Page />)
      await press()
      const running = form.submit()
      await press('إغلاق')
      expect(save).not.toHaveBeenCalled()
      await act(async () => gate.resolve(answer))
      expect((await running).ok).toBe(answer === null)
      expect(save).toHaveBeenCalledTimes(times)
      cleanup()
    }
  })

  test('FM-49 "submitted" means saved: a field that was wrong and leaves the page during the check does not turn the attempt into a success nobody saved', async () => {
    const gate = deferred<string | null>()
    const save = vi.fn()
    let form!: FormApi
    const Page = () => {
      form = useForm({ onSubmit: save, initialValues: { name: 'منى', tax: 'x' } })
      const [company, setCompany] = useState(true)
      return (
        <Form form={form}>
          <FormField name="name" validate={() => gate.promise}><TextField label="الاسم" /></FormField>
          {company ? <FormField name="tax" validateOn="change" validate={formRules.minLength(3)}><TextField label="الضريبي" /></FormField> : null}
          <button type="button" onClick={() => { setCompany(false); form.setValue('kind', 'person') }}>فرد</button>
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    inScope(<Page />)
    await act(async () => void type(input('الضريبي'), 'xy'))
    expect(input('الضريبي').getAttribute('aria-invalid')).toBe('true')
    let result!: Promise<unknown>
    await act(async () => void (result = form.submit()))
    await press('فرد')
    await act(async () => gate.resolve(null))
    expect(await result).toEqual({ ok: true })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]![0]).toMatchObject({ kind: 'person' })
  })

  test('FM-50 what someone breaks while the values are being saved does not turn a finished save into a failed one', async () => {
    const gate = deferred<void>()
    let form!: FormApi
    const Page = () => {
      form = useForm({ onSubmit: () => gate.promise, initialValues: { name: 'منى' } })
      return <Form form={form}><FormField name="name" validateOn="change" validate={formRules.minLength(3)}><TextField label="الاسم" /></FormField><FormSubmit>حفظ</FormSubmit></Form>
    }
    inScope(<Page />)
    let result!: Promise<unknown>
    await act(async () => void (result = form.submit()))
    await act(async () => void type(input('الاسم'), 'م'))
    await act(async () => gate.resolve())
    expect(await result).toEqual({ ok: true })
    expect(form.getState()).toMatchObject({ submitted: true, dirty: true })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(input('الاسم').getAttribute('aria-invalid')).toBe('true')
  })

  test('FM-51 server errors are never lost: on a disabled field they go to the form, two of the same sentence are both listed, and no answer at all is success', async () => {
    const save = vi.fn()
    let answer: unknown = { code: { message: 'محجوز.' }, a: { message: 'مرفوض.' }, b: { message: 'مرفوض.' } }
    let form!: FormApi
    const Page = () => {
      form = useForm({ onSubmit: (_values, self) => { save(); self.setErrors(answer as never) } })
      return (
        <Form form={form}>
          <FormField name="code" disabled><TextField label="الكود" /></FormField>
          <FormSubmit>حفظ</FormSubmit>
        </Form>
      )
    }
    inScope(<Page />)
    await press()
    expect(form.getState().submitted).toBe(false)
    expect(within(screen.getByRole('alert')).getAllByRole('listitem').map(plain)).toEqual(['محجوز.', 'مرفوض.', 'مرفوض.'])
    for (answer of [undefined, null, {}]) {
      await press()
      expect(form.getState().submitted).toBe(true)
      expect(screen.queryByRole('alert')).toBeNull()
    }
  })

  test('FM-52 a submit button placed inside another form submits the form it was given, and only that one', async () => {
    const [mine, theirs] = [vi.fn(), vi.fn()]
    const Page = () => {
      const form = useForm({ onSubmit: mine })
      return (
        <>
          <Form form={form}><FormField name="a"><TextField label="a" /></FormField></Form>
          <Form onSubmit={theirs}><FormSubmit form={form}>حفظ</FormSubmit></Form>
        </>
      )
    }
    inScope(<Page />)
    await press()
    expect([mine.mock.calls.length, theirs.mock.calls.length]).toEqual([1, 0])
  })

  test('FM-53 a form that leaves the page while the pointer is down still judges fields when it comes back', async () => {
    const Page = () => {
      const form = useForm()
      const [open, setOpen] = useState(true)
      return (
        <>
          {open ? <Form form={form}><FormField name="a" validate={formRules.minLength(3)}><TextField label="a" /></FormField></Form> : null}
          <button type="button" onClick={() => setOpen(!open)}>toggle</button>
        </>
      )
    }
    inScope(<Page />)
    fireEvent.pointerDown(input('a'))
    await press('toggle')
    fireEvent.pointerUp(document.body)
    await press('toggle')
    type(input('a'), 'x')
    await act(async () => {
      input('a').focus()
      input('a').blur()
    })
    expect(input('a').getAttribute('aria-invalid')).toBe('true')
  })

  test('FM-60 behind a spinner, an edit from outside restarts the check with the hidden fields still in it', async () => {
    const validate = vi.fn(async () => 'pattern')
    const save = vi.fn()
    let form!: FormApi
    const Page = () => {
      form = useForm({ onSubmit: save, initialValues: { name: 'منى' } })
      const { submitting } = useFormState(form)
      return <Form form={form}>{submitting ? null : <FormField name="name" validate={validate}><TextField label="الاسم" /></FormField>}<FormSubmit>حفظ</FormSubmit></Form>
    }
    const gate = deferred<string | null>()
    validate.mockImplementationOnce(() => gate.promise as Promise<string>)
    inScope(<Page />)
    await press()
    await act(async () => form.setValue('source', 'web'))
    await act(async () => gate.resolve(null))
    expect(save).not.toHaveBeenCalled()
    expect(validate).toHaveBeenCalledTimes(2)
    expect(input('الاسم').getAttribute('aria-invalid')).toBe('true')
  })

  test('FM-61 a server error reaches the field of a page that disables or hides its fields while saving; if the field never comes back, the form says it', async () => {
    for (const mode of ['disabled', 'hidden', 'gone'] as const) {
      const Page = () => {
        const form = useForm({ initialValues: { name: 'منى' }, onSubmit: async (_values, self) => { await Promise.resolve(); self.setErrors({ name: { message: 'الاسم مسجّل.' } }) } })
        const { submitting, submitCount } = useFormState(form)
        const shown = mode === 'disabled' || (mode === 'hidden' ? !submitting : submitCount === 0)
        return <Form form={form} disabled={mode === 'disabled' && submitting}>{shown ? <FormField name="name"><TextField label="الاسم" /></FormField> : null}<FormSubmit>حفظ</FormSubmit></Form>
      }
      inScope(<Page />)
      await press()
      expect(plain(within(screen.getByRole('alert')).getByRole('listitem')), mode).toBe(mode === 'gone' ? 'الاسم مسجّل.' : 'الاسم: الاسم مسجّل.')
      if (mode !== 'gone') expect(document.activeElement, mode).toBe(input('الاسم'))
      cleanup()
    }
  })
})

describe('Form — wiring and rules', () => {
  test('FM-54 a Checkbox or Switch with no initial value is wired without being told', async () => {
    const save = vi.fn()
    inScope(
      <Form onSubmit={save}>
        <FormField name="terms" required><Checkbox label="أوافق" /></FormField>
        <FormField name="vip"><Switch label="مميز" /></FormField>
        <FormSubmit>حفظ</FormSubmit>
      </Form>,
    )
    await press()
    expect(save).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: /أوافق/ }))
    fireEvent.click(screen.getByRole('switch', { name: 'مميز' }))
    await press()
    expect(save.mock.calls[0]?.[0]).toEqual({ terms: true, vip: true })
  })

  test('FM-62 the error of a Switch, which has no error of its own, is drawn under it', async () => {
    const { container } = inScope(<Form><FormField name="terms" required><Switch label="أوافق" /></FormField><FormSubmit>حفظ</FormSubmit></Form>)
    await press()
    expect(plain(container.querySelector("[data-hz='form-field'] > [data-slot='error']"))).toBe('هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.')
    expect(container.querySelector('[error]')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('switch'))
  })

  test('FM-55 rules judge what is visible: marks that arrive with a paste (RLM, LRM, isolates) are not characters, and digits of all three systems pass', () => {
    const run = (rule: FormValidator, value: unknown) => rule(value, {}, new AbortController().signal)
    for (const pasted of ['\u200f123', '١٢٣\u200e', '\u2068۱۲۳\u2069']) {
      expect(run(formRules.pattern(/^\d{3}$/), pasted)).toBeNull()
      expect(run(formRules.maxLength(3), pasted)).toBeNull()
      expect(run(formRules.minLength(4), pasted)).toEqual({ code: 'too-short', params: { min: 4 } })
    }
    expect(run(formRules.pattern(/^\d{3}$/), '1\u00a023')).toBe('pattern') // a space inside is visible
  })

  test('FM-56 a validator that rejects stops the form with a safe sentence and tells the developer why', async () => {
    const save = vi.fn()
    inScope(<Form onSubmit={save} initialValues={{ a: 'x' }}><FormField name="a" validate={() => Promise.reject(new Error('offline'))}><TextField label="a" /></FormField><FormSubmit>حفظ</FormSubmit></Form>)
    await press()
    expect(save).not.toHaveBeenCalled()
    expect(plain(screen.getByRole('alert'))).toContain('تعذّر التحقق من هذه القيمة')
    expect(quiet.mock.calls.some(([text, error]: unknown[]) => String(text).includes('"a"') && (error as Error).message === 'offline')).toBe(true)
  })

  test('FM-57 after the answer "leave", the tab does not ask the same question again', () => {
    let asked: boolean | null = null
    const ask = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    const Page = () => {
      const form = useForm()
      const leaving = useUnsavedChanges(form)
      return (
        <>
          <Form form={form}><FormField name="a"><TextField label="a" /></FormField></Form>
          <button type="button" onClick={() => leaving.guard(() => void (asked = ask()))}>exit</button>
          {leaving.pending ? <button type="button" onClick={leaving.leave}>leave</button> : null}
        </>
      )
    }
    inScope(<Page />)
    type(input('a'), 'x')
    fireEvent.click(screen.getByRole('button', { name: 'exit' }))
    fireEvent.click(screen.getByRole('button', { name: 'leave' }))
    expect(asked).toBe(false)
    type(input('a'), 'xy') // still here and typing again
    expect(ask()).toBe(true)
  })

  test('FM-58 StrictMode, long mixed text, tashkeel and a row removed during a check: values are exact and nothing stays registered', async () => {
    const gate = deferred<string | null>()
    const save = vi.fn()
    const signals: AbortSignal[] = []
    let form!: FormApi
    const Rows = () => {
      const items = useFieldArray('items')
      return (
        <>
          {items.rows.map((row) => <FormField key={row.key} name={`${row.name}.t`} required validate={(_v, _a, signal) => (signals.push(signal), gate.promise)}><TextField label={`t${row.index}`} /></FormField>)}
          <button type="button" onClick={() => items.remove(1)}>حذف</button>
        </>
      )
    }
    const long = `${'مُحَمَّد Ahmed ١٢٣ '.repeat(400)}x`
    const Page = () => {
      form = useForm<Record<string, unknown>>({ onSubmit: save, initialValues: { items: [{ t: long }, { t: 'ب' }] } })
      return <Form form={form}><Rows /><FormSubmit>حفظ</FormSubmit></Form>
    }
    const view = inScope(<StrictMode><Page /></StrictMode>)
    await press()
    await press('حذف')
    await act(async () => gate.resolve(null))
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0]![0]).toEqual({ items: [{ t: long }] })
    view.unmount()
    expect(form.internal.entry('items.0.t')).toBeUndefined()
    expect(form.internal.entry('items.1.t')).toBeUndefined()
  })

  test('FM-59 unmounting cancels a running check and leaves no listener on the document', async () => {
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    let signal!: AbortSignal
    const view = inScope(<Form><FormField name="a" validateOn="change" validate={(_v, _a, s) => ((signal = s), new Promise(() => {}))}><TextField label="a" /></FormField></Form>)
    await act(async () => void type(input('a'), 'x'))
    expect(signal.aborted).toBe(false)
    view.unmount()
    expect(signal.aborted).toBe(true)
    for (const kind of ['pointerup', 'pointercancel']) {
      const count = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter(([name]) => name === kind).length
      expect([kind, count(removed)]).toEqual([kind, count(added)])
    }
    added.mockRestore()
    removed.mockRestore()
  })
})
