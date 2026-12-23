<div dir="rtl" lang="ar">

# <span dir="ltr">`@hayzo/headless`</span>

محركات سلوك لعناصر الواجهة: القوائم والبحث والجداول والنماذج والتقويم وغيرها، بلا شكل وبلا إطار عمل. تعطيها حالة وحدثًا فتحسب الحالة التالية، وأنت ترسم وتنقل التركيز.

**الحالة: alpha، ولم تُنشر على npm.** الاختبارات اختبارات وحدة، ولم يُجرَّب قارئ شاشة ولا جهاز حقيقي. التفاصيل المسجّلة في <span dir="ltr">[`docs/STATUS.md`](../../docs/STATUS.md)</span>. وإلى أن تُنشر الحزمة، تعمل الأمثلة التالية داخل هذا المستودع.

تعتمد على <span dir="ltr">[`@hayzo/arabic`](../arabic/README.md)</span> وحدها. وإن كنت تستعمل React وتريد مكوّنات جاهزة، فابدأ من <span dir="ltr">[`@hayzo/react`](../react/README.md)</span> المبنية فوقها.

## مثال أول

حقل اختيار مدينة مع بحث. كتب المستخدم «اسك» بلا همزة، ثم ضغط Enter.

```ts
import { createCombobox } from '@hayzo/headless/combobox'

const city = createCombobox({ items: ['القاهرة', 'الإسكندرية', 'أسوان'] })

const typed = city.send({ type: 'input', text: 'اسك' })
console.log(city.view.rows.map((row) => row.key), city.view.rows[0]?.ranges)
console.log(typed.effects)

const entered = city.send({ type: 'key', key: 'Enter' })
console.log(city.value)
console.log(entered.effects.map((effect) => effect.type))
```

```text
[ 'الإسكندرية' ] [ [ 2, 5 ] ]
[
  { type: 'inputChange', text: 'اسك', reason: 'input' },
  { type: 'open', reason: 'input' },
  { type: 'announce', code: 'results', count: 1 }
]
{ key: 'الإسكندرية', text: 'الإسكندرية' }
[ 'inputChange', 'commit', 'close' ]
```

وُجدت «الإسكندرية» مع أن الهمزة لم تُكتب، و<span dir="ltr">`ranges`</span> موضع التظليل في النص الأصلي. والمحرك لم يفتح قائمة ولم يعلن شيئًا: أعاد قائمة بما ينبغي فعله، وكودك ينفّذها.

## نقاط الدخول

<span dir="ltr">`alpha`</span> تعني أن للوحدة اختبارات وحدة وحدودًا مكتوبة. و<span dir="ltr">`experimental`</span> تعني أن شكلها قد يتغير في أي إصدار. القائمة الكاملة للأسماء والأنواع في <span dir="ltr">[`docs/api/headless.txt`](../../docs/api/headless.txt)</span>.

