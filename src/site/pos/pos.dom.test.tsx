// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { SiteProvider } from '../prefs'
import { PosPage } from './PosPage'

const open = () => render(<SiteProvider initial={{ language: 'en', numerals: 'latn' }}><PosPage delay={{ answer: 0, giveUp: 0 }} /></SiteProvider>)
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const scan = (code: string) => {
  const search = screen.getAllByRole('searchbox')[0]!
  fireEvent.change(search, { target: { value: code } })
  fireEvent.keyDown(search, { key: 'Enter' })
}
const book = () => [...document.querySelectorAll('.hzs-pos-book dd')].map((dd) => dd.textContent)
const payCash = async (amount: string) => {
  press(/^Pay/)
  fireEvent.change(await screen.findByRole('textbox', { name: /Amount received/ }), { target: { value: amount } })
  press('Complete the sale')
  return screen.findByRole('dialog', { name: 'Sale complete' })
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

test('POS-40 scanned in Arabic digits, paid in cash with change, and stored by the server', async () => {
  open()
  scan('٢٠٠٠٠٠١')
  scan('2000010')
  const receipt = await payCash('200')
  expect(receipt.textContent).toMatch(/Give the customer.*20\.00/)
  expect(within(receipt).getByText('T1-000001')).toBeTruthy()
  press('New sale')
  await waitFor(() => expect(book()).toEqual(['1', '1', '1', '0']))
})

test('POS-41 a lost card answer survives a reload, offers no second charge, and is settled by asking', async () => {
  const first = open()
  fireEvent.click(screen.getByRole('radio', { name: 'Charges, answer lost' }))
  scan('2000001')
  press(/^Pay/)
  fireEvent.click(await screen.findByRole('radio', { name: 'Card' }))
  press(/^Charge the card/)
  await screen.findByRole('button', { name: 'Ask the bank for the result' })
  expect(screen.queryByRole('button', { name: /^Charge the card/ })).toBeNull()
  first.unmount()

  open()
  press('Back to the payment')
  fireEvent.click(await screen.findByRole('button', { name: 'Ask the bank for the result' }))
  await screen.findByRole('dialog', { name: 'Sale complete' })
  press('New sale')
  await waitFor(() => expect(book()).toEqual(['1', '1', '1', '1']))
})

test('POS-42 sold without a connection, then sent once it is back, and stored once although confirmations are lost', async () => {
  open()
  fireEvent.click(screen.getByRole('switch', { name: /Connection works/ }))
  scan('2000003')
  await payCash('12')
  press('New sale')
  expect(book()).toEqual(['0', '0', '1', '0'])
  fireEvent.click(screen.getByRole('switch', { name: /confirmation is lost/ }))
  fireEvent.click(screen.getByRole('switch', { name: /Connection works/ }))
  await waitFor(() => expect(Number(book()[0])).toBeGreaterThan(1))
  expect(book().slice(1)).toEqual(['1', '1', '0'])
})
