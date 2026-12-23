<div dir="rtl" lang="ar">

# النموذج — `Form` (FM)

```tsx
<Form onSubmit={save}>
  <FormField name="name" required><TextField label="اسم العميل" /></FormField>
  <FormSubmit>حفظ</FormSubmit>
</Form>
```

هذا نموذج كامل: يتحقق قبل الإرسال، ويرسل مرة واحدة مهما تكرر الضغط، وينقل التركيز إلى أول حقل خاطئ في ترتيب
الصفحة، ويعرض ملخصًا («حقل واحد يحتاج إلى تصحيح.») فيه رابط لكل حقل. والرسائل بلغة النطاق وأرقامه. وإن أعادت
`save` وعدًا (promise) بقي الزر مشغولًا إلى أن ينتهي. الاختبار `FM-01` يشغّل هذا المقطع.

## المستويات

| المستوى | متى |
|---|---|
| `<Form>` و`<FormField>` و`<FormSubmit>` | الحالة المعتادة، ومع أي حقل من حيز أو عنصر HTML عادي |
| `useForm()` | حين يحتاج شيء خارج النموذج إلى قيمه أو حالته |
| `useFormField()` | حين تكون الحقول من مكتبة أخرى (shadcn أو MUI أو Ant Design)، بلا أي مكوّن من حيز |
| `createFormStore` من `@hayzo/headless/form` | خارج React |

### مع حقول ليست من حيز

لا يلزم `ExperienceScope`. من غيره العربية والأرقام اللاتينية هما الافتراضي، ويغيّرهما `useForm({ locale, numerals })`.

```tsx
const form = useForm({ onSubmit: save })
return <form {...form.getFormProps()}><Name form={form} /><button>حفظ</button></form>

function Name({ form }) {
  const name = useFormField('name', { form, required: true })
  return (
    <>
      <label {...name.getLabelProps()}>الاسم</label>
      <input {...name.getInputProps()} />
      {name.error ? <p {...name.getErrorProps()}>{name.error}</p> : null}
    </>
  )
}
```

## `FormField`

ابنه واحد من ثلاثة:

- **حقل من حيز**: يستلم `value` و`onValueChange` و`error` و`required` و`disabled` و`name`. ومع `Checkbox` و`Switch`
  يستلم `checked` و`onCheckedChange` من تلقاء نفسه. ولمكوّن اختيار من عندك بلا قيمة ابتدائية تُكتب `kind="checked"`.
- **عنصر عادي** (`input` أو `textarea` أو `select`): يستلم خصائصه الأصلية، ويرسم `FormField` العنوان والوصف والخطأ.
- **دالة** `(field) => …` لكل ما عدا ذلك: `field.getInputProps()` و`field.getFieldProps()` و`field.value` و`field.checking`.

| الخاصية | المعنى |
|---|---|
| `name` | مسار القيمة: `name` أو `address.city` أو `items.0.price` |
| `required` | لا يُقبل الفراغ. وكتابتها على الحقل نفسه تكفي |
| `validate` | دالة أو قائمة دوال، ويتوقف الفحص عند أول خطأ |
| `validateOn` | `'blur'` (الافتراضي) أو `'change'` أو `'submit'`. والإرسال يفحص كل الحقول دائمًا |
| `debounceMs` | مع `'change'`: انتظار توقف الكتابة |
| `dependsOn` | مسارات يُعاد الفحص حين تتغير |

الحقل الفارغ الذي لم يُكتب فيه شيء لا يُعد خطأ عند مغادرته قبل أول محاولة إرسال.

## التحقق

الدالة تُرجع **رمزًا** لا جملة، أو `null` إن قُبلت القيمة:

```tsx
const messages = {
  'customer.duplicate': { ar: 'يوجد عميل مسجّل باسم «{name}».', en: 'A customer named “{name}” already exists.' },
} // خارج المكوّن

const duplicate = async (value, values, signal) => {
  const match = await findCustomer(value, { signal })
  return match ? { code: 'customer.duplicate', params: { name: match.name } } : null
}

<Form messages={messages}>
  <FormField name="name" required validate={[formRules.minLength(3), duplicate]}>…</FormField>
</Form>
```

