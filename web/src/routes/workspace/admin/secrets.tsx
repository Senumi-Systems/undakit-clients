import { PageHeader } from '@/components/layout/PageFrame'
import { SelectField } from '@/components/ui/select-field'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { fetchEmailProviderStatus, fetchSecrets, sendEmailProviderTest, setSecret, deleteSecret } from '@/lib/api/system'
import type { SecretEntry } from '@/lib/api/system'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { KeyRound, Plus, Pencil, Trash2, Loader2, AlertCircle, Mail, CheckCircle2 } from 'lucide-react'
import { formatDisplayDateTime } from '@/lib/formatters'

const AI_PROVIDERS = [
  { key: 'openai_api_key', label: 'OpenAI', description: 'Used for GPT-4o, GPT-4.1, etc.' },
  { key: 'deepseek_api_key', label: 'DeepSeek', description: 'Used for DeepSeek V4 Pro' },
  { key: 'anthropic_api_key', label: 'Anthropic', description: 'Used for Claude Sonnet, Opus, Haiku' },
]

export default function AdminSecretsPage() {
  const queryClient = useQueryClient()

  const { data: secrets, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'secrets'],
    queryFn: fetchSecrets,
  })

  const existingKeys = new Set(secrets?.map((s) => s.key_name) || [])
  const email = useQuery({ queryKey: ['admin', 'email-provider'], queryFn: fetchEmailProviderStatus, retry: false })
  const emailTest = useMutation({ mutationFn: sendEmailProviderTest })

  // Dialog state.
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editKey, setEditKey] = useState('')
  const [secretValue, setSecretValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  // Delete state.
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // AI provider quick-set state.
  const [selectedProvider, setSelectedProvider] = useState('')
  const [providerKeyValue, setProviderKeyValue] = useState('')
  const [providerSaving, setProviderSaving] = useState(false)
  const [providerError, setProviderError] = useState('')

  const openAdd = (prefillKey?: string) => {
    setEditKey('')
    setSecretValue('')
    setFormError('')
    if (prefillKey) setEditKey(prefillKey)
    setDialogOpen(true)
  }

  const openEdit = (s: SecretEntry) => {
    setEditKey(s.key_name)
    setSecretValue('')
    setFormError('')
    setDialogOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')

    if (!editKey.trim()) {
      setFormError('Key name is required.')
      return
    }
    if (!secretValue) {
      setFormError('Value is required.')
      return
    }

    setSaving(true)
    try {
      await setSecret({ key: editKey.trim(), value: secretValue })
      setDialogOpen(false)
      queryClient.invalidateQueries({ queryKey: ['admin', 'secrets'] })
    } catch (err: any) {
      setFormError(err.message || 'Failed to save secret')
    }
    setSaving(false)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteSecret(deleteTarget)
      setDeleteOpen(false)
      queryClient.invalidateQueries({ queryKey: ['admin', 'secrets'] })
    } catch {
      setDeleting(false)
    }
  }

  const handleSaveProvider = async () => {
    if (!selectedProvider || !providerKeyValue.trim()) return
    setProviderError('')
    setProviderSaving(true)
    try {
      await setSecret({ key: selectedProvider, value: providerKeyValue.trim() })
      setProviderKeyValue('')
      queryClient.invalidateQueries({ queryKey: ['admin', 'secrets'] })
    } catch (err: any) {
      setProviderError(err.message || 'Failed to save API key')
    }
    setProviderSaving(false)
  }

  const formatDate = (d: string) => {
    if (!d) return '—'
    return formatDisplayDateTime(d, 'updated_at')
  }

  return (
    <div className="undakit-page-frame undakit-page-frame--wide">
      <PageHeader eyebrow="Administrator" title="Secrets" description="Manage API keys and configuration secrets for this site." actions={<Button onClick={() => openAdd()} size="sm">
          <Plus className="h-4 w-4 mr-1" />
          Add secret
        </Button>} />

      {/* AI Provider — single dropdown + key input */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            AI provider
          </CardTitle>
          <CardDescription>Select the provider used by AI features, then add its API key.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-sm space-y-1.5">
              <Label htmlFor="ai-provider">Provider</Label>
              <SelectField value={selectedProvider} onChange={(event) => { const v = event.target.value; setSelectedProvider(v || ''); setProviderKeyValue(''); setProviderError('') }} id="ai-provider" className="w-full">
                <option value="" disabled>Select provider...</option>
                {AI_PROVIDERS.map((p) => {
                const configured = existingKeys.has(p.key)
                return (
                <option key={p.key} value={p.key}>
                <span className="flex items-center gap-2">
                {p.label}
                {configured && <Badge variant="secondary" className="text-[10px] px-1.5 py-0 leading-normal">Configured</Badge>}
                </span>
                </option>
                )
                })}
              </SelectField>
              <p className="text-xs text-muted-foreground">
                {selectedProvider
                  ? AI_PROVIDERS.find((provider) => provider.key === selectedProvider)?.description
                  : 'Choose a provider to configure its secret.'}
              </p>
          </div>
          {selectedProvider && (
            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="ai-provider-key">API key</Label>
                  <PasswordInput
                    id="ai-provider-key"
                    value={providerKeyValue}
                    onChange={(e) => setProviderKeyValue(e.target.value)}
                    placeholder={`Enter ${AI_PROVIDERS.find(p => p.key === selectedProvider)?.label} API key...`}
                    className="w-full"
                  />
              </div>
              <Button className="w-full sm:w-auto" onClick={handleSaveProvider} disabled={providerSaving || !providerKeyValue.trim()}>
                {providerSaving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                Save
              </Button>
            </div>
          )}
          {providerError && (
            <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2 mt-3">{providerError}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Mail className="size-4" />Outbound email</CardTitle>
          <CardDescription>Workflow notifications and invitations use the Engine SMTP connection. Credentials stay in server configuration and are never shown here.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-sm">
            {email.isPending ? <p className="text-muted-foreground">Checking email setup…</p> : email.isError ? <p role="alert" className="text-destructive">Could not check the email provider. Retry this page.</p> : email.data.configured ? <p className="flex items-center gap-2 font-medium text-emerald-700"><CheckCircle2 className="size-4" />SMTP is configured for this workspace.</p> : <p className="font-medium">Email provider not configured</p>}
            {!email.data?.configured && <p className="max-w-2xl text-xs text-muted-foreground">Ask your Engine operator to set <code>UNDAKIT_SMTP_HOST</code>, <code>UNDAKIT_SMTP_PORT</code>, <code>UNDAKIT_SMTP_USERNAME</code>, <code>UNDAKIT_SMTP_PASSWORD</code>, and <code>UNDAKIT_SMTP_FROM</code>, then reload the Engine.</p>}
            {emailTest.isSuccess && <p className="text-xs text-emerald-700" role="status">A test message was sent to your account email.</p>}
            {emailTest.isError && <p className="text-xs text-destructive" role="alert">{emailTest.error instanceof Error ? emailTest.error.message : 'The provider could not send a test message.'}</p>}
          </div>
          <Button type="button" variant="outline" className="w-full shrink-0 sm:w-auto" disabled={!email.data?.configured || emailTest.isPending} onClick={() => { emailTest.reset(); emailTest.mutate() }}>
            {emailTest.isPending ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
            {emailTest.isPending ? 'Sending…' : 'Send test to me'}
          </Button>
        </CardContent>
      </Card>

      {/* Secrets Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            All Secrets
          </CardTitle>
          <CardDescription>{secrets?.length || 0} secret(s) configured</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center border-2 border-dashed rounded-lg">
              <AlertCircle className="h-8 w-8 text-destructive" />
              <p className="text-sm text-destructive">{(error as Error)?.message || 'Failed to load secrets'}</p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
            </div>
          ) : !secrets || secrets.length === 0 ? (
            <EmptyState
              framed={false}
              icon={<KeyRound className="h-10 w-10 text-muted-foreground/50" />}
              title="No secrets yet"
              text="Add a provider for this workspace, or a secret used by one of its connections."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Key Name</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead>Last Updated</TableHead>
                  <TableHead className="w-[100px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {secrets.map((s) => (
                  <TableRow key={s.key_name}>
                    <TableCell className="font-mono text-xs">{s.key_name}</TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground tracking-widest select-none">
                        {'●'.repeat(16)}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDate(s.updated_at)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(s)} title="Update">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => { setDeleteTarget(s.key_name); setDeleteOpen(true) }} title="Delete">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit drawer */}
      <Sheet open={dialogOpen} onOpenChange={setDialogOpen}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
          <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
            <SheetHeader className="border-b px-6 py-5">
              <SheetTitle>{editKey && existingKeys.has(editKey) ? 'Update secret' : 'Add secret'}</SheetTitle>
              <SheetDescription>
                Secret values are encrypted at rest using AES-256-GCM. Values are never returned by the API.
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div className="space-y-2">
                <Label htmlFor="key">Key Name *</Label>
                <Input
                  id="key"
                  value={editKey}
                  onChange={(e) => setEditKey(e.target.value)}
                  placeholder="e.g. openai_api_key"
                  disabled={!!editKey && existingKeys.has(editKey)}
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  AI providers require exact key names:{' '}
                  <code className="font-mono">openai_api_key</code>, <code className="font-mono">deepseek_api_key</code>, or{' '}
                  <code className="font-mono">anthropic_api_key</code>.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="value">Value *</Label>
                <PasswordInput
                  id="value"
                  value={secretValue}
                  onChange={(e) => setSecretValue(e.target.value)}
                  placeholder={editKey && existingKeys.has(editKey) ? 'Enter new value (overwrites existing)' : 'Enter secret value'}
                  required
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
                Save Secret
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Delete Confirmation */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Secret</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong className="font-mono">{deleteTarget}</strong>?
              Any functionality depending on this secret will stop working.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
              Delete Secret
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
