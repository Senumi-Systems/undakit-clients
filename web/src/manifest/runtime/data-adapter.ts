import type { ManifestResourceState } from './ManifestRenderer'
import { fetchDoctypes } from '@/lib/api/system'
import { fetchList } from '@/lib/api/resources'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'

export interface GeneratedResourceDescriptor {
  id: string
  doctype: string
  label: string
  fields: Array<{ name: string; label: string; type: 'text' | 'date' | 'status' | 'email' }>
}

export interface GeneratedDataAdapter {
  describe(): GeneratedResourceDescriptor[]
  load(resourceId: string): Promise<ManifestResourceState>
}

const fieldType = (type: string): GeneratedResourceDescriptor['fields'][number]['type'] => {
  if (/date|time/i.test(type)) return 'date'
  if (/email/i.test(type)) return 'email'
  if (/select|status|check/i.test(type)) return 'status'
  return 'text'
}

export const undakitStudioDataAdapter: GeneratedDataAdapter = {
  describe: () => [],
  load: async (resourceId) => {
    try {
      const doctypes = await fetchDoctypes()
      const doctype = doctypes.find((item) => item.name === resourceId || item.name.toLowerCase() === resourceId.toLowerCase())
      if (!doctype) return { kind: 'error', message: `Requested resource ${resourceId} is unavailable.` }
      if (isOwnerControlledDocType(doctype)) return { kind: 'error', message: `${doctype.name} is owner controlled and has no generic record-read path.` }
      const records = await fetchList(doctype.name, { limit: 50 })
      return { kind: 'normal', data: { data: records.data, meta: { total: records.meta.total, doctype: doctype.name, source: 'Undakit' } } }
    } catch (error) {
      return { kind: 'error', message: error instanceof Error ? error.message : 'Unable to load Undakit data' }
    }
  },
}

export async function describeUndakitResources(): Promise<GeneratedResourceDescriptor[]> {
  const doctypes = await fetchDoctypes()
  return doctypes.filter((item) => item.status !== 'Draft' && !isOwnerControlledDocType(item)).slice(0, 100).map((item) => ({
    id: item.name,
    doctype: item.name,
    label: item.name,
    fields: (item.fields ?? []).filter((field) => !field.hidden).slice(0, 30).map((field) => ({
      name: field.fieldname,
      label: field.label ?? field.fieldname,
      type: fieldType(field.fieldtype),
    })),
  }))
}
