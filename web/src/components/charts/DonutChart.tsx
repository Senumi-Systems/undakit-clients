import { Card, CardContent, CardHeader, CardTitle } from '@/components/views/StudioPrimitives'
import { FrankenChart } from './FrankenChart'

interface DonutChartProps {
  title: string
  data: { name: string; value: number }[]
  loading?: boolean
  error?: string
  height?: number
}

export function DonutChart({ title, data, loading, error, height = 300 }: DonutChartProps) {
  if (error) return <Card><CardHeader><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent><p className="text-sm text-destructive">{error}</p></CardContent></Card>
  if (loading) return <Card aria-busy="true"><CardHeader><div className="uk-placeholder h-4 w-32" aria-label="Loading chart" /></CardHeader><CardContent><div className="uk-placeholder h-[300px] w-full" /></CardContent></Card>
  if (!data?.length) return <Card><CardHeader><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent><div className="flex items-center justify-center rounded-lg border-2 border-dashed text-sm text-muted-foreground" style={{ height }}>No data yet</div></CardContent></Card>
  return <Card><CardHeader><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent><FrankenChart type="donut" categories={data.map((item) => item.name)} series={[{ name: 'Value', data: data.map((item) => item.value), type: 'bar' }]} height={height} /></CardContent></Card>
}
