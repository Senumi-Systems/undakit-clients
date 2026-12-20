import { useMemo, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { ArrowRight, Boxes, ChevronRight, CreditCard, FileText, LayoutGrid, Loader2, Plus, Search, Star } from 'lucide-react'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { fetchList } from '@/lib/api/resources'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { fetchPageManifests } from '@/lib/api/page-manifests'
import { hasAdminAccess } from '@/lib/admin-access'
import { humanizeIdentifier, moduleRegisterEntries } from '@/components/layout/module-navigation'
import { isFavorite, toggleFavorite } from '@/lib/recent-doctypes'

const SECTION_ORDER = ['Transactions', 'Masters', 'Setup', 'Other record types']

function doctypeSection(doctype: { section?: string; is_setup?: boolean }) {
  if (doctype.is_setup || doctype.section?.toLocaleLowerCase() === 'setup') return 'Setup'
  const normalized = doctype.section?.trim().toLocaleLowerCase()
  if (normalized === 'transaction' || normalized === 'transactions') return 'Transactions'
  if (normalized === 'master' || normalized === 'masters') return 'Masters'
  return 'Other record types'
}

export default function ModuleOverviewPage() {
  const { module: moduleParam } = useParams({ strict: false })
  const [search, setSearch] = useState('')
  const navigation = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation, staleTime: 5 * 60_000 })
  const module = navigation.data?.modules.find((entry) => entry.module === moduleParam)
  // Same key as the sidebar, so the cache is shared. The list is admin-only; other actors rely on navigation views.
  const { data: screens = [] } = useQuery({ queryKey: ['page-manifests'], queryFn: fetchPageManifests, enabled: hasAdminAccess(navigation.data), staleTime: 5 * 60_000 })
  const register = module ? moduleRegisterEntries([module], navigation.data?.views, screens).get(module.module) : undefined
  const doctypes = useMemo(() => (module?.doctypes ?? [])
    .filter((doctype) => !doctype.is_child)
    .slice()
    .sort((a, b) => {
      if (a.sort_order != null && b.sort_order != null && a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
      if (a.sort_order != null && b.sort_order == null) return -1
      if (a.sort_order == null && b.sort_order != null) return 1
      return (a.label || a.name).localeCompare(b.label || b.name)
    }), [module?.doctypes])
  const countQueries = useQueries({
    queries: doctypes.map((doctype) => ({
      queryKey: [...navigationQueryKey(), 'module-count', moduleParam, doctype.name],
      queryFn: async () => (await fetchList(doctype.resource_name || doctype.name, { limit: 1, fields: ['name'] })).meta.total,
      staleTime: 60_000,
      retry: 1,
    })),
  })
  const normalizedSearch = search.trim().toLocaleLowerCase()
  const visibleDoctypes = useMemo(() => doctypes.filter((doctype) => {
    const section = doctypeSection(doctype)
    return !normalizedSearch || `${doctype.label} ${doctype.name} ${section}`.toLocaleLowerCase().includes(normalizedSearch)
  }), [doctypes, normalizedSearch])
  const sections = SECTION_ORDER.map((section) => ({
    name: section,
    doctypes: visibleDoctypes.filter((doctype) => doctypeSection(doctype) === section),
  })).filter((section) => section.doctypes.length > 0)
  const recordCountTotal = countQueries.reduce((sum, query) => sum + (query.data ?? 0), 0)
  const countsReady = doctypes.length === 0 || countQueries.every((query) => query.isSuccess)

  if (navigation.isLoading) return <main className="undakit-page-frame"><p className="text-sm text-muted-foreground">Loading module…</p></main>
  if (!module) return <main className="undakit-page-frame"><Card><CardContent className="p-10 text-center"><LayoutGrid className="mx-auto h-10 w-10 text-muted-foreground" /><h1 className="mt-4 text-lg font-semibold">Module unavailable</h1><p className="mt-2 text-sm text-muted-foreground">This module is not part of the active organization model.</p></CardContent></Card></main>

  const label = module.label?.trim() || humanizeIdentifier(module.module)
  const records = (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="flex items-center justify-between gap-3 p-4"><div><p className="text-xs font-medium text-muted-foreground">Records in this module</p><p className="mt-1 text-2xl font-semibold tabular-nums">{countsReady ? recordCountTotal.toLocaleString() : countQueries.some((query) => query.isError) ? '—' : <span className="inline-flex items-center gap-2 text-base"><Loader2 className="size-4 animate-spin" /> Loading</span>}</p></div><FileText className="size-5 text-muted-foreground" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between gap-3 p-4"><div><p className="text-xs font-medium text-muted-foreground">Sections</p><p className="mt-1 text-2xl font-semibold tabular-nums">{new Set(doctypes.map(doctypeSection)).size}</p></div><LayoutGrid className="size-5 text-muted-foreground" /></CardContent></Card>
      </div>

      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><h2 className="text-lg font-semibold">Record types</h2><p className="mt-1 text-sm text-muted-foreground">Setup record types stay here, keeping the sidebar focused on daily work.</p></div>
        <div className="relative w-full sm:max-w-sm"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${label}…`} aria-label={`Search ${label} record types`} className="pl-9" /></div>
      </div>

      {doctypes.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No record types are configured in this module yet.</CardContent></Card> : sections.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No record types match “{search}”.</CardContent></Card> : <div className="space-y-8">
        {sections.map((section) => (
          <section key={section.name} aria-labelledby={`module-section-${section.name}`}>
            <div className="mb-3 flex items-end justify-between border-b pb-2"><div><h3 id={`module-section-${section.name}`} className="text-sm font-semibold">{section.name}</h3><p className="mt-1 text-xs text-muted-foreground">{sectionDescription(section.name)}</p></div><Badge variant="outline">{section.doctypes.length} {section.doctypes.length === 1 ? 'type' : 'types'}</Badge></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {section.doctypes.map((doctype) => {
                const originalIndex = doctypes.findIndex((entry) => entry.name === doctype.name)
                const countQuery = countQueries[originalIndex]
                const doctypeLabel = doctype.label?.trim() || humanizeIdentifier(doctype.name)
                const favorite = isFavorite(doctype.name)
                const href = doctype.resource_name || doctype.name
                return (
                  <Card key={doctype.name} className="group transition-colors hover:border-primary/40">
                    <CardHeader className="pb-3"><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><FileText className="size-4" /></span><div className="min-w-0"><CardTitle className="truncate text-sm">{doctypeLabel}</CardTitle><CardDescription className="mt-1">{countQuery?.isSuccess ? `${countQuery.data?.toLocaleString() ?? 0} records` : countQuery?.isError ? 'Record count unavailable' : 'Loading record count…'}</CardDescription></div></div><button type="button" onClick={() => { toggleFavorite({ name: doctype.name, label: doctypeLabel, icon: doctype.icon }); window.dispatchEvent(new Event('storage')) }} aria-label={favorite ? `Remove ${doctypeLabel} from Favorites` : `Add ${doctypeLabel} to Favorites`} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Star className={favorite ? 'size-4 fill-amber-400 text-amber-500' : 'size-4'} /></button></div></CardHeader>
                    <CardContent className="flex items-center justify-between border-t pt-3"><span className="text-xs text-muted-foreground">{doctype.is_setup ? 'Setup' : section.name}</span><div className="flex items-center gap-1"><Link to="/workspace/$doctype" params={{ doctype: href }} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Open list <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></Link><Link to="/workspace/$doctype/new" params={{ doctype: href }} aria-label={`New ${doctypeLabel}`} className="inline-flex size-8 items-center justify-center rounded-md border border-input bg-background hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Plus className="size-3.5" /><span className="sr-only">New {doctypeLabel}</span></Link></div></CardContent>
                  </Card>
                )
              })}
            </div>
          </section>
        ))}
      </div>}
    </>
  )
  return (
    <main className="undakit-page-frame">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-brand">Module hub</p><h1 className="mt-1 text-2xl font-semibold">{label}</h1><p className="mt-1 max-w-2xl text-sm text-muted-foreground">{module.description?.trim() || `Browse ${label} record types by how your team works with them.`}</p></div>
        <Badge variant="secondary" className="gap-1"><Boxes className="h-3.5 w-3.5" /> {doctypes.length} record types</Badge>
      </div>

      {register && (
        <Link to={register.route as never} className="mb-6 flex min-h-14 items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-brand hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <CreditCard className="size-5 shrink-0" />
          <span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold">Open {register.label}</span><span className="block truncate text-xs text-muted-foreground">The main task in {label}. Its record types are under Records.</span></span>
          <ArrowRight className="size-4 shrink-0" />
        </Link>
      )}
      {register ? (
        <details className="group">
          <summary className="mb-4 flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-lg border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ChevronRight className="size-4 transition-transform group-open:rotate-90" />Records<Badge variant="outline" className="ml-auto">{doctypes.length}</Badge></summary>
          {records}
        </details>
      ) : records}
    </main>
  )
}

function sectionDescription(section: string) {
  if (section === 'Transactions') return 'Day-to-day work that moves through business processes.'
  if (section === 'Masters') return 'Reusable people, products, and reference records.'
  if (section === 'Setup') return 'Configuration that shapes how this module works.'
  return 'Additional record types configured for this module.'
}
