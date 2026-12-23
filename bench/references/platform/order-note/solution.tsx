export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote({ productCode, phone }: OrderNoteProps) {
  return (
    <p>
      تم شحن المنتج <bdi dir="ltr">{productCode}</bdi>، وللاستفسار اتصل على <bdi dir="ltr">{phone}</bdi>.
    </p>
  )
}
