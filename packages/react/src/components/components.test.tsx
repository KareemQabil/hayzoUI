// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { componentLayer } from '@hayzo/styles'
import { ALL_SELECTIONS, DEFAULT_SELECTION as AR, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, inScope, readStyles } from '../testing'
import { BUTTON_CONTRACT, Button, ExperienceScope, TEXT_FIELD_CONTRACT, TextField } from './index'

afterEach(cleanup)

describe('Button', () => {
  test('AT-BT-01 an async press is loading until it settles: a double click calls onPress once', async () => {
    let resolve!: () => void
    const onPress = vi.fn(() => new Promise<void>((r) => (resolve = r)))
    inScope(<Button onPress={onPress}>حفظ</Button>)
    const button = screen.getByRole('button')
    fireEvent.click(button)
    fireEvent.click(button)
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect((button as HTMLButtonElement).disabled).toBe(false) // stays focusable while loading
    expect(button.textContent).toContain('جارٍ التنفيذ')
    await act(async () => resolve())
    expect(button.hasAttribute('data-loading')).toBe(false)
    fireEvent.click(button)
    expect(onPress).toHaveBeenCalledTimes(2)
  })

  test('AT-BT-05 under StrictMode (effects run twice) an async press still settles back to idle', async () => {
    const { StrictMode } = await import('react')
    let resolve!: () => void
    const onPress = vi.fn(() => new Promise<void>((r) => (resolve = r)))
    render(<StrictMode><ExperienceScope selection={AR}><Button onPress={onPress}>حفظ</Button></ExperienceScope></StrictMode>)
    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(button.hasAttribute('data-loading')).toBe(true)
    await act(async () => resolve())
    expect(button.hasAttribute('data-loading')).toBe(false)
    fireEvent.click(button)
    expect(onPress).toHaveBeenCalledTimes(2)
  })

  test('AT-BT-02 disabled uses the native attribute and never calls onPress', () => {
    const onPress = vi.fn()
    inScope(<Button disabled onPress={onPress}>حذف</Button>)
    const button = screen.getByRole('button') as HTMLButtonElement
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(onPress).not.toHaveBeenCalled()
  })

  test('AT-BT-03 Enter or Space on a loading button is swallowed (no second form submission)', () => {
    inScope(<Button loading>تأكيد</Button>)
    const button = screen.getByRole('button')
    for (const key of ['Enter', ' ']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      button.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }
  })

  test('AT-BT-04 internal strings follow the experience language, not a prop', () => {
    inScope(<Button loading>Save</Button>, { ...AR, language: 'en' })
    expect(screen.getByRole('button').textContent).toContain('Working')
  })

  test('AT-BT-06 root passthrough: ref, className, style, id, data-* and aria-* reach the <button>; own hooks cannot be clobbered', () => {
    const ref = createRef<HTMLButtonElement>()
    const hostile = { 'data-hz': 'mine', 'data-tone': 'mine', 'data-loading': '' }
    inScope(<Button ref={ref} className="host" style={{ marginInlineStart: 4 }} id="save" data-testid="save-button" aria-label="حفظ العميل" name="action" value="save" tone="danger" {...hostile}>حفظ</Button>)
    const button = screen.getByRole('button')
    expect(ref.current).toBe(button)
    expect(button.className).toBe('host')
    expect(button.style.marginInlineStart).toBe('4px')
    expect([button.id, button.getAttribute('data-testid'), button.getAttribute('aria-label'), button.getAttribute('name'), button.getAttribute('value')]).toEqual(['save', 'save-button', 'حفظ العميل', 'action', 'save'])
    expect([button.getAttribute('data-hz'), button.getAttribute('data-tone'), button.getAttribute('data-variant'), button.getAttribute('data-size')]).toEqual(['button', 'danger', 'solid', 'md'])
    expect(button.hasAttribute('data-loading')).toBe(false) // a state attribute is the component's, present or absent
    expect(button.getAttribute('type')).toBe('button')
  })

  test('AT-BT-07 native handlers pass through: onClick runs before onPress, never while loading or disabled, and preventDefault in it skips onPress', () => {
    const calls: string[] = []
    const onKeyDown = vi.fn()
    const onPointerDown = vi.fn()
    inScope(<Button onClick={() => calls.push('click')} onPress={() => void calls.push('press')} onKeyDown={onKeyDown} onPointerDown={onPointerDown}>حفظ</Button>)
    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(calls).toEqual(['click', 'press'])
    fireEvent.keyDown(button, { key: 'a' })
    fireEvent.pointerDown(button, { button: 0 })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
    expect(onPointerDown).toHaveBeenCalledTimes(1)
    expect(button.hasAttribute('data-pressed')).toBe(true) // the component's own pointer handler still ran
    cleanup()

    const onPress = vi.fn()
    inScope(<Button onClick={(event) => event.preventDefault()} onPress={onPress}>حفظ</Button>)
    fireEvent.click(screen.getByRole('button'))
    expect(onPress).not.toHaveBeenCalled()
    cleanup()

    const onClick = vi.fn()
    inScope(
      <>
        <Button loading onClick={onClick}>أ</Button>
        <Button disabled onClick={onClick}>ب</Button>
      </>,
    )
    for (const blocked of screen.getAllByRole('button')) fireEvent.click(blocked)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('TextField', () => {
  test('AT-TF-01 empty is null, never an empty string; controlled and uncontrolled share one contract', () => {
    const onValueChange = vi.fn()
    inScope(<TextField label="اسم العميل" defaultValue="أحمد" onValueChange={onValueChange} />)
    const input = screen.getByLabelText('اسم العميل') as HTMLInputElement
    fireEvent.change(input, { target: { value: '' } })
    expect(onValueChange).toHaveBeenLastCalledWith(null)
    fireEvent.change(input, { target: { value: 'سارة' } })
    expect(onValueChange).toHaveBeenLastCalledWith('سارة')
    expect(input.value).toBe('سارة')
  })

  test('AT-TF-02 label, error and description are wired; not invalid without an error or the invalid prop', () => {
    inScope(<TextField label="البريد" description="نرسل عليه الفاتورة" error="أدخل بريدًا صحيحًا" required />)
    const input = screen.getByLabelText(/البريد/) as HTMLInputElement
    const [first, second] = (input.getAttribute('aria-describedby') ?? '').split(' ')
    expect(document.getElementById(first!)?.textContent).toContain('أدخل بريدًا صحيحًا')
    expect(document.getElementById(second!)?.textContent).toBe('نرسل عليه الفاتورة')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.required).toBe(true)
    cleanup()
    inScope(<TextField label="البريد" description="نرسل عليه الفاتورة" />)
    expect(screen.getByLabelText('البريد').hasAttribute('aria-invalid')).toBe(false)
  })

  test('AT-TF-03 content direction: inherited by default, explicit for always-LTR data', () => {
    inScope(
      <>
        <TextField label="الاسم" />
        <TextField label="البريد" contentDirection="ltr" type="email" />
      </>,
    )
    expect(screen.getByLabelText('الاسم').hasAttribute('dir')).toBe(false)
    expect(screen.getByLabelText('البريد').getAttribute('dir')).toBe('ltr')
  })

  test('AT-TF-04 invalid is explicit and needs no message; an error message implies it; an empty error is no error', () => {
    const { container } = inScope(<TextField label="الكود" invalid />)
    const root = container.querySelector("[data-hz='field']")!
    const input = screen.getByLabelText('الكود')
    expect(root.hasAttribute('data-invalid')).toBe(true)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(root.querySelector("[data-slot='error']")).toBeNull()
    expect(input.hasAttribute('aria-describedby')).toBe(false)
    cleanup()
    inScope(<TextField label="الكود" error="الكود غير صحيح" invalid={false} />)
    expect(screen.getByLabelText('الكود').getAttribute('aria-invalid')).toBe('true')
    cleanup()
    const empty = inScope(<TextField label="الكود" error="" />)
    expect(screen.getByLabelText('الكود').hasAttribute('aria-invalid')).toBe(false)
    expect(empty.container.querySelector("[data-slot='error']")).toBeNull()
  })

  test('AT-TF-05 root passthrough: ref reaches the <input>; className, style, id and data-* reach the root; own hooks cannot be clobbered', () => {
    const ref = createRef<HTMLInputElement>()
    const hostile = { 'data-hz': 'mine', 'data-invalid': '' }
    const { container } = inScope(<TextField ref={ref} label="الاسم" description="كما في البطاقة" className="host" style={{ maxInlineSize: 320 }} id="customer-name" data-testid="name-field" {...hostile} />)
    const root = container.querySelector('#customer-name') as HTMLElement
    const input = screen.getByLabelText('الاسم')
    expect(ref.current).toBe(input)
    expect([root.getAttribute('data-hz'), root.className, root.style.maxInlineSize, root.getAttribute('data-testid')]).toEqual(['field', 'host', '320px', 'name-field'])
    expect(root.hasAttribute('data-invalid')).toBe(false)
    expect([input.id, input.getAttribute('aria-describedby')]).toEqual(['customer-name-control', 'customer-name-description'])
    expect(input.className).toBe('')
    expect(container.querySelectorAll('[dir]').length).toBe(1) // still only the scope
  })
})

const Sample = () => (
  <form>
    <TextField label="L" defaultValue="v" description="d" required />
    <TextField label="L" error="e" />
    <TextField label="L" disabled />
    <Button>A</Button>
    <Button tone="neutral" variant="outline" size="sm">B</Button>
    <Button tone="danger" variant="ghost" size="lg" loading>C</Button>
    <Button disabled>D</Button>
  </form>
)

describe('invariants across experiences', () => {
  test('AT-INV-01 the same Button and TextField produce identical behavior DOM in all 18 compositions, light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(ALL_SELECTIONS).toHaveLength(18)
    const shape = expectIdenticalBehaviorDom(<Sample />, { roots: (container) => [container.querySelector('form')!] })
    for (const hook of ['data-hz=button', 'data-hz=field', 'data-tone=danger', 'data-variant=ghost', 'data-size=lg', 'data-loading=', 'data-invalid=', 'data-disabled=', 'aria-busy=true', 'aria-describedby=#', 'required=']) expect(shape, hook).toContain(hook)
  })

  test('AT-INV-02 the scope, not the component, carries direction, language, numerals and density', () => {
    const { container } = inScope(<Sample />, { visual: 'soft', context: 'pos', language: 'ar' })
    const scope = container.firstElementChild as HTMLElement
    expect([scope.dir, scope.lang, scope.dataset.numerals, scope.dataset.density]).toEqual(['rtl', 'ar-EG', 'arab', 'touch'])
    expect(container.querySelectorAll('[dir]').length).toBe(1)
    expect(scope.style.getPropertyValue('--hz-component-button-height-md')).toBe('52px')
  })
})

describe('contracts', () => {
  test('AT-CT-01 every slot in a contract is styled by its recipe, and every variant value has a selector', () => {
    const button = readStyles('@hayzo/styles/recipes/button.css')
    for (const slot of BUTTON_CONTRACT.anatomy.filter((s) => s !== 'root')) expect(button, slot).toContain(`[data-slot='${slot}']`)
    for (const [name, values] of Object.entries(BUTTON_CONTRACT.variants)) {
      // The defaults need no selector of their own: accent tone, md size; ghost is the unstyled base.
      for (const value of values) if (!(name === 'tone' && value === 'accent') && !(name === 'size' && value === 'md') && !(name === 'variant' && value === 'ghost')) expect(button, `${name}=${value}`).toContain(`[data-${name}='${value}']`)
    }
    const field = readStyles('@hayzo/styles/recipes/field.css')
    for (const slot of TEXT_FIELD_CONTRACT.anatomy.filter((s) => s !== 'root')) expect(field, slot).toContain(`[data-slot='${slot}']`)
    expect(Object.keys(BUTTON_CONTRACT.variants)).toEqual(['tone', 'variant', 'size'])
    expect(button).not.toMatch(/data-(intent|emphasis|pending)/)
  })

  test('AT-CT-02 rendered slots are exactly the contract anatomy', () => {
    const { container } = inScope(
      <>
        <Button iconStart={<i />} iconEnd={<i />}>A</Button>
        <Button loading>B</Button>
        <TextField label="L" required description="d" error="e" />
      </>,
    )
    expect(expectContractMatchesDom(BUTTON_CONTRACT, container.querySelectorAll("[data-hz='button']"))).toEqual(['icon-end', 'icon-start', 'label', 'spinner'])
    expectContractMatchesDom(TEXT_FIELD_CONTRACT, container.querySelector("[data-hz='field']"))
  })

  test('AT-CT-03 the button and field recipes are layered, colour-free, and read only their own tokens, which resolve in every composition, light and dark', () => {
    expect(expectRecipeReadsOnlyOwnTokens(readStyles('@hayzo/styles/recipes/button.css'), 'button', componentLayer).length).toBeGreaterThan(20)
    expect(expectRecipeReadsOnlyOwnTokens(readStyles('@hayzo/styles/recipes/field.css'), 'field', componentLayer).length).toBeGreaterThan(20)
  })
})
