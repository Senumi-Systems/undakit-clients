import { useState } from 'react'
import { getSitePrefix } from '@/lib/basepath'
import { readSavedRecordViews, savedViewsKey, writeSavedRecordViews, type SavedRecordView } from './record-saved-views'

/** The saved views of one record type on this device. Writes go through localStorage; a failed write is reported to the caller. */
export function useSavedRecordViews(doctype: string) {
  const [, setVersion] = useState(0)
  const key = savedViewsKey(getSitePrefix(), doctype)
  // Each render reads storage again; a write bumps the version so the tabs show it. Reads are cheap and tolerant.
  const views = readSavedRecordViews(key)
  const replace = (next: SavedRecordView[]): boolean => {
    const saved = writeSavedRecordViews(key, next)
    if (saved) setVersion((current) => current + 1)
    return saved
  }
  return { views, replace }
}
