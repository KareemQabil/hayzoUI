// Emptying a field and entering a text into it, shared by the probes that use fields.
import type { Visit } from '../browser.ts'

export async function enter(visit: Visit, ref: number, text: string, method: 'type' | 'paste'): Promise<boolean> {
  if (!(await empty(visit, ref))) return false
  if (method === 'paste') await visit.paste(ref, text)
  else await visit.type(text)
  return true
}

/** Selects everything and deletes it; a field that ignores selection gets one Backspace per character. */
export async function empty(visit: Visit, ref: number): Promise<boolean> {
  if (!(await visit.lib('focus', ref))) return false
  await visit.lib('clear', ref)
  await visit.page.keyboard.press('Delete')
  let value = (await visit.lib('state', ref)).value
  if (value) await visit.page.keyboard.press('End')
  for (let i = 0; value && i < 40; i++) {
    await visit.page.keyboard.press('Backspace')
    const next = (await visit.lib('state', ref)).value
    if (next === value) break
    value = next
  }
  return true
}