| الوحدة | ما تفعله | أهم ما تصدّره | النضج |
|---|---|---|---|
| <span dir="ltr">`@hayzo/headless`</span> | يجمع سبع وحدات: <span dir="ltr">`collection`</span> و<span dir="ltr">`selection`</span> و<span dir="ltr">`keyboard`</span> و<span dir="ltr">`typeahead`</span> و<span dir="ltr">`virtual`</span> و<span dir="ltr">`table`</span> و<span dir="ltr">`form`</span>. وما عداها يُستورد من مساره | أسماء هذه الوحدات | alpha |
| <span dir="ltr">[`/collection`](src/collection/README.md)</span> | عناصر مرتبة لها مفاتيح، ومنها المتداخلة | <span dir="ltr">`createCollection`</span> | alpha |
| <span dir="ltr">[`/selection`](src/selection/README.md)</span> | اختيار مفرد أو متعدد أو مدى | <span dir="ltr">`selectionReducer`</span>، <span dir="ltr">`selectedKeys`</span> | alpha |
| <span dir="ltr">[`/keyboard`](src/keyboard/README.md)</span> | من المفتاح إلى الحركة المقصودة، في قائمة أو شبكة | <span dir="ltr">`listKeyAction`</span>، <span dir="ltr">`gridKeyAction`</span>، <span dir="ltr">`keyInputFromEvent`</span> | alpha |
| <span dir="ltr">[`/typeahead`](src/typeahead/README.md)</span> | الانتقال إلى عنصر بكتابة أوله | <span dir="ltr">`createTypeahead`</span> | alpha |
| <span dir="ltr">[`/virtual`](src/virtual/README.md)</span> | أي العناصر تُرسم في قائمة طويلة، وموضع التمرير في الواجهة العربية | <span dir="ltr">`computeWindow`</span>، <span dir="ltr">`createSizeCache`</span>، <span dir="ltr">`scrollToIndex`</span> | alpha |
| <span dir="ltr">[`/listbox`](src/listbox/README.md)</span> | قائمة خيارات | <span dir="ltr">`createListbox`</span>، <span dir="ltr">`listboxReducer`</span> | alpha |
| <span dir="ltr">[`/combobox`](src/combobox/README.md)</span> | حقل اختيار مع بحث، ومنه الخيارات التي تأتي من خادم | <span dir="ltr">`createCombobox`</span>، <span dir="ltr">`comboboxReducer`</span> | alpha |
| <span dir="ltr">[`/menu`](src/menu/README.md)</span> | قائمة أوامر وقوائم فرعية | <span dir="ltr">`createMenu`</span>، <span dir="ltr">`menuReducer`</span> | alpha |
| <span dir="ltr">[`/tree`](src/tree/README.md)</span> | شجرة: فتح وطي وتنقل واختيار | <span dir="ltr">`createTree`</span>، <span dir="ltr">`treeReducer`</span> | alpha |
| <span dir="ltr">[`/disclosure`](src/disclosure/README.md)</span> | الأكورديون والتبويبات والتركيز المتجول | <span dir="ltr">`toggleDisclosure`</span>، <span dir="ltr">`tabsKey`</span>، <span dir="ltr">`tabsReducer`</span> | alpha |
| <span dir="ltr">[`/calendar`](src/calendar/README.md)</span> | شبكة الشهر واختيار يوم أو مدى، ميلاديًا أو بأم القرى | <span dir="ltr">`monthGrid`</span>، <span dir="ltr">`calendarReducer`</span>، <span dir="ltr">`calendarView`</span> | alpha |
| <span dir="ltr">[`/numeric-input`](src/numeric-input/README.md)</span> | حقل رقمي يقبل الأرقام العربية ويحفظ موضع المؤشر | <span dir="ltr">`createNumericInput`</span> | alpha |
| <span dir="ltr">[`/otp`](src/otp/README.md)</span> | رمز التحقق المقسّم إلى خانات | <span dir="ltr">`createOtp`</span>، <span dir="ltr">`otpReducer`</span> | alpha |
| <span dir="ltr">[`/range`](src/range/README.md)</span> | المنزلق ومنزلق المدى | <span dir="ltr">`createRange`</span> | alpha |
| <span dir="ltr">[`/pagination`](src/pagination/README.md)</span> | أزرار الصفحات والصفوف الظاهرة | <span dir="ltr">`paginate`</span>، <span dir="ltr">`describePagination`</span> | alpha |
| <span dir="ltr">[`/stepper`](src/stepper/README.md)</span> | خطوات متتابعة، والانتقال الممنوع يقول سببه | <span dir="ltr">`createStepper`</span>، <span dir="ltr">`stepperReducer`</span> | alpha |
| <span dir="ltr">[`/table`](src/table/README.md)</span> | تصفية وترتيب وتجميع وترقيم صفحات وأعمدة | <span dir="ltr">`createTableModel`</span>، <span dir="ltr">`serializeTableState`</span> | alpha |
| <span dir="ltr">[`/form`](src/form/README.md)</span> | قيم النموذج والتحقق والإرسال | <span dir="ltr">`createFormStore`</span> | alpha |
| <span dir="ltr">[`/toast`](src/toast/README.md)</span> | طابور الإشعارات العابرة ومددها | <span dir="ltr">`createToaster`</span>، <span dir="ltr">`toastReducer`</span> | alpha |
| <span dir="ltr">[`/fit`](src/fit/README.md)</span> | اختيار أكمل صيغة تسعها المساحة بدل القص | <span dir="ltr">`fitText`</span>، <span dir="ltr">`fitGroup`</span> | experimental |
| <span dir="ltr">[`/trace`](src/trace/README.md)</span> | حساب يشرح نفسه: من أين جاء هذا المبلغ | <span dir="ltr">`createTrace`</span>، <span dir="ltr">`input`</span>، <span dir="ltr">`step`</span>، <span dir="ltr">`diff`</span> | experimental |

## ما يجب أن تعرفه قبل الاستعمال

### المحرك نقي، والآثار بيانات

المخفِّض (reducer) دالة: حالة وحدث وسياق تدخل، وحالة جديدة تخرج. الحالة القديمة لا تُمس. وما يجب أن يحدث خارج الحساب يرجع في <span dir="ltr">`effects`</span>: ركّز هنا، مرّر إلى هنا، تغيّر الاختيار.

```ts
import { createListboxState, listboxReducer, toCollection } from '@hayzo/headless/listbox'

const ctx = { collection: toCollection(['القاهرة', 'الرياض', 'جدة']), dir: 'rtl' as const, now: () => 0 }
const before = createListboxState(ctx)
const after = listboxReducer(before, { type: 'key', key: 'ArrowDown' }, ctx)

console.log(before.activeKey, '→', after.state.activeKey)
console.log(after.effects)
```

```text
null → القاهرة
[
  { type: 'focus', key: 'القاهرة' },
  { type: 'scrollIntoView', key: 'القاهرة' }
]
```

