import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import PrintPreview from './PrintPreview'
import { listPrintFormats, toPrintTarget, type PrintSubject } from '@/lib/api/print'

/**
 * Looks the print format up by target (DocType or operation ref) and renders a
 * Print action only when the Engine lists one. No format renders nothing.
 */
export function PrintAction({ subject, label = 'Print', defaultOpen = false }: { subject: PrintSubject; label?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const lookup = useQuery({
    queryKey: ['print-formats', subject],
    queryFn: ({ signal }) => listPrintFormats(subject, signal),
    retry: false,
    staleTime: 60_000,
  })
  const format = lookup.data?.[0]
  if (!format) return null
  return (
    <div className="space-y-3">
      <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Printer className="size-4" aria-hidden="true" />{open ? 'Hide' : label}
      </Button>
      {open && <PrintPreview target={toPrintTarget(format.name, subject)} paper={format.paper} />}
    </div>
  )
}
