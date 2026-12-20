import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Bookmark } from 'lucide-react'
import type { DocTypeSchema } from '@/types/undakit'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { toast } from '@/components/ui/toast'
import { activeFilterRules, NO_FILTERS } from '@/lib/list-filters'
import { useUIStore } from '@/lib/ui-store'
import { cn } from '@/lib/utils'
import { isSavedViewDirty, newSavedView, type SavedRecordView, type ViewSnapshot } from './record-saved-views'
import { SavedViewDialog, type SavedViewDialogState } from './RecordSavedViews'
import { useSavedRecordViews } from './use-saved-record-views'
import { RECORD_VIEW_META, RecordViewRouteContext, type RecordView } from './record-views'
import { useRecordViewRoute } from './use-record-view-route'

// Narrow list header (the list column beside the record panel, or a phone): labels go, icons stay.
// The query is on the header's `@container/list`, not the page width, so it follows the list column.
const NARROW_LIST_HIDE_TEXT = '@max-[640px]/list:sr-only'

/** The saved views shown after the built-in tabs, and which one the list shows. */
export interface SavedViewTabs {
  views: readonly SavedRecordView[]
  /** The saved view the list shows, or null for a built-in view. */
  selectedId: string | null
  /** The selected saved view when it has unsaved changes; the tab shows the unsaved dot. */
  dirtyId: string | null
  onSelect: (view: SavedRecordView) => void
  /** Double-click or Enter on a saved tab starts a rename. */
  onRename: (view: SavedRecordView) => void
}

export interface RecordViewTabsProps {
  views: readonly RecordView[]
  value: RecordView
  onChange: (view: RecordView) => void
  saved?: SavedViewTabs
}

/**
 * The page header's view tabs: the built-in views (Grid, Cards, ...), then the saved views. Arrow keys
 * move between tabs and select them; Home and End go to the first and last. On a phone the built-in
 * tabs are icon-only; the label stays for screen readers.
 */
export function RecordViewTabs({ views, value, onChange, saved }: RecordViewTabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const savedViews = saved?.views ?? []
  const count = views.length + savedViews.length

  const selectIndex = (index: number) => {
    const next = (index + count) % count
    if (next < views.length) onChange(views[next])
    else saved?.onSelect(savedViews[next - views.length])
    refs.current[next]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const savedIndex = savedViews.findIndex((view) => view.id === saved?.selectedId)
    const current = savedIndex >= 0 ? views.length + savedIndex : Math.max(0, views.indexOf(value))
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') selectIndex(current + 1)
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') selectIndex(current - 1)
    else if (event.key === 'Home') selectIndex(0)
    else if (event.key === 'End') selectIndex(count - 1)
    else return
    event.preventDefault()
  }

  const selectedSaved = saved?.selectedId ?? null
  return (
    <div role="tablist" aria-label="Views" onKeyDown={onKeyDown} className="flex items-center gap-0.5">
      {views.map((view, index) => {
        const selected = selectedSaved === null && view === value
        const { label, icon } = RECORD_VIEW_META[view]
        return (
          <button
            key={view}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            title={label}
            onClick={() => onChange(view)}
            className={savedTabClass(selected)}
          >
            <DesignIcon name={icon} size={16} />
            <span className={NARROW_LIST_HIDE_TEXT}>{label}</span>
          </button>
        )
      })}
      {savedViews.map((view, index) => {
        const selected = view.id === selectedSaved
        const slot = views.length + index
        return (
          <button
            key={view.id}
            ref={(element) => {
              refs.current[slot] = element
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => saved?.onSelect(view)}
            onDoubleClick={() => saved?.onRename(view)}
            className={cn(savedTabClass(selected), 'max-w-[200px]')}
          >
            <span className="truncate">{view.name}</span>
            {view.shared && <span title="Shared with everyone" className="text-[11px] text-ws-ink-3">Shared</span>}
            {saved?.dirtyId === view.id && <span aria-label="Unsaved changes" className="size-1.5 shrink-0 rounded-full bg-ws-accent" />}
          </button>
        )
      })}
    </div>
  )
}

function savedTabClass(selected: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold touch:min-h-11',
    selected ? 'bg-ws-surface-2 text-ws-ink' : 'bg-transparent text-ws-ink-3',
  )
}

/** Provides the list's views to the header tabs and the table. Mount it above both. */
export function RecordViewRouteProvider({ schema, children }: { schema: DocTypeSchema | undefined; children: ReactNode }) {
  const route = useRecordViewRoute(schema)
  return <RecordViewRouteContext.Provider value={route}>{children}</RecordViewRouteContext.Provider>
}

