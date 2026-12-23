import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ChildCase } from './harness.ts'

/** The HTML a component produces. The judge reads it outside the sandbox. */
export function runMarkup(item: ChildCase, exports: Record<string, unknown>): string {
  const Component = exports[item.call]
  if (Component === undefined) throw new Error(`the module does not export ${item.call}`)
  return renderToStaticMarkup(createElement(Component as ComponentType<Record<string, unknown>>, (item.args?.[0] ?? {}) as Record<string, unknown>))
}
