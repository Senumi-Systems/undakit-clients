import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { MonitorPlay, Search } from 'lucide-react'
import { CommandPalette, type CommandGroup, type CommandItem } from '@/components/ui/command-palette'
import { Kbd } from '@/components/ui/kbd'
import { getFavorites, getRecentDoctypes, recordDoctypeVisit, type RecentDocType } from '@/lib/recent-doctypes'
import type { ModuleGroup } from '@/types/api'
import type { PageManifestListEntry } from '@/lib/api/page-manifests'
import { IconButton } from '@/components/ui/icon-button'
import { doctypePageIcon, groupModulesByDisplayLabel, humanizeIdentifier, isDistinctWorkflowScreen, OPEN_WORKSPACE_NAVIGATOR_EVENT, openWorkspaceNavigator } from './module-navigation'
import { NavGlyph } from './NavGlyph'

type Props = {
  modules: ModuleGroup[]
  screens: PageManifestListEntry[]
  onChoose: (module?: string) => void
}

type Result = {
  key: string
  label: string
  detail: string
  href: string
  module?: string
  item?: RecentDocType
  kind: 'record' | 'screen' | 'area'
}

function searchText(value: string) {
  return value.toLocaleLowerCase().trim().replace(/\s+/g, ' ')
}

/** Desktop top-bar trigger: a command field that opens the navigator. */
export function WorkspaceNavigatorTrigger() {
  return (
    <button
      type="button"
      onClick={openWorkspaceNavigator}
      aria-label="Search or run a command"
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K"
      className="hidden @min-[761px]/app:flex h-9 touch:h-12 min-w-[240px] flex-[0_1_360px] items-center gap-2 rounded-lg border border-ws-line-2 bg-ws-surface px-2.5 text-sm text-ws-ink-3 text-left hover:text-ws-ink"
    >
      <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate text-left">Search or run a command</span>
      <Kbd keys="Ctrl" />
      <Kbd keys="K" />
    </button>
  )
}

/** Phone top-bar trigger: a 36px icon button that opens the same navigator. */
export function WorkspaceNavigatorIconButton() {
  return (
    <IconButton label="Search" icon={<Search />} onClick={openWorkspaceNavigator} />
  )
}

export function WorkspaceNavigator({ modules, screens, onChoose }: Props) {
  const routerNavigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [favorites, setFavorites] = useState<RecentDocType[]>(getFavorites)
  const [recent, setRecent] = useState<RecentDocType[]>(getRecentDoctypes)
  const groups = useMemo(() => groupModulesByDisplayLabel(modules), [modules])
  const normalizedQuery = searchText(query)

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return []
    const entries: Result[] = []
    for (const group of groups) {
      const records = group.doctypes
        .map((doctype) => ({
          key: `record:${doctype.name}`,
          label: doctype.label?.trim() || humanizeIdentifier(doctype.name),
          detail: group.label,
          href: `/workspace/${encodeURIComponent(doctype.name)}`,
          module: group.modules.find((module) => module.doctypes.some((item) => item.name === doctype.name))?.module,
          item: { name: doctype.name, label: doctype.label?.trim() || humanizeIdentifier(doctype.name), icon: doctype.icon },
          kind: 'record' as const,
        }))
        .filter((entry) => searchText(`${entry.label} ${entry.item?.name} ${entry.detail}`).includes(normalizedQuery))
      entries.push(...records)

      for (const module of group.modules) {
        if (group.modules.length === 1 && searchText(`${group.label} ${module.module}`).includes(normalizedQuery)) {
          entries.push({
            key: `area:${module.module}`,
            label: `${group.label} overview`,
            detail: 'Work area',
            href: `/workspace/module/${encodeURIComponent(module.module)}`,
            module: module.module,
            kind: 'area',
          })
        }
      }
    }
    for (const screen of screens) {
      if (!isDistinctWorkflowScreen(screen)) continue
      if (searchText(`${screen.label} ${screen.name} ${screen.module} screen`).includes(normalizedQuery)) {
        entries.push({
          key: `screen:${screen.route}`,
          label: screen.label || screen.name,
          detail: screen.module ? `${screen.module} · Screen` : 'Screen',
          href: `/workspace${screen.route}`,
          kind: 'screen',
        })
      }
    }
    return entries.slice(0, 40)
  }, [groups, normalizedQuery, screens])

  useEffect(() => {
    const openNavigator = () => {
      setFavorites(getFavorites())
      setRecent(getRecentDoctypes())
      setQuery('')
      setOpen(true)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        const target = event.target
        if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
        event.preventDefault()
        openNavigator()
      }
    }
    window.addEventListener(OPEN_WORKSPACE_NAVIGATOR_EVENT, openNavigator)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener(OPEN_WORKSPACE_NAVIGATOR_EVENT, openNavigator)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const navigate = useCallback((href: string, item?: RecentDocType, module?: string) => {
    if (item) recordDoctypeVisit(item)
    onChoose(module)
    setOpen(false)
    void routerNavigate({ to: href as any })
  }, [onChoose, routerNavigate])

  // Favourites and recent record types, then the screens. Shown while the query is empty.
  const recentResults = useMemo(() => {
    const results: Result[] = []
    for (const item of favorites) {
      results.push({
        key: `favorite:${item.name}`,
        label: item.label,
        detail: 'Favorite',
        href: `/workspace/${encodeURIComponent(item.name)}`,
        item,
        module: modules.find((module) => module.doctypes.some((doctype) => doctype.name === item.name))?.module,
        kind: 'record',
      })
    }
    for (const item of recent) {
      if (favorites.some((favorite) => favorite.name === item.name)) continue
      results.push({
        key: `recent:${item.name}`,
        label: item.label,
        detail: 'Recently opened',
        href: `/workspace/${encodeURIComponent(item.name)}`,
        item,
        module: modules.find((module) => module.doctypes.some((doctype) => doctype.name === item.name))?.module,
        kind: 'record',
      })
    }
    return results.slice(0, 12)
  }, [favorites, modules, recent])

  const screenResults = useMemo(
    () => screens.filter((item) => item.status !== 'retired').slice(0, 3).map((screen): Result => ({
      key: `screen:${screen.route}`,
      label: screen.label || screen.name,
      detail: 'Screen',
      href: `/workspace${screen.route}`,
      kind: 'screen',
    })),
    [screens],
  )

  // Groups as drawn: Actions (none yet), Recent, Pages, Records. Record types and screens are pages;
  // record search is not in the navigator yet, so Records stays empty. TODO(design-data): Actions need the create permission per record type.
  const commandGroups = useMemo((): CommandGroup[] => {
    const toItem = (result: Result): CommandItem => ({
      id: result.key,
      label: result.label,
      detail: result.detail,
      icon: result.kind === 'record' && result.item ? <NavGlyph icon={doctypePageIcon(result.item.icon, result.label)} size={16} /> : <MonitorPlay />,
      onSelect: () => navigate(result.href, result.item, result.module),
    })
    const groups: CommandGroup[] = normalizedQuery
      ? [{ label: 'Pages', items: searchResults.map(toItem) }]
      : [
          { label: 'Recent', items: recentResults.map(toItem) },
          { label: 'Pages', items: screenResults.map(toItem) },
        ]
    return groups.filter((group) => group.items.length > 0)
  }, [navigate, normalizedQuery, searchResults, recentResults, screenResults])

  return (
    <CommandPalette
      open={open}
      onOpenChange={setOpen}
      query={query}
      onQueryChange={setQuery}
      groups={commandGroups}
      label="Go to a record or screen"
    />
  )
}
