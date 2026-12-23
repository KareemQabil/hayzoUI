// @vitest-environment jsdom
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../testing'
import { Checkbox, Dialog, Drawer, Popover, RadioGroup, Switch, Table, Tabs, TextField, Tooltip } from './index'

afterEach(() => {
  cleanup()
  document.body.removeAttribute('style')
})

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PAY = [{ value: 'cash', label: 'نقدًا' }, { value: 'card', label: 'بطاقة' }] as const
const TABS = [{ value: 'a', label: 'الطلبات', content: 'أ' }, { value: 'b', label: 'العملاء', content: 'ب' }] as const
/** What a caller might try to overwrite: the component's own hooks must survive. */
const hostile = { 'data-hz': 'mine', 'data-invalid': '', 'data-disabled': '', 'data-state': 'mine' }
const host = { className: 'host', style: { marginBlockStart: 12 }, 'data-testid': 'host' }
const hosted = (el: Element | null) => [el?.className, (el as HTMLElement | null)?.style.marginBlockStart, el?.getAttribute('data-testid')]

describe('root passthrough and explicit invalid on every component', () => {
  test('RPT-01 Checkbox: ref → <input>; className, style, id, data-* → root; invalid needs no message', () => {
    const ref = createRef<HTMLInputElement>()
    const { container } = inScope(<Checkbox ref={ref} label="الشروط" id="terms" invalid {...host} {...hostile} data-disabled={undefined} />)
    const root = container.querySelector('#terms')!
    const input = screen.getByRole('checkbox', { name: 'الشروط' })
    expect(ref.current).toBe(input)
    expect(hosted(root)).toEqual(['host', '12px', 'host'])
    expect([root.getAttribute('data-hz'), root.hasAttribute('data-invalid'), root.hasAttribute('data-disabled'), input.id, input.getAttribute('aria-invalid')]).toEqual(['checkbox', true, false, 'terms-control', 'true'])
    expect(root.querySelector("[data-slot='error']")).toBeNull()
    cleanup()
    inScope(<Checkbox label="الشروط" {...hostile} />)
    expect(screen.getByRole('checkbox').closest('[data-hz]')!.hasAttribute('data-invalid')).toBe(false)
    expect(screen.getByRole('checkbox').hasAttribute('aria-invalid')).toBe(false)
  })

  test('RPT-02 RadioGroup: the <fieldset> is root and primary element; invalid without a message; own role and ARIA stay', () => {
    const ref = createRef<HTMLFieldSetElement>()
    inScope(<RadioGroup ref={ref} label="الدفع" options={PAY} id="pay" invalid {...host} {...hostile} role="group" />)
    const group = screen.getByRole('radiogroup', { name: 'الدفع' })
    expect(ref.current).toBe(group)
    expect(hosted(group)).toEqual(['host', '12px', 'host'])
    expect([group.id, group.getAttribute('data-hz'), group.getAttribute('aria-invalid'), group.hasAttribute('data-invalid'), group.hasAttribute('data-disabled')]).toEqual(['pay', 'radio-group', 'true', true, false])
    expect(group.querySelector("[data-slot='error']")).toBeNull()
  })

  test('RPT-03 Switch: ref → the <button role="switch">; className, style, id, data-* → root', () => {
    const ref = createRef<HTMLButtonElement>()
    const { container } = inScope(<Switch ref={ref} label="الإشعارات" id="notify" {...host} {...hostile} />)
    const root = container.querySelector('#notify')!
    expect(ref.current).toBe(screen.getByRole('switch', { name: 'الإشعارات' }))
    expect(hosted(root)).toEqual(['host', '12px', 'host'])
    expect([root.getAttribute('data-hz'), root.hasAttribute('data-disabled'), ref.current!.id]).toEqual(['switch', false, 'notify-control'])
  })

  test('RPT-04 Tabs: ref and attributes → root; ids derive from id; selecting the selected tab reports nothing (hook-level guard)', () => {
    const ref = createRef<HTMLDivElement>()
    const onValueChange = vi.fn()
    inScope(<Tabs ref={ref} label="أقسام" items={TABS} id="sections" onValueChange={onValueChange} {...host} data-hz="mine" data-orientation="mine" />)
    const root = ref.current!
    expect(hosted(root)).toEqual(['host', '12px', 'host'])
    expect([root.id, root.getAttribute('data-hz'), root.getAttribute('data-orientation')]).toEqual(['sections', 'tabs', 'horizontal'])
    expect(screen.getAllByRole('tab').map((t) => t.id)).toEqual(['sections-tab-0', 'sections-tab-1'])
    fireEvent.click(screen.getByRole('tab', { name: 'الطلبات' }))
    expect(onValueChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('tab', { name: 'العملاء' }))
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('b')
  })

  test('RPT-05 Dialog and Drawer: ref → the panel (role="dialog"); className, style, id, data-* → the root; variant and state hooks stay', async () => {
    for (const [As, hz, axis, value] of [[Dialog, 'dialog', 'data-size', 'md'], [Drawer, 'drawer', 'data-side', 'inline-end']] as const) {
      const ref = createRef<HTMLDivElement>()
      inScope(<As ref={ref} open onOpenChange={() => {}} title="حذف الفاتورة" id="confirm" {...host} {...hostile} {...{ [axis]: 'mine' }} />)
      await act(async () => {})
      const panel = screen.getByRole('dialog', { name: 'حذف الفاتورة' })
      const root = document.getElementById('confirm')!
      expect(ref.current, hz).toBe(panel)
      expect(panel.parentElement, hz).toBe(root)
      expect(hosted(root), hz).toEqual(['host', '12px', 'host'])
      expect([root.getAttribute('data-hz'), root.getAttribute('data-state'), root.getAttribute(axis)], hz).toEqual([hz, 'open', value])
      cleanup()
    }
  })

  test('RPT-06 Popover: ref and attributes → the panel; caller style keeps position on top; id is what aria-controls points at; onKeyDown is composed', async () => {
    const ref = createRef<HTMLDivElement>()
    const onKeyDown = vi.fn()
    inScope(
      <Popover ref={ref} defaultOpen trigger={<button>تفاصيل</button>} title="الرصيد" id="balance" className="host" style={{ left: 999, maxInlineSize: 300 }} data-testid="host" onKeyDown={onKeyDown} {...hostile} role="menu">
        <button>نسخ</button>
      </Popover>,
    )
    await act(async () => {})
    const panel = screen.getByRole('dialog', { name: 'الرصيد' })
    expect(ref.current).toBe(panel)
    expect([panel.id, panel.className, panel.getAttribute('data-testid'), panel.getAttribute('data-hz'), panel.getAttribute('data-state')]).toEqual(['balance', 'host', 'host', 'popover', 'open'])
    expect(screen.getByRole('button', { name: 'تفاصيل' }).getAttribute('aria-controls')).toBe('balance')
    expect(panel.style.maxInlineSize).toBe('300px')
    expect(panel.hasAttribute('data-positioned')).toBe(true)
    expect(panel.style.left).not.toBe('999px') // the measured position wins over a caller's left/top
    fireEvent.keyDown(panel, { key: 'a' })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
  })

  test('RPT-07 Tooltip: ref and attributes → the tooltip; id is what aria-describedby points at; disabled never shows it', () => {
    const ref = createRef<HTMLDivElement>()
    inScope(
      <Tooltip ref={ref} content="اختصار: Ctrl+S" defaultOpen id="save-tip" className="host" data-testid="host" role="status" data-hz="mine">
        <button>حفظ</button>
      </Tooltip>,
    )
    const tip = screen.getByRole('tooltip')
    expect(ref.current).toBe(tip)
    expect([tip.id, tip.className, tip.getAttribute('data-testid'), tip.getAttribute('data-hz')]).toEqual(['save-tip', 'host', 'host', 'tooltip'])
    expect(screen.getByRole('button', { name: 'حفظ' }).getAttribute('aria-describedby')).toBe('save-tip')
    cleanup()
    inScope(
      <Tooltip content="x" defaultOpen disabled>
        <button>حفظ</button>
      </Tooltip>,
    )
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  test('RPT-08 Table: ref → the <table>; className, style, id, data-* → the root; aria-busy stays the component’s', () => {
    const ref = createRef<HTMLTableElement>()
    const { container } = inScope(<Table ref={ref} label="العملاء" rows={[{ id: '1', name: 'أحمد Khaled' }]} rowKey={(r) => r.id} columns={[{ key: 'name', header: 'الاسم', accessor: (r) => r.name }]} id="customers" {...host} data-hz="mine" />)
    const root = container.querySelector('#customers')!
    expect(ref.current).toBe(screen.getByRole('table'))
    expect(hosted(root)).toEqual(['host', '12px', 'host'])
    expect([root.getAttribute('data-hz'), root.hasAttribute('aria-busy')]).toEqual(['table', false])
    expect(root.hasAttribute('rows')).toBe(false) // own props never leak to the DOM
    expect([...root.attributes].map((a) => a.name).sort()).toEqual(['class', 'data-hz', 'data-testid', 'id', 'style'])
    // Mixed-script cell text still goes through the shared MixedText: the Latin word is isolated.
    expect([...root.querySelectorAll('td bdi bdi')].map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['ltr', 'Khaled']])
  })

  test('RPT-09 vocabulary: no component file declares an is* prop, emphasis, intent or a pending state; none accepts dir', () => {
    const files = fs.readdirSync(HERE, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
    expect(files.length).toBeGreaterThan(15)
    for (const file of [...files.map((f) => path.join(HERE, f)), path.join(HERE, '../behavior/press.ts'), path.join(HERE, '../behavior/field.ts')]) {
      const source = fs.readFileSync(file, 'utf8')
      expect(source.match(/\bis(Disabled|ReadOnly|Required|Pending|Invalid|Loading)\b|\b(emphasis|intent)\??:|data-(emphasis|intent|pending)|\bisPending\b/g) ?? [], file).toEqual([])
    }
    // @ts-expect-error dir is never a prop: direction comes from the experience scope
    const withDir = <TextField label="الاسم" dir="ltr" />
    // @ts-expect-error isDisabled was renamed to disabled
    const oldName = <Switch label="x" isDisabled />
    expect([withDir.type, oldName.type]).toEqual([TextField, Switch])
  })
})
