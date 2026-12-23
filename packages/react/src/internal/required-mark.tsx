/**
 * «(مطلوب)» beside a label. The space belongs to the text and not to the style: an accessible name is made of text, and
 * a margin leaves it «اسم العميل(مطلوب)».
 */
export function RequiredMark({ required, text }: { required: boolean | undefined; text: string }) {
  return required ? <>{' '}<span data-slot="required">({text})</span></> : null
}
