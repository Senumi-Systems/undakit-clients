import { readLocalValue, writeLocalValue } from './browser-storage'

// The Insights report the person last opened on this device. Blocked storage means nothing
// is remembered and the first report opens.
const KEY = 'undakit.insights.lastReport'

export function readLastReport(): string | null {
  return readLocalValue(KEY)
}

export function writeLastReport(name: string): void {
  writeLocalValue(KEY, name)
}
