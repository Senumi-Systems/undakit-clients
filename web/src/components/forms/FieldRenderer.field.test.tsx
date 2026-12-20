// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { makeField } from '@/lib/published-form'
import { fetchUserDirectory, fetchUserDirectoryByNames } from '@/lib/api/system'
import { FieldRenderer } from './FieldRenderer'
import { buildDefaultFormData } from './form-runtime'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))
vi.mock('@/lib/api/system', () => ({
  fetchUserDirectory: vi.fn(),
  fetchUserDirectoryByNames: vi.fn(),
}))

afterEach(cleanup)

describe('FieldRenderer uses the library Field', () => {
  it.each([
    ['required', { reqd: true }, 'Note (required)'],
    ['optional', {}, 'Note (optional)'],
  ])('marks a %s field in words after the label', (_, extra, name) => {
    render(<FieldRenderer field={makeField('note', 'Data', { label: 'Note', ...extra })} value="" onChange={() => undefined} disabled={false} />)
    expect(screen.getByLabelText(name)).toBeTruthy()
  })

  it('links the error to the control and marks it invalid', () => {
    render(<FieldRenderer field={makeField('note', 'Data', { label: 'Note', reqd: true })} value="" onChange={() => undefined} disabled={false} error="Enter a note." />)
    const input = screen.getByLabelText('Note (required)')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const describedBy = input.getAttribute('aria-describedby') ?? ''
    expect(describedBy.split(' ').map((id) => document.getElementById(id)?.textContent)).toContain('Enter a note.')
  })

  it('shows a constraint message only once the field was touched', () => {
    const field = makeField('code', 'Data', { label: 'Code', constraints: [{ type: 'min_length', value: 5, message: 'Enter at least 5 characters.' }] } as never)
    const { rerender } = render(<FieldRenderer field={field} value="ab" onChange={() => undefined} disabled={false} touched={false} />)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.querySelector('[data-slot="field"] .text-ws-red')).toBeNull()
    rerender(<FieldRenderer field={field} value="ab" onChange={() => undefined} disabled={false} touched />)
    expect(document.querySelector('[data-slot="field"] .text-ws-red')).not.toBeNull()
  })

  it('offers an enabled None for an optional choice and no prompt option', () => {
    render(<FieldRenderer field={makeField('stage', 'Select', { label: 'Stage', options: 'Open\nClosed' })} value="" onChange={() => undefined} disabled={false} />)
    fireEvent.click(screen.getByRole('combobox', { name: /^Stage/ }))
    const none = screen.getByRole('option', { name: 'None' }) as HTMLButtonElement
    expect(none.disabled).toBe(false)
    expect(screen.getAllByRole('option').some((option) => (option as HTMLButtonElement).disabled)).toBe(false)
  })

  it('starts a required choice on its first real option', () => {
    const field = makeField('stage', 'Select', { label: 'Stage', reqd: true, options: 'Open\nClosed' })
    expect(buildDefaultFormData([field]).stage).toBe('Open')
    render(<FieldRenderer field={field} value="" onChange={() => undefined} disabled={false} />)
    expect(screen.queryByRole('option', { name: 'None' })).toBeNull()
    expect(screen.getByLabelText('Stage (required)').textContent).toBe('Open')
  })

  it('keeps the selected requester label using the exact user name', async () => {
    const user = { name: 'usr_service_request_admin', full_name: 'Administrator', email: 'admin@example.test' }
    vi.mocked(fetchUserDirectory).mockResolvedValue([user])
    vi.mocked(fetchUserDirectoryByNames).mockResolvedValue([user])
    let value = ''
    const onChange = (_field: string, next: string) => { value = next; rerenderField() }
    let rerenderField: () => void = () => {}
    const renderField = () => render(<FieldRenderer field={makeField('requester', 'User', { label: 'Requester', reqd: true })} value={value} onChange={onChange} disabled={false} />)
    const view = renderField()
    rerenderField = () => { view.rerender(<FieldRenderer field={makeField('requester', 'User', { label: 'Requester', reqd: true })} value={value} onChange={onChange} disabled={false} />) }

    const input = screen.getByRole('combobox', { name: /Requester/ })
    fireEvent.focus(input)
    await waitFor(() => expect(fetchUserDirectory).toHaveBeenCalled())
    fireEvent.change(input, { target: { value: 'admin' } })
    const option = await screen.findByRole('option')
    fireEvent.click(option)

    await waitFor(() => expect(fetchUserDirectoryByNames).toHaveBeenCalledWith([user.name]))
    await waitFor(() => expect((screen.getByRole('combobox', { name: /Requester/ }) as HTMLInputElement).value).toBe('Administrator'))
    expect(value).toBe(user.name)
  })
})
