/**
 * Error texts for @hayzo/arabic/phone: what is wrong and how to fix it, in Arabic and English.
 *
 * The wording is authored for this package (it is not corpus data). Left-to-right fragments inside the Arabic
 * sentences (calling codes, numbers, region codes) are wrapped in U+2066 … U+2069 so "+20" keeps its plus on the
 * left when the message is shown in right-to-left text.
 */
import type { PhoneNumberType, PhonePlan, PhoneRegion } from '../generated/phone-plans'
import { nationalDigits } from './plan'

export interface PhoneErrorContext {
  char?: string
  callingCode?: string
  regions?: readonly string[]
  suggestions?: readonly string[]
  /** The plan the number was read against. */
  plan?: PhonePlan
  /** Every compiled plan, for "supported regions are …". */
  plans?: Readonly<Record<string, PhonePlan>>
  acceptTypes?: readonly PhoneNumberType[]
  acceptRegions?: readonly string[]
  /** The number's region has a plan but `regions` excludes it. */
  notAccepted?: PhonePlan
  recognized?: { region: PhoneRegion; type: PhoneNumberType; e164: string }
  trunkAfterCallingCode?: boolean
  leadingZeroAfterPlus?: boolean
}

interface Bilingual {
  ar: string
  en: string
}
export interface PhoneErrorText {
  message: Bilingual
  fix: Bilingual
}

const LRI = '\u2066'
const FSI = '\u2068'
const PDI = '\u2069'
/** An LTR island inside Arabic text. */
const ltr = (text: string) => `${LRI}${text}${PDI}`
/** A quoted character of unknown direction. */
const quoted = (text: string) => `«${FSI}${text}${PDI}»`

/**
 * Names of the number types. «محمول» is the everyday word in Egypt, «جوال» in Saudi Arabia; the rest are shared.
 */
const TYPE_NAMES: Record<PhoneNumberType, Bilingual & { arByRegion?: Partial<Record<PhoneRegion, string>> }> = {
  mobile: { ar: 'محمول', en: 'mobile', arByRegion: { SA: 'جوال' } },
  fixedLine: { ar: 'أرضي', en: 'landline' },
  tollFree: { ar: 'مجاني', en: 'toll-free' },
  premiumRate: { ar: 'بتعرفة مميزة', en: 'premium-rate' },
  sharedCost: { ar: 'موحّد', en: 'shared-cost' },
}

export function phoneTypeName(type: PhoneNumberType, region?: PhoneRegion): Bilingual {
  const entry = TYPE_NAMES[type]
  return { ar: (region && entry.arByRegion?.[region]) || entry.ar, en: entry.en }
}

/**
 * Characters that cannot be seen between quotes: controls, format characters (zero-width space and joiners, soft
 * hyphen, word joiner), combining marks (tashkeel) and lone surrogates. They arrive by paste, and a message
 * that quotes one shows the person nothing, so they are named by code point instead.
 */
const UNSEEN = /^[\p{C}\p{M}]$/u

function codePointName(char: string): string | null {
  if (!UNSEEN.test(char)) return null
  return `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`
}

/** Latin letters people type for a digit they resemble. */
const LOOK_ALIKES: Readonly<Record<string, string>> = { O: '0', o: '0', l: '1', I: '1', '|': '1' }

function exampleOf(plan: PhonePlan | undefined, acceptTypes: readonly PhoneNumberType[] | undefined): string | null {
  if (!plan) return null
  const type = plan.types.find((t) => acceptTypes === undefined || acceptTypes.includes(t.type))
  return type ? nationalDigits(plan, type.example) : null
}

function supportedList(plans: Readonly<Record<string, PhonePlan>> | undefined, only?: readonly string[]): Bilingual {
  const list = Object.values(plans ?? {}).filter((p) => only === undefined || only.includes(p.region))
  return {
    ar: list.map((p) => `${p.name.ar} (${ltr(`+${p.callingCode}`)})`).join('، '),
    en: list.map((p) => `${p.name.en} (+${p.callingCode})`).join(', '),
  }
}

