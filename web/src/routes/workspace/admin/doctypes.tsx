import { PageHeader } from '@/components/layout/PageFrame'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { doctypesQueryKey, fetchDoctypes, deleteDoctype } from '@/lib/api/system'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Plus, Edit, Trash2, FileText } from 'lucide-react'
import { useState } from 'react'
import { toast } from '@/components/ui/toast'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { humanizeIdentifier, moduleDisplayLabel } from '@/components/layout/module-navigation'

export default function AdminDoctypesPage() {
  return (
    <div className="undakit-page-frame undakit-page-frame--wide">
      <PageHeader eyebrow="Administrator" title="Tables" description="Manage the tables and columns people use in this workspace." actions={<Link to="/workspace/admin/doctypes/new">
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            New table
          </Button>
        </Link>} />
      <DocTypeTable />
    </div>
  )
}

function DocTypeTable() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: doctypesQueryKey(),
    queryFn: fetchDoctypes,
    staleTime: 5 * 60_000,
  })

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div className="border border-dashed rounded-lg p-12 text-center">
        <p className="text-destructive font-medium">Could not load tables</p>
        <p className="text-sm text-muted-foreground mt-1">{(error as Error).message}</p>
        <Button variant="outline" className="mt-4" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="border-2 border-dashed rounded-lg p-12 text-center">
        <FileText className="h-12 w-12 mx-auto text-muted-foreground/40" />
        <h3 className="text-lg font-semibold mt-4">No tables yet</h3>
        <p className="text-muted-foreground mt-1">
          Start with a table to give your workspace a useful place for records.
        </p>
        <Link to="/workspace/admin/doctypes/new">
          <Button className="mt-4">
            <Plus className="h-4 w-4 mr-2" />
            Create your first table
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="border rounded-lg">
      {/* Desktop table */}
      <Table className="hidden @min-[640px]/settings:table">
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead>Table</TableHead>
            <TableHead>Area</TableHead>
            <TableHead>Columns</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Approval</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((dt) => (
            <DoctypeRow key={dt.name} dt={dt} onDeleted={() => refetch()} />
          ))}
        </TableBody>
      </Table>
      {/* Mobile card layout */}
      <div className="@min-[640px]/settings:hidden divide-y">
        {data.map((dt) => (
          <DoctypeCard key={dt.name} dt={dt} onDeleted={() => refetch()} />
        ))}
      </div>
    </div>
  )
}

function DoctypeRow({ dt, onDeleted }: { dt: any; onDeleted: () => void }) {
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const handleDelete = async () => {
    setConfirmDelete(true)
  }

  const handleConfirmDelete = async () => {
    setDeleting(true)
    setConfirmDelete(false)
    try {
      await deleteDoctype(dt.name)
      onDeleted()
    } catch (e) {
      toast.show({ message: (e as Error).message })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <TableRow>
      <TableCell className="font-medium">{humanizeIdentifier(dt.label || dt.name)}</TableCell>
      <TableCell className="text-muted-foreground">{moduleDisplayLabel(dt.module)}</TableCell>
      <TableCell>
        <Badge tone="neutral" dot={false}>
          {dt.fields?.length || 0} columns
        </Badge>
      </TableCell>
      <TableCell>
        {dt.status === 'Active' ? (
          <Badge tone="success">Active</Badge>
        ) : (
          <Badge tone="warning">Draft</Badge>
        )}
      </TableCell>
      <TableCell>
        {dt.is_submittable ? (
          <Badge tone="success">
            Enabled
          </Badge>
        ) : (
          <span className="text-muted-foreground text-sm">—</span>
        )}
      </TableCell>
      <TableCell className="text-right">
        <Link to="/workspace/admin/doctypes/$name" params={{ name: dt.name }}>
          <Button id={`doctype-edit-${dt.name}`} variant="ghost" size="sm" aria-label={`Edit ${humanizeIdentifier(dt.label || dt.name)}`} title="Edit table">
            <Edit className="h-4 w-4" />
          </Button>
        </Link>
        <Button variant="ghost" size="sm" onClick={handleDelete} disabled={deleting} aria-label={`Remove ${humanizeIdentifier(dt.label || dt.name)}`} title="Remove table">
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      </TableCell>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Remove table"
        description={<>Remove “{humanizeIdentifier(dt.label || dt.name)}” from this workspace? Its existing records will remain in storage.</>}
        confirmLabel="Remove table"
        variant="destructive"
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </TableRow>
  )
}

function DoctypeCard({ dt, onDeleted }: { dt: any; onDeleted: () => void }) {
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const handleDelete = async () => {
    setConfirmDelete(true)
  }

  const handleConfirmDelete = async () => {
    setDeleting(true)
    setConfirmDelete(false)
    try {
      await deleteDoctype(dt.name)
      onDeleted()
    } catch (e) {
      toast.show({ message: (e as Error).message })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="p-4 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-medium">{humanizeIdentifier(dt.label || dt.name)}</span>
        <div className="flex items-center gap-1">
          <Link to="/workspace/admin/doctypes/$name" params={{ name: dt.name }}>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit ${humanizeIdentifier(dt.label || dt.name)}`} title="Edit table"><Edit className="h-4 w-4" /></Button>
          </Link>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleDelete} disabled={deleting} aria-label={`Remove ${humanizeIdentifier(dt.label || dt.name)}`} title="Remove table">
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>{moduleDisplayLabel(dt.module)}</span>
        <span>·</span>
        <Badge tone="neutral" dot={false}>
          {dt.fields?.length || 0} columns
        </Badge>
      </div>
      <div className="flex items-center gap-2">
        {dt.status === 'Active' ? (
          <Badge tone="success">Active</Badge>
        ) : (
          <Badge tone="warning">Draft</Badge>
        )}
        {dt.is_submittable && (
          <Badge tone="success">
            Approval flow
          </Badge>
        )}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Remove table"
        description={<>Remove “{humanizeIdentifier(dt.label || dt.name)}” from this workspace? Its existing records will remain in storage.</>}
        confirmLabel="Remove table"
        variant="destructive"
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </div>
  )
}
