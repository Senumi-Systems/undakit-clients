import { Package } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Drawer } from '@/components/ui/drawer'
import type { MarketplacePackage } from '@/lib/api/marketplace'
import { installedItems, readableRequirement } from './module-store'
import { ModuleInstallAction, ModuleInstallStatus, type ModuleInstallHandlers, type ModuleInstallState } from './ModuleInstall'

export interface ModuleDetailInstall extends ModuleInstallHandlers {
  state: ModuleInstallState
}

/**
 * The module detail drawer: what it adds, what to know first, and the install status and action.
 * Install is disabled until the page passes install handlers (the Engine has no module install job yet).
 * TODO(design-data): "Needs" (other modules it depends on) and "Who can use it" have no field in the public catalog.
 */
export function ModuleDetail({ module, onClose, install = { state: { kind: 'available' } } }: { module: MarketplacePackage | null; onClose: () => void; install?: ModuleDetailInstall }) {
  return <Drawer
    open={module !== null}
    onClose={onClose}
    label={module ? `${module.name} details` : undefined}
    title={module && <span className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted" aria-hidden="true"><Package className="h-4 w-4 text-brand" /></span>
      <span className="min-w-0"><span className="block font-semibold leading-tight">{module.name}</span>{module.category && <span className="block text-xs font-normal text-muted-foreground">{module.category} · v{module.version}</span>}</span>
    </span>}
    footer={module && <div className="space-y-2">
      {install.state.kind !== 'installing' && install.state.kind !== 'installed' && <p className="text-sm text-muted-foreground">Installs {installedItems(module).join(', ')}.</p>}
      <ModuleInstallAction state={install.state} name={module.name} handlers={install} />
    </div>}
  >
    {module && <div className="space-y-6 px-5 py-5">
      {module.summary && <p className="text-sm">{module.summary}</p>}
      <section aria-labelledby="module-adds" className="space-y-2">
        <h3 id="module-adds" className="text-sm font-semibold">What it adds</h3>
        {(module.components ?? []).length > 0 ? <ul className="space-y-2">
          {(module.components ?? []).map((component) => <li key={component.release_id} className="rounded-lg bg-muted/50 p-3 text-sm">
            <p className="font-medium">{component.name}{component.selection !== 'required' && <Badge variant="outline" className="ml-2 font-normal">{component.selection === 'optional' ? 'Optional' : 'Included by default'}</Badge>}</p>
            {component.summary && <p className="mt-1 text-muted-foreground">{component.summary}</p>}
            {component.includes?.length ? <div className="mt-2 flex flex-wrap gap-1.5">{component.includes.map((record) => <Badge key={record} variant="outline" className="font-normal">{record}</Badge>)}</div> : null}
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">The package does not list what it adds yet.</p>}
      </section>
      {(module.requirements ?? []).length > 0 && <section aria-labelledby="module-before" className="space-y-2">
        <h3 id="module-before" className="text-sm font-semibold">Before you start</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{(module.requirements ?? []).map((item) => <li key={item}>{readableRequirement(item)}</li>)}</ul>
      </section>}
      {module.engine_min_version && <p className="text-xs text-muted-foreground">Works with Undakit Engine {module.engine_min_version} and later.</p>}
      <ModuleInstallStatus state={install.state} name={module.name} />
    </div>}
  </Drawer>
}
