import { useQuery } from '@tanstack/react-query'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { useNavigate } from '@tanstack/react-router'
import { fetchList } from '@/lib/api/resources'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/views/StudioPrimitives'
import { ChevronRight, LinkIcon } from 'lucide-react'
import type { ReferenceInfo } from '@/types/undakit'

interface RelatedDocsProps {
  doctype: string
  name: string
}

function RelatedList({ reference, docName }: { reference: ReferenceInfo; docName: string }) {
  const navigate = useNavigate()

  const schemaQuery = useQuery(doctypeSchemaQuery(reference.doctype))

  const titleField = schemaQuery.data?.doctype?.title_field || 'name'

  const listQuery = useQuery({
    queryKey: ['resource', reference.doctype, 'related', docName],
    queryFn: () =>
      fetchList(reference.doctype, {
        limit: 5,
        fields: ['name', titleField],
        filters: JSON.stringify([[reference.fieldname, '=', docName]]),
      }),
    staleTime: 15_000,
  })

  const docs = listQuery.data?.data ?? []
  const total = listQuery.data?.meta?.total ?? 0

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <LinkIcon className="h-4 w-4 text-muted-foreground" />
          {reference.doctype}s
          {listQuery.isLoading ? (
            <span className="uk-placeholder h-4 w-8" aria-label="Loading related records" />
          ) : (
            <span className="text-muted-foreground">({total})</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 pt-0">
        {listQuery.isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <span key={i} className="uk-placeholder h-6 w-full" />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No {reference.doctype.toLowerCase()}s yet.</p>
        ) : (
          docs.map((doc) => (
            <button
              key={doc.name}
              type="button"
              className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-sm transition-colors hover:bg-muted"
              onClick={() =>
                navigate({
                  to: '/workspace/$doctype/$name',
                  params: { doctype: reference.doctype, name: doc.name },
                })
              }
            >
              <span>
                <span className="font-mono text-xs">{doc.name}</span>
                <span className="ml-2 text-muted-foreground">
                  {String(doc[titleField] ?? '')}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          ))
        )}
      </CardContent>
    </Card>
  )
}

export function RelatedDocs({ doctype, name }: RelatedDocsProps) {
  const schemaQuery = useQuery(doctypeSchemaQuery(doctype))

  const refs: ReferenceInfo[] = schemaQuery.data?.referenced_by ?? []

  if (schemaQuery.data?.doctype?.module_access === 'published' || schemaQuery.data?.doctype?.module_owner_id) {
    return <div className="mt-8 rounded-lg border border-dashed p-4 text-sm text-muted-foreground" role="status">Related records for this module are available through its authorized published views.</div>
  }

  if (refs.length === 0) return null

  return (
    <div className="mt-8 space-y-4">
      <h3 className="text-lg font-semibold">Related Documents</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {refs.map((ref) => (
          <RelatedList key={ref.doctype + ref.fieldname} reference={ref} docName={name} />
        ))}
      </div>
    </div>
  )
}
