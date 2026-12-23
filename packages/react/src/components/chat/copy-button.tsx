/** Copies a text and says so, on the button and to a screen reader. Internal: used by code blocks and messages. */
import { useEffect, useRef, useState } from 'react'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { Button } from '../button'
import { Icon } from '../icon'
import type { ChatLabels } from './labels'

const SHOWN_FOR = 2000

export function CopyButton({ text, label, labels }: { text: () => string; label: string; labels: ChatLabels }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
    }
  }, [])
  const copy = async () => {
    let next: 'copied' | 'failed' = 'copied'
    try {
      await navigator.clipboard.writeText(text())
    } catch {
      next = 'failed'
    }
    // The browser may answer after the message is gone.
    if (!mounted.current) return
    clearTimeout(timer.current)
    setState(next)
    timer.current = setTimeout(() => setState('idle'), SHOWN_FOR)
  }
  const outcome = state === 'copied' ? labels.copied : state === 'failed' ? labels.copyFailed : ''
  return (
    <>
      <Button variant="ghost" tone="neutral" size="sm" aria-label={label} iconStart={<Icon name={state === 'copied' ? 'check' : state === 'failed' ? 'warning' : 'copy'} />} onPress={copy}>
        {outcome || labels.copy}
      </Button>
      {/* The name of the button stays the action; what happened is said once. */}
      <VisuallyHidden aria-live="polite">{outcome}</VisuallyHidden>
    </>
  )
}
