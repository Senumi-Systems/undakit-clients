import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Input } from '@/components/ui/input'
import { ModuleCard } from '@/components/modules/ModuleCard'
import { ModuleDetail } from '@/components/modules/ModuleDetail'
import { ALL_MODULES, filterModules, moduleCategories } from '@/components/modules/module-store'
import { fetchMarketplace, type MarketplacePackage } from '@/lib/api/marketplace'

export default function MarketplacePage() {
  const query = useQuery({ queryKey: ['marketplace'], queryFn: fetchMarketplace })
  const modules = query.data ?? []
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState(ALL_MODULES)
  const [selected, setSelected] = useState<MarketplacePackage | null>(null)
  const categories = useMemo(() => moduleCategories(modules), [modules])
  const shown = useMemo(() => filterModules(modules, { query: search, category }), [modules, search, category])

  return <main className="undakit-page-frame undakit-page-frame--wide space-y-4">
    {query.isError ? <Card><CardContent className="flex flex-col items-center gap-3 p-8 text-center"><AlertCircle className="h-5 w-5 text-muted-foreground" aria-hidden="true" /><div><p className="font-medium">Modules could not be loaded</p><p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p></div><Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>{query.isFetching ? 'Loading…' : 'Try again'}</Button></CardContent></Card>
    : query.isLoading ? <p className="text-sm text-muted-foreground" role="status">Loading modules…</p>
    : modules.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No modules are available yet.</CardContent></Card>
    : <>
      <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search modules" aria-label="Search modules" inputClassName="pl-9" />
        </div>
        <div role="group" aria-label="Module categories" className="flex flex-wrap gap-1.5">
          {[ALL_MODULES, ...categories].map((key) => <Chip key={key} pressed={category === key} onClick={() => setCategory(key)}>{key === ALL_MODULES ? 'All' : key}</Chip>)}
        </div>
      </div>
      <p className="text-[13px] text-ws-ink-3">Browse, preview what a module adds, see what it needs, and install it with progress. Only the owner installs; others can ask.</p>

      {shown.length === 0 ? <Card className="border-dashed"><CardContent className="space-y-1 p-8 text-center">
        <p className="font-semibold">No module called “{search.trim()}”</p>
        <p className="text-sm text-muted-foreground">Try a different name or category.</p>
      </CardContent></Card>
      : <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 desk:grid-cols-4">
        {shown.map((module) => <ModuleCard key={module.id} module={module} onOpen={() => setSelected(module)} />)}
      </div>}
      <ModuleDetail module={selected} onClose={() => setSelected(null)} />
    </>}
  </main>
}
