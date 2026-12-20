import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useWorkspaceModules } from '@/lib/workspace-modules-context'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  AlertCircle, ArrowRight, Boxes, CheckCircle2, Clock, FileText,
  LayoutGrid, PlusCircle, RefreshCw, Search, Star,
} from 'lucide-react'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { fetchRequests } from '@/lib/api/requests'
import { useAuthStore } from '@/lib/auth-store'
import { useUIStore } from '@/lib/ui-store'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { getFavorites, getRecentDoctypes, recordDoctypeVisit } from '@/lib/recent-doctypes'
import { listDocumentDrafts } from '@/lib/draft-storage'
import { PageFrame, PageHeader } from '@/components/layout/PageFrame'
import { formatDisplayDateTime } from '@/lib/formatters'
import { canBuildWorkspace } from '@/lib/workspace-setup-access'
import { humanizeIdentifier, moduleIcon, moduleRegisterEntries } from '@/components/layout/module-navigation'
import { NavGlyph } from '@/components/layout/NavGlyph'
import { HOME_MANIFEST, resolveHomeManifest, type HomeBlock, type HomeBlockType } from '@/lib/home-manifest'
import type { DocTypeNavItem, ModuleGroup, NavigationConfig } from '@/types/api'

type QuickListItem = { name: string; resource_name?: string; label: string; icon?: string }
type DraftItem = { doctype: string; name?: string; updatedAt: string }
type BlockContext = {
  block: HomeBlock
  navigation?: NavigationConfig
  modules: ModuleGroup[]
  favorites: QuickListItem[]
  recent: QuickListItem[]
  drafts: DraftItem[]
  variant: string
  attention?: Awaited<ReturnType<typeof fetchRequests>>
  attentionLoading: boolean
  attentionError: boolean
  refetchAttention: () => void
}

const HOME_BLOCKS: Record<HomeBlockType, (context: BlockContext) => ReactNode> = {
  setup_checklist: SetupChecklistBlock,
  resume: ResumeBlock,
  attention: AttentionBlock,
  quick_actions: QuickActionsBlock,
  metrics: MetricsBlock,
  module_directory: ModuleDirectoryBlock,
}

