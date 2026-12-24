// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { usePress } from './press'

afterEach(cleanup)
const Sample = () => <button type="button" {...usePress({ onPress: () => {} }).props}>x</button>

test('PR-01 the browser does not press again for the repeats of a held Enter', () => {
  render(<Sample />)
  const button = screen.getByRole('button')
  expect(fireEvent.keyDown(button, { key: 'Enter' }), 'the first one presses').toBe(true)
  expect(fireEvent.keyDown(button, { key: 'Enter', repeat: true }), 'a repeat is cancelled').toBe(false)
  expect(fireEvent.keyDown(button, { key: 'Tab', repeat: true }), 'other keys are left alone').toBe(true)
})
