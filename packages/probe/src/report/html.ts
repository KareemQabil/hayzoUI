// One file, no scripts, no requests: it can be attached to a message. Everything that comes from the page is escaped and
// isolated, so a report about broken direction is not itself broken. Quoted evidence is marked as deliberate.
import { keepOrder, parts, reveal } from '../quote.ts'
import type { Finding, Lang, ProbeResult } from '../types.ts'
import { safetyLines, SEVERITY, STATUS, T } from './text.ts'

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const prose = (s: string): string => parts(s).map((p) => (p.kind === 'quote' ? `<q data-probe-ignore><bdi>${keepOrder(p.text, (n) => `<bdi dir="ltr">${esc(n)}</bdi>`, esc)}</bdi></q>` : p.kind === 'code' ? code(p.text) : esc(p.text))).join('')
const code = (s: string): string => `<code dir="ltr">${esc(reveal(s))}</code>`

const L = {
  ar: { heading: 'ماذا يرى قارئ عربي في هذه الصفحة', brief: 'بيانات الإصلاح لوكيل البرمجة', more: 'عناصر أخرى', field: 'الحقل', kind: 'النوع', outcome: 'النتيجة', summary: 'الخلاصة' },
  en: { heading: 'What a reader of Arabic meets on this page', brief: 'Fix brief for a coding agent', more: 'Other elements', field: 'Field', kind: 'Kind', outcome: 'Outcome', summary: 'Summary' },
} as const

const CSS = `
:root { color-scheme: light dark; --ink: #0c1322; --paper: #faf6ec; --card: #fff; --line: #d9d0bb; --soft: #5b6070; --error: #a33e2c; --warning: #7a5600; --info: #0438b0; }
@media (prefers-color-scheme: dark) { :root { --ink: #f3ecdd; --paper: #0c1322; --card: #151e31; --line: #33405a; --soft: #b3b8c4; --error: #ff9c88; --warning: #fbc74f; --info: #7cc7d6; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.9 "IBM Plex Sans Arabic", "Noto Sans Arabic", "Segoe UI", Tahoma, "Geeza Pro", "DejaVu Sans", sans-serif; }
main { max-width: 60rem; margin-inline: auto; padding: 2rem 1rem 4rem; }
h1 { font-size: 1.75rem; line-height: 1.7; margin: 0; }
h2 { font-size: 1.2rem; line-height: 1.8; margin: 2.5rem 0 .5rem; overflow-wrap: anywhere; }
h3 { font-size: 1.05rem; line-height: 1.8; margin: 0; }
p, dl, ul { margin: .5rem 0; }
code { font: .85em/1.7 ui-monospace, "Cascadia Mono", Menlo, "DejaVu Sans Mono", monospace; overflow-wrap: anywhere; unicode-bidi: isolate; }
.meta, .label { color: var(--soft); font-size: .9rem; }
.totals { display: flex; flex-wrap: wrap; gap: .75rem; list-style: none; padding: 0; margin: 1.25rem 0; }
.totals li { flex: 1 1 8rem; background: var(--card); border: 1px solid var(--line); padding: .5rem 1rem; }
.totals strong { display: block; font-size: 1.75rem; line-height: 1.6; }
article { background: var(--card); border: 1px solid var(--line); padding: 1rem 1.25rem; margin-block: 1rem; }
.tag { font-size: .85rem; font-weight: 700; }
.error { color: var(--error); } .warning { color: var(--warning); } .info { color: var(--info); }
dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: .25rem 1rem; }
dt { color: var(--soft); } dd { margin: 0; overflow-wrap: anywhere; }
.shots { display: flex; flex-wrap: wrap; gap: 1rem; margin-block: .75rem; }
figure { margin: 0; max-width: 100%; }
figure img { display: block; max-width: 100%; height: auto; border: 1px solid var(--line); background: #fff; }
figcaption { color: var(--soft); font-size: .85rem; }
q { quotes: "«" "»"; }
:lang(en) q { quotes: "“" "”"; }
details { margin-block-start: .5rem; } summary { cursor: pointer; }
pre { overflow-x: auto; background: var(--paper); border: 1px solid var(--line); padding: .75rem; font: .8rem/1.7 ui-monospace, Menlo, "DejaVu Sans Mono", monospace; }
.wide { overflow-x: auto; } table { border-collapse: collapse; width: 100%; font-size: .9rem; } th, td { text-align: start; padding: .35rem .6rem; border-block-end: 1px solid var(--line); }
@media (max-width: 34rem) { dl { grid-template-columns: minmax(0, 1fr); gap: 0; } dd { margin-block-end: .5rem; } }
@media print { article { break-inside: avoid; } details { display: none; } }
`