export default function DashboardPage() {
  const navigation = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation, staleTime: 5 * 60_000 })
  const { user: authUser } = useAuthStore()
  const [favorites, setFavorites] = useState(getFavorites())
  const [recent, setRecent] = useState(getRecentDoctypes())
  const [drafts, setDrafts] = useState(listDocumentDrafts())
  useEffect(() => {
    const update = () => {
      setFavorites(getFavorites())
      setRecent(getRecentDoctypes())
      setDrafts(listDocumentDrafts())
    }
    window.addEventListener('storage', update)
    const interval = window.setInterval(update, 3000)
    return () => { window.removeEventListener('storage', update); window.clearInterval(interval) }
  }, [])

  const scopedModules = useWorkspaceModules()
  const modules = useMemo(() => scopedModules ?? [], [scopedModules])
  const setupComplete = navigation.data?.has_configuration ?? modules.length > 0
  const resolved = resolveHomeManifest(HOME_MANIFEST, {
    roles: navigation.data?.user.roles ?? authUser?.roles ?? [],
    capabilities: navigation.data?.supported_capabilities ?? [],
    setupComplete,
    canBuild: canBuildWorkspace(navigation.data),
  })
  const attentionBlock = resolved.blocks.find((block) => block.type === 'attention')
  const attention = useQuery({
    queryKey: ['home', 'requests', 'needs_action'],
    queryFn: () => fetchRequests({ view: 'needs_action', kind: 'task', limit: attentionBlock?.maxItems ?? 5 }),
    enabled: Boolean(attentionBlock),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const accessibleNames = useMemo(() => {
    const names = new Set<string>()
    for (const module of modules) for (const doctype of module.doctypes) {
      names.add(doctype.name)
      names.add(doctype.resource_name)
    }
    return names
  }, [modules])
  const visibleFavorites = favorites.filter((item) => accessibleNames.has(item.name))
  const visibleRecent = recent.filter((item) => accessibleNames.has(item.name))
  const visibleDrafts = drafts.filter((item) => accessibleNames.has(item.doctype))

  const context: BlockContext = {
    navigation: navigation.data,
    modules,
    favorites: visibleFavorites,
    recent: visibleRecent,
    drafts: visibleDrafts,
    variant: resolved.variant,
    block: resolved.blocks[0] ?? HOME_MANIFEST.spec.blocks[0],
    attention: attention.data,
    attentionLoading: attention.isLoading,
    attentionError: attention.isError,
    refetchAttention: () => { void attention.refetch() },
  }

  return (
    <PageFrame className="flex flex-col">
      <PageHeader
        className="order-1"
        eyebrow={HOME_MANIFEST.metadata.name}
        title={<>Welcome{navigation.data?.user.full_name || authUser?.full_name ? `, ${navigation.data?.user.full_name || authUser?.full_name}` : ''}</>}
        description="Pick up where you left off, or open a workspace you can access."
      />

      {navigation.isError && !navigation.isLoading ? (
        <Card className="order-2 border-dashed border-destructive/50" role="alert">
          <CardContent className="flex flex-col items-center p-8 text-center">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <h2 className="mt-3 text-lg font-semibold">We couldn’t load your workspace</h2>
            <p className="mt-1 max-w-lg text-sm text-muted-foreground">
              {navigation.error instanceof Error ? navigation.error.message : 'Your accessible modules are temporarily unavailable.'}
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => { void navigation.refetch() }}>
              <RefreshCw className="mr-2 h-4 w-4" />Try again
            </Button>
          </CardContent>
        </Card>
      ) : null}

    <div className="order-2 grid grid-cols-12 gap-4" data-home-manifest={HOME_MANIFEST.metadata.version}>
        {navigation.isLoading || scopedModules === null || attention.isLoading ? (
          <div className="col-span-12 grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-44" /><Skeleton className="h-44" /><Skeleton className="h-48 lg:col-span-2" />
          </div>
        ) : navigation.data && resolved.blocks.map((block) => {
          if (block.empty === 'hide' && block.type === 'metrics' && modules.length === 0) return null
          const Block = HOME_BLOCKS[block.type]
          if (!Block) return null
          const spanClass = block.span === 12 ? 'col-span-12' : block.span === 7 ? 'col-span-12 lg:col-span-7' : 'col-span-12 lg:col-span-5'
          return <div key={block.id} className={spanClass} data-home-block={block.id}><Block {...context} block={block} /></div>
        })}
      </div>

    </PageFrame>
  )
}

