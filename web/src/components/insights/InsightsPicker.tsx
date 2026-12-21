import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { CardDescription, CardTitle } from '@/components/ui/card'
import { DesignIcon } from '@/components/ui/design-icon'
import { Input } from '@/components/ui/input'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { Cluster, Stack } from '@/components/ui/stack'
import type { DashboardDefinition } from '@/lib/api/insights'
import { reportMatches } from './insights-model'
import { reportKey } from '@/components/explore/explore-reports'

const EXPLORE_SUB_LINE = 'Build a new report from any records'

interface PickerOption {
  key: string
  name: string
  subLine: string
  icon: 'dashboard' | 'chart'
  current: boolean
  /** The route the option opens. */
  to: string
  params?: { name: string }
  /** Search parameters the route reads: the words an Explore search typed, or a saved report's question. */
  search?: Record<string, string>
}

/** A saved Explore report in the picker: its line, whether it needs fixing, and the search that opens it. */
export interface SavedEntry {
  id: string
  name: string
  subLine: string
  needsFixing: boolean
  search: Record<string, string>
}

interface PickerGroup {
  label: string
  options: PickerOption[]
}

/** The key of the page the picker sits on: a dashboard's name, or EXPLORE_KEY. */
export const EXPLORE_KEY = 'explore'

const EXPLORE_ROUTE = '/workspace/insights/explore'
const NO_SAVED: readonly SavedEntry[] = []

// The groups the picker shows for a search: dashboards, then Explore, then saved reports, each filtered.
function groupsFor(reports: readonly DashboardDefinition[], saved: readonly SavedEntry[], currentKey: string, search: string): PickerGroup[] {
  const dashboards = reports
    .filter((report) => reportMatches(search, report.label, report.description))
    .map((report) => ({ key: `dashboard:${report.name}`, name: report.label, subLine: report.pack ? `From the ${report.pack} pack` : (report.description ?? ''), icon: 'dashboard' as const, current: report.name === currentKey, to: '/workspace/insights/$name', params: { name: report.name } }))
  const explore = reportMatches(search, 'Explore', EXPLORE_SUB_LINE)
    ? [{ key: 'explore', name: 'Explore', subLine: EXPLORE_SUB_LINE, icon: 'chart' as const, current: currentKey === EXPLORE_KEY, to: EXPLORE_ROUTE }]
    : []
  const mine = saved
    .filter((report) => reportMatches(search, report.name, report.subLine))
    .map((report) => ({ key: reportKey(report.id), name: report.name, subLine: report.needsFixing ? `${report.subLine} · needs fixing` : report.subLine, icon: 'chart' as const, current: currentKey === reportKey(report.id), to: EXPLORE_ROUTE, search: report.search }))
  return [
    { label: 'Dashboards', options: dashboards },
    { label: 'Explore', options: explore },
    { label: 'Saved reports', options: mine },
  ].filter((group) => group.options.length > 0)
}

/** The report title as a button that opens the picker: dashboards and Explore, with search. Range and Compare carry over, since the page keeps them. */
export function InsightsPicker({ title, subLine = '', currentKey, reports, saved = NO_SAVED, titleClassName }: Readonly<{ title: string; subLine?: string; currentKey: string; reports: readonly DashboardDefinition[]; saved?: readonly SavedEntry[]; titleClassName?: string }>) {
  const navigate = useNavigate()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const groups = groupsFor(reports, saved, currentKey, search)
  const matches = groups.reduce((count, group) => count + group.options.length, 0)

  const close = () => {
    setOpen(false)
    setSearch('')
    triggerRef.current?.focus()
  }

  const pick = (option: PickerOption) => {
    close()
    if (option.params) void navigate({ to: '/workspace/insights/$name', params: option.params })
    else void navigate({ to: option.to, search: option.search })
  }

  // Down moves from the search field into the list; the first option takes focus.
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'ArrowDown') return
    event.preventDefault()
    document.getElementById(listId)?.querySelector<HTMLButtonElement>('[role="option"]')?.focus()
  }

  return (
    <>
      {open && <Button type="button" variant="quiet" tabIndex={-1} aria-label="Close the report picker" onClick={close} className="fixed inset-0 z-[74] h-auto w-auto rounded-none bg-black/30" />}
    <Popover
      open={open}
      onOpenChange={(next) => { if (!next) close(); else setOpen(true) }}
      label="Switch report"
      title={null}
      width={360}
      sheet
      className="max-tablet:max-h-[86%]"
      trigger={
        <Button ref={triggerRef} type="button" variant="quiet" aria-label={`Report: ${title}`} aria-haspopup="listbox" onClick={() => { setOpen(!open) }} className="h-auto min-h-0 w-full min-w-0 justify-start gap-2.5 whitespace-normal px-1 py-0.5 text-left touch:h-auto touch:min-h-0">
          <Stack className="min-w-0 items-start gap-0.5">
            <CardTitle className={`max-w-full text-[20px] leading-7 font-bold break-words ${titleClassName ?? ''}`}>{title}</CardTitle>
            {subLine !== '' && <Stack className="max-w-full text-xs font-normal break-words text-ws-ink-3">{subLine}</Stack>}
          </Stack>
          <Cluster className="size-7 shrink-0 justify-center rounded-md bg-ws-info-tint text-ws-accent"><DesignIcon name="chevronDown" size={16} /></Cluster>
        </Button>
      }
    >
      <Stack className="gap-2">
        <Input search type="search" aria-label="Search reports" placeholder="Search reports" value={search} onChange={(event) => { setSearch(event.target.value) }} onKeyDown={onSearchKeyDown} />
        <Stack id={listId} role="listbox" aria-label="Reports" className="max-h-[420px] gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map((group) => (
            <Stack key={group.label} role="group" aria-label={group.label} className="gap-0.5">
              <CardDescription className="px-2 pt-2 text-xs font-semibold">{group.label}</CardDescription>
              {group.options.map((option) => (
                <Button key={option.key} type="button" variant="quiet" role="option" aria-selected={option.current} onClick={() => { pick(option) }} className={cn("h-12 w-full justify-start gap-3 whitespace-normal px-2", option.current && "bg-ws-info-tint")}>
                  <Cluster className="size-7 shrink-0 justify-center rounded-md bg-ws-surface-2 text-ws-ink-2"><DesignIcon name={option.icon} size={16} /></Cluster>
                  <Stack className="min-w-0 flex-1 items-start gap-0 text-left">
                    <Stack className="w-full break-words text-sm font-semibold">{option.name}</Stack>
                    {option.subLine !== '' && <Stack className="w-full break-words text-xs text-ws-ink-3">{option.subLine}</Stack>}
                  </Stack>
                  {option.current && <DesignIcon name="check" size={16} />}
                </Button>
              ))}
            </Stack>
          ))}
          {matches === 0 && (
            <Cluster className="flex-wrap items-center justify-between gap-2 px-2 py-3">
              <CardDescription>{`No report called “${search}”.`}</CardDescription>
              <Button type="button" variant="secondary" onClick={() => { pick({ key: 'build', name: 'Explore', subLine: EXPLORE_SUB_LINE, icon: 'chart', current: false, to: EXPLORE_ROUTE, search: search.trim() === '' ? undefined : { find: search.trim() } }) }}>Build it in Explore</Button>
            </Cluster>
          )}
        </Stack>
      </Stack>
    </Popover>
    </>
  )
}