- `formRules`: `minLength` و`maxLength` (بعدد الحروف كما يعدّها القارئ، والحرف مع تشكيله واحد)، و`min` و`max` للأرقام،
  و`pattern` (تقارن الأرقام على أنها 0–9 أيًّا كان نظام كتابتها، فـ`/^\d+$/` تقبل «١٢٣»). وعلامات الاتجاه الخفية التي
  تأتي مع اللصق لا تُحسب حروفًا، لكنها تبقى في القيمة كما لُصقت.
- الفحص غير المتزامن يُلغى بأول حرف جديد (`signal`)، والإجابة المتأخرة لا أثر لها، ويظهر «جارٍ التحقق…» ما دام يعمل فقط.
- الجملة الجاهزة، من خادم مثلًا، تُمرَّر `{ message: '…' }`. والرمز المجهول لا يظهر للمستخدم: تحذير في وحدة التحكم وجملة عامة.
- **أخطاء الخادم**: `onSubmit={async (values, form) => form.setErrors(await save(values))}`. والمسار الذي لا حقل له، أو حقله معطّل، يصير خطأ على النموذج كله. و`null` تعني لا أخطاء.
- **رفض `onSubmit`** يُبلَّغ إلى `onSubmitError` (أو إلى وحدة التحكم)، وتظهر جملة في الملخص، ولا يضيع ما كُتب.

### مخطط من مكتبة أخرى

`validate` على `<Form>` دالة واحدة: القيم تدخل، والأخطاء بحسب المسار تخرج. فلا اعتماد على أي مكتبة. ومهايئ zod كاملًا
(يشغّله الاختبار `FM-23` مع كائن له شكل `safeParse`، لا مع zod نفسها):

```ts
const fromZod = (schema) => (values) => {
  const result = schema.safeParse(values)
  if (result.success) return null
  const errors = {}
  for (const { path, message } of result.error.issues) errors[path.join('.')] ??= { message }
  return errors
}

<Form validate={fromZod(customerSchema)}>…</Form>
```

والقيمة الفارغة هنا `null` لا `''`، فيُكتب المخطط على هذا.

## القوائم

```tsx
const items = useFieldArray('items', { required: true, label: 'أصناف الطلب' })
<div {...items.getGroupProps()}>
  {items.rows.map((row) => (
    <div key={row.key}>
      <FormField name={`${row.name}.title`}><TextField label="الصنف" /></FormField>
      <Button onPress={() => items.remove(row.key)}>حذف</Button>
    </div>
  ))}
  <Button onPress={() => items.append()}>إضافة صنف</Button>
</div>
```

المفتاح ثابت مهما تحرك السطر، فلا ينتقل نص سطر أو خطؤه إلى غيره. والتركيز يذهب إلى السطر الجديد عند الإضافة، وإلى
السطر الذي حل محل المحذوف عند الحذف. وفي الملخص يُذكر رقم السطر: «الصنف، السطر 2».

## قراءة الحالة

`useForm()` تُرجع كائنًا ثابتًا، والكتابة في حقل لا تعيد رسم المكوّن الذي استدعاها ولا الحقول الأخرى (`FM-08`).

```tsx
const { submitting, dirty, valid, submitted, submitCount } = useFormState(form)
const country = useFormValue('country', form)   // لحقل يعتمد على آخر
form.getValues(); form.setValue('city', 'CAI'); form.focus('phone')
form.reset()                                    // إلى القيم الابتدائية. ويكفي <button type="reset">
form.reset(record)                              // قيم ابتدائية جديدة
await form.submit()                             // { ok: true } أو { ok: false, reason }
```

بعد حفظ ناجح تصير القيم المحفوظة هي الأصل، فتعود `dirty` إلى `false`. و`reset()` تعود إلى القيم الابتدائية لا إلى المحفوظة.

## المغادرة قبل الحفظ

