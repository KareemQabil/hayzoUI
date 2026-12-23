import type { ReactNode } from 'react'

export const metadata = { title: 'تجربة hayzo على Next', icons: { icon: 'data:,' } }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  )
}