ترجع <span dir="ltr">`effects`</span> من مخفِّضات <span dir="ltr">`listbox`</span> و<span dir="ltr">`combobox`</span> و<span dir="ltr">`menu`</span> و<span dir="ltr">`tree`</span> و<span dir="ltr">`tabs`</span> و<span dir="ltr">`range`</span> و<span dir="ltr">`otp`</span> و<span dir="ltr">`stepper`</span> و<span dir="ltr">`toast`</span>. أما <span dir="ltr">`selectionReducer`</span> و<span dir="ltr">`calendarReducer`</span> و<span dir="ltr">`disclosureReducer`</span> و<span dir="ltr">`paginationReducer`</span> فترجع الحالة وحدها، إذ ليس لها أثر خارجها. ومحرك <span dir="ltr">`numeric-input`</span> يرجع مع الحالة موضع المؤشر وما رُفض من الإدخال.

### من يحفظ الحالة

| الشكل | من يحفظ الحالة |
|---|---|
| المخفِّضات، و<span dir="ltr">`createOtp`</span> و<span dir="ltr">`createStepper`</span> و<span dir="ltr">`createTree`</span> و<span dir="ltr">`createRange`</span> و<span dir="ltr">`createNumericInput`</span> | أنت: تمرّر الحالة وتأخذ التالية |
| <span dir="ltr">`createListbox`</span> و<span dir="ltr">`createCombobox`</span> و<span dir="ltr">`createMenu`</span> و<span dir="ltr">`createToaster`</span> و<span dir="ltr">`createFormStore`</span> | الكائن الذي أنشأته |

### لا ساعة ولا مؤقت من عندها

الحزمة لا تستدعي <span dir="ltr">`Date.now`</span> ولا <span dir="ltr">`setTimeout`</span>. ما يحتاج وقتًا يأخذه منك: <span dir="ltr">`createToaster({ now, setTimeout, clearTimeout })`</span>، و<span dir="ltr">`today`</span> في التقويم، و<span dir="ltr">`scheduler`</span> لتأخير التحقق في النموذج. ومن دون <span dir="ltr">`scheduler`</span> يجري التحقق فورًا بلا تأخير. ومرّر <span dir="ltr">`now`</span> إلى <span dir="ltr">`createListbox`</span> و<span dir="ltr">`createMenu`</span> و<span dir="ltr">`createTree`</span>، فمن دونها لا تعمل مهلة الكتابة للانتقال.

### الاتجاه مُعطى والأسهم منطقية

لا تقرأ المحركات الاتجاه من الصفحة. السهم الأيسر يعني «التالي» في واجهة عربية و«السابق» في إنجليزية:

```ts
import { listKeyAction } from '@hayzo/headless/keyboard'

console.log(listKeyAction({ key: 'ArrowLeft' }, { orientation: 'horizontal', dir: 'rtl' }))
console.log(listKeyAction({ key: 'ArrowLeft' }, { orientation: 'horizontal', dir: 'ltr' }))
```

```text
next
prev
```

والاستثناء <span dir="ltr">`otp`</span>: خاناته من اليسار إلى اليمين دائمًا، فلا يأخذ اتجاهًا.

### القيم

الأرقام والتواريخ والمبالغ بالقيم نفسها في <span dir="ltr">[`@hayzo/arabic`](../arabic/README.md)</span>: الفارغ <span dir="ltr">`null`</span>، والتاريخ نص ISO، والمبلغ بالوحدات الصغرى. وتصفية القوائم والجداول تستعمل مطابقتها المتسامحة مع الهمزات والتاء المربوطة والتشكيل.

## الحدود

- **لا رسم ولا ARIA:** الأدوار والخصائص ونقل التركيز وقياس العناصر على طبقة الربط.
- **الأحداث الحقيقية لم تُجرَّب هنا:** ترتيب أحداث المتصفح ومحررات الإدخال (IME) ولوحات مفاتيح الهاتف مأخوذ من المواصفات، والاختبارات في Node.
- **الجدول** لا يجلب بيانات. صفحة الخادم تُمرَّر جاهزة مع <span dir="ltr">`page: null`</span>.
- **النموذج** يخاطب بنود القوائم بمواضعها (<span dir="ltr">`items.0.qty`</span>). المفاتيح الثابتة من <span dir="ltr">`list(path).keys()`</span>، وربطها بالمواضع عليك.
- **التمرير الأفقي** في <span dir="ltr">`virtual`</span> يفترض السلوك القياسي لـ<span dir="ltr">`scrollLeft`</span> في الاتجاه من اليمين إلى اليسار، ولا يكشف المتصفحات القديمة التي تخالفه.
- **إعادة كتابة:** الوحدات <span dir="ltr">`keyboard`</span> و<span dir="ltr">`selection`</span> و<span dir="ltr">`typeahead`</span> و<span dir="ltr">`virtual`</span> كُتبت من جديد من عقدها المنشور بعد ضياع الأصل، وقد تخالفه فيما لم يحدده العقد.

ولكل وحدة حدودها المفصّلة في ملفها.

</div>
