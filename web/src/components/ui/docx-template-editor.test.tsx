// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocxTemplateEditor, type DocxBlock } from './docx-template-editor'

const fields = [{ fieldname: 'requester', label: 'Requester' }]
const initial: DocxBlock[] = [{ type: 'title', text: 'Service request' }, { type: 'paragraph', text: 'Requester: ' }]
afterEach(cleanup)

describe('Word document block editor', () => {
  it('inserts a selected DocType field into the active block', () => {
    const change = vi.fn()
    render(<DocxTemplateEditor blocks={initial} fields={fields} onChange={change} />)
    const editor = screen.getByRole('textbox', { name: 'Word block 1 content' })
    fireEvent.focus(editor)
    fireEvent.click(screen.getByRole('button', { name: 'Requester' }))
    expect(change).toHaveBeenCalledWith([{ type: 'title', text: '{{ .doc.requester }}Service request' }, initial[1]])
  })

  it('adds a block with the selected style', () => {
    const change = vi.fn()
    render(<DocxTemplateEditor blocks={initial} fields={fields} onChange={change} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add quote' }))
    expect(change).toHaveBeenLastCalledWith([...initial, { type: 'quote', text: '' }])
  })

  it('moves a layout block without changing its text', () => {
    const change = vi.fn()
    render(<DocxTemplateEditor blocks={initial} fields={fields} onChange={change} />)
    const moveButton = screen.getAllByRole('button', { name: 'Move up' }).find((button) => !button.hasAttribute('disabled'))
    expect(moveButton).toBeDefined()
    if (moveButton) fireEvent.click(moveButton)
    expect(change).toHaveBeenCalledWith([initial[1], initial[0]])
  })
})
