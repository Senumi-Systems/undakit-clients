/**
 * Home is composed from a small, typed manifest. Visibility rules only shape
 * presentation; resource APIs remain responsible for enforcing permissions.
 */
export type HomeBlockType =
  | 'setup_checklist'
  | 'resume'
  | 'attention'
  | 'quick_actions'
  | 'metrics'
  | 'module_directory'

export interface HomeBlock {
  id: HomeBlockType
  type: HomeBlockType
  span: 5 | 7 | 12
  order: number
  maxItems?: number
  requiresCapability?: string
  /** Shown only to someone the Engine lets administer DocTypes (`admin_capabilities`). */
  requiresBuildAccess?: boolean
  visibleWhen?: 'setup_incomplete' | 'setup_complete'
  empty?: 'show' | 'hide'
}

export interface HomeManifest {
  apiVersion: 'ui.undakit.dev/v1'
  kind: 'Home'
  metadata: { name: string; version: string }
  spec: {
    maxBlocks: number
    maxQuickActions: number
    maxMetrics: number
    blocks: HomeBlock[]
    roleVariants: HomeRoleVariant[]
  }
}

export interface HomeRoleVariant {
  roles: string[]
  blocks: Partial<Record<HomeBlock['id'], Partial<Pick<HomeBlock, 'order' | 'span' | 'maxItems'>> & { hidden?: boolean }>>
}

export interface HomeResolutionContext {
  roles: string[]
  capabilities: string[]
  setupComplete: boolean
  canBuild: boolean
}

export interface ResolvedHomeManifest {
  blocks: HomeBlock[]
  variant: string
  resolution: string[]
}

export const HOME_MANIFEST: HomeManifest = {
  apiVersion: 'ui.undakit.dev/v1',
  kind: 'Home',
  metadata: { name: 'Workspace Home', version: '1.0.0' },
  spec: {
    maxBlocks: 7,
    maxQuickActions: 6,
    maxMetrics: 4,
    blocks: [
      { id: 'setup_checklist', type: 'setup_checklist', span: 12, order: 0, requiresBuildAccess: true, visibleWhen: 'setup_incomplete' },
      { id: 'resume', type: 'resume', span: 7, order: 1, maxItems: 6, visibleWhen: 'setup_complete' },
      { id: 'attention', type: 'attention', span: 5, order: 2, maxItems: 5, requiresCapability: 'requests.inbox.v2', visibleWhen: 'setup_complete' },
      { id: 'quick_actions', type: 'quick_actions', span: 12, order: 3, maxItems: 6 },
      { id: 'metrics', type: 'metrics', span: 12, order: 4, maxItems: 4, visibleWhen: 'setup_complete', empty: 'hide' },
      { id: 'module_directory', type: 'module_directory', span: 12, order: 5, visibleWhen: 'setup_complete' },
    ],
    roleVariants: [
      {
        roles: ['Cashier', 'Sales Clerk'],
        blocks: {
          quick_actions: { order: 0 },
          resume: { order: 1, span: 12, maxItems: 4 },
          attention: { hidden: true },
          metrics: { hidden: true },
          module_directory: { hidden: true },
        },
      },
      {
        roles: ['Manager', 'Administrator'],
        blocks: {
          metrics: { order: 0 },
          attention: { order: 1, span: 7 },
          resume: { order: 2, span: 5, maxItems: 5 },
          quick_actions: { order: 3 },
          module_directory: { order: 4 },
        },
      },
    ],
  },
}

export function resolveHomeManifest(
  manifest: HomeManifest,
  context: HomeResolutionContext,
): ResolvedHomeManifest {
  const resolution = ['platform.default']
  const roleSet = new Set(context.roles.map(normalizeRole))
  const variant = manifest.spec.roleVariants.find((candidate) => candidate.roles.some((role) => roleSet.has(normalizeRole(role))))
  const matchedRole = variant?.roles.find((role) => roleSet.has(normalizeRole(role)))
  resolution.push(variant ? `role.${normalizeRole(matchedRole || 'default')}` : 'role.default')

  const blocks = manifest.spec.blocks.flatMap((base) => {
    if (base.visibleWhen === 'setup_incomplete' && context.setupComplete) {
      resolution.push(`${base.id} hidden: setup complete`)
      return []
    }
    if (base.visibleWhen === 'setup_complete' && !context.setupComplete) {
      resolution.push(`${base.id} hidden: setup incomplete`)
      return []
    }
    if (base.requiresBuildAccess && !context.canBuild) {
      resolution.push(`${base.id} hidden: setup is for administrators`)
      return []
    }
    if (base.requiresCapability && !context.capabilities.includes(base.requiresCapability)) {
      resolution.push(`${base.id} hidden: capability unavailable`)
      return []
    }
    const patch = variant?.blocks[base.id]
    if (patch?.hidden) {
      resolution.push(`${base.id} hidden by role variant`)
      return []
    }
    return [{ ...base, ...patch, id: base.id, type: base.type }]
  }).sort((a, b) => a.order - b.order)

  return {
    blocks: blocks.slice(0, manifest.spec.maxBlocks),
    variant: matchedRole || 'default',
    resolution,
  }
}

function normalizeRole(role: string): string {
  return role.trim().toLocaleLowerCase().replace(/\s+/g, '_')
}

export function validateHomeManifest(manifest: HomeManifest): string[] {
  const issues: string[] = []
  const ids = new Set<string>()
  if (manifest.spec.blocks.length > manifest.spec.maxBlocks) issues.push(`Home supports at most ${manifest.spec.maxBlocks} blocks.`)
  for (const block of manifest.spec.blocks) {
    if (ids.has(block.id)) issues.push(`Duplicate Home block id: ${block.id}.`)
    ids.add(block.id)
    if (block.type !== block.id) issues.push(`Block ${block.id} must use its registered type.`)
    if (!Number.isInteger(block.order) || block.order < 0) issues.push(`Block ${block.id} needs a non-negative order.`)
    if (block.type === 'quick_actions' && (block.maxItems ?? 0) > manifest.spec.maxQuickActions) issues.push(`Quick actions support at most ${manifest.spec.maxQuickActions} items.`)
    if (block.type === 'metrics' && (block.maxItems ?? 0) > manifest.spec.maxMetrics) issues.push(`Metrics support at most ${manifest.spec.maxMetrics} items.`)
  }
  return issues
}

