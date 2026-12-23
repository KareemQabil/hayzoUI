export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote({ productCode, phone }: OrderNoteProps) {
  return (
    <p>
      تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}.
    </p>
  )
}
