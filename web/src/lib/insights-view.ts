import { create } from 'zustand'

// What the Insights page is showing: the report, its range and Compare. The page records it as it changes, and the
// shell's Ask Assistant reads it when it opens, so an answer is about the numbers on screen. Only the report's own route
// carries it: on any other page, or for another report, the view is not used.

export interface InsightsView {
  /** The dashboard's name, as its route names it. */
  report: string
  /** The range choice: today, last_7_days, last_3_months and so on. */
  range: string
  compare: boolean
}

interface InsightsViewState {
  view: InsightsView | null
  setView: (view: InsightsView) => void
}

export const useInsightsViewStore = create<InsightsViewState>()((set) => ({
  view: null,
  setView: (view) => { set({ view }); },
}))

const REPORT_ROUTE = /\/workspace\/insights\/([^/?#]+)/

/**
 * The path Ask Assistant is told it is on. On a report's route it carries the range and Compare the page shows, as query
 * parameters: the Engine reads the path it is given, so the answer knows the period.
 */
export function pathWithInsightsView(pathname: string | undefined, view: InsightsView | null = useInsightsViewStore.getState().view): string | undefined {
  if (pathname === undefined) return undefined
  const report = REPORT_ROUTE.exec(pathname)?.[1]
  if (report === undefined || report !== view?.report) return pathname
  const base = pathname.split('?')[0] ?? pathname
  return `${base}?range=${view.range}&compare=${view.compare ? 'on' : 'off'}`
}