// TODO(design-data): first-run checklist (FirstRunChecklist) replaces this block once the workspace has setup counts and a new-workspace signal. It stays unmounted until then.
function SetupChecklistBlock() {
  return (
    <Card className="border-primary/25 bg-primary/[0.035]">
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex gap-3">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-brand"><CheckCircle2 className="size-5" /></span>
          <div>
            <h2 className="font-semibold">No modules installed yet</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Modules appear here and in the sidebar once they are installed in this workspace.</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ResumeBlock({ block, favorites, recent, drafts }: BlockContext) {
  const maximum = block.maxItems ?? 6
  const items = [
    ...favorites.map((item) => ({ ...item, kind: 'Favorite' })),
    ...recent.filter((item) => !favorites.some((favorite) => favorite.name === item.name)).map((item) => ({ ...item, kind: 'Recent' })),
  ].slice(0, maximum)
  const shownDrafts = drafts.slice(0, Math.max(0, maximum - items.length))
  return (
    <Card className="h-full">
      <CardHeader className="pb-3"><CardTitle className="text-base">Resume work</CardTitle><CardDescription>Favorites, recent lists, and saved drafts.</CardDescription></CardHeader>
      <CardContent className="space-y-4 pt-0">
        {items.length || shownDrafts.length ? <div className="divide-y">
          {items.map((item) => <Link key={`${item.kind}:${item.name}`} to="/workspace/$doctype" params={{ doctype: item.resource_name || item.name }} className="group flex min-h-11 items-center gap-3 py-2 text-sm hover:text-foreground" onClick={() => recordDoctypeVisit(item)}>
            {item.kind === 'Favorite' ? <Star className="size-4 shrink-0 text-amber-500" /> : <Clock className="size-4 shrink-0 text-muted-foreground" />}
            <span className="min-w-0 flex-1 truncate font-medium">{humanizeIdentifier(item.label || item.name)}</span><Badge variant="outline" className="shrink-0">{item.kind}</Badge><ArrowRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </Link>)}
          {shownDrafts.map((item) => <Link key={`draft:${item.doctype}:${item.name || 'new'}`} to={item.name ? '/workspace/$doctype/$name' : '/workspace/$doctype/new'} params={item.name ? { doctype: item.doctype, name: item.name } : { doctype: item.doctype }} className="flex min-h-11 items-center gap-3 py-2 text-sm hover:text-foreground">
            <FileText className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate font-medium">{humanizeIdentifier(item.doctype)}{item.name ? ` · ${item.name}` : ' · New draft'}</span><Badge variant="secondary">Draft</Badge><span className="shrink-0 text-xs text-muted-foreground">{formatDisplayDateTime(item.updatedAt, 'updatedAt')}</span>
          </Link>)}
        </div> : <p className="text-sm text-muted-foreground">Open a record type or add a favorite to build your shortcuts.</p>}
      </CardContent>
    </Card>
  )
}

function AttentionBlock({ block, attention, attentionLoading, attentionError, refetchAttention }: BlockContext) {
  return (
    <Card className="h-full">
      <CardHeader className="pb-3"><CardTitle className="text-base">Needs your attention</CardTitle><CardDescription>Requests assigned to you.</CardDescription></CardHeader>
      <CardContent className="pt-0">
        {attentionLoading ? <div className="space-y-2" aria-busy="true"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : null}
        {attentionError ? <div className="rounded-md border border-dashed p-4" role="alert"><p className="text-sm font-medium">Requests couldn’t be loaded.</p><p className="mt-1 text-sm text-muted-foreground">Other Home sections are still available.</p><Button variant="outline" size="sm" className="mt-3" onClick={refetchAttention}><RefreshCw className="mr-2 size-4" />Retry</Button></div> : null}
        {!attentionLoading && !attentionError && attention?.items.length === 0 ? <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4" />You’re all caught up.</p> : null}
        {attention?.items.length ? <div className="divide-y">{attention.items.slice(0, block.maxItems ?? 5).map((request) => <Link key={request.id} to="/workspace/requests/$id" params={{ id: request.id }} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:text-foreground"><span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted"><FileText className="size-4" /></span><span className="min-w-0 flex-1 truncate font-medium">{request.title}</span><Badge variant="secondary">{request.kind}</Badge><ArrowRight className="size-4 shrink-0 text-muted-foreground" /></Link>)}</div> : null}
        {attention?.next_cursor ? <Link to="/workspace/requests" className="mt-3 inline-flex items-center text-sm font-medium text-brand hover:underline">Open requests <ArrowRight className="ml-1 size-4" /></Link> : null}
      </CardContent>
    </Card>
  )
}

function QuickActionsBlock({ block, modules, navigation, variant }: BlockContext) {
  // Each module's register is its main task: it leads, ahead of the record lists.
  const registers = [...moduleRegisterEntries(modules, navigation?.views).values()]
  const doctypes = modules.flatMap((module) => module.doctypes.filter((doctype) => !doctype.is_child).map((doctype) => ({ module, doctype })))
  const actionItems = doctypes.slice(0, Math.max(0, (block.maxItems ?? HOME_MANIFEST.spec.maxQuickActions) - registers.length))
  return (
    <section aria-labelledby="home-quick-actions-title">
      <div className="mb-2 flex items-baseline justify-between gap-3"><h2 id="home-quick-actions-title" className="text-sm font-semibold">Quick actions</h2><span className="text-xs text-muted-foreground">Based on your accessible workspace</span></div>
      {registers.length || actionItems.length ? <div className="flex flex-wrap gap-2">{registers.map((entry) => <Link key={entry.route} to={entry.route as never} className="inline-flex h-10 items-center gap-2 rounded-md border border-primary bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowRight className="size-4" />{entry.label}</Link>)}{actionItems.map(({ doctype }, index) => <Link key={doctype.name} to="/workspace/$doctype" params={{ doctype: doctype.resource_name || doctype.name }} onClick={() => { recordDoctypeVisit({ name: doctype.name, label: doctype.label, icon: doctype.icon }) }} className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${variant === 'cashier' && index === 0 && !registers.length ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-background'}`}><PlusCircle className="size-4" />Open {humanizeIdentifier(doctype.label || doctype.name)}</Link>)}</div> : <p className="text-sm text-muted-foreground">No accessible workspaces are available yet.</p>}
    </section>
  )
}

function MetricsBlock({ modules, block }: BlockContext) {
  const doctypes = modules.reduce((count, module) => count + module.doctypes.filter((doctype) => !doctype.is_child).length, 0)
  const values = [
    { label: 'Available modules', value: modules.length },
    { label: 'Accessible record types', value: doctypes },
  ].slice(0, block.maxItems ?? HOME_MANIFEST.spec.maxMetrics)
  if (!values.length) return null
  return <section className="grid gap-3 sm:grid-cols-2" aria-label="Workspace overview">{values.map((item) => <div key={item.label} className="rounded-lg border bg-card px-4 py-3"><p className="text-sm text-muted-foreground">{item.label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{item.value.toLocaleString()}</p></div>)}</section>
}

function ModuleDirectoryBlock({ modules, navigation }: BlockContext) {
  const [search, setSearch] = useState('')
  const sourceModules = modules
  const query = search.trim().toLocaleLowerCase()
  const visible = sourceModules
    .filter((module) => !query || `${module.label} ${module.module} ${module.doctypes.map((doctype) => doctype.label).join(' ')}`.toLocaleLowerCase().includes(query))
    .slice()
    .sort((a, b) => (a.label || a.module).localeCompare(b.label || b.module))
  const setActive = useUIStore((state) => state.setActiveModule)

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="mr-auto"><h2 className="text-base font-semibold">Apps</h2><p className="mt-0.5 text-sm text-muted-foreground">Apps and workspaces available to your account.</p></div>
        <Badge variant="secondary" className="gap-1"><Boxes className="size-3.5" />{sourceModules.length} apps</Badge>
        <div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search modules…" aria-label="Search accessible modules" className="pl-9" /></div>
      </div>
      {visible.length ? <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">{visible.map((module) => {
        const Icon = moduleIcon(module.icon, module.label || module.module)
        const count = module.doctypes.filter((doctype) => !doctype.is_child).length
        const label = module.label?.trim() || humanizeIdentifier(module.module)
        return <Link key={module.module} to="/workspace/module/$module" params={{ module: module.module }} onClick={() => setActive(module.module)} className="group flex min-h-36 flex-col rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${label}, ${count} record types`}>
          <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-brand"><NavGlyph icon={Icon} size={20} /></span>
          <span className="mt-4 line-clamp-2 text-sm font-semibold">{label}</span>
          <span className="mt-1 text-xs text-muted-foreground">{count} {count === 1 ? 'record type' : 'record types'}</span>
        </Link>
      })}</div> : null}
      {visible.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center"><LayoutGrid className="mx-auto size-8 text-muted-foreground" /><h3 className="mt-2 font-medium">{query ? 'No matching apps' : navigation?.has_configuration ? 'No apps available to your account' : 'No apps configured yet'}</h3><p className="mt-1 text-sm text-muted-foreground">{query ? 'Try another search term.' : navigation?.has_configuration ? 'Your administrator may need to grant access to record types.' : 'Ask an administrator to configure this workspace.'}</p></div> : null}
    </section>
  )
}