function card(f: Finding, lang: Lang): string {
  const t = T[lang]
  const shots = f.crops.map((c) => `<figure><img src="data:image/png;base64,${c.png.toString('base64')}" width="${c.width}" height="${c.height}" alt=""><figcaption>${prose(c.label[lang])}</figcaption></figure>`).join('')
  return `<article>
<p class="tag ${f.severity}">${SEVERITY[lang][f.severity]} · ${STATUS[lang][f.status]} · ${code(f.id)}</p>
<h3>${prose(f.title[lang])}</h3>
${shots ? `<div class="shots">${shots}</div>` : ''}
<dl>
<dt>${t.observed}</dt><dd>${prose(f.observed[lang])}</dd>
<dt>${t.expected}</dt><dd>${prose(f.expected[lang])}</dd>
<dt>${t.did}</dt><dd>${prose(f.did[lang])}</dd>
<dt>${t.fix}</dt><dd>${prose(f.fix[lang])}</dd>
<dt>${t.where}</dt><dd>${code(f.locator)}</dd>
<dt>${t.sizes}</dt><dd>${code(f.viewports.join(', '))}</dd>
</dl>
${f.count > 1 ? `<details><summary>${L[lang].more} (${f.count - 1})</summary><ul>${f.others.map((o) => `<li>${code(o)}</li>`).join('')}</ul></details>` : ''}
<details><summary>${L[lang].brief}</summary><pre dir="ltr" lang="en"><code>${esc(JSON.stringify(f.brief, null, 2).split('\n').map(reveal).join('\n'))}</code></pre></details>
</article>`
}

export function formatHtml(r: ProbeResult, lang: Lang = 'ar'): string {
  const t = T[lang]
  const l = L[lang]
  const urls = [...new Set([...r.pages.map((p) => p.url), ...r.findings.map((f) => f.url)])]
  const total = (n: number, label: string): string => `<li><strong>${n}</strong>${label}</li>`
  const fields = r.pages.flatMap((p) => p.fields)
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${esc(`${l.heading} — ${new URL(r.target).host}`)}</title>
<style>${CSS}</style>
</head>
<body><main>
<h1>${l.heading}</h1>
<p>${code(r.target)}</p>
<p class="meta">${code(`hayzo-probe ${r.tool.version}`)} · ${code(r.browser)} · ${code(r.startedAt.slice(0, 16).replace('T', ' '))} · ${t.time}: ${(r.durationMs / 1000).toFixed(0)}&nbsp;${t.seconds}</p>
<ul class="totals">${total(r.summary.proven, STATUS[lang].proven)}${total(r.summary.likely, STATUS[lang].likely)}${total(r.summary.needsAPerson, STATUS[lang]['needs-a-person'])}</ul>
${urls
  .map((u) => {
    const mine = r.findings.filter((f) => f.url === u)
    return `<section>${urls.length > 1 ? `<h2>${code(u)}</h2>` : ''}${mine.length ? mine.map((f) => card(f, lang)).join('\n') : `<p>${t.none}</p>`}</section>`
  })
  .join('\n')}
${fields.length ? `<h2>${t.fields}</h2><div class="wide"><table><thead><tr><th>${l.field}</th><th>${l.kind}</th><th>${l.outcome}</th></tr></thead><tbody>${fields.map((f) => `<tr><td><bdi>${esc(reveal(f.label))}</bdi><br>${code(f.locator)}</td><td>${code(f.kind)}</td><td>${code(f.outcome)}</td></tr>`).join('')}</tbody></table></div>` : ''}
${r.skipped.length ? `<h2>${t.skipped}</h2><ul>${r.skipped.map((s) => `<li>${code(s.what)}: ${prose(s.why[lang])}</li>`).join('')}</ul>` : ''}
<h2>${t.safety}</h2>
<ul>${safetyLines(r, lang).map((s) => `<li>${prose(s)}</li>`).join('')}</ul>
<p class="meta">${t.limits}</p>
</main></body></html>
`
}
