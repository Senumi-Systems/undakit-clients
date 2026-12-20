import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface RadioOption {
  value: string
  label: ReactNode
  /** Short permanent line under the label. */
  hint?: ReactNode
  disabled?: boolean
}

export interface RadioGroupProps {
  legend: ReactNode
  /** Native radio name; generated when omitted. */
  name?: string
  options: RadioOption[]
  value: string | null
  onValueChange: (value: string) => void
  disabled?: boolean
  /** 48 px rows for the till and other large-target surfaces. */
  size?: 'default' | 'large'
  className?: string
}

const MAX_OPTIONS = 5
const warned = new Set<string>()

// Development only, once per group: more than five options belong in a Select.
function warnManyOptions(key: string, count: number) {
  if (!import.meta.env.DEV || count <= MAX_OPTIONS || warned.has(key)) return
  warned.add(key)
  console.warn(`RadioGroup "${key}" has ${count} options. Use a Select for more than five.`)
}

// One of two to five options, shown as stacked rows. Native radios, so arrow
// keys move and select. The whole row is the target, 40 px (44 px on touch).
export function RadioGroup({ legend, name, options, value, onValueChange, disabled, size = 'default', className }: RadioGroupProps) {
  const generated = useId()
  const group = name ?? generated
  warnManyOptions(group, options.length)
  return (
    <fieldset disabled={disabled} className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <legend className="mb-1.5 text-xs font-semibold text-ws-ink-3">{legend}</legend>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <label
            key={option.value}
            className={cn(
              'flex cursor-pointer items-center gap-2.5 rounded-[8px] border-[1.5px] px-3 py-2 transition-colors duration-[120ms] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50',
              size === 'large' ? 'min-h-12' : 'min-h-10 touch:min-h-11',
              selected ? 'border-ws-ink bg-ws-sel' : 'border-ws-line-2 bg-ws-paper',
            )}
          >
            <input
              type="radio"
              name={group}
              value={option.value}
              checked={selected}
              disabled={option.disabled}
              onChange={() => onValueChange(option.value)}
              className="m-0 size-[18px] shrink-0 appearance-none rounded-full border-[1.5px] border-ws-line-control bg-ws-paper checked:border-ws-ink checked:bg-[radial-gradient(circle,var(--ws-ink)_4px,transparent_4.5px)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink "
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-ws-ink">{option.label}</span>
              {option.hint && <span className="block text-xs text-ws-ink-3">{option.hint}</span>}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}
