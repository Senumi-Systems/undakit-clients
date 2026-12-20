import { SelectField } from '@/components/ui/select-field'
import { PageHeader } from '@/components/layout/PageFrame'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/lib/auth-store'
import { RoleMembers } from './role-members'
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { fetchConfigHeadSnapshot, fetchRoles, uniqueRoleNames, createRole, deleteRole, fetchUsers, updateUser } from '@/lib/api/system'
import { doctypesQueryKey, fetchDoctypes } from '@/lib/api/system'
import { fetchPermissions, savePermissions } from '@/lib/api/system'
import type { Permission, Role } from '@/lib/api/system'
import type { DocType } from '@/types/undakit'
import { Button } from '@/components/ui/button'
import { UndakitApiError } from '@/lib/api/client'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Plus, Trash2, Save, ShieldCheck, UserPlus, Edit, ChevronDown, ChevronRight, Search } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { OPS, buildRoleAccess, filterRoleAccess, type OpKey } from './access-model'

// Built-in role with implicit full access; it must never be removable here.
const ADMIN_ROLE = 'Administrator'

// 48px touch targets on touch screens, compact on pointer devices.
const ICON_BTN = 'h-9 w-9 shrink-0 pointer-coarse:h-12 pointer-coarse:w-12'

const EMPTY_PERMISSION: Permission = {
  doctype: '',
  role: '',
  read: false, write: false, create: false, delete: false,
  submit: false, cancel: false, amend: false,
  export: false, import: false, report: false,
  if_owner: false,
}

