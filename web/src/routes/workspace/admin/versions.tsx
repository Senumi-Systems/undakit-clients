import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, UndakitApiError } from '@/lib/api/client'
import {
  activateVersion,
  discardVersion,
  fetchConfigVersionPreview,
  fetchRollbackVersionPreview,
  fetchVersionSnapshot,
  rollbackVersion,
  selectRollbackTargetVersion,
} from '@/lib/api/system'
import type {
  ConfigVersion,
  ConfigVersionPreview,
  RollbackVersionPreview,
  VersionSnapshot,
} from '@/lib/api/system'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { History, Eye, Play, X, RotateCcw, AlertTriangle, RefreshCw, Download } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { getPreviewImpactSummary, getReadableChangeMessage, getReadableSectionChangeMessage, getReadableVersionLabel, getVersionAuthorLabel, getVersionConfirmDescription, getVersionConfirmLabel, getVersionConfirmTitle } from './versions-helpers'
import { formatDisplayDateTime } from '@/lib/formatters'
import { useAuthStore } from '@/lib/auth-store'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { navigationQueryKey } from '@/lib/api/system'

type ConfirmAction =
  | { type: 'activate'; id: string }
  | { type: 'discard'; id: string }
  | { type: 'rollback'; id: string }
  | { type: 'activateAll' }
  | null

type LoadedPreview =
  | { actionType: 'activate' | 'activateAll'; data: ConfigVersionPreview | null }
  | { actionType: 'rollback'; data: RollbackVersionPreview | null }
  | { actionType: 'discard'; data: null }
  | null

function getPreviewChangeRows(preview: ConfigVersionPreview) {
  const rows = [
    ...(preview.changes || []).map((change) => ({
      key: `table-${change.doctype || ''}-${change.field || ''}-${change.type || ''}`,
      section: 'Table',
      message: getReadableChangeMessage(change),
    })),
    ...(preview.section_changes || []).map((change) => ({
      key: `${change.section}-${change.name}-${change.change}`,
      section: humanizeIdentifier(change.section),
      message: getReadableSectionChangeMessage(change),
    })),
  ]
  const priority = (section: string) => {
    const index = ['Table', 'Workflows', 'Roles', 'Permissions', 'Views', 'Analytics Metrics', 'Scripts'].indexOf(section)
    return index < 0 ? 99 : index
  }
  rows.sort((left, right) => priority(left.section) - priority(right.section) || left.key.localeCompare(right.key))
  return { rows: rows.slice(0, 5), remaining: Math.max(0, rows.length - 5) }
}

