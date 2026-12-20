import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { fetchUsers, updateUser, fetchRoles, uniqueRoleNames } from '@/lib/api/system'
import type { User, UserUpdateRequest } from '@/lib/api/system'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { PageHeader } from '@/components/layout/PageFrame'
import { Pencil, Loader2, AlertCircle, Search, MailPlus, ChevronRight } from 'lucide-react'
import { useCloudTenantId } from '@/lib/use-cloud-tenant'
import { TeamInvitationAlerts, TeamInvitationRows, TeamInviteDialog } from '@/components/team/TeamInvitations'
import { useTeamInvitations } from '@/components/team/team-invitations-state'
import { MemberActions } from '@/components/team/MemberActions'
import { memberErrorMessage } from '@/lib/api/team'
import { useAuthStore } from '@/lib/auth-store'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import { toast } from '@/components/ui/toast'
import { BulkRoleBar } from '@/components/team/BulkRoleBar'
import { applyRoleToUsers, describeRoleResult, type RoleMode } from '@/lib/bulk-roles'
import { usePhoneLayout } from '@/lib/phone-view'

/** The people search and status filter appear only when the list is long enough to need them. */
const SEARCH_THRESHOLD = 8

export default function AdminUsersPage() {
  const queryClient = useQueryClient()
  const team = useTeamInvitations()

  const { data: users, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: fetchUsers,
  })

  const { data: roles } = useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: fetchRoles,
  })

  const roleNames = uniqueRoleNames(roles)
  const selfName = useAuthStore((state) => state.user?.name)
  const { tenant } = useCloudTenantId()
  const [notice, setNotice] = useState<{ text: string; focus: boolean } | null>(null)
  const actions = (u: User) => <MemberActions member={u} isSelf={u.name === selfName} tenant={tenant} onNotice={(text, focus) => setNotice({ text, focus })} />
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all')
  const filteredUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return (users || []).filter((user) => {
      const matchesQuery = !normalizedQuery || [user.full_name, user.email, user.name, ...user.roles]
        .some((value) => value.toLowerCase().includes(normalizedQuery))
      const matchesStatus = statusFilter === 'all' || (statusFilter === 'enabled' ? user.enabled : !user.enabled)
      return matchesQuery && matchesStatus
    })
  }, [query, statusFilter, users])

  // Bulk selection: user ids. Failed people stay selected after an apply.
  const phone = usePhoneLayout()
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [applying, setApplying] = useState(false)
  const selectedUsers = (users || []).filter((user) => selected.has(user.name))
  const allVisibleSelected = filteredUsers.length > 0 && filteredUsers.every((user) => selected.has(user.name))
  const someVisibleSelected = filteredUsers.some((user) => selected.has(user.name))

  const toggleUser = (name: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const toggleAllVisible = () => {
    setSelected((current) => {
      const next = new Set(current)
      for (const user of filteredUsers) {
        if (allVisibleSelected) next.delete(user.name)
        else next.add(user.name)
      }
      return next
    })
  }

  const applyRole = async (role: string, mode: RoleMode) => {
    setApplying(true)
    try {
      const result = await applyRoleToUsers({ users: selectedUsers, role, mode, self: selfName })
      toast.show({ message: describeRoleResult(result, role, mode) })
      setSelected(new Set(result.failed.map((failure) => failure.name)))
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    } finally {
      setApplying(false)
    }
  }

  // Dialog state.
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  // Form state.
  const [form, setForm] = useState({
    roles: [] as string[],
    enabled: true,
  })

  const openEdit = (u: User) => {
    setEditingUser(u)
    setForm({
      roles: u.roles,
      enabled: u.enabled,
    })
    setFormError('')
    setDialogOpen(true)
  }

  const toggleRole = (role: string) => {
    setForm((f) => ({
      ...f,
      roles: f.roles.includes(role) ? f.roles.filter((r) => r !== role) : [...f.roles, role],
    }))
  }

  // Engine only accepts roles and enabled here; identity and password belong to Cloud.
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingUser) return
    setFormError('')
    setSaving(true)
    try {
      const data: UserUpdateRequest = { roles: form.roles, enabled: form.enabled }
      await updateUser(editingUser.name, data)
      setDialogOpen(false)
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    } catch (err) {
      setFormError(memberErrorMessage(err))
    }
    setSaving(false)
  }

  const showSearch = (users?.length ?? 0) > SEARCH_THRESHOLD
  const rowsCount = filteredUsers.length + (team.invitations?.length ?? 0)

  return (
    <div className="undakit-page-frame undakit-page-frame--wide">
      <PageHeader
        eyebrow="Administrator"
        title="Team"
        description="Invite people, assign roles and enable or disable access for this site."
        actions={<Button onClick={team.openInvite} disabled={!team.tenant}><MailPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />Invite someone</Button>}
      />

      <TeamInvitationAlerts team={team} />

      {notice && <p key={notice.text} role="status" tabIndex={-1} autoFocus={notice.focus} className="rounded-md bg-ws-surface-2 px-3 py-2 text-sm text-ws-ink outline-none">{notice.text}</p>}

      {showSearch && (
        <div className="flex flex-col gap-3 @min-[640px]/settings:flex-row @min-[640px]/settings:items-center @min-[640px]/settings:justify-between">
          <div className="relative min-w-0 flex-1 @min-[640px]/settings:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ws-ink-3" aria-hidden="true" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search users or roles" aria-label="Search users or roles" className="pl-9" />
          </div>
          <div className="flex items-center gap-2" aria-label="Filter users by status">
            {(['all', 'enabled', 'disabled'] as const).map((filter) => (
              <Button key={filter} type="button" size="sm" variant={statusFilter === filter ? 'default' : 'outline'} onClick={() => setStatusFilter(filter)}>
                {filter === 'all' ? 'All' : filter === 'enabled' ? 'Enabled' : 'Disabled'}
              </Button>
            ))}
          </div>
        </div>
      )}

      {selectedUsers.length > 0 && (
        <BulkRoleBar
          count={selectedUsers.length}
          roleNames={roleNames}
          busy={applying}
          phone={phone}
          onApply={(role, mode) => { void applyRole(role, mode) }}
          onClear={() => setSelected(new Set())}
        />
      )}

      <div className="overflow-hidden rounded-xl border border-ws-line bg-ws-paper">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <AlertCircle className="h-8 w-8 text-destructive" />
            <p className="text-sm text-destructive">{(error as Error)?.message || 'Failed to load users'}</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
          </div>
        ) : (
          <>
          {filteredUsers.length >= 2 && (
            <div className="border-b border-ws-line px-4 py-2.5">
              <Checkbox
                aria-label="Select all people"
                checked={allVisibleSelected}
                indeterminate={someVisibleSelected && !allVisibleSelected}
                onChange={toggleAllVisible}
              >
                Select all
              </Checkbox>
            </div>
          )}
          <ul aria-label="People and invitations">
            {filteredUsers.map((u) => {
              const isSelf = u.name === selfName
              return (
                <li key={u.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-ws-line px-4 py-3 first:border-t-0">
                  <Checkbox aria-label={`Select ${u.full_name || u.email}`} checked={selected.has(u.name)} onChange={() => toggleUser(u.name)} />
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={u.full_name || u.email} size={32} self={isSelf} />
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-ws-ink">
                        {u.full_name || u.email}
                        {isSelf && <span className="ml-1.5 text-[13px] font-normal text-ws-ink-3">(you)</span>}
                      </p>
                      <p className="truncate text-[13px] text-ws-ink-3">{u.enabled ? u.email : `${u.email} · Disabled`}</p>
                    </div>
                  </div>
                  {/* Phones: roles sit on their own row under the email, indented past checkbox and avatar (18 + 12 + 32 + 12 px); the edit controls stay top-right in row one. Wide: roles, then controls, on one row. */}
                  <div className="order-last flex w-full flex-wrap items-center gap-2 pl-[4.625rem] @min-[640px]/settings:order-0 @min-[640px]/settings:w-auto @min-[640px]/settings:justify-end @min-[640px]/settings:pl-0">
                    {u.roles.length === 0 ? <span className="text-[13px] text-ws-ink-3">No roles</span> : u.roles.map((r) => <Badge key={r} variant="secondary">{r}</Badge>)}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <IconButton label={`Edit ${u.full_name || u.email}`} icon={<Pencil />} iconSize={16} onClick={() => openEdit(u)} />
                    {actions(u)}
                  </div>
                </li>
              )
            })}
            <TeamInvitationRows team={team} />
            {rowsCount === 0 && !(team.tenant && team.isLoading) && (
              <li className="px-6 py-10 text-center">
                {users && users.length > 0 ? (
                  <>
                    <p className="text-sm font-medium text-ws-ink">No users match your filters</p>
                    <p className="mt-1 text-[13px] text-ws-ink-3">Try a different search or status filter.</p>
                  </>
                ) : (
                  <p className="text-sm font-medium text-ws-ink">No team members yet</p>
                )}
              </li>
            )}
          </ul>
          </>
        )}
      </div>

      <Link to="/workspace/admin/permissions" className="flex items-center justify-between rounded-xl border border-ws-line bg-ws-paper px-4 py-3 text-[14px] font-semibold text-ws-ink hover:bg-ws-surface-2">
        What each role can do
        <ChevronRight className="size-4 text-ws-ink-3" aria-hidden="true" />
      </Link>

      <TeamInviteDialog team={team} />

      {/* Edit drawer: roles and enabled only */}
      <Sheet open={dialogOpen} onOpenChange={setDialogOpen}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
          <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
            <SheetHeader className="border-b px-6 py-5">
              <SheetTitle>Edit Access</SheetTitle>
              <SheetDescription>
                {editingUser ? `${editingUser.full_name || editingUser.email}: update roles and whether this account is enabled.` : 'Update roles and access.'}
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <dl className="grid gap-1 text-sm">
                <dt className="text-xs text-muted-foreground">Name</dt>
                <dd className="font-medium">{editingUser?.full_name || '—'}</dd>
                <dt className="mt-2 text-xs text-muted-foreground">Email</dt>
                <dd className="font-medium">{editingUser?.email}</dd>
              </dl>

              {/* Roles multi-select */}
              <div className="space-y-2">
                <Label>Roles</Label>
                {roleNames.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No roles defined. User will have no permissions.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {roleNames.map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleRole(role)}
                        className={cn(
                          'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
                          form.roles.includes(role)
                            ? 'bg-primary border-primary text-primary-foreground'
                            : 'border-input bg-background text-muted-foreground hover:border-primary/50',
                        )}
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Enabled toggle */}
              <div className="flex items-center justify-between">
                <Label htmlFor="enabled">Account Enabled</Label>
                <Switch
                  id="enabled"
                  checked={form.enabled}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
                />
              </div>

              {formError && (
                <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">{formError}</p>
              )}
            </div>

            <SheetFooter className="border-t px-6 py-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                Save Changes
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  )
}
