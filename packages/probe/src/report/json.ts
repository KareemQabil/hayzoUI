import type { ProbeResult } from '../types.ts'

/** The whole result without the pictures. `fixBriefs` is what a coding agent needs, one entry per finding. */
export function formatJson(r: ProbeResult): string {
  const { findings, ...rest } = r
  return `${JSON.stringify(
    {
      ...rest,
      findings: findings.map(({ crops, brief: _brief, ...f }) => ({ ...f, crops: crops.map((c) => ({ label: c.label, width: c.width, height: c.height })) })),
      fixBriefs: findings.map((f) => f.brief),
    },
    null,
    2,
  ).replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`
}
