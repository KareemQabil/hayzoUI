// hayzo-audit-disable-file all -- the catalogue quotes each defect as its example
// The rule catalogue. Ids are stable: a rule is never renumbered and an id is never reused.
// Every rule carries a one-line message, the reason in two sentences and a fix, in Arabic and English.
import type { Bilingual, Confidence, Rule, RuleArea, Severity } from './types.ts'

function rule(
  id: string,
  severity: Severity,
  confidence: Confidence,
  fixable: boolean,
  title: Bilingual,
  reason: Bilingual,
  fix: Bilingual,
  bad: string,
  good: string,
): Rule {
  const area = id.split('-')[1] as RuleArea
  return { id, area, severity, confidence, fixable, title, reason, fix, example: { bad, good } }
}

export const RULES: readonly Rule[] = [
  // ───────────────────────────── CSS ─────────────────────────────
  rule(
    'HZ-CSS-001', 'warning', 'certain', true,
    { ar: 'هامش فيزيائي (يسار/يمين) لا يتبع اتجاه النص', en: 'Physical margin (left/right) does not follow the text direction' },
    {
      ar: 'الخاصية تبقى على الجهة نفسها في واجهة RTL، فتظهر المسافة في الناحية الخطأ. الخصائص المنطقية تنقلب مع الاتجاه دون أي كود إضافي.',
      en: 'The property stays on the same physical side in an RTL interface, so the gap appears on the wrong side. Logical properties flip with the direction without extra code.',
    },
    { ar: 'استخدم margin-inline-start / margin-inline-end.', en: 'Use margin-inline-start / margin-inline-end.' },
    '.tag { margin-left: 8px; }',
    '.tag { margin-inline-start: 8px; }',
  ),
  rule(
    'HZ-CSS-002', 'warning', 'certain', true,
    { ar: 'حشو فيزيائي (يسار/يمين) لا يتبع اتجاه النص', en: 'Physical padding (left/right) does not follow the text direction' },
    {
      ar: 'الحشو يبقى على الجهة نفسها في RTL، فتلتصق الأيقونة أو النص بالحافة الخطأ. الخصائص المنطقية تنقلب مع الاتجاه.',
      en: 'The padding stays on the same side in RTL, so the icon or text hugs the wrong edge. Logical properties flip with the direction.',
    },
    { ar: 'استخدم padding-inline-start / padding-inline-end.', en: 'Use padding-inline-start / padding-inline-end.' },
    '.field { padding-right: 32px; }',
    '.field { padding-inline-end: 32px; }',
  ),
  rule(
    'HZ-CSS-003', 'warning', 'likely', false,
    { ar: 'إزاحة فيزيائية (left/right) لعنصر موضوع يدويًا', en: 'Physical offset (left/right) on a positioned element' },
    {
      ar: 'العنصر يبقى ملتصقًا بالحافة نفسها في RTL (زر الإغلاق، الشارة، القائمة المنسدلة). لا يُصلَّح آليًا لأن left: 50% مع translateX توسيط صحيح في الاتجاهين.',
      en: 'The element stays pinned to the same edge in RTL (close button, badge, dropdown). It is not auto-fixed because left: 50% with translateX is correct centring in both directions.',
    },
    { ar: 'استخدم inset-inline-start / inset-inline-end، واترك حالات التوسيط كما هي.', en: 'Use inset-inline-start / inset-inline-end; leave centring cases as they are.' },
    '.close { position: absolute; right: 12px; }',
    '.close { position: absolute; inset-inline-end: 12px; }',
  ),
  rule(
    'HZ-CSS-004', 'warning', 'certain', true,
    { ar: 'حد فيزيائي (border-left/right) لا يتبع اتجاه النص', en: 'Physical border side (border-left/right) does not follow the text direction' },
    {
      ar: 'الخط الجانبي للاقتباس أو العنصر النشط يبقى على اليسار في RTL بينما يبدأ السطر من اليمين. الخصائص المنطقية تضعه عند بداية السطر في الاتجاهين.',
      en: 'The accent bar of a quote or active item stays on the left in RTL while the line starts on the right. Logical properties put it at the line start in both directions.',
    },
    { ar: 'استخدم border-inline-start / border-inline-end ومشتقاتها (\u200E-width، \u200E-style، \u200E-color).', en: 'Use border-inline-start / border-inline-end and their -width, -style, -color longhands.' },
    'blockquote { border-left: 3px solid; }',
    'blockquote { border-inline-start: 3px solid; }',
  ),
  rule(
    'HZ-CSS-005', 'warning', 'certain', true,
    { ar: 'محاذاة نص فيزيائية (text-align: left/right)', en: 'Physical text alignment (text-align: left/right)' },
    {
      ar: 'النص العربي يُحاذى إلى اليسار قسرًا فيبدو كأنه نص إنجليزي مقلوب. القيمتان start و end تتبعان اتجاه العنصر.',
      en: 'Arabic text is forced to the left and reads like mirrored English. The values start and end follow the element direction.',
    },
    { ar: 'استخدم text-align: start أو end.', en: 'Use text-align: start or end.' },
    '.cell { text-align: left; }',
    '.cell { text-align: start; }',
  ),
  rule(
    'HZ-CSS-006', 'warning', 'certain', true,
    { ar: 'تعويم فيزيائي (float/clear: left/right)', en: 'Physical float (float/clear: left/right)' },
    {
      ar: 'العنصر المعوَّم يبقى في الجهة نفسها في RTL فينعكس ترتيب القراءة. القيمتان inline-start و inline-end تتبعان الاتجاه.',
      en: 'The floated element stays on the same side in RTL, which reverses the reading order. The values inline-start and inline-end follow the direction.',
    },
    { ar: 'استخدم float: inline-start / inline-end (أو flex/grid).', en: 'Use float: inline-start / inline-end (or flex/grid).' },
    '.thumb { float: left; }',
    '.thumb { float: inline-start; }',
  ),
  rule(
    'HZ-CSS-007', 'warning', 'certain', true,
    { ar: 'نصف قطر زاوية فيزيائي (border-top-left-radius…)', en: 'Physical corner radius (border-top-left-radius…)' },
    {
      ar: 'الزوايا المستديرة تبقى في الجهة نفسها في RTL، فتظهر مجموعة الأزرار أو الحقل الملتصق بحواف مقلوبة. الزوايا المنطقية تتبع بداية السطر ونهايته.',
      en: 'Rounded corners stay on the same side in RTL, so a button group or attached field shows flipped edges. Logical corners follow the line start and end.',
    },
    { ar: 'استخدم border-start-start-radius / border-start-end-radius / border-end-start-radius / border-end-end-radius.', en: 'Use border-start-start-radius / border-start-end-radius / border-end-start-radius / border-end-end-radius.' },
    '.first { border-top-left-radius: 8px; }',
    '.first { border-start-start-radius: 8px; }',
  ),
  rule(
    'HZ-CSS-008', 'warning', 'likely', false,
    { ar: 'اختصار بأربع قيم غير متماثل بين اليمين واليسار', en: 'Four-value shorthand that differs between right and left' },
    {
      ar: 'الاختصار (margin، padding، inset، border-radius…) يثبّت قيمة اليمين وقيمة اليسار فيزيائيًا ولا ينقلب في RTL. لا يُصلَّح آليًا لأن البديل خاصيتان منطقيتان وليس استبدالًا حرفيًا.',
      en: 'The shorthand (margin, padding, inset, border-radius…) fixes the right and left values physically and does not flip in RTL. It is not auto-fixed because the replacement is two logical properties, not a literal substitution.',
    },
    { ar: 'افصلها إلى \u200E*-block و \u200E*-inline (مثل margin-block و margin-inline)، وللزوايا استخدم الخصائص المنطقية الأربع.', en: 'Split it into *-block and *-inline (e.g. margin-block and margin-inline); for corners use the four logical radius properties.' },
    '.chip { padding: 4px 8px 4px 24px; }',
    '.chip { padding-block: 4px; padding-inline: 24px 8px; }',
  ),
  rule(
    'HZ-CSS-009', 'info', 'likely', false,
    { ar: 'موضع خلفية أو كائن بكلمة left/right', en: 'Background or object position using left/right' },
    {
      ar: 'أيقونة الخلفية (سهم القائمة، أيقونة البحث) تبقى في الجهة نفسها في RTL فتتراكب مع النص. لا يوجد بديل منطقي مدعوم على نطاق واسع لـ background-position.',
      en: 'A background icon (select arrow, search glyph) stays on the same side in RTL and overlaps the text. There is no widely supported logical alternative for background-position.',
    },
    { ar: 'أضف قاعدة \u200E[dir="rtl"]\u200E تعكس الموضع، أو ارسم الأيقونة كعنصر حقيقي وضعه بـ inset-inline.', en: 'Add a [dir="rtl"] rule that flips the position, or draw the icon as a real element placed with inset-inline.' },
    'select { background-position: right 8px center; }',
    'select { background-position: right 8px center; }\n[dir="rtl"] select { background-position: left 8px center; }',
  ),
  rule(
    'HZ-CSS-010', 'info', 'review', false,
    { ar: 'تحريك أفقي (translateX / transform-origin) قد يعتمد على الاتجاه', en: 'Horizontal transform (translateX / transform-origin) that may depend on direction' },
    {
      ar: 'التحويلات تعمل على محاور فيزيائية ولا تنقلب أبدًا، فاللوحة الجانبية تنزلق من الجهة الخطأ في RTL. التوسيط بـ \u200E-50% سليم ولا يُبلَّغ عنه.',
      en: 'Transforms work on physical axes and never flip, so a side panel slides in from the wrong side in RTL. Centring with -50% is fine and is not reported.',
    },
    { ar: 'اضرب القيمة في متغير اتجاه (\u200E--dir: 1 / \u200E-1) أو أضف قاعدة \u200E[dir="rtl"]\u200E.', en: 'Multiply the value by a direction variable (--dir: 1 / -1) or add a [dir="rtl"] rule.' },
    '.drawer { transform: translateX(-100%); }',
    '.drawer { transform: translateX(calc(-100% * var(--dir, 1))); }\n[dir="rtl"] { --dir: -1; }',
  ),
  rule(
    'HZ-CSS-011', 'warning', 'likely', false,
    { ar: 'letter-spacing على نص قد يكون عربيًا', en: 'letter-spacing on text that can be Arabic' },
    {
      ar: 'الحروف العربية متصلة، وتباعد الحروف يقطع الوصلات بينها أو يمطّها حسب المتصفح والخط. الأثر لا يظهر في المراجعة بنص لاتيني.',
      en: 'Arabic letters join, and letter spacing breaks or stretches the joins depending on the browser and font. The effect is invisible when the design is reviewed with Latin text.',
    },
    { ar: 'احصر التباعد في \u200E:lang(en)\u200E أو صفّره للعربية: \u200E:lang(ar) { letter-spacing: 0 }\u200E.', en: 'Scope the spacing to :lang(en), or reset it for Arabic: :lang(ar) { letter-spacing: 0 }.' },
    '.eyebrow { letter-spacing: 0.08em; }',
    '.eyebrow:lang(en) { letter-spacing: 0.08em; }',
  ),
  rule(
    'HZ-CSS-012', 'info', 'review', false,
    { ar: 'ارتفاع سطر ضيق قد يقص التشكيل', en: 'Tight line-height that may clip tashkeel' },
    {
      ar: 'الحركات فوق الحروف وتحتها (الشدة مع الفتحة، الكسرة تحت الحروف النازلة) تحتاج مساحة رأسية أكبر من النص اللاتيني. الحد المستخدم هنا تقديري ويتغير حسب الخط.',
      en: 'Marks above and below the letters (shadda with fatha, kasra under descenders) need more vertical room than Latin text. The threshold used here is an estimate and varies by font.',
    },
    { ar: 'استخدم 1.5 فأكثر للنص العربي واحصر القيمة الضيقة في :lang(en)، وجرّب بنص مشكول مثل «اللَّهُمَّ إِنِّي».', en: 'Use 1.5 or more for Arabic text, scope the tight value to :lang(en), and test with vocalised text such as «اللَّهُمَّ إِنِّي».' },
    'h1 { line-height: 1.1; }',
    'h1 { line-height: 1.5; }\nh1:lang(en) { line-height: 1.1; }',
  ),
  rule(
    'HZ-CSS-013', 'warning', 'review', false,
    { ar: 'ارتفاع ثابت مع قص للمحتوى قد يقطع التشكيل أو الحروف النازلة', en: 'Fixed height with clipping may cut tashkeel or descenders' },
    {
      ar: 'ارتفاع ثابت مع overflow: hidden يقص ما يخرج عن الصندوق، والنص العربي المشكول أطول رأسيًا من اللاتيني بالحجم نفسه. القص يظهر فقط مع نصوص وخطوط معينة فلا يُكتشف بسهولة.',
      en: 'A fixed height with overflow: hidden clips whatever leaves the box, and vocalised Arabic is taller than Latin at the same size. The clipping shows only with certain text and fonts, so it is easy to miss.',
    },
    { ar: 'استخدم min-block-size مع padding-block بدل height، أو أزل القص.', en: 'Use min-block-size with padding-block instead of height, or remove the clipping.' },
    '.badge { height: 20px; font-size: 12px; overflow: hidden; }',
    '.badge { min-block-size: 20px; padding-block: 2px; font-size: 12px; }',
  ),
  rule(
    'HZ-CSS-014', 'info', 'review', false,
    { ar: 'text-transform لا أثر له على العربية', en: 'text-transform has no effect on Arabic' },
    {
      ar: 'العربية بلا حروف كبيرة وصغيرة، فالتمييز البصري الذي يعتمد على الأحرف الكبيرة يختفي في الواجهة العربية. غالبًا يأتي مع letter-spacing الذي يضر بالعربية.',
      en: 'Arabic has no letter case, so a visual hierarchy built on capitals disappears in the Arabic interface. It usually comes with letter-spacing, which harms Arabic.',
    },
    { ar: 'ميّز العنصر بالوزن أو الحجم أو اللون، واحصر التحويل في \u200E:lang(en)\u200E.', en: 'Distinguish the element by weight, size or colour, and scope the transform to :lang(en).' },
    '.label { text-transform: uppercase; }',
    '.label { font-weight: 600; }\n.label:lang(en) { text-transform: uppercase; }',
  ),
  rule(
    'HZ-CSS-015', 'error', 'likely', false,
    { ar: 'unicode-bidi: bidi-override يعكس ترتيب الحروف نفسها', en: 'unicode-bidi: bidi-override reverses the characters themselves' },
    {
      ar: 'هذه القيمة تلغي خوارزمية الاتجاهين وترتب كل الحروف في اتجاه واحد، فتظهر الأرقام والكلمات اللاتينية داخل النص العربي معكوسة. استخدامها المشروع نادر جدًا.',
      en: 'This value turns the bidirectional algorithm off and lays every character out in one direction, so numbers and Latin words inside Arabic text appear reversed. Legitimate uses are very rare.',
    },
    { ar: 'استخدم unicode-bidi: isolate أو plaintext، أو العنصر \u200E<bdi>\u200E.', en: 'Use unicode-bidi: isolate or plaintext, or the <bdi> element.' },
    '.ltr { direction: ltr; unicode-bidi: bidi-override; }',
    '.ltr { unicode-bidi: isolate; }  /* and dir="ltr" in the markup */',
  ),
  rule(
    'HZ-CSS-016', 'warning', 'review', false,
    { ar: 'قائمة خطوط بلا خط يدعم العربية', en: 'Font stack without an Arabic-capable family' },
    {
      ar: 'الخط المسمّى لا يحتوي حروفًا عربية، فيختار المتصفح خطًا احتياطيًا يختلف من جهاز لآخر في الوزن والحجم وارتفاع السطر. القائمة هنا تقارَن بأسماء خطوط معروفة فقط، وقد يكون خطك غير مدرج.',
      en: 'The named font has no Arabic glyphs, so the browser picks a fallback that differs per device in weight, size and line height. The stack is compared with a list of known font names only; your font may simply not be on it.',
    },
    { ar: 'أضف خطًا عربيًا صريحًا قبل الخط العام (مثل "IBM Plex Sans Arabic" أو "Noto Sans Arabic")، أو سجّل خطك في arabicFonts في ملف الإعداد.', en: 'Add an explicit Arabic family before the generic one (e.g. "IBM Plex Sans Arabic", "Noto Sans Arabic"), or list your font under arabicFonts in the config file.' },
    'body { font-family: Inter, sans-serif; }',
    'body { font-family: Inter, "IBM Plex Sans Arabic", sans-serif; }',
  ),
  rule(
    'HZ-CSS-017', 'warning', 'likely', false,
    { ar: 'الاتجاه محدد في CSS (direction) بدل السمة dir', en: 'Direction set in CSS (direction) instead of the dir attribute' },
    {
      ar: 'الاتجاه جزء من معنى المحتوى، وقارئات الشاشة والنسخ واللصق والصفحة بلا CSS لا ترى قيمة direction. المحددات مثل \u200E[dir="rtl"]\u200E و \u200E:dir()\u200E لا تتأثر بها أيضًا.',
      en: 'Direction is part of the content meaning, and screen readers, copy and paste, and the page without CSS never see the direction property. Selectors such as [dir="rtl"] and :dir() do not react to it either.',
    },
    { ar: 'ضع dir على العنصر في الترميز (dir="rtl"، أو dir="auto" لنص المستخدم).', en: 'Put dir on the element in the markup (dir="rtl", or dir="auto" for user text).' },
    '.app { direction: rtl; }',
    '<html lang="ar" dir="rtl">',
  ),

  // ─────────────────────────── Tailwind ───────────────────────────
  rule(
    'HZ-TW-001', 'warning', 'certain', false,
    { ar: 'صنف هامش فيزيائي (ml-/mr-)', en: 'Physical margin utility (ml-/mr-)' },
    {
      ar: 'الصنف يولّد margin-left أو margin-right ولا ينقلب في RTL. الأصناف المنطقية ms-/me- متاحة منذ Tailwind 3.3.',
      en: 'The class generates margin-left or margin-right and does not flip in RTL. The logical utilities ms-/me- exist since Tailwind 3.3.',
    },
    { ar: 'استخدم ms-* / me-*.', en: 'Use ms-* / me-*.' },
    '<span className="ml-2">',
    '<span className="ms-2">',
  ),
  rule(
    'HZ-TW-002', 'warning', 'certain', false,
    { ar: 'صنف حشو فيزيائي (pl-/pr-)', en: 'Physical padding utility (pl-/pr-)' },
    {
      ar: 'الصنف يولّد padding-left أو padding-right ولا ينقلب في RTL، فتتراكب أيقونة الحقل مع النص. الأصناف المنطقية ps-/pe- متاحة منذ Tailwind 3.3.',
      en: 'The class generates padding-left or padding-right and does not flip in RTL, so a field icon overlaps the text. The logical utilities ps-/pe- exist since Tailwind 3.3.',
    },
    { ar: 'استخدم ps-* / pe-*.', en: 'Use ps-* / pe-*.' },
    '<input className="pl-9" />',
    '<input className="ps-9" />',
  ),
  rule(
    'HZ-TW-003', 'warning', 'certain', false,
    { ar: 'صنف إزاحة فيزيائي (left-/right-)', en: 'Physical inset utility (left-/right-)' },
    {
      ar: 'العنصر الموضوع يدويًا يبقى عند الحافة نفسها في RTL. الصنفان start-/end- متاحان منذ Tailwind 3.3؛ التوسيط بـ left-1/2 مع \u200E-translate-x-1/2 لا يُبلَّغ عنه.',
      en: 'The positioned element stays at the same edge in RTL. The utilities start-/end- exist since Tailwind 3.3; centring with left-1/2 and -translate-x-1/2 is not reported.',
    },
    { ar: 'استخدم start-* / end-*.', en: 'Use start-* / end-*.' },
    '<X className="absolute right-4 top-4" />',
    '<X className="absolute end-4 top-4" />',
  ),
  rule(
    'HZ-TW-004', 'warning', 'certain', false,
    { ar: 'صنف محاذاة فيزيائي (text-left/text-right)', en: 'Physical alignment utility (text-left/text-right)' },
    {
      ar: 'النص العربي يُحاذى قسرًا إلى الجهة المكتوبة في الصنف. text-start و text-end يتبعان اتجاه العنصر.',
      en: 'Arabic text is forced to the side named in the class. text-start and text-end follow the element direction.',
    },
    { ar: 'استخدم text-start / text-end.', en: 'Use text-start / text-end.' },
    '<th className="text-left">',
    '<th className="text-start">',
  ),
  rule(
    'HZ-TW-005', 'warning', 'certain', false,
    { ar: 'صنف زوايا فيزيائي (rounded-l-/rounded-tr-…)', en: 'Physical corner utility (rounded-l-/rounded-tr-…)' },
    {
      ar: 'الزوايا المستديرة تبقى في الجهة نفسها في RTL، فتنقلب حواف المجموعات الملتصقة. الأصناف rounded-s-/rounded-e-/rounded-ss-… تتبع الاتجاه.',
      en: 'Rounded corners stay on the same side in RTL, which flips the edges of attached groups. The utilities rounded-s-/rounded-e-/rounded-ss-… follow the direction.',
    },
    { ar: 'استخدم rounded-s-* / rounded-e-* / rounded-ss-* / rounded-se-* / rounded-es-* / rounded-ee-*.', en: 'Use rounded-s-* / rounded-e-* / rounded-ss-* / rounded-se-* / rounded-es-* / rounded-ee-*.' },
    '<button className="rounded-l-md">',
    '<button className="rounded-s-md">',
  ),
  rule(
    'HZ-TW-006', 'warning', 'certain', false,
    { ar: 'صنف حد فيزيائي (border-l-/border-r-)', en: 'Physical border utility (border-l-/border-r-)' },
    {
      ar: 'الحد الجانبي يبقى على الجهة نفسها في RTL بينما يبدأ السطر من الجهة الأخرى. الصنفان border-s-/border-e- يتبعان الاتجاه.',
      en: 'The side border stays on the same side in RTL while the line starts on the other. The utilities border-s-/border-e- follow the direction.',
    },
    { ar: 'استخدم border-s-* / border-e-*.', en: 'Use border-s-* / border-e-*.' },
    '<li className="border-l-2 pl-3">',
    '<li className="border-s-2 ps-3">',
  ),
  rule(
    'HZ-TW-007', 'warning', 'certain', false,
    { ar: 'صنف تعويم فيزيائي (float-left/right، clear-left/right)', en: 'Physical float utility (float-left/right, clear-left/right)' },
    {
      ar: 'العنصر المعوَّم يبقى في الجهة نفسها في RTL. الأصناف float-start/float-end و clear-start/clear-end تتبع الاتجاه.',
      en: 'The floated element stays on the same side in RTL. The utilities float-start/float-end and clear-start/clear-end follow the direction.',
    },
    { ar: 'استخدم float-start / float-end.', en: 'Use float-start / float-end.' },
    '<img className="float-left" />',
    '<img className="float-start" />',
  ),
  rule(
    'HZ-TW-008', 'warning', 'review', false,
    { ar: 'space-x / divide-x في Tailwind 3 يستخدم هوامش فيزيائية', en: 'space-x / divide-x use physical margins in Tailwind 3' },
    {
      ar: 'في Tailwind 3 يضع space-x الهامش على يسار كل عنصر، فتظهر المسافة في الجهة الخطأ في RTL ما لم تُضف rtl:space-x-reverse. في Tailwind 4 الصنف منطقي، ولا يُبلَّغ عنه إذا اكتُشف الإصدار 4.',
      en: 'In Tailwind 3 space-x puts the margin on the left of each child, so the gap lands on the wrong side in RTL unless rtl:space-x-reverse is added. In Tailwind 4 the utility is logical, and it is not reported when version 4 is detected.',
    },
    { ar: 'استخدم gap-* مع flex/grid، أو أضف rtl:space-x-reverse.', en: 'Use gap-* with flex/grid, or add rtl:space-x-reverse.' },
    '<div className="flex space-x-2">',
    '<div className="flex gap-2">',
  ),
  rule(
    'HZ-TW-009', 'warning', 'likely', false,
    { ar: 'صنف tracking-* (تباعد الحروف) على نص قد يكون عربيًا', en: 'tracking-* (letter spacing) on text that can be Arabic' },
    {
      ar: 'الحروف العربية متصلة، وتباعد الحروف يقطع الوصلات أو يمطّها. الأثر لا يظهر عند المراجعة بنص لاتيني.',
      en: 'Arabic letters join, and letter spacing breaks or stretches the joins. The effect is invisible when reviewing with Latin text.',
    },
    { ar: 'احذف الصنف أو قيّده: \u200Eltr:tracking-wide\u200E أو \u200E[&:lang(en)]:tracking-wide\u200E.', en: 'Remove the class or scope it: ltr:tracking-wide or [&:lang(en)]:tracking-wide.' },
    '<p className="uppercase tracking-widest">',
    '<p className="ltr:uppercase ltr:tracking-widest font-semibold">',
  ),
  rule(
    'HZ-TW-010', 'info', 'review', false,
    { ar: 'ارتفاع سطر ضيق (leading-none/tight/snug) قد يقص التشكيل', en: 'Tight leading (leading-none/tight/snug) may clip tashkeel' },
    {
      ar: 'الحركات فوق الحروف وتحتها تحتاج مساحة رأسية أكبر من النص اللاتيني. الحد تقديري ويتغير حسب الخط.',
      en: 'Marks above and below the letters need more vertical room than Latin text. The threshold is an estimate and varies by font.',
    },
    { ar: 'استخدم leading-normal أو leading-relaxed للنص العربي، أو قيّد الصنف الضيق بـ ltr:.', en: 'Use leading-normal or leading-relaxed for Arabic text, or scope the tight class with ltr:.' },
    '<h2 className="text-3xl leading-none">',
    '<h2 className="text-3xl ltr:leading-none rtl:leading-normal">',
  ),
  rule(
    'HZ-TW-011', 'info', 'review', false,
    { ar: 'صنف تحريك أو موضع أفقي لا ينقلب (translate-x-full، slide-in-from-left، origin-left، bg-left)', en: 'Horizontal motion or position utility that never flips (translate-x-full, slide-in-from-left, origin-left, bg-left)' },
    {
      ar: 'التحويلات ومواضع الخلفية تعمل على محاور فيزيائية، فاللوحة الجانبية تنزلق من الجهة الخطأ في RTL. التوسيط (\u200E-translate-x-1/2\u200E) لا يُبلَّغ عنه.',
      en: 'Transforms and background positions work on physical axes, so a side panel slides in from the wrong side in RTL. Centring (-translate-x-1/2) is not reported.',
    },
    { ar: 'أضف المقابل بالبادئة rtl: (مثل rtl:translate-x-full و rtl:slide-in-from-right).', en: 'Add the counterpart with the rtl: variant (e.g. rtl:translate-x-full, rtl:slide-in-from-right).' },
    '<aside className="-translate-x-full">',
    '<aside className="-translate-x-full rtl:translate-x-full">',
  ),

  // ─────────────────────── Style objects in JS ───────────────────────
  rule(
    'HZ-STY-001', 'warning', 'likely', false,
    { ar: 'خاصية فيزيائية في كائن تنسيق JavaScript (marginLeft، paddingRight، textAlign: \'left\'…)', en: 'Physical property in a JavaScript style object (marginLeft, paddingRight, textAlign: \'left\'…)' },
    {
      ar: 'الخاصية لا تنقلب في RTL إلا إذا كان في المشروع إضافة تعكس CSS-in-JS (مثل stylis-plugin-rtl)، وهذه لا تعمل مع style المباشر. البديل المنطقي يعمل في الحالتين.',
      en: 'The property does not flip in RTL unless the project runs a CSS-in-JS flipping plugin (such as stylis-plugin-rtl), and that never applies to inline style. The logical equivalent works in both cases.',
    },
    { ar: 'استخدم marginInlineStart / paddingInlineEnd / insetInlineStart / textAlign: \'start\'، وفي MUI sx استخدم marginInlineStart بدل ml.', en: 'Use marginInlineStart / paddingInlineEnd / insetInlineStart / textAlign: \'start\'; in MUI sx prefer marginInlineStart over ml.' },
    '<Box sx={{ ml: 2, textAlign: \'left\' }} />',
    '<Box sx={{ marginInlineStart: 2, textAlign: \'start\' }} />',
  ),

  // ───────────────────────────── Numbers ─────────────────────────────
  rule(
    'HZ-NUM-001', 'warning', 'likely', false,
    { ar: '\u200E<input type="number">\u200E يرفض الأرقام العربية والفواصل المحلية', en: '<input type="number"> rejects Arabic-Indic digits and localised separators' },
    {
      ar: 'معظم المتصفحات لا تقبل ٠١٢٣ ولا الفاصلة العشرية العربية «٫» في هذا الحقل وتعيد قيمة فارغة دون رسالة. عجلة الفأرة وأسهم لوحة المفاتيح تغيّر المبالغ بلا قصد أيضًا.',
      en: 'Most browsers do not accept ٠١٢٣ or the Arabic decimal separator «٫» in this field and return an empty value with no message. The mouse wheel and arrow keys also change amounts by accident.',
    },
    { ar: 'استخدم type="text" مع inputMode="decimal" (أو "numeric") وحلّل النص بنفسك بعد توحيد الأرقام.', en: 'Use type="text" with inputMode="decimal" (or "numeric") and parse the text yourself after normalising the digits.' },
    '<input type="number" name="amount" />',
    '<input type="text" inputMode="decimal" name="amount" />',
  ),
  rule(
    'HZ-NUM-002', 'warning', 'likely', false,
    { ar: 'parseFloat / parseInt / Number() / \u200E+\u200E على نص أدخله المستخدم', en: 'parseFloat / parseInt / Number() / unary + on text the user entered' },
    {
      ar: 'هذه الدوال تفهم الأرقام اللاتينية فقط: Number(\'١٢\') و parseFloat(\'١٢٫٥\') يعيدان NaN، و parseFloat(\'1,250\') يعيد 1. المستخدم العربي يكتب أو يلصق أرقامًا عربية وفواصل محلية دون أن ينتبه.',
      en: 'These functions understand Latin digits only: Number(\'١٢\') and parseFloat(\'١٢٫٥\') return NaN, and parseFloat(\'1,250\') returns 1. Arabic users type or paste Arabic-Indic digits and local separators without noticing.',
    },
    { ar: 'وحّد الأرقام (٠-٩ و ۰-۹ إلى 0-9) وعالج الفواصل «٫» و«٬» صراحة قبل التحويل، وأبلغ المستخدم عند الغموض بدل التخمين.', en: 'Normalise the digits (٠-٩ and ۰-۹ to 0-9) and handle the separators «٫» and «٬» explicitly before converting; report ambiguity to the user instead of guessing.' },
    'const qty = parseInt(e.target.value)',
    'const qty = parseLocalisedInteger(e.target.value) // normalises ٠-٩ / ۰-۹ first',
  ),
  rule(
    'HZ-NUM-003', 'warning', 'review', false,
    { ar: 'toFixed على قيمة مالية', en: 'toFixed on a money value' },
    {
      ar: 'toFixed يقرّب أعدادًا عشرية ثنائية فيخطئ في أنصاف القروش: \u200E(1.005).toFixed(2)\u200E يعطي "1.00". والناتج دائمًا بأرقام لاتينية ونقطة مهما كانت لغة الواجهة.',
      en: 'toFixed rounds binary floats and gets half-cents wrong: (1.005).toFixed(2) gives "1.00". Its output always uses Latin digits and a dot, whatever the interface language is.',
    },
    { ar: 'خزّن المال كعدد صحيح بالوحدة الصغرى (قرش، هللة) مع رمز العملة، واعرضه بـ Intl.NumberFormat بلغة وأرقام صريحة.', en: 'Store money as an integer in minor units (piastre, halala) with a currency code, and display it with Intl.NumberFormat using an explicit locale and numbering system.' },
    'const label = total.toFixed(2) + \' ر.س\'',
    'const label = new Intl.NumberFormat(\'ar-SA-u-nu-latn\', { style: \'currency\', currency: \'SAR\' }).format(totalMinor / 100)',
  ),
  rule(
    'HZ-NUM-004', 'warning', 'review', false,
    { ar: 'حساب بالأعداد العشرية على قيمة مالية', en: 'Floating-point arithmetic on a money value' },
    {
      ar: 'الأعداد العشرية الثنائية لا تمثّل الكسور العشرية بدقة (0.1 + 0.2 ≠ 0.3)، فتتراكم فروق في الضريبة والإجماليات. الأداة تستدل من الاسم فقط (price، total، vat…) ولا تعرف نوع القيمة.',
      en: 'Binary floats cannot represent decimal fractions exactly (0.1 + 0.2 ≠ 0.3), so differences accumulate in tax and totals. The tool infers this from the name only (price, total, vat…) and does not know the value type.',
    },
    { ar: 'احسب بأعداد صحيحة بالوحدة الصغرى وحدّد قاعدة التقريب صراحة.', en: 'Compute with integers in minor units and state the rounding rule explicitly.' },
    'const vat = price * 0.15',
    'const vatMinor = Math.round((priceMinor * 15) / 100) // rounding rule stated',
  ),
  rule(
    'HZ-NUM-005', 'warning', 'review', false,
    { ar: 'تعبير نمطي للأرقام (\u200E\\d\u200E أو [0-9]) على إدخال المستخدم', en: 'Digit regex (\\d or [0-9]) applied to user input' },
    {
      ar: 'في JavaScript يطابق \u200E\\d\u200E الأرقام 0-9 فقط حتى مع العلم u، فيُرفض رقم الهاتف أو الرمز المكتوب بأرقام عربية. والأسوأ أن \u200Ereplace(/\\D/g, \'\')\u200E يحذف الأرقام العربية بصمت.',
      en: 'In JavaScript \\d matches 0-9 only, even with the u flag, so a phone number or code typed in Arabic-Indic digits is rejected. Worse, replace(/\\D/g, \'\') silently deletes Arabic-Indic digits.',
    },
    { ar: 'وحّد الأرقام إلى 0-9 قبل التحقق، أو استخدم \u200E\\p{Nd}\u200E مع العلم u ثم حوّل القيمة.', en: 'Normalise digits to 0-9 before validating, or use \\p{Nd} with the u flag and then convert the value.' },
    'const ok = /^\\d{11}$/.test(phone)',
    'const ok = /^\\d{11}$/.test(toLatinDigits(phone))',
  ),
  rule(
    'HZ-NUM-006', 'info', 'review', false,
    { ar: 'maxLength على حقل يحمل رقمًا منسقًا', en: 'maxLength on a field that holds a formatted number' },
    {
      ar: 'الفواصل والمسافات ورمز الدولة وعلامات الاتجاه غير المرئية تُحسب ضمن الطول، فيُقص الرقم الملصوق دون أي رسالة. الحد يجب أن يكون على القيمة بعد التنظيف لا على النص المكتوب.',
      en: 'Separators, spaces, the country prefix and invisible direction marks count towards the length, so a pasted number is cut with no message. The limit belongs on the cleaned value, not on the typed text.',
    },
    { ar: 'احذف maxLength وتحقق من عدد الأرقام بعد التوحيد، مع رسالة خطأ واضحة.', en: 'Remove maxLength and validate the digit count after normalisation, with a clear error message.' },
    '<input type="tel" maxLength={11} />',
    '<input type="tel" inputMode="tel" /> // validate the digit count after normalising',
  ),
  rule(
    'HZ-NUM-007', 'warning', 'likely', false,
    { ar: 'مسافة عادية بين مجموعات رقم داخل نص عربي', en: 'ASCII space between the digit groups of a number inside Arabic text' },
    {
      ar: 'المسافة العادية تقسم الرقم إلى مقطعين، وخوارزمية الاتجاهين ترتبهما من اليمين إلى اليسار فيظهر «10 000» كأنه «000 10». المسافة غير المنكسرة تُبقي الرقم مقطعًا واحدًا.',
      en: 'A plain space splits the number into two runs, and the bidirectional algorithm orders them right to left, so «10 000» is displayed as «000 10». A no-break space keeps the number in one run.',
    },
    { ar: 'استخدم U+00A0 أو U+202F بين المجموعات، أو اعزل الرقم في \u200E<bdi>\u200E، أو دع Intl.NumberFormat ينسقه.', en: 'Use U+00A0 or U+202F between the groups, isolate the number in <bdi>, or let Intl.NumberFormat format it.' },
    "const label = 'الإجمالي 10 000 جنيه'",
    "const label = 'الإجمالي 10\\u00A0000 جنيه'",
  ),

  // ─────────────────────────── Formatting ───────────────────────────
  rule(
    'HZ-FMT-001', 'warning', 'likely', false,
    { ar: 'تنسيق يعتمد على لغة الجهاز (بلا locale صريح)', en: 'Formatting that depends on the device locale (no explicit locale)' },
    {
      ar: 'بلا locale تستخدم الدالة لغة المتصفح أو الخادم، فيرى كل مستخدم أرقامًا وتواريخ مختلفة، ويختلف ناتج الخادم عن المتصفح فتفشل الـ hydration. لغة الواجهة قرار المنتج لا قرار الجهاز.',
      en: 'Without a locale the function uses the browser or server language, so every user sees different digits and dates, and server output differs from the browser, which breaks hydration. The interface language is a product decision, not a device setting.',
    },
    { ar: 'مرّر لغة الواجهة صراحة (من الإعدادات أو السياق)، لا undefined.', en: 'Pass the interface locale explicitly (from settings or context), not undefined.' },
    'total.toLocaleString()',
    "total.toLocaleString(locale) // e.g. 'ar-EG-u-nu-latn'",
  ),
  rule(
    'HZ-FMT-002', 'info', 'review', false,
    { ar: 'تنسيق أرقام بلغة عربية دون قرار صريح لنظام الأرقام', en: 'Arabic number formatting with no explicit numbering system' },
    {
      ar: 'نظام الأرقام الافتراضي يختلف بين مناطق العربية وبين إصدارات ICU/CLDR: في Node 22 (CLDR 48) تعطي \'ar\' أرقامًا لاتينية وتعطي \'ar-EG\' و \'ar-SA\' أرقامًا عربية. ترك القرار للافتراضي يجعل الواجهة تتغير مع تحديث المتصفح.',
      en: 'The default numbering system differs between Arabic regions and between ICU/CLDR versions: on Node 22 (CLDR 48) \'ar\' yields Latin digits while \'ar-EG\' and \'ar-SA\' yield Arabic-Indic digits. Leaving it to the default lets the interface change with a browser update.',
    },
    { ar: 'حدّد numberingSystem: \'latn\' أو \'arab\' (أو \u200E-u-nu-latn\u200E في الوسم) بحسب تفضيل المنتج.', en: 'Set numberingSystem: \'latn\' or \'arab\' (or -u-nu-latn in the tag) according to the product preference.' },
    "new Intl.NumberFormat('ar-EG').format(n)",
    "new Intl.NumberFormat('ar-EG', { numberingSystem: 'latn' }).format(n)",
  ),

  // ───────────────────────────── Dates ─────────────────────────────
  rule(
    'HZ-DATE-001', 'warning', 'review', false,
    { ar: 'تنسيق تاريخ بلغة عربية دون قرار صريح للتقويم ونظام الأرقام', en: 'Arabic date formatting with no explicit calendar and numbering system' },
    {
      ar: 'التقويم الافتراضي للغة مثل \'ar-SA\' تغيّر بين إصدارات ICU/CLDR (هجري أم القرى في إصدارات أقدم، ميلادي في Node 22 / CLDR 48). التاريخ نفسه قد يُعرض هجريًا عند مستخدم وميلاديًا عند آخر دون أن يتغير الكود.',
      en: 'The default calendar for a locale such as \'ar-SA\' has changed between ICU/CLDR versions (Umm al-Qura Hijri in older ones, Gregorian on Node 22 / CLDR 48). The same date can be shown as Hijri to one user and Gregorian to another with no code change.',
    },
    { ar: 'حدّد calendar (\'gregory\' أو \'islamic-umalqura\') و numberingSystem صراحة.', en: 'Set calendar (\'gregory\' or \'islamic-umalqura\') and numberingSystem explicitly.' },
    "date.toLocaleDateString('ar-SA')",
    "date.toLocaleDateString('ar-SA', { calendar: 'gregory', numberingSystem: 'latn' })",
  ),
  rule(
    'HZ-DATE-002', 'warning', 'review', false,
    { ar: 'new Date(نص) أو Date.parse على نص أدخله المستخدم أو بصيغة غير ISO', en: 'new Date(string) or Date.parse on user-entered or non-ISO text' },
    {
      ar: 'تحليل النصوص غير ISO متروك لكل محرك: \'05/01/2024\' يُقرأ شهر/يوم بالطريقة الأمريكية، والأرقام العربية تعطي Invalid Date. المستخدم العربي يكتب يوم/شهر/سنة وقد يقصد تاريخًا هجريًا.',
      en: 'Parsing of non-ISO strings is left to each engine: \'05/01/2024\' is read month/day the US way, and Arabic-Indic digits give Invalid Date. Arabic users write day/month/year and may mean a Hijri date.',
    },
    { ar: 'حلّل الحقول (يوم، شهر، سنة) صراحة بعد توحيد الأرقام، وخزّن التاريخ بصيغة ISO \u200FYYYY-MM-DD.', en: 'Parse the fields (day, month, year) explicitly after normalising digits, and store the date as ISO YYYY-MM-DD.' },
    'const due = new Date(dueInput.value)',
    'const due = parseDayMonthYear(dueInput.value) // explicit order, digits normalised',
  ),

  // ───────────────────────────── Text ─────────────────────────────
  rule(
    'HZ-TXT-001', 'warning', 'review', false,
    { ar: 'عدد ملصوق باسم (صيغة جمع ثابتة)', en: 'A count glued to a noun (fixed plural form)' },
    {
      ar: 'للعربية ست صيغ للمعدود (صفر، واحد، مثنى، 3–10، 11–99، غير ذلك): «ملف واحد»، «ملفان»، «3 ملفات»، «11 ملفًا». الجملة الملصوقة أو شرط \u200Ecount === 1\u200E ينتجان «1 ملفات» و«2 ملفات».',
      en: 'Arabic has six plural categories (zero, one, two, few, many, other): «ملف واحد», «ملفان», «3 ملفات», «11 ملفًا». A concatenated sentence or a count === 1 test produces «1 ملفات» and «2 ملفات».',
    },
    { ar: 'استخدم Intl.PluralRules(\'ar\') أو رسائل ICU \u200F{count, plural, …} بالصيغ الست كاملة.', en: 'Use Intl.PluralRules(\'ar\') or ICU messages {count, plural, …} with all six forms.' },
    'const label = `${count} ملفات`',
    "const label = t('files', { count }) // zero | one | two | few | many | other",
  ),
  rule(
    'HZ-TXT-002', 'info', 'review', false,
    { ar: 'بحث بتوحيد حالة الأحرف فقط (toLowerCase + includes)', en: 'Search that only folds letter case (toLowerCase + includes)' },
    {
      ar: 'toLowerCase لا يفعل شيئًا للعربية، فالبحث عن «احمد» لا يجد «أحمد»، و«مدرسه» لا تجد «مدرسة»، والنص المشكول أو الممدود بالتطويل لا يطابق، والرقم ٥ لا يطابق 5. المستخدمون يكتبون بلا همزات ولا تشكيل.',
      en: 'toLowerCase does nothing for Arabic, so searching «احمد» does not find «أحمد», «مدرسه» does not find «مدرسة», vocalised or tatweel-stretched text does not match, and ٥ does not match 5. People type without hamzas or tashkeel.',
    },
    { ar: 'طابق على نسخة موحّدة من الطرفين (حذف التشكيل والتطويل، توحيد الهمزات والأرقام) واحتفظ بالنص الأصلي للعرض.', en: 'Match on a normalised copy of both sides (strip tashkeel and tatweel, fold hamza forms and digits) and keep the original text for display.' },
    'rows.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()))',
    'rows.filter((r) => foldArabic(r.name).includes(foldArabic(query)))',
  ),
  rule(
    'HZ-TXT-003', 'info', 'review', false,
    { ar: 'قص النص بعدد الوحدات ثم إضافة «...»', en: 'Truncating by code units and appending "..."' },
    {
      ar: 'slice و substring يعدّان وحدات UTF-16 لا الحروف المرئية، فقد يُفصل الحرف عن حركته أو يُقطع الرمز المركب. والنقاط الثلاث الملصوقة تظهر في الجهة الخطأ عند اختلاف اتجاه النص عن الواجهة.',
      en: 'slice and substring count UTF-16 units, not visible characters, so a letter can be separated from its mark or a composed emoji cut in half. The appended dots also land on the wrong side when the text direction differs from the interface.',
    },
    { ar: 'استخدم text-overflow: ellipsis أو line-clamp في CSS، أو قص على حدود Intl.Segmenter.', en: 'Use CSS text-overflow: ellipsis or line-clamp, or cut on Intl.Segmenter boundaries.' },
    "const short = title.slice(0, 20) + '...'",
    '<span className="truncate" dir="auto">{title}</span>',
  ),
  rule(
    'HZ-TXT-004', 'warning', 'review', false,
    { ar: 'تحقق بحروف لاتينية فقط ([a-zA-Z] أو \u200E\\w\u200E) على نص المستخدم', en: 'Latin-only validation ([a-zA-Z] or \\w) on user text' },
    {
      ar: 'الفئتان [a-zA-Z] و \u200E\\w\u200E لا تطابقان أي حرف عربي، فيُرفض اسم مثل «محمد» أو عنوان عربي. و\u200E\\b\u200E لا يعمل كحد للكلمة العربية أيضًا.',
      en: 'The classes [a-zA-Z] and \\w match no Arabic letter, so a name such as «محمد» or an Arabic address is rejected. \\b does not work as an Arabic word boundary either.',
    },
    { ar: 'استخدم \u200E\\p{L}\u200E و \u200E\\p{M}\u200E مع العلم u (الحركات من الفئة M)، أو تحقق من الطول فقط.', en: 'Use \\p{L} and \\p{M} with the u flag (tashkeel is category M), or validate the length only.' },
    'const ok = /^[a-zA-Z ]+$/.test(fullName)',
    'const ok = /^[\\p{L}\\p{M} ]+$/u.test(fullName)',
  ),

  // ─────────────────────────── Direction ───────────────────────────
  rule(
    'HZ-DIR-001', 'info', 'review', false,
    { ar: 'dir ثابت في الكود على عنصر داخلي', en: 'Hard-coded dir on an inner element' },
    {
      ar: 'الاتجاه المكتوب حرفيًا لا يتغير عند تبديل لغة الواجهة، فيبقى جزء من الصفحة معكوسًا. الاستثناء المشروع هو dir="ltr" على قيمة لاتينية بطبيعتها (هاتف، بريد، كود)، وهذه لا يُبلَّغ عنها.',
      en: 'A literal direction does not change when the interface language switches, so part of the page stays reversed. The legitimate exception is dir="ltr" on an inherently Latin value (phone, email, code), which is not reported.',
    },
    { ar: 'اشتق الاتجاه من اللغة الحالية مرة واحدة على \u200E<html>\u200E، واستخدم dir="auto" لنص المستخدم.', en: 'Derive the direction from the current language once on <html>, and use dir="auto" for user text.' },
    '<div dir="rtl" className="card">',
    '<div className="card">  {/* inherits from <html dir> */}',
  ),
  rule(
    'HZ-DIR-002', 'error', 'certain', false,
    { ar: '\u200E<html>\u200E بلا سمة lang', en: '<html> has no lang attribute' },
    {
      ar: 'بلا lang لا يعرف قارئ الشاشة بأي لغة ينطق الصفحة، ولا يختار المتصفح الخط والواصلة وشكل الأرقام الصحيح للعربية. هذا إخفاق في معيار WCAG 3.1.1.',
      en: 'Without lang a screen reader cannot tell which language to speak, and the browser cannot choose the right font, hyphenation and digit shapes for Arabic. It is a failure of WCAG 3.1.1.',
    },
    { ar: 'أضف lang="ar" (أو اللغة الحالية) على \u200E<html>\u200E.', en: 'Add lang="ar" (or the current language) to <html>.' },
    '<html>',
    '<html lang="ar" dir="rtl">',
  ),
  rule(
    'HZ-DIR-003', 'warning', 'likely', false,
    { ar: '\u200E<html>\u200E بلا سمة dir', en: '<html> has no dir attribute' },
    {
      ar: 'اللغة لا تحدد الاتجاه: lang="ar" وحدها تترك الصفحة من اليسار إلى اليمين. قد يُضبط dir لاحقًا بـ JavaScript، لكن الصفحة تُرسم أولًا بالاتجاه الخطأ.',
      en: 'Language does not set direction: lang="ar" alone leaves the page left to right. dir may be set later by JavaScript, but the page first paints in the wrong direction.',
    },
    { ar: 'أضف dir على \u200E<html>\u200E مع lang في الترميز نفسه (من الخادم إن أمكن).', en: 'Add dir to <html> together with lang in the markup itself (from the server when possible).' },
    '<html lang="ar">',
    '<html lang="ar" dir="rtl">',
  ),
  rule(
    'HZ-DIR-004', 'warning', 'review', false,
    { ar: 'حساب على scrollLeft أو تمرير أفقي بإحداثيات فيزيائية', en: 'Arithmetic on scrollLeft or horizontal scrolling with physical coordinates' },
    {
      ar: 'في RTL يبدأ scrollLeft من صفر عند الحافة اليمنى ويصبح سالبًا كلما اتجهت يسارًا، فشروط مثل \u200EscrollLeft > 0\u200E أو \u200EscrollLeft += 200\u200E تعمل بالعكس. أزرار «التالي/السابق» في الشرائط الأفقية تتعطل بسبب ذلك.',
      en: 'In RTL scrollLeft starts at zero at the right edge and goes negative as you move left, so conditions such as scrollLeft > 0 or scrollLeft += 200 work backwards. Next/previous buttons of horizontal strips break because of this.',
    },
    { ar: 'استخدم scrollIntoView({ inline: \'start\' })، أو اضرب الإزاحة في إشارة الاتجاه.', en: 'Use scrollIntoView({ inline: \'start\' }), or multiply the offset by the direction sign.' },
    'el.scrollLeft += 200',
    "el.scrollBy({ left: 200 * (getComputedStyle(el).direction === 'rtl' ? -1 : 1) })",
  ),

  // ───────────────────────────── Icons ─────────────────────────────
  rule(
    'HZ-ICO-001', 'info', 'review', false,
    { ar: 'أيقونة اتجاهية بلا عكس في RTL', en: 'Directional icon with no RTL mirroring' },
    {
      ar: 'سهم «رجوع» أو «التالي» يشير إلى الجهة الخطأ في RTL إذا لم يُعكس. لكن السهم الذي يدل على جهة فيزيائية (تحريك لليسار، مفاتيح الأسهم) لا يُعكس، والأداة لا تعرف المعنى المقصود.',
      en: 'A "back" or "next" arrow points the wrong way in RTL unless it is mirrored. An arrow that means a physical side (move left, arrow keys) must not be mirrored, and the tool cannot know which meaning is intended.',
    },
    { ar: 'إن كان المعنى «بداية/نهاية» فاعكس الأيقونة في RTL (مثل rtl:-scale-x-100) أو بدّلها حسب الاتجاه.', en: 'If the meaning is start/end, mirror the icon in RTL (e.g. rtl:-scale-x-100) or swap it by direction.' },
    '<ChevronRight className="size-4" />',
    '<ChevronRight className="size-4 rtl:-scale-x-100" />',
  ),

  // ─────────────────────────── Source hygiene ───────────────────────────
  rule(
    'HZ-SRC-001', 'error', 'certain', false,
    { ar: 'محرف تحكم في الاتجاه مكتوب حرفيًا في الملف المصدري', en: 'Explicit bidi control character written literally in a source file' },
    {
      ar: 'محارف مثل U+202E و U+2066 غير مرئية وتغيّر الترتيب الظاهر للكود، فيقرأ المراجع شيئًا وينفّذ المترجم شيئًا آخر (ثغرة Trojan Source، \u200FCVE-2021-42574). حتى الاستخدام السليم داخل نص يصبح خطرًا عند النسخ والتعديل.',
      en: 'Characters such as U+202E and U+2066 are invisible and change the displayed order of code, so a reviewer reads one thing and the compiler runs another (Trojan Source, CVE-2021-42574). Even a legitimate use inside a string becomes a hazard when copied and edited.',
    },
    { ar: 'اكتبه كتسلسل هروب (\u200E\\u2068 … \\u2069\u200E) أو استخدم \u200E<bdi>\u200E / dir في الترميز.', en: 'Write it as an escape sequence (\\u2068 … \\u2069) or use <bdi> / dir in the markup.' },
    "const label = '<U+202E>…<U+202C>'  // literal controls",
    "const label = '\\u2068' + name + '\\u2069'",
  ),
  rule(
    'HZ-SRC-002', 'warning', 'likely', false,
    { ar: 'خلط أنظمة أرقام في نص واحد', en: 'Mixed digit systems inside one literal' },
    {
      ar: 'رقم يخلط 0-9 مع ٠-٩ أو الأرقام العربية ٤٥٦ مع الفارسية ۴۵۶ يبدو سليمًا للعين لكنه يفشل في البحث والمقارنة والتحويل. يحدث غالبًا من لوحة مفاتيح بتخطيط مختلف أو من لصق نص.',
      en: 'A number mixing 0-9 with ٠-٩, or Arabic-Indic ٤٥٦ with Persian ۴۵۶, looks right to the eye but fails in search, comparison and conversion. It usually comes from a different keyboard layout or pasted text.',
    },
    { ar: 'وحّد الرقم على نظام واحد، ويفضّل توليد الأرقام المعروضة بـ Intl.NumberFormat بدل كتابتها يدويًا.', en: 'Keep the number in one system, and prefer generating displayed digits with Intl.NumberFormat over typing them.' },
    "const year = '٢٠٢4'",
    "const year = '٢٠٢٤'",
  ),
]

const BY_ID = new Map(RULES.map((r) => [r.id, r]))

export function getRule(id: string): Rule {
  const r = BY_ID.get(id)
  if (!r) throw new Error(`@hayzo/audit internal: unknown rule ${id}`)
  return r
}

export function hasRule(id: string): boolean {
  return BY_ID.has(id)
}

/** Expands `HZ-CSS-001`, `HZ-CSS`, `CSS` or `css` to rule ids. Returns an empty list when nothing matches. */
export function expandRuleSelector(selector: string): string[] {
  const s = selector.trim().toUpperCase()
  if (BY_ID.has(s)) return [s]
  const area = s.startsWith('HZ-') ? s.slice(3) : s
  return RULES.filter((r) => r.area === area).map((r) => r.id)
}

export const SEVERITY_RANK: Readonly<Record<'error' | 'warning' | 'info', number>> = { error: 3, warning: 2, info: 1 }