export default function AdminVersionsPage() {
  const currentUserName = useAuthStore((state) => state.user?.name)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'versions', navigationQueryKey()[1]],
    queryFn: async () => {
      const result = await api.get<any[]>('/api/system/config/versions')
      return result as ConfigVersion[]
    },
    staleTime: 15_000,
  })

  const [acting, setActing] = useState<string | null>(null)
  const [viewingDiff, setViewingDiff] = useState<string | null>(null)
  const [diffData, setDiffData] = useState<any>(null)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null)
  const [preview, setPreview] = useState<LoadedPreview>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [exportSnapshot, setExportSnapshot] = useState<VersionSnapshot | null>(null)
  const [exportLoading, setExportLoading] = useState(false)

  const drafts = useMemo(() => (data || []).filter(v => v.status === 'Draft'), [data])

  const selectedTarget = useMemo(() => {
    if (!confirmAction || !data) return null
    if (confirmAction.type === 'activateAll') {
      const sortedDrafts = drafts.slice().sort((a, b) => b.version - a.version)
      return sortedDrafts[0] || null
    }
    if (confirmAction.type === 'rollback') {
      return selectRollbackTargetVersion(data)
    }
    return data.find(v => v.id === confirmAction.id) || null
  }, [confirmAction, data, drafts])

  useEffect(() => {
    let cancelled = false

    async function loadPreview() {
      setDialogError(null)
      setPreview(null)

      if (!confirmAction) {
        setPreviewLoading(false)
        return
      }

      if (confirmAction.type === 'discard') {
        setPreviewLoading(false)
        setPreview({ actionType: 'discard', data: null })
        return
      }

      const target = selectedTarget
      if (!target) {
        setPreviewLoading(false)
        setDialogError('No target version is available for this action.')
        return
      }

      setPreviewLoading(true)
      try {
        if (cancelled) return

        if (confirmAction.type === 'rollback') {
          const result = await fetchRollbackVersionPreview(target.id)
          if (cancelled) return
          setPreview({ actionType: 'rollback', data: result })
        } else {
          const result = await fetchConfigVersionPreview(target.id)
          if (cancelled) return
          setPreview({
            actionType: confirmAction.type === 'activateAll' ? 'activateAll' : 'activate',
            data: result,
          })
        }
      } catch (e) {
        if (cancelled) return
        const message = e instanceof Error ? e.message : 'Failed to load impact preview'
        setDialogError(message)
      } finally {
        if (!cancelled) setPreviewLoading(false)
      }
    }

    void loadPreview()
    return () => {
      cancelled = true
    }
  }, [confirmAction, selectedTarget])

  const handleActivate = (id: string) => {
    setConfirmAction({ type: 'activate', id })
  }

  const handleDiscard = (id: string) => {
    setConfirmAction({ type: 'discard', id })
  }

  const handleRollback = (id: string) => {
    setConfirmAction({ type: 'rollback', id })
  }

  const handleExportAsTemplate = async (v: ConfigVersion) => {
    setExportLoading(true)
    setExportSnapshot(null)
    try {
      const snapshot = await fetchVersionSnapshot(v.id)
      setExportSnapshot(snapshot)
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Failed to load snapshot' })
    } finally {
      setExportLoading(false)
    }
  }

  const viewDiff = async (id: string) => {
    if (viewingDiff === id) {
      setViewingDiff(null)
      setDiffData(null)
      return
    }
    setViewingDiff(id)
    try {
      const versions = data || []
      const currentIdx = versions.findIndex((v) => v.id === id)
      const prev = versions[currentIdx + 1]
      if (prev) {
        const result = await api.get<any>(`/api/system/config/diff?from=${prev.id}&to=${id}`)
        setDiffData(result)
      } else {
        setDiffData({ changes: [{ message: 'No previous version to compare against.', type: 'info' }] })
      }
    } catch (e) {
      setDiffData({ changes: [{ message: (e as Error).message, type: 'error' }] })
    }
  }

  const statusBadge = (status: string) => {
    switch (status) {
      case 'Active': return <Badge tone="success">In use</Badge>
      case 'Draft': return <Badge variant="secondary" className="bg-amber-100 text-amber-800">Draft</Badge>
      case 'Superseded': return <Badge variant="outline">Previous</Badge>
      default: return <Badge variant="outline">{status}</Badge>
    }
  }

  const confirmVariant = confirmAction?.type === 'discard' ? 'destructive' : 'default'

  const handleConfirm = async () => {
    if (!confirmAction || acting) return

    const target = selectedTarget
    if (!target && confirmAction.type !== 'discard') {
      toast.show({ message: 'No target version is available for this action.' })
      return
    }

    setDialogError(null)
    setActing(target?.id || confirmAction.type)

    try {
      if (confirmAction.type === 'activate' || confirmAction.type === 'activateAll') {
        await activateVersion(target!.id)
      } else if (confirmAction.type === 'discard') {
        await discardVersion(confirmAction.id)
      } else if (confirmAction.type === 'rollback') {
        await rollbackVersion(confirmAction.id)
      }

      await refetch()
      setConfirmAction(null)
      setPreview(null)
    } catch (e) {
      if (e instanceof UndakitApiError && e.status === 409) {
        setDialogError(
          `${e.message} Refresh the versions list, then reopen the draft from the latest active version before retrying.`,
        )
        await refetch()
      } else {
        const message = e instanceof Error ? e.message : 'Action failed'
        setDialogError(message)
      }
      toast.show({ message: e instanceof Error ? e.message : 'Action failed' })
    } finally {
      setActing(null)
    }
  }

  return (
    <div className="undakit-page-frame undakit-page-frame--wide">
      <header className="undakit-page-header">
        <div>
          <p className="undakit-page-eyebrow">Changes</p>
          <h1 className="undakit-page-title">Change history</h1>
          <p className="undakit-page-description">Review a draft before turning it on. Your current workspace stays in place until then.</p>
        </div>
      </header>

      {isLoading && (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      )}

      {error && (
        <div className="border border-destructive/50 rounded-lg p-6 text-center">
          <p className="text-destructive font-medium">Couldn’t load change history</p>
          <Button variant="outline" className="mt-2" onClick={() => refetch()}>Retry</Button>
        </div>
      )}

      {data && data.length === 0 && (
        <div className="border-2 border-dashed rounded-lg p-12 text-center">
          <History className="h-12 w-12 mx-auto text-muted-foreground/40" />
          <h3 className="text-lg font-semibold mt-4">No changes yet</h3>
          <p className="text-muted-foreground mt-1">New table and workspace changes will appear here.</p>
        </div>
      )}

      {data && data.length > 0 && (
        <GroupedVersionList
          data={data}
          currentUserName={currentUserName}
          statusBadge={statusBadge}
          viewDiff={viewDiff}
          viewingDiff={viewingDiff}
          diffData={diffData}
          acting={acting}
          handleActivate={handleActivate}
          handleDiscard={handleDiscard}
          handleRollback={handleRollback}
          handleExportAsTemplate={handleExportAsTemplate}
          exportSnapshot={exportSnapshot}
          setExportSnapshot={setExportSnapshot}
          exportLoading={exportLoading}
          setConfirmAction={setConfirmAction}
        />
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        confirmButtonId="version-confirm-action"
        onOpenChange={(open) => {
          if (!open && acting === null) {
            setConfirmAction(null)
            setPreview(null)
            setDialogError(null)
          }
        }}
        title={getVersionConfirmTitle(confirmAction?.type ?? null)}
        description={getVersionConfirmDescription(confirmAction?.type ?? null, dialogError)}
        confirmLabel={getVersionConfirmLabel(confirmAction?.type ?? null)}
        variant={confirmVariant}
        loading={acting !== null || previewLoading}
        confirmDisabled={
          !!confirmAction &&
          confirmAction.type !== 'discard' &&
          !previewLoading &&
          !preview?.data
        }
        onConfirm={handleConfirm}
      >
        {confirmAction && (
          <div className="space-y-3">
            {previewLoading && (
              <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground flex items-center gap-2">
                <RefreshCw className="h-4 w-4 animate-spin" />
                Loading impact preview
              </div>
            )}

            {preview?.actionType === 'activate' || preview?.actionType === 'activateAll' ? (
              preview.data ? (
                <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <AlertTriangle className={`h-4 w-4 ${preview.data.is_breaking ? 'text-destructive' : 'text-amber-600'}`} />
                    <span>{preview.data.is_breaking ? 'Breaking changes detected' : 'Impact preview'}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div className="text-muted-foreground">Tables in draft</div>
                    <div>{preview.data.doctypes_in_snapshot}</div>
                    <div className="text-muted-foreground">Roles in draft</div>
                    <div>{preview.data.roles_in_snapshot}</div>
                    <div className="text-muted-foreground">Access rules</div>
                    <div>{preview.data.permissions_in_snapshot}</div>
                    <div className="text-muted-foreground">Newer active versions</div>
                    <div>{preview.data.newer_active_versions}</div>
                  </dl>
                  <div className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {getPreviewImpactSummary(preview.data.changes, preview.data.section_changes)}
                  </div>
                  {(() => {
                    const changes = getPreviewChangeRows(preview.data)
                    return changes.rows.length > 0 ? <div className="space-y-1 border-t pt-2">
                      {changes.rows.map((change) => <div key={change.key} className="flex items-start gap-2 text-xs leading-5">
                        <span className="shrink-0 rounded bg-background px-1.5 py-0.5 font-medium text-muted-foreground">{change.section}</span>
                        <span>{change.message}</span>
                      </div>)}
                      {changes.remaining > 0 && <p className="text-xs text-muted-foreground">{changes.remaining} more changes are listed in Change history.</p>}
                    </div> : null
                  })()}
                  {preview.data.warning && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                      {preview.data.warning}
                    </div>
                  )}
                </div>
              ) : null
            ) : preview?.actionType === 'rollback' ? (
              preview.data ? (
                <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <AlertTriangle className={`h-4 w-4 ${preview.data.is_breaking ? 'text-destructive' : 'text-amber-600'}`} />
                    <span>{preview.data.is_breaking ? 'Breaking changes detected' : 'Rollback impact preview'}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div className="text-muted-foreground">Tables</div>
                    <div>{preview.data.doctypes_in_snapshot}</div>
                    <div className="text-muted-foreground">Changes</div>
                    <div>{preview.data.changes}</div>
                  </dl>
                  <div className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {preview.data.diff_summary}
                  </div>
                  {preview.data.warning && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                      {preview.data.warning}
                    </div>
                  )}
                  {preview.data.would_remove_doctypes.length > 0 && (
                    <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
                      <div className="font-medium text-destructive">Tables that would be removed</div>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {preview.data.would_remove_doctypes.map((name) => (
                          <Badge key={name} variant="outline" className="border-destructive/30 text-destructive">
                            {humanizeIdentifier(name)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null
            ) : null}

            {confirmAction.type === 'discard' && (
              <div className="rounded-lg border bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
                Discarding does not change the live schema. It only removes this draft from the pending queue.
              </div>
            )}

            {dialogError && !previewLoading && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive space-y-3">
                <div>{dialogError}</div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void refetch()
                    }}
                  >
                    Refresh list
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setConfirmAction(null)
                      setPreview(null)
                      setDialogError(null)
                    }}
                  >
                    Close
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </ConfirmDialog>
    </div>
  )
}

function GroupedVersionList({ data, currentUserName, statusBadge, viewDiff, viewingDiff, diffData, acting, handleActivate, handleDiscard, handleRollback, handleExportAsTemplate, exportSnapshot, setExportSnapshot, exportLoading, setConfirmAction }: {
  data: ConfigVersion[]
  currentUserName?: string
  statusBadge: (s: string) => React.ReactNode
  viewDiff: (id: string) => void
  viewingDiff: string | null
  diffData: any
  acting: string | null
  handleActivate: (id: string) => void
  handleDiscard: (id: string) => void
  handleRollback: (id: string) => void
  handleExportAsTemplate: (v: ConfigVersion) => void
  exportSnapshot: VersionSnapshot | null
  setExportSnapshot: (s: VersionSnapshot | null) => void
  exportLoading: boolean
  setConfirmAction: (action: { type: 'activateAll' } | null) => void
}) {
  const drafts = data.filter(v => v.status === 'Draft')
  const active = data.filter(v => v.status === 'Active')
  const history = data.filter(v => v.status === 'Superseded')

  const handleActivateAll = () => {
    setConfirmAction({ type: 'activateAll' })
  }

  const renderVersion = (v: ConfigVersion) => (
    <div key={v.id} className="min-w-0 rounded-lg border">
      <div className="grid min-w-0 gap-3 p-3 xl:grid-cols-[auto_minmax(0,1fr)_auto] xl:items-center xl:gap-4 xl:px-4 xl:py-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold">v{v.version}</span>
          {statusBadge(v.status)}
        </div>
        <div className="min-w-0 xl:col-start-2">
          <div className="break-words text-sm font-medium">{getReadableVersionLabel(v.label)}</div>
          <div className="break-words text-xs text-muted-foreground">
            Saved by {getVersionAuthorLabel(v.created_by, currentUserName)} &middot; <span className="whitespace-nowrap">{formatDisplayDateTime(v.created_at, 'created_at')}</span>
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-3 gap-1 xl:flex xl:col-start-3 xl:row-start-1 xl:justify-end">
          <Button id={`version-review-${v.status.toLowerCase()}-${v.version}`} aria-label={`Review changes for ${getReadableVersionLabel(v.label)}`} variant="ghost" size="sm" onClick={() => viewDiff(v.id)}>
            <Eye className="mr-1 h-4 w-4" /> {viewingDiff === v.id ? 'Hide changes' : 'Review changes'}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleExportAsTemplate(v)} disabled={exportLoading}>
            <Download className="mr-1 h-4 w-4" /> Export
          </Button>
          {v.status === 'Draft' && (
            <>
              <Button id={`version-activate-${v.status.toLowerCase()}-${v.version}`} aria-label={`Turn on ${getReadableVersionLabel(v.label)}`} variant="ghost" size="sm" onClick={() => handleActivate(v.id)} disabled={acting === v.id}>
                <Play className="mr-1 h-4 w-4" /> Turn on
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handleDiscard(v.id)} disabled={acting === v.id}>
                <X className="mr-1 h-4 w-4" /> Remove
              </Button>
            </>
          )}
          {v.status === 'Superseded' && (
            <Button variant="ghost" size="sm" onClick={() => handleRollback(v.id)} disabled={acting === v.id}>
              <RotateCcw className="mr-1 h-4 w-4" /> Restore
            </Button>
          )}
        </div>
      </div>

      {viewingDiff === v.id && diffData && (
        <div className="border-t px-4 py-3 bg-muted/30">
          {diffData.diff_summary && <p className="mb-2 text-xs font-medium text-muted-foreground">{diffData.diff_summary}</p>}
          {diffData.changes?.map((c: any, i: number) => {
            const colors: Record<string, string> = {
              doctype_added: 'text-green-700',
              field_added: 'text-green-700',
              constraint_added: 'text-green-700',
              doctype_removed: 'text-red-700',
              field_removed: 'text-red-700',
              constraint_removed: 'text-amber-700',
              field_type_changed: 'text-red-700',
              field_renamed: 'text-blue-700',
              field_required_changed: 'text-amber-700',
            }
            return (
              <div key={i} className={`text-sm py-1 ${colors[c.type] || ''}`}>
                {c.breaking && '🔴 '}
                {getReadableChangeMessage(c)}
              </div>
            )
          })}
          {diffData.section_changes?.map((change: any, i: number) => {
            const color = change.change === 'added' ? 'text-green-700' : change.change === 'removed' ? 'text-red-700' : 'text-blue-700'
            return <div key={`section-${i}`} className={`py-1 text-sm ${color}`}>
              <span className="mr-2 inline-flex rounded bg-background px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{humanizeIdentifier(change.section || 'workspace')}</span>
              {getReadableSectionChangeMessage(change)}
            </div>
          })}
          {(!diffData.changes || diffData.changes.length === 0) && (!diffData.section_changes || diffData.section_changes.length === 0) && (
            <div className="text-sm text-muted-foreground">No changes detected.</div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div>
      {drafts.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-600 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
              Pending changes ({drafts.length})
            </h2>
            {drafts.length > 1 && (
              <Button variant="outline" size="sm" onClick={handleActivateAll} className="text-xs">
                <Play className="h-3 w-3 mr-1" /> Turn on latest
              </Button>
            )}
          </div>
          <div className="space-y-2">
            {drafts.map(renderVersion)}
          </div>
        </div>
      )}

      {active.length > 0 && (
        <div>
          <h2 className="mb-2 text-xs font-semibold text-ws-ink-3">
            In use ({active.length})
          </h2>
          <div className="space-y-2">
            {active.map(renderVersion)}
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div>
          <h2 className="mb-2 text-xs font-semibold text-ws-ink-3">
            Previous versions ({history.length})
          </h2>
          <div className="space-y-2">
            {history.map(renderVersion)}
          </div>
        </div>
      )}

      {/* Export as Template Dialog */}
      {exportSnapshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setExportSnapshot(null)}>
          <div className="bg-background border rounded-xl shadow-2xl max-w-2xl w-full mx-4 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-background border-b px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Export as Template</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  v{exportSnapshot.version} &middot; {exportSnapshot.doctype_count} doctypes, {exportSnapshot.roles_count} roles, {exportSnapshot.permissions_count} permissions
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setExportSnapshot(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold mb-2">How to create a template from this:</h3>
                <ol className="text-sm text-muted-foreground space-y-1 list-decimal pl-5">
                  <li>Go to <code className="text-xs bg-muted px-1 rounded">undakit-cms</code> → Website → <strong>Template Pack</strong> → New</li>
                  <li>Set <strong>pack_name</strong> (e.g. <code className="text-xs bg-muted px-1 rounded">{exportSnapshot.site}-v{exportSnapshot.version}</code>) and <strong>status: published</strong></li>
                  <li>Add each file below as a <strong>Template Pack File</strong> row (copy YAML content per file)</li>
                  <li>Go to Website → <strong>Template</strong> → New, link to the Template Pack via <strong>template_pack</strong></li>
                  <li>Fill in marketing metadata, set <strong>status: published</strong>, <strong>public_signup: true</strong></li>
                </ol>
              </div>

              {(exportSnapshot.pack_files ?? []).length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Pack Files (YAML)</h3>
                  {exportSnapshot.pack_files.map((f) => (
                    <div key={f.path} className="border rounded-lg overflow-hidden">
                      <div className="flex items-center justify-between bg-muted/50 px-3 py-1.5 border-b">
                        <span className="text-xs font-mono font-medium">{f.path}</span>
                        <span className="text-[10px] text-muted-foreground uppercase">{f.content_type}</span>
                      </div>
                      <div className="relative">
                        <pre className="bg-muted/20 p-3 text-xs overflow-auto max-h-48 whitespace-pre-wrap">
                          {f.content}
                        </pre>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="absolute top-1 right-1 text-[10px] h-6"
                          onClick={() => {
                            navigator.clipboard.writeText(f.content).catch(() => {})
                          }}
                        >
                          Copy
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                  Full ConfigSnapshot JSON (reference)
                </summary>
                <pre className="bg-muted rounded-lg p-4 text-xs overflow-auto max-h-96 whitespace-pre-wrap break-all mt-2">
                  {JSON.stringify(exportSnapshot.snapshot, null, 2)}
                </pre>
              </details>

              <div className="text-sm text-muted-foreground">
                <strong>Tables in this snapshot:</strong>{' '}
                {exportSnapshot.doctype_names.map(humanizeIdentifier).join(', ')}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
