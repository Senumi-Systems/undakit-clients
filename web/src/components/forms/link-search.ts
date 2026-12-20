import type { DocType } from '@/types/undakit'

export function linkPickerDisplayFields(doctype?: Pick<DocType, 'title_field' | 'search_fields'> & Partial<Pick<DocType, 'fields'>>): string[] {
  return [...new Set([
    'name',
    doctype?.title_field?.trim() || 'name',
    ...(doctype?.search_fields || '').split(',').map((field) => field.trim()).filter(Boolean),
    ...(doctype?.fields || [])
      .filter((field) => field.in_list_view && !field.hidden && !['Table', 'JSON', 'Password', 'Section Break', 'Column Break', 'Heading'].includes(field.fieldtype))
      .map((field) => field.fieldname),
  ])]
}

export function linkPickerSearchParams(term: string, fields: string[]) {
  return { limit: 10, fields, search: term }
}

