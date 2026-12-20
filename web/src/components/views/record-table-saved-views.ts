import { createContext, useContext } from 'react'

export interface RecordTableSavedView {
  route: string
  label: string
}

/** Saved table views of the open list, offered as filter chips above the record table. */
export interface RecordTableSavedViews {
  views: RecordTableSavedView[]
  /** The applied view's route; empty for all records. */
  selectedRoute: string
  onSelect: (route: string) => void
}

export const RecordTableSavedViewsContext = createContext<RecordTableSavedViews | null>(null)

export function useRecordTableSavedViews(): RecordTableSavedViews | null {
  return useContext(RecordTableSavedViewsContext)
}