/**
 * The header's view tabs for the list the enclosing RecordViewRouteProvider describes, with the saved
 * views of this record type. A saved view sets the view type, filters, sort, columns and density.
 */
export function RecordViewSwitcher({ schema }: { schema: DocTypeSchema | undefined }) {
  const route = useRecordViewRoute(schema)
  const doctype = schema?.doctype.name ?? ''
  const { views: savedViews, replace } = useSavedRecordViews(doctype)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<SavedViewDialogState | null>(null)
  const filters = useUIStore((state) => state.filterStates[doctype]) ?? NO_FILTERS
  const sort = useUIStore((state) => state.sortStates[doctype]) ?? ''
  const columns = useUIStore((state) => state.columnStates[doctype]) ?? { hidden: [], order: [] }
  const density = useUIStore((state) => state.density)
  const setFilterState = useUIStore((state) => state.setFilterState)
  const setSortState = useUIStore((state) => state.setSortState)
  const setColumnState = useUIStore((state) => state.setColumnState)
  const setDensity = useUIStore((state) => state.setDensity)

  const current: ViewSnapshot = { view: route.view, filters, sort, columns, density }
  const selected = savedViews.find((view) => view.id === selectedId) ?? null
  const dirty = selected !== null && isSavedViewDirty(selected, current)

  const builtIn = (view: RecordView) => {
    setSelectedId(null)
    route.setView(view)
  }
  const applySaved = (view: SavedRecordView) => {
    setFilterState(doctype, view.filters)
    setSortState(doctype, view.sort)
    setColumnState(doctype, view.columns)
    setDensity(view.density)
    route.setView(view.view)
    setSelectedId(view.id)
    setDialog(null)
  }

  const dialogView = dialog?.mode === 'rename' ? savedViews.find((view) => view.id === dialog.id) : undefined
  const filterCount = activeFilterRules(filters).length
  const summary = `Saves ${filterCount ? `${filterCount} ${filterCount === 1 ? 'filter' : 'filters'}` : 'no filters'}, the sort and the columns.`

  const saveCurrent = (name: string) => {
    const created = newSavedView(name, current)
    if (!replace([...savedViews, created])) return
    setSelectedId(created.id)
    setDialog(null)
    toast.show({ message: `Saved “${created.name}”. Only you can see it.` })
  }
  const renameView = (id: string, name: string) => {
    if (!replace(savedViews.map((view) => (view.id === id ? { ...view, name: name.trim() } : view)))) return
    setDialog(null)
    toast.show({ message: `Renamed to ${name.trim()}.` })
  }
  const deleteView = (id: string) => {
    if (!replace(savedViews.filter((view) => view.id !== id))) return
    if (selectedId === id) setSelectedId(null)
    setDialog(null)
    toast.show({ message: 'View deleted.' })
  }
  const updateSelected = () => {
    if (!selected) return
    if (!replace(savedViews.map((view) => (view.id === selected.id ? { ...view, ...current } : view)))) return
    toast.show({ message: 'View updated.' })
  }

  return (
    <div className="relative flex flex-wrap items-center gap-1">
      <RecordViewTabs
        views={route.views}
        value={route.view}
        onChange={builtIn}
        saved={{
          views: savedViews,
          selectedId,
          dirtyId: dirty ? selected?.id ?? null : null,
          onSelect: applySaved,
          onRename: (view) => setDialog({ mode: 'rename', id: view.id }),
        }}
      />
      {/* TODO(design-data): Share (owner only) needs a sharing API; until then a view is private to this device. */}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title={dirty ? 'Save changes' : 'Save as view'}
        className="@max-[640px]/list:size-8 @max-[640px]/list:px-0"
        onClick={() => (dirty ? updateSelected() : setDialog({ mode: 'save' }))}
      >
        <Bookmark aria-hidden className="hidden size-4 @max-[640px]/list:block" />
        <span className={NARROW_LIST_HIDE_TEXT}>{dirty ? 'Save changes' : 'Save as view'}</span>
      </Button>
      {dialog && (dialog.mode === 'save' || dialogView) && (
        <div className="absolute top-full left-0 z-30 mt-2">
          <SavedViewDialog
            mode={dialog.mode}
            initialName={dialogView?.name ?? ''}
            views={savedViews}
            editingId={dialogView?.id}
            summary={summary}
            onSave={(name) => (dialogView ? renameView(dialogView.id, name) : saveCurrent(name))}
            onDelete={dialogView ? () => deleteView(dialogView.id) : undefined}
            onCancel={() => setDialog(null)}
          />
        </div>
      )}
    </div>
  )
}
