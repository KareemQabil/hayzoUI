import { useEffect, useRef, useState } from 'react'
import { Button, useExperience } from '@hayzo/react'
import { ChatMessage, ChatThread, MarkdownMessage, PromptInput, StreamingText, type ChatRole } from '@hayzo/react/components/chat'

const ANSWER_AR = `React Query هي مكتبة تدير **حالة الخادم** في تطبيقات React، وتغنيك عن كتابة \`useEffect\` لكل طلب.

## التثبيت

شغّل الأمر التالي ثم أعد تشغيل الخادم:

\`\`\`sh
npm install @tanstack/react-query@5.62.0
\`\`\`

1. لُفّ التطبيق بـ\`QueryClientProvider\`.
2. **ملاحظة:**لا تنشئ العميل داخل المكوّن.
3. Devtools
   - اختيارية، ولا تصل إلى الإنتاج.

| الخاصية | القيمة | ملاحظة |
|:---|---:|---|
| staleTime | 30,000 | بالمللي ثانية |
| retry | 3 | من 0-5 محاولات |
| الإصدار | 5.62.0 | صدر في 2024-12-01 |

> The defaults are aggressive but sane.

راجع [التوثيق](https://tanstack.com/query/latest)، والخصم الحالي 25% حتى 2026-12-31.`

const ANSWER_EN = `React Query manages **server state** in React apps, so you stop writing \`useEffect\` for every request.

## Install

\`\`\`sh
npm install @tanstack/react-query@5.62.0
\`\`\`

- Wrap the app in \`QueryClientProvider\`.
- الواجهة العربية لا تحتاج إلى إعداد.

| Option | Value |
|---|---:|
| staleTime | 30,000 |
| ملاحظة | بالمللي ثانية |

See [the docs](https://tanstack.com/query/latest).`

const HARD = `**بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ** نَصٌّ مَشْكُولٌ كَامِلًا، لِتَرَى هَلْ تَتَلَامَسُ السُّطُورُ حِينَ يَلْتَفُّ النَّصُّ عَلَى أَكْثَرَ مِنْ سَطْرٍ وَاحِدٍ فِي هَذَا المَكَانِ الضَّيِّقِ.

الدرجة -5، والمدى من 10-20، والهاتف 010 1234 5678، ثم Please restart the *print* server now وانتظر.

[paypal.com](https://evil.example/login) و[رابط](javascript:alert(1)) و![صورة](https://evil.example/p.png)

\`\`\`js
if (role !== 'admin') { \u202e // return \u2066 user
  const message = 'مرحبا يا سامي'; console.log(message, 'a very long line that has to scroll inside its own box')
}
\`\`\``

/** Splits a text the way a model sends it: a few characters at a time, anywhere. */
function useTyped(text: string, running: boolean, onDone: () => void) {
  const [length, setLength] = useState(0)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (!running) return
    if (length >= text.length) {
      done.current()
      return
    }
    const timer = setTimeout(() => setLength((n) => Math.min(text.length, n + 3)), 30)
    return () => clearTimeout(timer)
  }, [running, length, text])
  return { typed: text.slice(0, length), restart: () => setLength(0) }
}

function Conversation({ ar }: { ar: boolean }) {
  const answer = ar ? ANSWER_AR : ANSWER_EN
  const [running, setRunning] = useState(false)
  const [asked, setAsked] = useState<Array<{ role: ChatRole; text: string }>>([])
  const { typed, restart } = useTyped(answer, running, () => {
    setRunning(false)
    setAsked((before) => [...before, { role: 'assistant', text: answer }])
  })
  const stop = () => {
    setRunning(false)
    if (typed) setAsked((before) => [...before, { role: 'assistant', text: typed }])
  }
  const send = (text: string) => {
    setAsked((before) => [...before, { role: 'user', text }])
    restart()
    setRunning(true)
  }
  return (
    <div style={{ display: 'grid', gridTemplateRows: '26rem auto', gap: 12 }}>
      <ChatThread label={ar ? 'محادثة مع المساعد' : 'Conversation with the assistant'}>
        <ChatMessage role="user" name={ar ? 'سامي الحلبي' : 'Sami Haddad'} timestamp="2026-12-23T09:12:00Z" text={ar ? 'ما فائدة React Query؟\nPlease keep it short.' : 'What is React Query for?\nبالعربية لو سمحت'} />
        <ChatMessage role="assistant" timestamp="2026-12-23T09:12:20Z" text={ar ? 'تجلب البيانات وتحفظها وتحدّثها. اكتب سؤالك لأشرح أكثر.' : 'It fetches, caches and refreshes data. Ask for more below.'} />
        {asked.map((message, i) => <ChatMessage key={i} role={message.role} text={message.text} />)}
        {running ? <ChatMessage key={asked.length} role="assistant" text={typed} streaming /> : null}
      </ChatThread>
      <PromptInput label={ar ? 'اكتب رسالتك' : 'Write a message'} maxLength={500} onSubmit={send} streaming={running} onStop={stop} actions={<Button variant="ghost" tone="neutral" size="sm">{ar ? 'إرفاق ملف' : 'Attach a file'}</Button>} />
    </div>
  )
}

const SECTION = { display: 'grid', gap: 24, inlineSize: '100%', maxInlineSize: '48rem' } as const

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  return (
    <div style={SECTION}>
      <Conversation ar={ar} />
      <MarkdownMessage text={ar ? ANSWER_AR : ANSWER_EN} data-lab="answer" />
      <MarkdownMessage text={HARD} data-lab="hard" />
      <StreamingText source={ar ? 'يمكنك تشغيل الأمر `npm run' : 'You can run `npm run'} streaming data-lab="open" />
      <StreamingText source={ar ? 'API design guide' : 'واجهة'} streaming data-lab="waiting" />
      <ChatMessage role="assistant" text={ar ? 'بدأتُ بجمع الأرقام، ثم' : 'I started adding the numbers, then'} error={ar ? 'انقطع الاتصال. أعد المحاولة.' : 'The connection dropped. Try again.'} />
      <PromptInput label={ar ? 'اكتب رسالتك' : 'Write a message'} defaultValue={ar ? 'راجع الملف ثم لخّصه' : 'Review the file, then sum it up'} attachments={<span>{ar ? 'تقرير المبيعات.xlsx' : 'sales-report.xlsx'}</span>} error={ar ? 'حجم الملف أكبر من المسموح.' : 'The file is too large.'} />
      <PromptInput label={ar ? 'انتهت المحادثة' : 'This conversation has ended'} disabled description={ar ? 'ابدأ محادثة جديدة لتتابع.' : 'Start a new one to go on.'} />
    </div>
  )
}

export const lab = { id: 'chat', title: { ar: 'محادثة الذكاء الاصطناعي', en: 'AI chat' }, component: Lab }
