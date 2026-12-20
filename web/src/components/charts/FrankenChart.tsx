import { useEffect, useRef, useState } from 'react'
import { formatCurrency } from '@/lib/site-settings'
import { formatDisplayNumber } from '@/lib/formatters'

export type FrankenChartKind = 'line' | 'bar' | 'area' | 'donut' | 'combo'

export interface FrankenChartSeries {
  name: string
  data: Array<number | null>
  type?: 'line' | 'bar' | 'area'
}

interface FrankenChartProps {
  type: FrankenChartKind
  categories?: string[]
  series: FrankenChartSeries[]
  height?: number
  horizontal?: boolean
  stacked?: boolean
  showLegend?: boolean
  showGrid?: boolean
  valueFormat?: 'number' | 'currency' | 'percent'
  currency?: string
}

function chartColors() {
  if (typeof window === 'undefined') return []
  const root = getComputedStyle(document.documentElement)
  return [1, 2, 3, 4, 5].map((index) => root.getPropertyValue('--undakit-chart-' + index).trim()).filter(Boolean)
}

function chartFontFamily() {
  if (typeof window === 'undefined') return 'inherit'
  const root = getComputedStyle(document.documentElement)
  return root.getPropertyValue('--font-sans').trim() || getComputedStyle(document.body).fontFamily || 'inherit'
}

export function donutChartValues(series: FrankenChartSeries[]): number[] {
  return (series[0]?.data ?? []).map((value) => typeof value === 'number' && Number.isFinite(value) ? value : 0)
}

export function FrankenChart({ type, categories = [], series, height = 260, horizontal = false, stacked = false, showLegend = true, showGrid = true, valueFormat = 'number', currency = 'KES' }: FrankenChartProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [chartError, setChartError] = useState(false)
  const [retry, setRetry] = useState(0)
  const chartKey = JSON.stringify({ type, categories, series, height, horizontal, stacked, showLegend, showGrid })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    host.replaceChildren()
    setChartError(false)
    let disposed = false
    let formatterFrame = 0
    let formatterAttempts = 0
    const renderChart = async () => {
      try {
        await import('franken-ui/js/core.iife')
        await import('franken-ui/js/chart.iife')
        if (disposed) return
        const chart = document.createElement('uk-chart')
        chart.className = 'uk-chart h-full w-full'
        chart.style.display = 'block'
        chart.style.fontFamily = chartFontFamily()
        const fontFamily = chartFontFamily()
        const options = {
        chart: {
          type: type === 'donut' ? 'donut' : type === 'combo' ? 'line' : type,
          height,
          fontFamily,
          stacked,
          toolbar: { show: false },
          zoom: { enabled: false },
          background: 'transparent',
          animations: { enabled: false },
        },
        responsive: [{
          breakpoint: 640,
          options: {
            chart: { height: Math.min(height, 240) },
            legend: { fontSize: '11px', itemMargin: { horizontal: 8, vertical: 3 } },
            xaxis: { labels: { rotate: categories.length > 3 ? -35 : 0, maxHeight: categories.length > 3 ? 64 : 32 } },
          },
        }],
        colors: chartColors(),
        series: type === 'donut' ? donutChartValues(series) : series,
        labels: type === 'donut' ? categories : undefined,
        plotOptions: {
          bar: { horizontal, borderRadius: 5, borderRadiusApplication: 'end', columnWidth: '52%', distributed: type === 'donut' },
          pie: { donut: { size: '68%' } },
        },
        dataLabels: { enabled: false },
        stroke: { curve: 'smooth', width: type === 'bar' ? 0 : type === 'combo' ? series.map((item) => item.type === 'bar' ? 0 : 2) : 2, lineCap: 'round' },
        markers: { size: type === 'line' || type === 'area' || type === 'combo' ? 0 : undefined, hover: { size: 5, sizeOffset: 2 } },
        fill: { opacity: type === 'area' ? 0.2 : 1, type: type === 'area' ? 'solid' : 'solid' },
        grid: { show: showGrid, borderColor: 'var(--border)', strokeDashArray: 4, padding: { top: 8, left: 12, right: 12, bottom: 4 } },
        xaxis: { categories, labels: { rotate: 0, trim: true, hideOverlappingLabels: true, maxHeight: 44, style: { colors: 'var(--muted-foreground)', fontSize: '11px', fontFamily } }, axisBorder: { show: false }, axisTicks: { show: false }, crosshairs: { show: false } },
        yaxis: { forceNiceScale: true, labels: { minWidth: 36, style: { colors: 'var(--muted-foreground)', fontSize: '11px', fontFamily } } },
        legend: { show: showLegend, position: 'bottom', fontSize: '12px', fontFamily, offsetY: 3, itemMargin: { horizontal: 12, vertical: 4 }, labels: { colors: 'var(--muted-foreground)' }, markers: { width: 9, height: 9, radius: 3 } },
        tooltip: { theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light', shared: type !== 'donut', intersect: false, fillSeriesColor: false, marker: { show: true }, style: { fontSize: '12px', fontFamily } },
        theme: { mode: document.documentElement.classList.contains('dark') ? 'dark' : 'light' },
        }
        const payload = document.createElement('script')
        payload.type = 'application/json'
        payload.textContent = JSON.stringify(options)
        chart.appendChild(payload)
        host.appendChild(chart)

        // Franken's JSON chart API cannot serialize formatter functions. Apply the
        // formatter after its custom element has created the underlying Apex chart.
        const applyTooltipFormatter = () => {
          if (disposed) return
          const apexChart = (chart as HTMLElement & { _apexCharts?: { updateOptions: (options: unknown) => void } })._apexCharts
          if (apexChart) {
            apexChart.updateOptions({ tooltip: { y: { formatter: (value: number) => formatChartValue(value, valueFormat, currency) } } })
            return
          }
          if (formatterAttempts++ >= 60) {
            setChartError(true)
            return
          }
          formatterFrame = requestAnimationFrame(applyTooltipFormatter)
        }
        formatterFrame = requestAnimationFrame(applyTooltipFormatter)
      } catch {
        if (!disposed) setChartError(true)
      }
    }
    void renderChart()
    return () => {
      disposed = true
      cancelAnimationFrame(formatterFrame)
      host.replaceChildren()
    }
  }, [chartKey, retry, valueFormat, currency])

  if (chartError) return <div className="flex items-center justify-center gap-3 rounded-lg border border-destructive/40 p-6 text-sm text-muted-foreground" role="alert"><span>Chart could not be loaded.</span><button type="button" className="uk-button uk-button-default uk-button-small" onClick={() => setRetry((value) => value + 1)}>Try again</button></div>
  return <div ref={hostRef} className="undakit-franken-chart uk-chart-container w-full min-w-0 overflow-hidden rounded-lg border-0 bg-transparent" style={{ height }} role="img" aria-label="Data chart" />
}

function formatChartValue(value: number, format = 'number', currency = 'KES'): string {
  if (!Number.isFinite(value)) return '—'
  if (format === 'currency') return formatCurrency(value, currency)
  if (format === 'percent') return value.toFixed(1) + '%'
  return formatDisplayNumber(value, { maximumFractionDigits: 1 })
}
