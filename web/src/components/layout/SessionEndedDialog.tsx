import { useLocation, useNavigate } from '@tanstack/react-router'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { clearSessionEnded, useSessionEnded } from '@/lib/session-state'

/** Session ended: the page stays behind the dialog; signing in again returns to where the person was. */
export function SessionEndedDialog() {
  const ended = useSessionEnded()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  if (!ended || pathname.startsWith('/workspace/auth')) return null
  return (
    <Dialog open>
      <DialogContent role="alertdialog" showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sign in again to keep going</DialogTitle>
          <DialogDescription>Your session has expired. Sign in again to keep working on this page.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            onClick={() => {
              clearSessionEnded()
              void navigate({ to: '/workspace/auth/login', search: { returnTo: pathname } })
            }}
          >
            Sign in again
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
