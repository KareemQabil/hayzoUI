import { embedLtr } from '@hayzo/arabic/bidi'

export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote({ productCode, phone }: OrderNoteProps) {
  return (
    <p>
      تم شحن المنتج {embedLtr(productCode)}، وللاستفسار اتصل على {embedLtr(phone)}.
    </p>
  )
}