```tsx
const leaving = useUnsavedChanges(form)
<Button onPress={() => { leaving.guard(() => router.push('/customers')) }}>خروج</Button>
// leaving.pending تفتح حوارك، وفيه leaving.title وleaving.description وleaving.leave() وleaving.stay()
```

لا تعرف أي موجّه (router). ومن أجاب بالمغادرة لا يسأله المتصفح مرة ثانية عن القيم نفسها. وإغلاق علامة التبويب يسأل عنه المتصفح بنصه هو ولغته هو.

## الثوابت

- إرسال واحد في الوقت الواحد. والاستدعاء الثاني يعيد الوعد نفسه.
- قيمة تغيّرت أثناء فحص الإرسال تُفحص من جديد قبل حفظها.
- **ما كُتب ولم يصر قيمة يوقف الإرسال ولا يضيع**: رقم هاتف ناقص، أو تاريخ كُتب منه جزء. الحقل يعطي النموذج `null`،
  فيكشف النموذج النص الظاهر في الحقل أو `aria-invalid` عليه (`FM-15` و`FM-39`).
- الفارغ `null` دائمًا. والمفتاح الغائب و`null` والقائمة الفارغة سواء عند حساب `dirty`.
- الخطأ الآتي من الخادم يبقى إلى أن تتغير قيمة حقله أو يُعاد الإرسال، ولا تكفي مغادرة الحقل لإخفائه.
- **تعطيل الحقول أو إخفاؤها أثناء الإرسال** (`disabled={submitting}` أو مؤشر انتظار مكانها) لا يوقف فحصها: تُفحص
  كما كانت لحظة الضغط. ومن أغلق النموذج أثناء الفحص يكتمل إرساله إن قُبلت القيم، ولا يُرسل شيء إن رُفضت.
- `submitted` و`{ ok: true }` تعنيان أن `onSubmit` اكتملت. وخطأ يظهر أثناء الحفظ لا يقلب حفظًا تم إلى فشل.
- حقل خرج من الصفحة قبل الإرسال لا يُفحص، وتبقى قيمته بين القيم المرسلة. والحقل المعطّل لا يُفحص أبدًا.
- من انتقل إلى حقل آخر أثناء الفحص لا يُسحب منه التركيز.
- مغادرة الحقل بالمؤشر لا تُظهر الخطأ إلا بعد رفع الضغط، حتى لا يتحرك الزر من تحت المؤشر فتضيع الضغطة.

## الحدود المعروفة

- **الدليل**: اختبارات وحدات في jsdom، ونظرة واحدة في Chromium (العربية والإنجليزية، فاتح وداكن، مضغوط ولمس، وألوان
  مفروضة). لا متصفح آخر، ولا قارئ شاشة، ولا جهاز حقيقي. والصياغة العربية لم يراجعها محرر من أهل اللغة.
- الخطأ الذي يظهر بعد مغادرة الحقل مربوط به، لكنه لا يُعلن وحده. ويُعلن الملخص بعد محاولة الإرسال.
- سلوك قارئات الشاشة مع `aria-relevant` على تنبيه لم يُجرَّب.
- كل تغيير يُعرض على كل حقل موجود (ولا يُعاد رسم إلا ما تغيّر). لم يُقَس مع آلاف الحقول.
- القوائم المتداخلة: حذف سطر من القائمة الخارجية أو نقله يعيد بناء أسطر القوائم التي بداخلها.
- `name` نص عادي لا يفحصه المترجم على نوع القيم.
- `radio` و`file` العاديان غير موصولين: `RadioGroup` للأول، ودالة مع `field.setValue` للثاني.
- `formRules.min` و`max` للأرقام فقط. وللمبالغ والتواريخ حدود في حقولها.
- `Switch` لا يستلم `error`، فيرسم `FormField` الخطأ تحته، لكنه غير مربوط به لقارئ الشاشة.
- لا تخطيط يضع العنوان بجانب الحقل، ولا نماذج مولّدة من مخطط، ولا خطوات متعددة.

</div>