function withExample(fix: Bilingual, example: string | null): Bilingual {
  return example === null ? fix : { ar: `${fix.ar} مثال: ${ltr(example)}`, en: `${fix.en} Example: ${example}` }
}

export function describePhoneError(code: string, context: PhoneErrorContext = {}): PhoneErrorText {
  const { plan, recognized } = context
  const example = exampleOf(plan, context.acceptTypes)

  // A well-formed number that this field was told not to take: say that, whatever the code.
  if (recognized) {
    const recognizedPlan = context.plans?.[recognized.region]
    const placeAr = recognizedPlan?.name.ar ?? recognized.region
    const placeEn = recognizedPlan?.name.en ?? recognized.region
    if (context.acceptRegions && !context.acceptRegions.includes(recognized.region)) {
      const allowed = supportedList(context.plans, context.acceptRegions)
      return {
        message: { ar: `أرقام ${placeAr} غير مقبولة في هذا الحقل.`, en: `Numbers from ${placeEn} are not accepted here.` },
        fix: { ar: `اكتب رقمًا من: ${allowed.ar}.`, en: `Enter a number from: ${allowed.en}.` },
      }
    }
    const kind = phoneTypeName(recognized.type, recognized.region)
    const wanted = (context.acceptTypes ?? []).map((t) => phoneTypeName(t, recognized.region))
    return {
      message: {
        ar: `هذا رقم ${kind.ar} في ${placeAr}، وهذا الحقل لا يقبل هذا النوع.`,
        en: `This is a well-formed ${kind.en} number in ${placeEn}, and this field does not take that type.`,
      },
      fix: {
        ar: `الأنواع المقبولة: ${wanted.map((w) => w.ar).join('، ')}.`,
        en: `Accepted types: ${wanted.map((w) => w.en).join(', ')}.`,
      },
    }
  }

  switch (code) {
    case 'invalid-character': {
      const char = context.char ?? ''
      const digit = LOOK_ALIKES[char]
      const unseen = codePointName(char)
      if (unseen !== null) {
        return {
          message: {
            ar: `في الرقم حرف لا يظهر على الشاشة (${ltr(unseen)}) وليس رقمًا.`,
            en: `The number holds a character that is not visible (${unseen}) and is not a digit.`,
          },
          fix: {
            ar: 'الغالب أنه لُصق مع الرقم. امسح الحقل واكتب الأرقام من جديد.',
            en: 'It was probably pasted along with the number. Clear the field and type the digits again.',
          },
        }
      }
      return {
        message: digit
          ? { ar: `الحرف اللاتيني ${quoted(char)} يشبه الرقم ${digit} لكنه ليس رقمًا.`, en: `The letter "${char}" looks like the digit ${digit} but is not a digit.` }
          : { ar: `${quoted(char)} ليس رقمًا.`, en: `"${char}" is not a digit.` },
        fix: {
          ar: 'اكتب الأرقام فقط. المسموح معها: علامة + في أول الرقم، والمسافات والشرطات والنقاط والأقواس.',
          en: 'Type digits only. Also allowed: "+" at the start, spaces, dashes, dots and parentheses.',
        },
      }
    }
    case 'too-short':
      return {
        message: { ar: 'الرقم ناقص.', en: 'The number is too short.' },
        fix: withExample({ ar: 'أكمل الرقم.', en: 'Complete the number.' }, example),
      }
    case 'too-long': {
      const suggestion = context.suggestions?.[0]
      if (context.trunkAfterCallingCode && suggestion && context.callingCode) {
        return {
          message: {
            ar: `الصفر الأول لا يُكتب بعد رمز الدولة ${ltr(`+${context.callingCode}`)}.`,
            en: `The leading 0 is not written after the calling code +${context.callingCode}.`,
          },
          fix: {
            ar: `اكتب ${ltr(suggestion)}، أو اكتب الرقم المحلي من غير رمز الدولة.`,
            en: `Write ${suggestion}, or the national number without the calling code.`,
          },
        }
      }
      return {
        message: { ar: 'الرقم أطول من اللازم.', en: 'The number is too long.' },
        fix: withExample({ ar: 'احذف الأرقام الزائدة.', en: 'Remove the extra digits.' }, example),
      }
    }
    case 'invalid-prefix': {
      if (context.leadingZeroAfterPlus) {
        const allowed = supportedList(context.plans, context.acceptRegions)
        return {
          message: { ar: 'رمز الدولة لا يبدأ بصفر.', en: 'A calling code never starts with 0.' },
          fix: { ar: `اكتب علامة + ثم رمز الدولة ثم الرقم. الرموز المدعومة: ${allowed.ar}.`, en: `Write "+", the calling code, then the number. Supported: ${allowed.en}.` },
        }
      }
      if (context.notAccepted) {
        const p = context.notAccepted
        const allowed = supportedList(context.plans, context.acceptRegions)
        return {
          message: { ar: `أرقام ${p.name.ar} (${ltr(`+${p.callingCode}`)}) غير مقبولة في هذا الحقل.`, en: `Numbers from ${p.name.en} (+${p.callingCode}) are not accepted here.` },
          fix: allowed.en === ''
            ? { ar: 'راجع إعداد المناطق المقبولة.', en: 'Check the accepted regions.' }
            : { ar: `اكتب رقمًا من: ${allowed.ar}.`, en: `Enter a number from: ${allowed.en}.` },
        }
      }
      return {
        message: plan
          ? { ar: `بداية الرقم لا تطابق أي رقم في ${plan.name.ar}.`, en: `The number does not start like any number in ${plan.name.en}.` }
          : { ar: 'بداية الرقم غير صحيحة.', en: 'The number does not start correctly.' },
        fix: withExample({ ar: 'راجع الأرقام الأولى.', en: 'Check the first digits.' }, example),
      }
    }
    case 'unsupported-region': {
      const supported = supportedList(context.plans)
      const fix = {
        ar: `لم يُفحص الرقم. المناطق المدعومة: ${supported.ar}.`,
        en: `The number was not checked. Supported regions: ${supported.en}.`,
      }
      if (context.callingCode) {
        return {
          message: {
            ar: `رمز الدولة ${ltr(`+${context.callingCode}`)} خارج المناطق المدعومة في هذا الإصدار.`,
            en: `Calling code +${context.callingCode} is outside the regions supported in this release.`,
          },
          fix,
        }
      }
      const named = context.regions?.[0]
      if (named) {
        return {
          message: { ar: `المنطقة ${ltr(named)} غير مدعومة في هذا الإصدار.`, en: `Region ${named} is not supported in this release.` },
          fix,
        }
      }
      return { message: { ar: 'رمز الدولة غير معروف لهذه المكتبة.', en: 'The calling code is not known to this library.' }, fix }
    }
    case 'region-required': {
      const options = context.suggestions ?? []
      return {
        message: { ar: 'رقم محلي من غير دولة محددة.', en: 'A national number was given without a region.' },
        fix: {
          ar: `حدّد الدولة بالخيار region، أو اكتب الرقم بالصيغة الدولية التي تبدأ بعلامة +.${options.length > 0 ? ` قراءات ممكنة: ${options.map(ltr).join(' أو ')}.` : ''}`,
          en: `Pass { region }, or write the number in international form starting with "+".${options.length > 0 ? ` Possible readings: ${options.join(' or ')}.` : ''}`,
        },
      }
    }
    case 'ambiguous': {
      const options = context.suggestions ?? []
      return {
        message: { ar: 'الرقم يحتمل أكثر من قراءة.', en: 'The number can be read in more than one way.' },
        fix: { ar: `اكتبه بالصيغة الدولية: ${options.map(ltr).join(' أو ')}.`, en: `Write it in international form: ${options.join(' or ')}.` },
      }
    }
    default:
      return { message: { ar: 'رقم غير صحيح.', en: 'The number is not valid.' }, fix: { ar: 'راجع الرقم.', en: 'Check the number.' } }
  }
}
