import { useState } from 'react'
import type { ViewComponentProps } from './registry'
import { Button, ConfirmDialog } from './StudioPrimitives'
import { ShieldAlert } from 'lucide-react'

/**
 * ConfirmationStep shows a role-protected "Are you sure?" modal
 * for manager-only actions like void, discount, or delete.
 */
export default function ConfirmationStep(props: ViewComponentProps) {
  const { config, onAction, disabled } = props
  const [open, setOpen] = useState(false)
  const [processing, setProcessing] = useState(false)

  const message = config.bindings?.message || 'Are you sure?'
  const confirmLabel = config.bindings?.confirm_label || 'Confirm'
  const roleRequired = config.bindings?.role_required

  const handleConfirm = async () => {
    setProcessing(true)
    try {
      await onAction('confirm', {})
      setOpen(false)
    } finally { setProcessing(false) }
  }

  return (
    <>
      <Button
        variant="destructive"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <ShieldAlert className="h-4 w-4 mr-1" />
        {config.label || confirmLabel}
      </Button>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={config.label || 'Confirm action'}
        description={<>{message}{roleRequired && <span className="mt-2 block text-xs text-amber-600 dark:text-amber-400">Requires {roleRequired} role.</span>}</>}
        confirmLabel={processing ? 'Working...' : confirmLabel}
        confirmVariant="destructive"
        onConfirm={handleConfirm}
      />
    </>
  )
}
