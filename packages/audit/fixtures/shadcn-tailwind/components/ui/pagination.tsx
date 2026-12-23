import * as React from 'react'
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'

export function PaginationPrevious({ className, ...props }: React.ComponentProps<'a'>) {
  return (
    <a aria-label="Go to previous page" className={cn('gap-1 pl-2.5', className)} {...props}>
      <ChevronLeft className="h-4 w-4" />
      <span>Previous</span>
    </a>
  )
}

export function PaginationNext({ className, ...props }: React.ComponentProps<'a'>) {
  return (
    <a aria-label="Go to next page" className={cn('gap-1 pr-2.5', className)} {...props}>
      <span>Next</span>
      <ChevronRight className="h-4 w-4 rtl:-scale-x-100" />
    </a>
  )
}

export function PaginationEllipsis() {
  return <MoreHorizontal className="h-4 w-4" />
}
