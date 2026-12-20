import { Package } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { MarketplacePackage } from '@/lib/api/marketplace'

/** One module in the store grid: name, category, summary and the library button that opens its detail. */
export function ModuleCard({ module, onOpen }: { module: MarketplacePackage; onOpen: () => void }) {
  return <Card className="flex flex-col">
    <CardContent className="flex flex-1 flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted" aria-hidden="true">
          <Package className="h-4 w-4 text-brand" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold leading-tight">{module.name}</p>
          {module.category && <p className="text-xs text-muted-foreground">{module.category}</p>}
        </div>
      </div>
      {module.summary && <p className="text-sm text-muted-foreground">{module.summary}</p>}
      <Button variant="outline" className="mt-auto w-full touch:min-h-11" onClick={onOpen} aria-label={`See what ${module.name} adds`}>
        See what it adds
      </Button>
    </CardContent>
  </Card>
}
