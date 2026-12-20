import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, GitBranch, Loader2 } from 'lucide-react'
import { fetchSystemGraph } from '@/lib/api/system'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function DocTypeContext({ doctype }: { doctype: string }) {
  const graph = useQuery({ queryKey: ['doctype-context', doctype], queryFn: fetchSystemGraph, staleTime: 5 * 60_000 })
  const context = useMemo(() => {
    const target = `doctype:${doctype}`
    const nodes = new Map((graph.data?.nodes ?? []).map((node) => [node.id, node]))
    return (graph.data?.edges ?? [])
      .filter((edge) => edge.from === target || edge.to === target)
      .map((edge) => ({ edge, other: nodes.get(edge.from === target ? edge.to : edge.from) }))
      .filter((entry) => entry.other)
  }, [doctype, graph.data])

  return <section aria-label="DocType context">
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><GitBranch className="h-4 w-4 text-brand" />DocType context</CardTitle><CardDescription>Relationships, workflows, and policy links for this DocType.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        {graph.isLoading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading DocType context…</p>}
        {graph.isError && <p className="text-sm text-destructive">Unable to load model context.</p>}
        {!graph.isLoading && !graph.isError && context.length === 0 && <p className="text-sm text-muted-foreground">No relationships or workflows are declared for this DocType.</p>}
        {context.map(({ edge, other }) => other && <div key={`${edge.from}:${edge.to}:${edge.relation}:${edge.via || ''}`} className="rounded-md border p-3 text-sm"><div className="flex items-center gap-2"><span className="font-medium">{edge.from === `doctype:${doctype}` ? doctype : other.label}</span><Badge variant="secondary" className="gap-1"><ArrowRight className="h-3 w-3" />{edge.relation}</Badge><span className="text-muted-foreground">{edge.from === `doctype:${doctype}` ? other.label : doctype}</span></div>{edge.via && <p className="mt-1 text-xs text-muted-foreground">Via {edge.via}</p>}<p className="mt-1 text-xs text-muted-foreground">{other.detail}</p></div>)}
      </CardContent>
    </Card>
  </section>
}
