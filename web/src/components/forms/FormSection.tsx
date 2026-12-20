import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface FormSectionProps {
  title: string
  children: React.ReactNode
  defaultOpen?: boolean
  badge?: string
  id?: string
  className?: string
}

export function FormSection({ title, children, defaultOpen = true, badge, id, className }: FormSectionProps) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <section id={id} className={cn('scroll-mt-24 border-b border-border/70 last:border-b-0', className)}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 py-3 text-left transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
        <span className="text-sm font-semibold text-foreground">{title}</span>
        {badge && (
          <span className="ml-auto text-xs text-muted-foreground">{badge}</span>
        )}
      </button>
      {open && (
        <div className="space-y-5 pb-5 pt-2">
          {children}
        </div>
      )}
    </section>
  )
}

export function isLayoutField(fieldtype: string): boolean {
  return fieldtype === 'Section Break' || fieldtype === 'Column Break' || fieldtype === 'Heading'
}
