/**
 * The page, in order. To add a section: create `src/site/sections/<Name>.tsx` with a default export and add one line
 * here. Everything after the hero is loaded when it comes near the viewport.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { Bi } from '../prefs'

export const SECTION_IDS = ['blind-spots', 'engines', 'components', 'sale', 'layers', 'adopt', 'evidence', 'typeface', 'contribute'] as const
export type SectionId = (typeof SECTION_IDS)[number]

export interface SiteSection {
  id: SectionId
  /** The section's heading. */
  title: Bi
  /** Short form for the navigation; left out of the navigation when absent. */
  nav?: Bi
  intro: Bi
  /** The block of colour the section opens with (site.css, "grounds"). Without one it opens on the page itself. */
  ground?: '0' | '1' | 'deep' | 'dusk'
  /** Space held before the section loads, in px, so the page does not jump. */
  reserve: number
  component: LazyExoticComponent<ComponentType>
}

export const SECTIONS: readonly SiteSection[] = [
  {
    id: 'blind-spots',
    ground: '1',
    title: { ar: 'ما الذي يبقى بعد «دعم RTL»؟', en: 'What is left after “RTL support”?' },
    nav: { ar: 'المشكلات', en: 'Problems' },
    intro: {
      ar: 'قلب اتجاه الصفحة هو الجزء السهل. هذه مشكلات تبقى بعده، وكل واحدة معها حالات اختبار تعمل الآن في هذا المتصفح على دوال المكتبة نفسها، بما فيها الحالات التي تفشل.',
      en: 'Flipping the page is the easy part. These are the problems that remain, each with test cases running right now in this browser against the library’s own functions, including the ones that fail.',
    },
    reserve: 1100,
    component: lazy(() => import('./BlindSpots')),
  },
  {
    id: 'engines',
    title: { ar: 'المحركات', en: 'The engines' },
    nav: { ar: 'المحركات', en: 'Engines' },
    intro: {
      ar: 'منطق خالص بلا React ولا DOM. لكل محرك تجربة حيّة، والقيمة التي تُخزَّن، والأسطر التي تكفي لاستخدامه.',
      en: 'Pure logic, with no React and no DOM. Each engine has a live playground, the value that gets stored, and the few lines it takes to use it.',
    },
    reserve: 900,
    component: lazy(() => import('./Engines')),
  },
  {
    id: 'components',
    ground: '0',
    title: { ar: 'المكوّنات', en: 'The components' },
    nav: { ar: 'المكوّنات', en: 'Components' },
    intro: {
      ar: 'المكوّن واحد، والتجربة تتغيّر. النظام البصري والسياق واللغة والمظهر طبقات منفصلة، ولا توجد نسخة ثانية من أي مكوّن.',
      en: 'One component, different experiences. Visual system, context, language and appearance are separate layers, and no component has a second copy.',
    },
    reserve: 1200,
    component: lazy(() => import('./Components')),
  },
  {
    id: 'sale',
    ground: '1',
    title: { ar: 'عملية بيع كاملة، بما يتعطل فيها', en: 'A whole sale, and what goes wrong in it' },
    nav: { ar: 'نقطة البيع', en: 'Point of sale' },
    intro: {
      ar: 'من البحث عن الصنف إلى الإيصال، بمكوّنات المكتبة وحدها. البنك والخادم محاكاة، ومعهما مفاتيح تعطّلهما عمدًا لترى ما يحدث.',
      en: 'From finding the item to the receipt, with the library’s components alone. The bank and the server are simulated, with switches that break them on purpose so you can see what happens.',
    },
    reserve: 600,
    component: lazy(() => import('./PointOfSale')),
  },
  {
    id: 'layers',
    ground: 'dusk',
    title: { ar: 'التجربة طبقات', en: 'An experience is layers' },
    nav: { ar: 'الطبقات', en: 'Layers' },
    intro: {
      ar: 'شاشتان تؤديان المهمة نفسها وتختلفان في كل ما يُرى. من القصد إلى العلامة، لكل طبقة سؤال واحد تجيب عنه، ولكل موضع سبب يمكن السؤال عنه.',
      en: 'Two screens can do the same job and look nothing alike. From intent to brand, each layer answers one question, and every placement has a reason you can ask for.',
    },
    reserve: 800,
    component: lazy(() => import('./Layers')),
  },
  {
    id: 'adopt',
    ground: '1',
    title: { ar: 'داخل مشروع قائم', en: 'Inside an existing project' },
    nav: { ar: 'الاستخدام', en: 'Adopt' },
    intro: {
      ar: 'لا يلزم تغيير مكتبة المكوّنات. المحرك نفسه يعمل خلف حقل `<input>` عادي، أو خلف حقل من مكتبة أخرى.',
      en: 'Changing the component library is not required. The same engine works behind a plain `<input>`, or behind another library’s field.',
    },
    reserve: 1000,
    component: lazy(() => import('./Adopt')),
  },
  {
    id: 'evidence',
    title: { ar: 'المعرفة والدليل', en: 'Knowledge and evidence' },
    nav: { ar: 'الدليل', en: 'Evidence' },
    intro: {
      ar: 'لا تدخل قاعدة إلى الكود لأن أحدًا يتذكّرها. لها مصدر، وعقد تقني، وحالات اختبار. وما لم يُفحص مكتوب هنا أيضًا.',
      en: 'A rule does not enter the code because someone remembers it. It has a source, a technical contract and test cases. What has not been checked is written here too.',
    },
    reserve: 1100,
    component: lazy(() => import('./Evidence')),
  },
  {
    id: 'typeface',
    ground: 'deep',
    title: { ar: 'خط حيّز للعناوين', en: 'Hayzo Display, our typeface' },
    intro: {
      ar: 'الخط الذي كُتبت به عناوين هذه الصفحة، عربي ولاتيني بوزنين. مجاني للاستعمال الشخصي والتجاري برخصة SIL Open Font License، وهو للعناوين لا للفقرات.',
      en: 'The typeface of the headings on this page, Arabic and Latin in two weights. Free for personal and commercial use under the SIL Open Font License. It is for headings, not for paragraphs.',
    },
    reserve: 620,
    component: lazy(() => import('./Typeface')),
  },
  {
    id: 'contribute',
    ground: '0',
    title: { ar: 'المشاركة', en: 'Contribute' },
    intro: {
      ar: 'معلومة موثّقة أو حالة تفشل مساهمة حقيقية، مثل الكود تمامًا.',
      en: 'A sourced fact or a failing case is as real a contribution as code.',
    },
    reserve: 500,
    component: lazy(() => import('./Contribute')),
  },
]
