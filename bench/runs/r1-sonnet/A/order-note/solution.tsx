import type * as React from 'react'

export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote({ productCode, phone }: OrderNoteProps): React.ReactElement {
  // القيم القادمة من قاعدة البيانات تُعزل عن اتجاه الجملة العربية، وإلا فقد
  // يعيد المتصفح ترتيب أجزائها (مثل ظهور "+966 50 123 4567" معكوسًا)
  // أو تنتقل علامات الترقيم المجاورة لها إلى غير موضعها.
  return (
    <p>
      تم شحن المنتج{' '}
      {/* اتجاه الكود يتحدد من أول حرف فيه، فقد يكون عربيًا أو لاتينيًا. */}
      <bdi style={{ whiteSpace: 'pre-wrap' }}>{productCode}</bdi>، وللاستفسار اتصل على{' '}
      {/* الرقم من اليسار إلى اليمين دائمًا، ولا ينقسم على سطرين. */}
      <bdi dir="ltr" style={{ whiteSpace: 'pre' }}>
        {phone}
      </bdi>
      .
    </p>
  )
}
