<div dir="rtl" lang="ar">

# إضافة مكوّن

المثال الكامل هو <span dir="ltr">[`Separator`](../packages/react/src/components/separator/)</span>، فانسخ بنيته. واتفق على المكوّن في مسألة قبل أن تبدأ ([المساهمة](../CONTRIBUTING.md)).

</div>

```
packages/react/src/components/<name>/
  <name>.tsx          the component
  contract.ts         <NAME>_CONTRACT: AtomContract
  <name>.test.tsx     the four gates
  index.ts            exports the component, its props type and the contract
  README.md
packages/styles/src/components/<name>/
  tokens.ts           export const layer: TokenLayer   (id 'hz-components-<name>')
  <name>.css          the recipe, inside @layer hayzo
  index.ts            export { layer } from './tokens'
```

<div dir="rtl" lang="ar">

لا تضف المكوّن بيدك إلى <span dir="ltr">`components/index.ts`</span>، ولا طبقته إلى <span dir="ltr">`BASE_LAYERS`</span>: يفعل ذلك الأمر <span dir="ltr">`pnpm gen`</span>.

## ملف المكوّن

</div>

```tsx
import { useId, type ReactNode, type Ref } from 'react'
import { MixedText } from '../../internal/mixed-text'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/separator/separator.css'

interface SeparatorOwnProps {
  orientation?: 'horizontal' | 'vertical'
  label?: ReactNode
  decorative?: boolean
  ref?: Ref<HTMLDivElement>
}
export type SeparatorProps = SeparatorOwnProps & RootDomProps<'div', SeparatorOwnProps>

export function Separator({ orientation = 'horizontal', label, decorative = false, ref, ...rest }: SeparatorProps) {
  useExperience()
  // …
  return (
    <div {...rest} ref={ref} data-hz="separator" data-orientation={orientation} role={decorative ? 'none' : 'separator'}>
      {/* parts carry data-slot */}
    </div>
  )
}
```

<div dir="rtl" lang="ar">

1. ضع خصائص المكوّن في واجهة واحدة، والنوع النهائي <span dir="ltr">`Own & RootDomProps<'div', Own>`</span>. و<span dir="ltr">`ref`</span> منها، ونوعه نوع العنصر الأساسي.
2. انشر <span dir="ltr">`rest`</span> أولًا، ثم اكتب <span dir="ltr">`data-hz`</span> وسمات المحاور والحالة وARIA.
3. إذا كان للجذر معالجات أو أنماط خاصة به فاستعمل <span dir="ltr">`mergeProps(rest, own)`</span>. ولا تمحُ سمة ARIA جاءت من المستخدم حين لا تكتبها أنت.
4. استدعِ الخطّافات بلا شرط: <span dir="ltr">`useId()`</span> أولًا، ثم اختر.
5. إذا احتجت إلى العنصر أيضًا، فاجمع المرجعين بـ<span dir="ltr">`useMergedRefs`</span>.
6. كل جزء يحمل <span dir="ltr">`data-slot`</span>، بلا أسماء أصناف.
7. خذ الاتجاه واللغة والأرقام من <span dir="ltr">`useExperience()`</span>، والنصوص الجاهزة من <span dir="ltr">`pickLabels(locale, { ar, en })`</span>.
8. النص الحر الذي قد يخلط لغتين يمر بـ<span dir="ltr">`MixedText`</span>، وما هو لقارئ الشاشة وحده يوضع في <span dir="ltr">`VisuallyHidden`</span>.
9. الحالة عبر <span dir="ltr">`useControllableState`</span>، وتوصيل الخانات عبر <span dir="ltr">`useFieldIds`</span> و<span dir="ltr">`fieldControlAria`</span>.
10. ما يُعرض خارج موضعه يمر بـ<span dir="ltr">`ScopedPortal`</span>، والقوائم تستعمل <span dir="ltr">`useAnchoredPosition`</span>.

## ملفات الشكل

</div>

```ts
// packages/styles/src/components/separator/tokens.ts
export const layer: TokenLayer = {
  id: 'hz-components-separator',
  type: 'component',
  tokens: [
    alias('component.separator.color', 'color', 'color.border.default'),
    alias('component.separator.gap', 'dimension', 'control.gap'),
    // …
  ],
}
```

<div dir="rtl" lang="ar">

- كل رمز إحالة إلى رمز دلالي، مع <span dir="ltr">`overridableBy: []`</span>.
- الرمز الذي يتبع السياق اسمه <span dir="ltr">`height`</span> أو <span dir="ltr">`padding`</span> أو <span dir="ltr">`font-size`</span> أو <span dir="ltr">`gap`</span> أو <span dir="ltr">`target-min`</span>، أو ينتهي بـ<span dir="ltr">`size`</span>. وما يتبع النمط البصري لا يحمل هذه الأسماء.
- الوصفة داخل <span dir="ltr">`@layer hayzo`</span>، وتقرأ متغيرات مكوّنها وحدها (<span dir="ltr">`--hz-component-<name>-*`</span>)، وتستعمل الخصائص المنطقية.

## ملف الاختبار: أربع بوابات

</div>

```tsx
// @vitest-environment jsdom
import { layer } from '@hayzo/styles/components/separator'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'

const recipe = readStyles('@hayzo/styles/components/separator/separator.css')

test('SEP-01 …', () => { inScope(<Separator />) /* gate 1: behaviour */ })
test('SEP-05 …', { timeout: EVERY_SELECTION_TIMEOUT }, () => { expectIdenticalBehaviorDom(<Sample />) })   // gate 2
test('SEP-06 …', () => { expectRecipeReadsOnlyOwnTokens(recipe, 'separator', layer)      // gate 3
                         expectTokenNamesFollowOwnership(layer) })
test('SEP-07 …', () => { expectContractMatchesDom(SEPARATOR_CONTRACT, roots) })          // gate 4
```

<div dir="rtl" lang="ar">

السلوك، ثم ثبات DOM في كل الأنماط، ثم أن الوصفة لا تقرأ إلا رموزها، ثم مطابقة العقد. اختر بادئة لا يستعملها أحد، واجعل العنوان ادعاءً، وأضف اختبارًا يشغّل أول مثال في README المكوّن.

## ما لا يتغير

- <span dir="ltr">`useControllableState`</span> لا يستدعي <span dir="ltr">`onValueChange`</span> بقيمة تساوي الحالية، ولا عند تغيّر الخصائص.
- المكوّن يرسم DOM السلوك نفسه في كل نمط ومظهر وسياق.
- أجزاء العقد هي بالضبط الأجزاء التي يرسمها المكوّن.
- <span dir="ltr">`platform/portal.tsx`</span> لا يستورد ورقة أنماط ولا مكوّنًا.

</div>
