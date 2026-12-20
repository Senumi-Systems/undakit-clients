import { Kbd } from '@/components/ui/kbd'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { chordLabel, SHORTCUTS } from '@/lib/register-shortcuts'

/** Opens on F1. The till header has no Shortcuts button, as drawn; the keyboard is the trigger. */
export function ShortcutHelp({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Scanner input and typing are never affected. Esc closes this and returns to the scan field.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
          {SHORTCUTS.map(({ action, chords, label }) => (
            <div key={action} className="contents">
              <dt className="flex flex-wrap gap-1">
                {chords.map((chord) => <Kbd key={chordLabel(chord)} keys={chordLabel(chord)} announce />)}
              </dt>
              <dd className="text-sm">{label}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
