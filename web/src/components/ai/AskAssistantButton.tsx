import { Sparkles } from 'lucide-react'
import { useOpenAskAssistant } from './use-open-ask-assistant'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/utils'

/** Desktop top bar pill: sparkle and label; the label drops below 1024 px, leaving the icon. */
export function AskAssistantPill({ className }: { className?: string }) {
  const open = useOpenAskAssistant()
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Ask Assistant"
      aria-keyshortcuts="Control+J Meta+J"
      title="Ask Assistant (Ctrl J)"
      className={cn(
        'inline-flex h-9 touch:h-11 shrink-0 items-center gap-1.5 rounded-full border border-ws-line-2 bg-ws-surface px-3 text-sm font-semibold text-ws-ink hover:bg-ws-surface-2',
        className,
      )}
    >
      <Sparkles className="h-4 w-4 text-ws-accent" aria-hidden="true" />
      <span className="hidden desk:inline">Ask Assistant</span>
    </button>
  )
}

/** Phone header: icon only. */
export function AskAssistantIconButton() {
  const open = useOpenAskAssistant()
  return <IconButton label="Ask Assistant" icon={<Sparkles />} onClick={open} />
}