export default function AdminPermissionsPage() {
  const { data: activeRoles } = useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: fetchRoles,
  })
  const { data: activeDoctypes } = useQuery({
    queryKey: doctypesQueryKey(),
    queryFn: fetchDoctypes,
    staleTime: 5 * 60_000,
  })
  const { data: activePermissions, isLoading } = useQuery({
    queryKey: ['admin', 'permissions'],
    queryFn: fetchPermissions,
  })
  const { data: users, refetch: refetchUsers } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: fetchUsers,
  })

  const selfName = useAuthStore((state) => state.user?.name)
  const configHead = useQuery({
    queryKey: ['admin', 'config-head-snapshot'],
    queryFn: fetchConfigHeadSnapshot,
  })
  const head = configHead.data?.status === 'Draft' ? configHead.data.snapshot : undefined
  const configHeadUnavailable = configHead.isLoading || (configHead.error !== null && !(configHead.error instanceof UndakitApiError && configHead.error.status === 404))
  const roles = Array.isArray(head?.roles) ? head.roles as Role[] : activeRoles
  const permissions = Array.isArray(head?.permissions) ? head.permissions as Permission[] : activePermissions
  const doctypes = Array.isArray(head?.doctypes) ? head.doctypes as DocType[] : activeDoctypes
  const doctypeNames = doctypes?.map((d) => d.name) || []
  const roleNames = uniqueRoleNames(roles)

  // State
  const [editing, setEditing] = useState<Permission | null>(null)
  const [addingRole, setAddingRole] = useState(false)
  const [newRole, setNewRole] = useState({ name: '', workspace_access: true, description: '' })
  const [saving, setSaving] = useState(false)
  const [expandedRole, setExpandedRole] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<string | null>(null)
  const [deleteRoleDialogOpen, setDeleteRoleDialogOpen] = useState(false)
  const [reassignTo, setReassignTo] = useState('')
  const [deleteRoleError, setDeleteRoleError] = useState<string | null>(null)
  const [confirmDeletePerm, setConfirmDeletePerm] = useState<Permission | null>(null)
  const [savedDraftVersion, setSavedDraftVersion] = useState<number | null>(null)
  const [savedDraftMessage, setSavedDraftMessage] = useState('Access changes')
  const [draftSaveUncertain, setDraftSaveUncertain] = useState(false)

  // One entry per role; rules are merged per resource and grouped by module.
  const access = useMemo(() => buildRoleAccess(roles ?? [], permissions ?? [], doctypes ?? []), [roles, permissions, doctypes])
  const visible = useMemo(() => filterRoleAccess(access, query), [access, query])
  const searching = query.trim() !== ''

  const handleSavePermission = async () => {
    if (!editing || !permissions) return
    setSaving(true)
    try {
      const updated = permissions.filter(
        (p) => !(p.role === editing.role && p.doctype === editing.doctype)
      )
      updated.push(editing)
      const draft = await savePermissions(updated, configHead.data?.version_id)
      setSavedDraftVersion(draft.version_num)
      setSavedDraftMessage('Access changes')
      setDraftSaveUncertain(false)
      setEditing(null)
      await configHead.refetch()
    } catch (e) {
      if (e instanceof UndakitApiError && e.status === 409) {
        await configHead.refetch()
        setDraftSaveUncertain(false)
      } else setDraftSaveUncertain(true)
      toast.show({ message: (e as Error).message })
    }
    finally { setSaving(false) }
  }

  const handleAddRole = async () => {
    if (!newRole.name) return
    try {
      const draft = await createRole(newRole)
      setSavedDraftVersion(draft.version_num)
      setSavedDraftMessage('New role')
      setDraftSaveUncertain(false)
      setAddingRole(false)
      setNewRole({ name: '', workspace_access: true, description: '' })
      await configHead.refetch()
    } catch (e) { setDraftSaveUncertain(true); toast.show({ message: (e as Error).message }) }
  }

  const handleDeleteRole = async (name: string) => {
    setDraftSaveUncertain(false)
    setDeleteRoleError(null)
    setDeleteRoleTarget(name)
    setReassignTo('')
    setDeleteRoleDialogOpen(true)
  }

  const handleConfirmDeleteRole = async () => {
    if (!deleteRoleTarget) return
    let reassignedCount = 0
    let roleDraftStarted = false
    try {
      if (!users) throw new Error('Member information is still loading. Try again when it is ready.')
      {
        const affected = users.filter(u => u.roles?.includes(deleteRoleTarget))
        for (const user of affected) {
          const newRoles = user.roles.filter(r => r !== deleteRoleTarget)
          if (reassignTo && !newRoles.includes(reassignTo)) {
            newRoles.push(reassignTo)
          }
          await updateUser(user.name, { roles: newRoles })
          reassignedCount += 1
        }
      }
      roleDraftStarted = true
      const draft = await deleteRole(deleteRoleTarget)
      setSavedDraftVersion(draft.version_num)
      setSavedDraftMessage(reassignedCount > 0 ? `Role removal; ${reassignedCount} member reassignment${reassignedCount === 1 ? '' : 's'} were applied` : 'Role removal')
      setDeleteRoleDialogOpen(false)
      setDeleteRoleTarget(null)
      setReassignTo('')
      setDeleteRoleError(null)
      refetchUsers()
      await configHead.refetch()
    } catch (e) {
      const reason = (e as Error).message
      if (roleDraftStarted) setDraftSaveUncertain(true)
      const partial = reassignedCount > 0 ? `${reassignedCount} member reassignment${reassignedCount === 1 ? '' : 's'} already applied. ` : ''
      setDeleteRoleError(`${partial}${roleDraftStarted ? 'The role removal draft may have been saved. ' : 'The role removal was not saved. '}${reason}`)
      if (reassignedCount > 0) refetchUsers()
    }
  }

  return (
    <div className="undakit-page-frame undakit-page-frame--wide">
      <PageHeader
        title="Roles and access"
        description="Open a role to see what it can do with each table or operation."
        actions={
          <Button variant="outline" size="sm" className="pointer-coarse:h-12" onClick={() => setAddingRole(true)}>
            <UserPlus className="mr-2 h-4 w-4" /> Add role
          </Button>
        }
      />
      {savedDraftVersion !== null && <p className="mb-4 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm" role="status">{savedDraftMessage} saved in configuration draft v{savedDraftVersion}. Review the changes in <Link className="font-medium underline underline-offset-2" to="/workspace/admin/versions">Configuration versions</Link>; role and access changes take effect after activation.</p>}
      {draftSaveUncertain && <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">The save result is unclear. Check <Link className="font-medium underline underline-offset-2" to="/workspace/admin/versions">Configuration versions</Link> before retrying.</p>}
      {configHeadUnavailable && <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">The current configuration draft could not be loaded. Reload this page before saving access changes so pending edits are preserved.</p>}
      {/* Add Role form */}
      {addingRole && (
        <div className="mb-4 p-4 border rounded-lg bg-muted/30 space-y-3 sm:space-y-0 sm:flex sm:items-end sm:gap-3">
          <div className="sm:flex-1">
            <label htmlFor="new-role-name" className="text-sm font-medium">Role name (required)</label>
            <Input id="new-role-name" aria-required="true" className="mt-1 h-9" value={newRole.name} onChange={(e) => { setDraftSaveUncertain(false); setNewRole({ ...newRole, name: e.target.value }) }} placeholder="e.g. Sales Agent" />
          </div>
          <div className="sm:flex-1">
            <label htmlFor="new-role-description" className="text-sm font-medium">Description</label>
            <Input id="new-role-description" className="mt-1 h-9" value={newRole.description} onChange={(e) => { setDraftSaveUncertain(false); setNewRole({ ...newRole, description: e.target.value }) }} />
          </div>
          <label className="flex items-center gap-2 text-sm pb-1">
            <Switch checked={newRole.workspace_access} onCheckedChange={(v) => { setDraftSaveUncertain(false); setNewRole({ ...newRole, workspace_access: v }) }} />
            Workspace Access
          </label>
          <div className="flex gap-2">
            <Button size="sm" onClick={handleAddRole} disabled={draftSaveUncertain || configHeadUnavailable}>Save for review</Button>
            <Button size="sm" variant="ghost" onClick={() => setAddingRole(false)}>Cancel</Button>
          </div>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Access rule</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <SelectField value={editing.role} onChange={(event) => { const v = event.target.value; setDraftSaveUncertain(false); setEditing({ ...editing, role: v || '' }); }} aria-label="Role" className="h-9 w-[160px] pointer-coarse:h-12">
                  <option value="" disabled>Role</option>
                  {roleNames.map((n) => <option key={n} value={n}>{n}</option>)}
                </SelectField>
                <span className="text-muted-foreground text-sm">on</span>
                <SelectField value={editing.doctype} onChange={(event) => { const v = event.target.value; setDraftSaveUncertain(false); setEditing({ ...editing, doctype: v || '' }); }} aria-label="Table" className="h-9 w-[160px] pointer-coarse:h-12">
                  <option value="" disabled>Table</option>
                  {doctypeNames.map((n) => <option key={n} value={n}>{humanizeIdentifier(n)}</option>)}
                </SelectField>
              </div>
              <div className="flex flex-wrap gap-2">
                {[...OPS, { key: 'if_owner', label: 'Own records only' }].map((op) => (
                  <label key={op.key} className="flex items-center gap-1 rounded border px-2 py-1 text-sm active:bg-muted pointer-coarse:min-h-12 pointer-coarse:px-3">
                    <Switch checked={editing[op.key as OpKey | 'if_owner']} onCheckedChange={(v) => { setDraftSaveUncertain(false); setEditing({ ...editing, [op.key]: v }) }} />
                    <span className="text-xs">{op.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" className="pointer-coarse:h-12" onClick={() => setEditing(null)}>Cancel</Button>
            <Button className="pointer-coarse:h-12" onClick={handleSavePermission} disabled={saving || draftSaveUncertain || configHeadUnavailable || !editing?.role || !editing?.doctype}><Save className="h-4 w-4 mr-1" /> {saving ? 'Saving...' : 'Save for review'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <section aria-label="Roles and access" className="space-y-3">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search tables and operations" placeholder="Search tables and operations" inputClassName="pl-9 pointer-coarse:h-12" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {isLoading && <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>}

        {!isLoading && visible.length === 0 && (
          <div className="rounded-lg border-2 border-dashed p-8 text-center">
            <ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground/40" />
            <h3 className="mt-3 font-semibold">{searching ? 'Nothing matches your search' : 'No roles defined'}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{searching ? 'Try a different table or operation name.' : 'Add a role to get started.'}</p>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-ws-line">
          {!isLoading && visible.map((entry) => {
            const role = entry.role
            const isExpanded = searching || expandedRole === role
            const isAdmin = role === ADMIN_ROLE
            return (
              <div key={role} className="border-t border-ws-line first:border-t-0">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setExpandedRole(expandedRole === role ? null : role)}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{role}</span>
                    <span className="block text-[13px] text-ws-ink-3">{isAdmin ? 'Full access to every table. Built in, cannot be changed or removed.' : entry.summary}</span>
                  </span>
                  {isExpanded ? <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" /> : <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />}
                </button>

                {isExpanded && <div className="border-t border-ws-line">
                  <RoleMembers role={role} users={users} readOnly={isAdmin} self={selfName} />
                  {entry.groups.length === 0 && !isAdmin && <p className="p-4 text-center text-sm text-muted-foreground">No rules yet. Add a rule below.</p>}
                  {entry.groups.map((group) => (
                    <div key={group.name} className="px-4 py-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.name}</h3>
                      <ul className="mt-1 divide-y">
                        {group.rules.map((rule) => {
                          const p = rule.permission
                          const editable = rule.kind === 'table' && !rule.viaOperations
                          return (
                            <li key={p.doctype} className="flex items-start gap-3 py-2">
                              <div className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="text-sm font-medium">{rule.label}</span>
                              <span className="flex flex-wrap items-center gap-1">
                                {rule.kind !== 'table' && <span className="rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground">{rule.kind === 'query' ? 'Query' : 'Operation'}</span>}
                                {rule.viaOperations && <span className="rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground">Changed through operations</span>}
                                {rule.ops.map((op) => <span key={op} className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-brand">{op}</span>)}
                                {rule.ops.length === 0 && <span className="text-xs text-muted-foreground">No access</span>}
                                {p.if_owner && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">Own records only</span>}
                              </span>
                              </div>
                              <span className="flex shrink-0 gap-1">
                                {editable && (
                                  <Button variant="ghost" size="icon" className={ICON_BTN} aria-label={`Edit ${role} on ${rule.label}`} title="Edit rule" onClick={() => { setDraftSaveUncertain(false); setEditing({ ...p }) }}>
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                )}
                                <Button variant="ghost" size="icon" className={ICON_BTN} aria-label={`Remove ${role} access to ${rule.label}`} title="Remove rule" onClick={() => { setDraftSaveUncertain(false); setConfirmDeletePerm(p) }}>
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                  {!isAdmin && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ws-line px-4 py-2">
                      <Button variant="ghost" size="sm" className="pointer-coarse:h-12" aria-label={`Add rule for ${role}`} onClick={() => setEditing({ ...EMPTY_PERMISSION, role })}>
                        <Plus className="mr-1 h-4 w-4" /> Add rule
                      </Button>
                      <Button variant="ghost" size="sm" className="pointer-coarse:h-12 text-destructive" aria-label={`Delete role ${role}`} onClick={() => handleDeleteRole(role)}>
                        Delete role
                      </Button>
                    </div>
                  )}
                </div>}
              </div>
            )
          })}
        </div>
      </section>

      {/* Delete role cascade warning dialog */}
      <Dialog open={deleteRoleDialogOpen} onOpenChange={(open) => {
        setDeleteRoleDialogOpen(open)
        if (!open) { setDeleteRoleTarget(null); setReassignTo('') }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Role &quot;{deleteRoleTarget}&quot;?</DialogTitle>
          </DialogHeader>
          {deleteRoleError && <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">{deleteRoleError}</p>}

          {deleteRoleTarget && (
            <div className="space-y-4">
              {!users || !permissions ? (
                <p className="text-sm text-muted-foreground">Loading impact information...</p>
              ) : (() => {
                const usersWithRole = users.filter(u => u.roles?.includes(deleteRoleTarget!))
                const permDoctypes = [...new Set(
                  permissions.filter(p => p.role === deleteRoleTarget!).map(p => p.doctype)
                )]
                const otherRoles = roles?.filter(r => r.name !== deleteRoleTarget)?.map(r => r.name) || []

                return (
                  <>
                    {usersWithRole.length > 0 && (
                      <div className="rounded-lg bg-destructive/10 p-3 text-sm">
                        <div className="font-medium text-destructive mb-1">
                          {usersWithRole.length} user{usersWithRole.length !== 1 ? 's' : ''} ha{usersWithRole.length === 1 ? 's' : 've'} this role
                        </div>
                        <div className="text-muted-foreground">
                          {usersWithRole.slice(0, 3).map(u => u.full_name || u.name).join(', ')}
                          {usersWithRole.length > 3 && `, and ${usersWithRole.length - 3} other${usersWithRole.length - 3 !== 1 ? 's' : ''}`}
                        </div>
                      </div>
                    )}

                    {permDoctypes.length > 0 && (
                      <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 p-3 text-sm">
                        <div className="font-medium text-amber-800 dark:text-amber-300 mb-1">
                          {permDoctypes.length} table access rule{permDoctypes.length !== 1 ? 's' : ''} will be removed
                        </div>
                        <div className="text-muted-foreground">
                          {permDoctypes.map(humanizeIdentifier).join(', ')}
                        </div>
                      </div>
                    )}

                    <p className="text-sm text-muted-foreground">
                      Member role changes apply immediately. Role removal and its access rules are saved as a configuration draft and remain active until that draft is reviewed and activated.
                    </p>

                    {usersWithRole.length > 0 && otherRoles.length > 0 && (
                      <div className="space-y-2 pt-2 border-t">
                        <label className="text-sm font-medium">Reassign users to:</label>
                        <SelectField value={reassignTo} onChange={(event) => { const v = event.target.value; setDraftSaveUncertain(false); setDeleteRoleError(null); setReassignTo(v ?? ''); }}>
                          <option value="" disabled>Select a role...</option>
                          {otherRoles.map((name) => (
                          <option key={name} value={name}>{name}</option>
                          ))}
                        </SelectField>
                        <p className="text-xs text-muted-foreground">
                          {reassignTo ? `Users will be reassigned to "${reassignTo}" before deletion.` : 'Users will lose this role with no replacement.'}
                        </p>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => { setDeleteRoleDialogOpen(false); setDeleteRoleTarget(null); setReassignTo(''); setDeleteRoleError(null) }}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmDeleteRole} disabled={draftSaveUncertain || configHeadUnavailable}>
              Delete Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDeletePerm !== null}
        onOpenChange={() => setConfirmDeletePerm(null)}
        title="Delete Permission"
        description={`Delete: ${confirmDeletePerm?.role} on ${confirmDeletePerm?.doctype}?`}
        confirmLabel="Delete"
        variant="destructive"
        confirmDisabled={configHeadUnavailable || draftSaveUncertain}
        onConfirm={async () => {
          if (!confirmDeletePerm || !permissions) return
          try {
            const draft = await savePermissions(permissions.filter((p) => !(p.role === confirmDeletePerm.role && p.doctype === confirmDeletePerm.doctype)), configHead.data?.version_id)
            setSavedDraftVersion(draft.version_num)
            setDraftSaveUncertain(false)
            setConfirmDeletePerm(null)
            await configHead.refetch()
          } catch (e) {
            if (e instanceof UndakitApiError && e.status === 409) {
              await configHead.refetch()
              setDraftSaveUncertain(false)
            } else setDraftSaveUncertain(true)
            toast.show({ message: (e as Error).message })
          }
        }}
      />
    </div>
  )
}
