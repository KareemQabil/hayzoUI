<div dir="rtl" lang="ar">

# أنماط حقل الهاتف

```ts
import { layer } from '@hayzo/styles/components/phone-field'
```

`tokens.ts` طبقة رموز المكوّن (`hz-components-phone-field`): كل رمز اسم بديل لرمز دلالي، بلا قيمة خاصة به. و`phone-field.css` الوصفة داخل `@layer hayzo`، وتقرأ `--hz-component-phone-field-*` فقط.

الاختبار `PN-21` في `packages/react/src/components/phone-field/` يتحقق من أن الرموز كلها مستعملة وتُحل في كل تجربة، ومن التباين (4.5:1 للنص و3:1 للحدود) في الفاتح والداكن، ومن أن ارتفاع السطر يكفي العربية.

حد معروف: حقل النظام الناعم (Soft) بلا حدّ ظاهر في الوضع العادي، وهو قرار ذلك النظام لكل الحقول.

</div>
