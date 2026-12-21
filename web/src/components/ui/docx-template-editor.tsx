import { useRef, useState } from 'react'
import type { Field } from '@/types/undakit'
import { Button } from './button'
import { Card } from './card'
import { Label } from './label'
import { SelectField } from './select-field'
import { Textarea } from './textarea'
import { Cluster, Stack } from './stack'

export type DocxBlockType = 'title' | 'heading' | 'paragraph' | 'field' | 'quote' | 'divider'
export interface DocxBlock { type: DocxBlockType; text: string }
const BLOCK_OPTIONS: { value: DocxBlockType; label: string }[] = [
  { value: 'title', label: 'Title' },
  { value: 'heading', label: 'Heading' },
  { value: 'paragraph', label: 'Paragraph' },
  { value: 'field', label: 'Label and value' },
  { value: 'quote', label: 'Quote' },
  { value: 'divider', label: 'Divider' },
]
function isBlockType(value: string): value is DocxBlockType {
  return BLOCK_OPTIONS.some((option) => option.value === value)
}

export function DocxTemplateEditor({ blocks, fields, onChange }: Readonly<{ blocks: DocxBlock[]; fields: readonly Pick<Field, 'fieldname' | 'label'>[]; onChange: (next: DocxBlock[]) => void }>) {
  const [selected, setSelected] = useState(0)
  const [keys, setKeys] = useState(() => blocks.map(() => crypto.randomUUID()))
  const activeRef = useRef<HTMLTextAreaElement | null>(null)

  const add = (type: DocxBlockType) => {
    onChange([...blocks, { type, text: '' }])
    setKeys([...keys, crypto.randomUUID()])
    setSelected(blocks.length)
  }
  const update = (index: number, next: DocxBlock) => {
    onChange(blocks.map((block, at) => at === index ? next : block))
  }
  const move = (index: number, offset: number) => {
    const target = index + offset
    if (target < 0 || target >= blocks.length) return
    const next = [...blocks]
    ;[next[index], next[target]] = [next[target], next[index]]
    const nextKeys = [...keys]
    ;[nextKeys[index], nextKeys[target]] = [nextKeys[target], nextKeys[index]]
    onChange(next)
    setKeys(nextKeys)
    setSelected(target)
  }
  const remove = (index: number) => {
    onChange(blocks.filter((_block, at) => at !== index))
    setKeys(keys.filter((_key, at) => at !== index))
    setSelected(Math.max(0, Math.min(index, blocks.length - 2)))
  }
  const insert = (fieldname: string) => {
    if (selected < 0 || selected >= blocks.length) return
    const block = blocks[selected]
    const editor = activeRef.current
    if (block.type === 'divider' || !editor) return
    const token = `{{ .doc.${fieldname} }}`
    const cursor = editor.selectionStart + token.length
    const nextText = `${block.text.slice(0, editor.selectionStart)}${token}${block.text.slice(editor.selectionEnd)}`
    update(selected, { ...block, text: nextText })
    requestAnimationFrame(() => {
      editor.focus()
      editor.setSelectionRange(cursor, cursor)
    })
  }

  return (
    <Stack className="gap-3" aria-label="Word document blocks">
      <Cluster>
        <Button type="button" size="sm" variant="outline" disabled={blocks.length >= 100} onClick={() => { add('title') }}>Add title</Button>
        <Button type="button" size="sm" variant="outline" disabled={blocks.length >= 100} onClick={() => { add('heading') }}>Add heading</Button>
        <Button type="button" size="sm" variant="outline" disabled={blocks.length >= 100} onClick={() => { add('paragraph') }}>Add paragraph</Button>
        <Button type="button" size="sm" variant="outline" disabled={blocks.length >= 100} onClick={() => { add('field') }}>Add record field</Button>
        <Button type="button" size="sm" variant="outline" disabled={blocks.length >= 100} onClick={() => { add('quote') }}>Add quote</Button>
        <Button type="button" size="sm" variant="outline" disabled={blocks.length >= 100} onClick={() => { add('divider') }}>Add divider</Button>
      </Cluster>
      <Cluster aria-label="Insert record field" className="gap-1.5">
        {fields.map((field) => <Button key={field.fieldname} type="button" size="sm" variant="outline" disabled={blocks[selected]?.type === 'divider'} onClick={() => { insert(field.fieldname) }}>{field.label || field.fieldname}</Button>)}
      </Cluster>
      {blocks.map((block, index) => (
        <Card key={keys[index]} size="sm" className="space-y-2 p-3">
          <Cluster className="justify-between">
            <Label htmlFor={`word-block-${keys[index]}`}>{block.type === 'title' ? 'Title' : `${block.type[0].toUpperCase()}${block.type.slice(1)} ${String(index + 1)}`}</Label>
            <Cluster className="gap-1">
              <Button type="button" size="sm" variant="ghost" disabled={index === 0} onClick={() => { move(index, -1) }}>Move up</Button>
              <Button type="button" size="sm" variant="ghost" disabled={index === blocks.length - 1} onClick={() => { move(index, 1) }}>Move down</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { remove(index) }}>Remove</Button>
            </Cluster>
          </Cluster>
          <Label htmlFor={`word-block-style-${keys[index]}`}>Block style</Label>
          <SelectField id={`word-block-style-${keys[index]}`} aria-label={`Block style ${String(index + 1)}`} options={BLOCK_OPTIONS} value={block.type} onChange={(event) => { if (isBlockType(event.target.value)) update(index, { ...block, type: event.target.value }) }} />
          {block.type !== 'divider' && <Textarea ref={index === selected ? activeRef : undefined} id={`word-block-${keys[index]}`} aria-label={`Word block ${String(index + 1)} content`} value={block.text} onFocus={() => { setSelected(index) }} onChange={(event) => { update(index, { ...block, text: event.target.value }) }} className="min-h-20 font-mono text-sm" spellCheck={false} />}
        </Card>
      ))}
    </Stack>
  )
}
