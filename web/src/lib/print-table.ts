export interface PrintTableData {
  title: string
  subtitle: string
  columns: readonly string[]
  rows: readonly (readonly string[])[]
  chart?: { kind: 'bar' | 'line'; labels: readonly string[]; values: readonly number[]; before?: readonly (number | null)[] }
}

export interface PrintTableWindow {
  render: (data: PrintTableData) => void
  close: () => void
}

/** Opens a print tab synchronously from the user gesture, then fills it once data is ready. */
export function openPrintTableWindow(): PrintTableWindow | null {
  if (typeof window === 'undefined') return null
  const target = window.open('', '_blank')
  if (!target) return null
  target.opener = null
  target.document.open()
  target.document.write('<!doctype html><html lang="en"><meta charset="utf-8"><title>Preparing PDF</title><body style="font:16px Arial,sans-serif;padding:48px;color:#334155">Preparing your PDF…</body></html>')
  target.document.close()
  return {
    close: () => { target.close() },
    render(data) {
      const head = data.columns.map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join('')
      const body = data.rows.map((row) => `<tr>${data.columns.map((_column, index) => `<td>${escapeHtml(row[index] ?? '—')}</td>`).join('')}</tr>`).join('')
      const chart = data.chart ? chartSvg(data.chart) : ''
      target.document.open()
      target.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(data.title)}</title><style>
        @page{size:A4 landscape;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#243342;font:10pt Arial,Helvetica,sans-serif}
        header{border-top:5px solid #315b78;padding-top:18px;margin-bottom:25px}header p{margin:0 0 7px;color:#426b87;font-size:8pt;font-weight:700;letter-spacing:1.5px;text-transform:uppercase}
        h1{margin:0 0 8px;color:#1f3246;font:600 23pt Georgia,'Times New Roman',serif}header small{color:#657584;font-size:9pt}
        table{width:100%;border-collapse:collapse;table-layout:auto}thead{display:table-header-group}tr{break-inside:avoid}th{padding:9px 10px;border-bottom:1.5px solid #315b78;background:#f1f4f6;color:#31506a;text-align:left;font-size:8pt;font-weight:700}
        td{padding:8px 10px;border-bottom:1px solid #e3e8ed;vertical-align:top;line-height:1.4;overflow-wrap:anywhere}tbody tr:nth-child(even){background:#fafbfc}
        footer{margin-top:18px;padding-top:10px;border-top:1px solid #cbd5dd;color:#758391;font-size:8pt}
      </style></head><body><header><p>Report</p><h1>${escapeHtml(data.title)}</h1><small>${escapeHtml(data.subtitle)}</small></header>${chart}<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><footer>${String(data.rows.length)} rows · Generated from the current filtered results</footer></body></html>`)
      target.document.close()
      target.addEventListener('afterprint', () => { target.close() }, { once: true })
      target.focus()
      window.setTimeout(() => { if (!target.closed) target.print() }, 100)
    },
  }
}

function chartSvg(chart: NonNullable<PrintTableData['chart']>): string {
  const width = 920
  const height = 300
  const left = 52
  const right = 16
  const top = 12
  const bottom = 42
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const values = [...chart.values, ...(chart.before ?? []).filter((value): value is number => value !== null)]
  if (values.length === 0) return ''
  const minimum = Math.min(0, ...values)
  const maximum = Math.max(0, ...values)
  const span = maximum - minimum || 1
  const y = (value: number) => top + ((maximum - value) / span) * plotHeight
  const zeroY = y(0)
  const x = (index: number) => left + (chart.labels.length <= 1 ? plotWidth / 2 : (index / (chart.labels.length - 1)) * plotWidth)
  const grid = [0, 1, 2, 3].map((part) => {
    const level = minimum + (span * part) / 3
    const lineY = y(level)
    return `<line x1="${left}" y1="${lineY}" x2="${width - right}" y2="${lineY}" stroke="#e3e8ed"/><text x="${left - 8}" y="${lineY + 4}" text-anchor="end" fill="#718096" font-size="11">${level.toLocaleString(undefined, { maximumFractionDigits: 2 })}</text>`
  }).join('')
  const labelsStep = Math.max(1, Math.ceil(chart.labels.length / 12))
  const xLabels = chart.labels.map((label, index) => index % labelsStep === 0 || index === chart.labels.length - 1
    ? `<text x="${x(index)}" y="${height - 13}" text-anchor="middle" fill="#718096" font-size="10">${escapeHtml(label)}</text>` : '').join('')
  let marks = ''
  if (chart.kind === 'line') {
    const current = chart.values.map((value, index) => `${x(index)},${y(value)}`).join(' ')
    const previous = (chart.before ?? []).flatMap((value, index) => value === null ? [] : [`${x(index)},${y(value)}`]).join(' ')
    marks = `${previous ? `<polyline points="${previous}" fill="none" stroke="#9aa8b4" stroke-width="2" stroke-dasharray="6 5"/>` : ''}<polyline points="${current}" fill="none" stroke="#315b78" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
  } else {
    const slot = plotWidth / Math.max(1, chart.labels.length)
    const barWidth = Math.max(2, Math.min(20, slot * (chart.before ? 0.28 : 0.55)))
    marks = chart.values.map((value, index) => {
      const center = chart.labels.length <= 1 ? x(index) : left + (index + 0.5) * slot
      const currentY = y(value)
      const before = chart.before?.[index]
      const prior = before === null || before === undefined ? '' : `<rect x="${center - barWidth}" y="${Math.min(zeroY, y(before))}" width="${barWidth - 1}" height="${Math.max(1, Math.abs(zeroY - y(before)))}" fill="#aab6c0"/>`
      return `${prior}<rect x="${chart.before ? center + 1 : center - barWidth / 2}" y="${Math.min(zeroY, currentY)}" width="${barWidth}" height="${Math.max(1, Math.abs(zeroY - currentY))}" fill="#315b78"/>`
    }).join('')
  }
  const legend = chart.before?.some((value) => value !== null)
    ? '<g font-size="11" fill="#536575"><rect x="720" y="0" width="10" height="10" fill="#315b78"/><text x="736" y="9">Current period</text><rect x="824" y="0" width="10" height="10" fill="#aab6c0"/><text x="840" y="9">Previous</text></g>' : ''
  return `<section aria-label="Report chart" style="margin:20px 0 28px"><svg role="img" aria-label="${escapeHtml(chart.kind === 'line' ? 'Line chart' : 'Bar chart')} for ${escapeHtml(chart.labels.length + ' values')}" viewBox="0 0 ${width} ${height}" style="display:block;width:100%;height:auto;font-family:Arial,Helvetica,sans-serif">${legend}<g>${grid}<line x1="${left}" y1="${zeroY}" x2="${width - right}" y2="${zeroY}" stroke="#aab6c0"/>${marks}${xLabels}</g></svg></section>`
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}
