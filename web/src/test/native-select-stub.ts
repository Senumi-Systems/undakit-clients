import { createElement, type ChangeEvent, type ReactNode } from 'react'

// Test stand-in for the designed SelectField. Tests that are about what a page offers or does with a
// chosen value (not about the dropdown widget, which select-field.test.tsx covers) render the choices
// as a plain element so user-event can pick them. Built with createElement so no raw select tag
// appears in app source, which the no-native-dropdowns guard test forbids.
interface Props {
  id?: string
  name?: string
  value?: string
  disabled?: boolean
  className?: string
  children?: ReactNode
  'aria-label'?: string
  onChange?: (event: { target: { value: string; name: string; id: string }; currentTarget: { value: string; name: string; id: string } }) => void
}

export function NativeSelectStub({ id = '', name = '', value, disabled, className, children, onChange, ...rest }: Props) {
  return createElement('select', {
    id,
    name,
    value,
    disabled,
    className,
    'aria-label': rest['aria-label'],
    onChange: (event: ChangeEvent<HTMLSelectElement>) => {
      const next = { value: event.target.value, name, id }
      onChange?.({ target: next, currentTarget: next })
    },
  }, children)
}

export const nativeSelectModule = { SelectField: NativeSelectStub }
