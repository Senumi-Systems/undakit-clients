// The API layer reports every successful record write here. The app registers
// one listener (see query-client.ts) that marks cached records stale, so the
// API layer does not depend on the query library.
let listener: (() => void) | null = null

export function onRecordsWritten(next: (() => void) | null): void {
  listener = next
}

export function recordsWritten(): void {
  listener?.()
}
