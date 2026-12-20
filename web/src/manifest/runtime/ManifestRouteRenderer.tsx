import { useEffect } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { usePageManifest } from '../../lib/page-runtime'
import { ManifestRenderer } from './ManifestRenderer'
import { normalizeManifestRoute } from './policy'
import { validatePageManifestContract, type PageComponent, type PageManifest } from '../schema/page'
import { Card } from '@/components/views/StudioPrimitives'
import { useScopedCart, type CartItem } from '@/lib/cart-store'
import { executeViewAction, fetchPageManifests } from '@/lib/api/page-manifests'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { PageFrame, PageHeader } from '@/components/layout/PageFrame'
import { plainTableSource } from './page-purpose'
import { useAdminAccess } from '@/lib/admin-access'
import { useRegisterScreen } from '@/lib/register-chrome'

export function ManifestRouteRenderer({ route }: { route: string }) {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { version?: string }
  const cart = useScopedCart()
  const normalizedRoute = normalizeManifestRoute(route)
  const { data: manifest, isLoading, isError, error } = usePageManifest({ route: normalizedRoute, version: search.version })
  const { isAdmin } = useAdminAccess()
  const { data: pages = [] } = useQuery({
    queryKey: ['page-manifests'],
    queryFn: fetchPageManifests,
    enabled: isAdmin,
    staleTime: 5 * 60_000,
  })
  const duplicateTable = plainTableSource(manifest)
  // The layout the manifest resolves to decides the shell chrome; no URL pattern is consulted.
  useRegisterScreen(manifest?.spec.layout.type === 'register')

  useEffect(() => {
    if (!duplicateTable) return
    void navigate({ to: '/workspace/$doctype', params: { doctype: duplicateTable } })
  }, [duplicateTable, navigate])

  if (isLoading && !manifest) {
    return (
      <div className="space-y-4 p-8">
        <Card className="h-8 w-48 animate-pulse bg-white/10" />
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <Card className="h-96 animate-pulse bg-white/10" />
          <Card className="h-64 animate-pulse bg-white/10" />
        </div>
      </div>
    )
  }

  if (duplicateTable) {
    return (
      <div role="status" className="flex min-h-64 items-center justify-center p-8 text-sm text-muted-foreground">
        Opening {duplicateTable} records…
      </div>
    )
  }

  if (isError || !manifest) {
    return (
      <div className="flex min-h-64 items-center justify-center p-8">
        <div className="max-w-lg rounded-xl border border-dashed bg-card p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-muted-foreground" />
          <h1 className="mt-3 text-lg font-semibold">Screen not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error instanceof Error ? error.message : `The screen "${normalizedRoute}" could not be loaded.`}
          </p>
        </div>
      </div>
    )
  }

  const issues = validatePageManifestContract(manifest)
  if (issues.length > 0) {
    return (
      <div className="flex min-h-64 items-center justify-center p-8">
        <div className="max-w-xl rounded-xl border border-dashed bg-card p-6">
          <h1 className="text-lg font-semibold">Screen needs attention</h1>
          <p className="mt-2 text-sm text-muted-foreground">The page manifest failed validation and was not rendered.</p>
          <ul className="mt-4 space-y-2 text-sm">
            {issues.map((issue) => (
              <li key={`${issue.path}:${issue.message}`} className="rounded-lg bg-muted/40 p-2">
                <span className="font-mono text-xs text-destructive">{issue.path}</span>
                <span className="block text-muted-foreground">{issue.message}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  }

  const pageEntry = pages.find((page) => normalizeManifestRoute(page.route) === normalizedRoute && page.status !== 'retired')
  const pageLabel = pageEntry?.label?.trim()
  const normalizedPageLabel = pageLabel?.toLocaleLowerCase().replace(/[_\s]+/g, '-')
  const title = pageLabel && normalizedPageLabel !== manifest.metadata.name.toLocaleLowerCase()
    ? pageLabel
    : generatedScreenTitle(manifest)
  const module = packageLabel(pageEntry?.module || manifest.metadata.package)
  const isCrmPipeline = normalizedRoute === '/crm' && /crm.*sales.*pipeline/i.test(`${module} ${title}`)
  const breadcrumbs = isCrmPipeline
    ? [{ label: 'Sales' }, { label: 'Pipeline' }]
    : module.toLocaleLowerCase() === title.toLocaleLowerCase()
      ? [{ label: title }]
      : [{ label: module }, { label: title }]

  return (
    // A register is full-bleed: its header sits at the top of the till with no page inset.
    <PageFrame width="full" className={manifest.spec.layout.type === 'register' ? 'space-y-6 !p-0' : 'space-y-6'}>
      {/* A register draws its own header (Back, Till, counter line), so the workspace page header is left out. */}
      {manifest.spec.layout.type !== 'register' && (
        <div>
          <Breadcrumbs items={breadcrumbs} className="mb-2" />
          <PageHeader title={title} />
        </div>
      )}
      <ManifestRenderer
        manifest={manifest}
        mode="runtime"
        onAction={async (actionId, context) => {
          if (actionId === 'tap') {
            cart.addItem(context as Partial<CartItem>)
            return
          }
          const component = typeof context._component === 'string' ? context._component : ''
          const cleanContext = { ...context }
          delete cleanContext._component
          if (!component) return
          const pageComponent = findPageComponent(manifest.spec.layout.children, component)
          const hasCustomActions = Array.isArray(pageComponent?.props.actions) && pageComponent.props.actions.length > 0
          if (['select', 'created', 'create'].includes(actionId) && !hasCustomActions) {
            const doctype = String(cleanContext.doctype || pageComponent?.props.source_doctype || '')
            const name = String(cleanContext.name || (cleanContext.document as Record<string, unknown> | undefined)?.name || '')
            if (actionId === 'create' && doctype) {
              navigate({ to: '/workspace/$doctype', params: { doctype }, search: { new: true } })
              return
            }
            if (doctype && name) {
              navigate({ to: '/workspace/$doctype', params: { doctype }, search: { record: name } })
              return
            }
          }
          return executeViewAction(actionId, {
            view: manifest.metadata.name,
            component,
            context: cleanContext,
          })
        }}
      />
    </PageFrame>
  )
}

function findPageComponent(components: PageComponent[], id: string): PageComponent | undefined {
  for (const component of components) {
    if (component.id === id) return component
    const nested = component.children && findPageComponent(component.children, id)
    if (nested) return nested
  }
  return undefined
}

function packageLabel(packageName: string): string {
  const name = packageName.split('.').filter((part) => part && part !== 'tenant').at(-1) || packageName
  return name
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w+/g, (word, offset: number) => {
      const lower = word.toLocaleLowerCase()
      if (offset > 0 && ['and', 'of', 'for'].includes(lower)) return lower
      if (['api', 'crm', 'erp', 'pos', 'sms'].includes(lower)) return lower.toLocaleUpperCase()
      return lower.charAt(0).toLocaleUpperCase() + lower.slice(1)
    })
}

function generatedScreenTitle(manifest: PageManifest): string {
  const name = manifest.metadata.name.toLocaleLowerCase()
  const doctype = String(manifest.spec.layout.children.find((component) => typeof component.props.source_doctype === 'string')?.props.source_doctype || manifest.spec.resources.find((resource) => typeof resource.params.doctype === 'string')?.params.doctype || '')
  const kind = ['table', 'cards', 'form', 'detail', 'overview'].find((candidate) => name.endsWith(`-${candidate}`))
  if (doctype && kind === 'table') return doctype
  if (doctype && kind === 'cards') return `Browse ${doctype}`
  if (doctype && kind === 'form') return `Add ${doctype}`
  if (doctype && kind === 'detail') return `Review ${doctype}`
  if (doctype && kind === 'overview') return `${doctype} overview`
  return manifest.metadata.name.replace(/[_-]+/g, ' ').replace(/\b\w/g, (character) => character.toLocaleUpperCase())
}
