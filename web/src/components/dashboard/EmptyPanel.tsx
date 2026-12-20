export interface EmptyPanelProps {
  title: string
  hint: string
}

/** Dashed empty state shared by dashboard cards: a bold title over a muted hint. */
export function EmptyPanel({ title, hint }: EmptyPanelProps) {
  return (
    <div className="min-h-[150px] p-5 border border-dashed border-ws-line-control rounded-ws-card flex flex-col items-center justify-center gap-1.5 text-center">
      <strong className="text-sm">{title}</strong>
      <span className="text-xs text-ws-ink-3">{hint}</span>
    </div>
  )
}
