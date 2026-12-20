import { Alert } from '@/components/ui/alert'
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bot, Check, ShieldAlert, UserRound, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PageFrame, PageHeader } from '@/components/layout/PageFrame'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { fetchAgentEffectivePermissions, fetchAgentManifest, fetchAgentRuns, fetchPermissionCatalog, fetchRoles, saveAgentManifest, type AgentPermission } from '@/lib/api/system'
import { SelectField } from '@/components/ui/select-field'

const agentID = 'operations-assistant'

export default function AgentsPage() {
  const manifestQuery = useQuery({ queryKey: ['agent-policy', agentID], queryFn: () => fetchAgentManifest(agentID) })
  const runsQuery = useQuery({ queryKey: ['agent-runs', agentID], queryFn: () => fetchAgentRuns(agentID) })
  const effectiveQuery = useQuery({ queryKey: ['agent-effective-permissions', agentID], queryFn: () => fetchAgentEffectivePermissions(agentID) })
  const catalogQuery = useQuery({ queryKey: ['permission-catalog'], queryFn: fetchPermissionCatalog })
  const rolesQuery = useQuery({ queryKey: ['admin', 'roles'], queryFn: fetchRoles })
  const [roles, setRoles] = useState<string[]>([])
  const [direct, setDirect] = useState<AgentPermission[]>([])
  const [denied, setDenied] = useState<AgentPermission[]>([])
  const [approvalRules, setApprovalRules] = useState<AgentPermission[]>([])
  const [selectedPermission, setSelectedPermission] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const manifest = manifestQuery.data
    if (!manifest) return
    setRoles(manifest.roles || [])
    setDirect(manifest.direct_permissions || [])
    setDenied(manifest.denied_permissions || [])
    setApprovalRules(manifest.approval_rules || [])
  }, [manifestQuery.data])

  const permissionOptions = useMemo(() => (catalogQuery.data || []).filter((item) => !direct.some((p) => `${p.doctype}:${p.operation}` === `${item.doctype}:${item.operation}`)), [catalogQuery.data, direct])
  const addDirectPermission = () => {
    const [doctype, operation] = selectedPermission.split(':')
    if (!doctype || !operation) return
    setDirect((items) => [...items, { doctype, operation, scope: 'tenant' }])
    setSelectedPermission('')
    setSaved(false)
  }
  const save = async () => {
    setSaving(true); setError('')
    try {
      await saveAgentManifest(agentID, { name: manifestQuery.data?.name || 'Operations assistant', roles, direct_permissions: direct, denied_permissions: denied, approval_rules: approvalRules })
      setSaved(true)
      await Promise.all([manifestQuery.refetch(), effectiveQuery.refetch()])
    } catch (e) { setError((e as Error).message || 'Unable to save agent policy') } finally { setSaving(false) }
  }
  const togglePolicy = (setItems: Dispatch<SetStateAction<AgentPermission[]>>, permission: AgentPermission) => {
    const key = `${permission.doctype}:${permission.operation}`
    setItems((items) => items.some((p) => `${p.doctype}:${p.operation}` === key) ? items.filter((p) => `${p.doctype}:${p.operation}` !== key) : [...items, permission])
    setSaved(false)
  }
  const effective = effectiveQuery.data || []
  return <PageFrame width="wide">
    <PageHeader eyebrow="Delegation" title="Agents" description="Choose which workspace roles and tables an assistant can use. The same access rules apply to people and automations." />
    {error && <Alert className="mb-4" summary={error} />}
    <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
      <Card className="h-full"><CardHeader><CardTitle className="flex items-center gap-2"><Bot className="h-5 w-5 text-brand" /> Operations assistant</CardTitle><CardDescription>{manifestQuery.isLoading ? 'Loading policy…' : `Agent policy · ${saved ? 'saved' : 'draft'}`}</CardDescription></CardHeader><CardContent className="space-y-5">
        <section><h3 className="text-sm font-medium">Assigned roles</h3><div className="mt-2 flex flex-wrap gap-2">{roles.map((role) => <Badge key={role} variant="secondary">{role}<button className="ml-2" aria-label={`Remove ${role}`} onClick={() => { setRoles((items) => items.filter((item) => item !== role)); setSaved(false) }}>×</button></Badge>)}{roles.length === 0 && <p className="text-sm text-muted-foreground">No roles assigned. The agent is deny-by-default.</p>}</div><SelectField className="mt-3 h-9 w-full min-w-48 rounded-md border bg-background px-3 text-sm" value="" onChange={(e) => { if (e.target.value && !roles.includes(e.target.value)) { setRoles([...roles, e.target.value]); setSaved(false) } }}><option value="">Add a role…</option>{(rolesQuery.data || []).filter((role) => !roles.includes(role.name)).map((role) => <option key={role.name} value={role.name}>{role.name}</option>)}</SelectField></section>
        <section><h3 className="text-sm font-medium">Extra access</h3><p className="mt-1 text-xs text-muted-foreground">Add a table action directly when the assistant needs access beyond its assigned roles.</p><div className="mt-2 space-y-2">{direct.map((permission) => <div key={`${permission.doctype}:${permission.operation}`} className="flex items-center justify-between rounded-lg border p-2 text-sm"><span>{humanizeIdentifier(permission.doctype)} · {permission.operation}</span><button className="text-muted-foreground hover:text-destructive" aria-label="Remove direct permission" onClick={() => { setDirect(direct.filter((p) => p !== permission)); setSaved(false) }}>×</button></div>)}<div className="flex gap-2"><SelectField className="h-9 min-w-48 flex-1 rounded-md border bg-background px-3 text-sm" value={selectedPermission} onChange={(e) => setSelectedPermission(e.target.value)}><option value="">Select a table action…</option>{permissionOptions.map((item) => <option key={`${item.doctype}:${item.operation}`} value={`${item.doctype}:${item.operation}`}>{humanizeIdentifier(item.doctype)} · {item.operation}</option>)}</SelectField><Button variant="outline" onClick={addDirectPermission} disabled={!selectedPermission}>Add</Button></div></div></section>
        <Button onClick={() => void save()} disabled={saving || manifestQuery.isLoading}>{saving ? 'Saving…' : 'Save agent policy'}</Button>
      </CardContent></Card>
      <Card className="h-full"><CardHeader><CardTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-destructive" /> Guardrails</CardTitle><CardDescription>Block actions completely or require approval before the assistant uses them.</CardDescription></CardHeader><CardContent className="space-y-3 text-sm"><p className="text-xs font-medium text-muted-foreground">Blocked actions</p>{denied.map((p) => <button key={`${p.doctype}:${p.operation}`} className="flex w-full items-center gap-2 text-left" onClick={() => togglePolicy(setDenied, p)}><X className="h-4 w-4 text-destructive" />{humanizeIdentifier(p.doctype)} · {p.operation}</button>)}{denied.length === 0 && <p className="text-muted-foreground">No actions are blocked.</p>}<p className="pt-2 text-xs font-medium text-muted-foreground">Approval required</p>{approvalRules.map((p) => <button key={`${p.doctype}:${p.operation}`} className="flex w-full items-center gap-2 text-left" onClick={() => togglePolicy(setApprovalRules, p)}><UserRound className="h-4 w-4 text-brand" />{humanizeIdentifier(p.doctype)} · {p.operation}</button>)}{approvalRules.length === 0 && <p className="text-muted-foreground">No additional approval rules configured.</p>}<p className="flex items-center gap-2 pt-2 text-xs text-muted-foreground"><Check className="h-4 w-4 text-brand" />New actions are blocked until they are allowed.</p></CardContent></Card>
    </div>
    <Card className="mt-4"><CardHeader><CardTitle>Effective permissions</CardTitle><CardDescription>What this assistant can do after roles and exceptions are combined.</CardDescription></CardHeader><CardContent>{effectiveQuery.isLoading ? <p className="text-sm text-muted-foreground">Loading effective access…</p> : effective.length ? <div className="grid gap-2 md:grid-cols-2">{effective.filter((p) => p.allowed || p.approval_required).map((permission) => <div key={`${permission.doctype}:${permission.operation}`} className="flex items-center justify-between rounded-lg border p-3 text-sm"><span>{humanizeIdentifier(permission.doctype)} · {permission.operation}</span><span className="flex gap-2">{permission.approval_required && <Badge variant="outline">Approval</Badge>}<Badge variant={permission.allowed ? 'secondary' : 'outline'}>{permission.allowed ? permission.source : 'Not granted'}</Badge></span></div>)}</div> : <p className="text-[13px] text-ws-ink-3">No effective permissions. This agent cannot perform tenant operations.</p>}</CardContent></Card>
    <Card className="mt-4"><CardHeader><CardTitle>Recent runs and handoffs</CardTitle><CardDescription>See the recent tasks this assistant handled and the records it used.</CardDescription></CardHeader><CardContent>{runsQuery.data?.length ? <div className="space-y-2">{runsQuery.data.map((run) => <div key={run.id} className="rounded-lg border p-3 text-sm"><div className="flex justify-between"><strong>{run.doctype && run.operation ? `${humanizeIdentifier(run.doctype)} · ${run.operation}` : run.capability || 'Agent operation'}</strong><Badge variant="secondary">{run.status}</Badge></div>{run.handoff_task && <p className="mt-1 text-muted-foreground">Next step: {run.handoff_task}</p>}</div>)}</div> : <p className="text-[13px] text-ws-ink-3">No assistant activity yet.</p>}</CardContent></Card>
  </PageFrame>
}
