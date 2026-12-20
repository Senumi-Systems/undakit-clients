import { Popover } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { SelectField } from '@/components/ui/select-field'
import { useState } from 'react'
import { MAX_SORT_LEVELS, sortButtonLabel, sortDirectionOptions, type SortDirection, type SortLevel } from './record-sort'

// The list's sort control: a button that names the sort, and a panel with up to three levels.
// Each level is a field and a direction in words. Every row has a field; Remove drops a level.
// Changes apply at once; Done closes the panel.

export interface SortableField {
  key: string
  label: string
  fieldtype?: string
}

interface RecordSortPanelProps {
  levels: SortLevel[]
  fields: SortableField[]
  onChange: (levels: SortLevel[]) => void
}

function defaultLevel(field: SortableField): SortLevel {
  return { key: field.key, dir: sortDirectionOptions(field.fieldtype)[0].value }
}

export function RecordSortPanel({ levels, fields, onChange }: RecordSortPanelProps) {
  const [open, setOpen] = useState(false)
  const fieldByKey = new Map(fields.map((field) => [field.key, field]))
  const label = sortButtonLabel(levels, (key) => fieldByKey.get(key)?.label ?? key)
  const usedKeys = new Set(levels.map((level) => level.key))
  const nextField = fields.find((field) => !usedKeys.has(field.key))

  const setKey = (index: number, key: string) => {
    const field = fieldByKey.get(key)
    if (field) onChange(levels.map((current, position) => (position === index ? defaultLevel(field) : current)))
  }
  const setDir = (index: number, dir: SortDirection) => {
    onChange(levels.map((current, position) => (position === index ? { ...current, dir } : current)))
  }
  const remove = (index: number) => onChange(levels.filter((_level, position) => position !== index))
  const addLevel = () => {
    if (nextField) onChange([...levels, defaultLevel(nextField)])
  }

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      label="Sort"
      title="Sort"
      width={380}
      sheet
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={label}
          title={label}
          className="min-h-9 gap-2 font-medium text-ws-ink-2 @max-[760px]/ws:size-11 @max-[760px]/ws:min-h-11 @max-[760px]/ws:flex-[0_0_44px] @max-[760px]/ws:justify-center @max-[760px]/ws:p-0"
          onClick={() => setOpen((current) => !current)}
        >
          <DesignIcon name="sort" size={16} />
          <span className="@max-[760px]/ws:hidden">{label}</span>
        </Button>
      }
      footer={
        <div className="flex items-center gap-2 border-t border-ws-line pt-2">
          {levels.length < MAX_SORT_LEVELS && nextField && (
            <Button type="button" variant="ghost" className="text-[13px] text-ws-ink" onClick={addLevel}>
              <DesignIcon name="plus" size={14} />
              Then by
            </Button>
          )}
          <span className="flex-1 text-[13px] text-ws-ink-3">
            Up to {MAX_SORT_LEVELS}.<span className="@max-[760px]/ws:hidden"> Shift-click a column header to add it.</span>
          </span>
          <Button type="button" onClick={() => setOpen(false)}>Done</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {levels.map((level, index) => {
          const directions = sortDirectionOptions(fieldByKey.get(level.key)?.fieldtype)
          return (
            <div key={index} className="grid grid-cols-[52px_1fr_130px_32px] items-center gap-1.5 @max-[760px]/ws:grid-cols-[1fr_1fr_44px] @max-[760px]/ws:gap-2 @max-[760px]/ws:rounded-ws-card @max-[760px]/ws:border @max-[760px]/ws:border-ws-line @max-[760px]/ws:p-3">
              <span className="text-[13px] text-ws-ink-3 @max-[760px]/ws:col-span-2 @max-[760px]/ws:col-start-1 @max-[760px]/ws:row-start-1 @max-[760px]/ws:font-semibold">{index === 0 ? 'Sort by' : 'then'}</span>
              <SelectField aria-label={index === 0 ? 'Sort field' : 'Then sort field'} variant="toolbar" value={level.key} onChange={(event) => setKey(index, event.target.value)} className="min-w-0 @max-[760px]/ws:col-start-1 @max-[760px]/ws:row-start-2">
                {fields.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
              </SelectField>
              <SelectField aria-label="Direction" variant="toolbar" value={level.dir} onChange={(event) => setDir(index, event.target.value === 'desc' ? 'desc' : 'asc')} className="min-w-0 @max-[760px]/ws:col-span-2 @max-[760px]/ws:col-start-2 @max-[760px]/ws:row-start-2">
                {directions.map((direction) => <option key={direction.value} value={direction.value}>{direction.label}</option>)}
              </SelectField>
              <button type="button" aria-label="Remove this sort" onClick={() => remove(index)} className="grid size-8 place-items-center rounded-lg text-ws-ink-3 hover:bg-ws-surface-2 @max-[760px]/ws:col-start-3 @max-[760px]/ws:row-start-1 @max-[760px]/ws:size-11">
                <DesignIcon name="close" size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </Popover>
  )
}
