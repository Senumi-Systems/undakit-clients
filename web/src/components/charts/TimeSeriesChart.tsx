import { Card, CardContent, CardHeader, CardTitle } from '@/components/views/StudioPrimitives'
import { FrankenChart } from './FrankenChart'
import { formatChartCategory } from '@/lib/formatters'

interface TimeSeriesChartProps {
  title: string
  data: { bucket: string; value: number }[]
  loading?: boolean
  error?: string
  height?: number
  bare?: boolean
}

/** Line chart card. `bare` drops the Card and its header so a caller that frames the chart supplies the title. */
export function TimeSeriesChart({ title, data, loading, error, height = 300, bare = false }: TimeSeriesChartProps) {
  if (bare) {
    if (error) return <p className="text-sm text-destructive">{error}</p>
    if (loading) return <div aria-busy="true" className="uk-placeholder h-[300px] w-full" aria-label="Loading chart" />
    if (!data?.length) return <div className="flex items-center justify-center rounded-lg border-2 border-dashed text-sm text-muted-foreground" style={{ height }}>No data yet</div>
    return <FrankenChart type="line" categories={data.map((item) => formatChartCategory(item.bucket, 'bucket'))} series={[{ name: 'Value', data: data.map((item) => item.value), type: 'line' }]} height={height} />
  }
  if (error) return <Card><CardHeader><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent><p className="text-sm text-destructive">{error}</p></CardContent></Card>
  if (loading) return <Card aria-busy="true"><CardHeader><div className="uk-placeholder h-4 w-32" aria-label="Loading chart" /></CardHeader><CardContent><div className="uk-placeholder h-[300px] w-full" /></CardContent></Card>
  if (!data?.length) return <Card><CardHeader><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent><div className="flex items-center justify-center rounded-lg border-2 border-dashed text-sm text-muted-foreground" style={{ height }}>No data yet</div></CardContent></Card>
  return <Card><CardHeader><CardTitle className="text-sm font-medium">{title}</CardTitle></CardHeader><CardContent><FrankenChart type="line" categories={data.map((item) => formatChartCategory(item.bucket, 'bucket'))} series={[{ name: 'Value', data: data.map((item) => item.value), type: 'line' }]} height={height} /></CardContent></Card>
}
