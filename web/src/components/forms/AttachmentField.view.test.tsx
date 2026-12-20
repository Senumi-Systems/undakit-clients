import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { makeField } from '@/lib/published-form'
import { AttachmentField } from './AttachmentField'

const base = { onChange: () => {}, disabled: false, label: 'Attachment', id: 'att' }

function render(fieldtype: 'Attach' | 'Attach Image' | 'Attach Audio', value: string | undefined, extra: { disabled?: boolean; accept?: string } = {}) {
  const field = makeField('file', fieldtype, { label: 'Attachment', accept: extra.accept })
  return renderToStaticMarkup(<AttachmentField {...base} field={field} value={value} disabled={extra.disabled ?? false} />)
}

describe('AttachmentField', () => {
  it.each([
    { name: 'empty image field shows the library Upload with image accept and one file', html: render('Attach Image', undefined), contains: ['Upload image', 'accept="image/*"', 'Choose files', 'JPG, PNG, GIF, or WebP'], absent: ['multiple=""'] },
    { name: 'empty file field with accept uses the field accept list', html: render('Attach', undefined, { accept: '.pdf,.docx' }), contains: ['accept=".pdf,.docx"', '.pdf,.docx'], absent: [] },
    { name: 'disabled empty field offers no picker', html: render('Attach', undefined, { disabled: true }), contains: ['Upload file'], absent: ['Choose files'] },
    { name: 'stored image shows a thumbnail, Replace and Remove, no picker', html: render('Attach Image', '/api/files/shop/photo.png'), contains: ['<img', 'alt="photo.png"', 'Replace', 'Remove'], absent: ['Choose files'] },
    { name: 'stored audio shows the player', html: render('Attach Audio', 'voice.mp3'), contains: ['<audio controls'], absent: ['Choose files'] },
    { name: 'stored PDF shows the inline preview', html: render('Attach', 'notes/receipt.pdf'), contains: ['<iframe', 'title="receipt.pdf"'], absent: ['Choose files'] },
  ])('$name', ({ html, contains, absent }) => {
    for (const text of contains) expect(html).toContain(text)
    for (const text of absent) expect(html).not.toContain(text)
  })
})
