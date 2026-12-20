export interface PendingPublishedOperationIntent {
  operationRef: string
  idempotencyKey: string
  inputHash: string
}

const STORAGE_PREFIX = 'undakit.pending-published-operation:v1:'

function storageKey(identity: string): string {
  if (!identity.trim()) throw new TypeError('Published operation intent identity is required')
  return `${STORAGE_PREFIX}${encodeURIComponent(identity)}`
}

function stableJSON(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(stableJSON).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right))
  return `{${entries.map(([key, nested]) => `${JSON.stringify(key)}:${stableJSON(nested)}`).join(',')}}`
}

async function hashInput(value: unknown): Promise<string> {
  const encoded = new TextEncoder().encode(stableJSON(value))
  const digest = await crypto.subtle.digest('SHA-256', encoded)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function decodePending(value: string): PendingPublishedOperationIntent {
  const parsed: unknown = JSON.parse(value)
  if (!parsed || typeof parsed !== 'object') throw new TypeError('Saved operation intent is malformed; resolve it before starting another action')
  const item = parsed as Partial<PendingPublishedOperationIntent>
  if (typeof item.operationRef !== 'string' || !item.operationRef.trim() ||
    typeof item.idempotencyKey !== 'string' || !item.idempotencyKey.trim() ||
    typeof item.inputHash !== 'string' || !/^[a-f0-9]{64}$/.test(item.inputHash)) {
    throw new TypeError('Saved operation intent is malformed; resolve it before starting another action')
  }
  return { operationRef: item.operationRef, idempotencyKey: item.idempotencyKey, inputHash: item.inputHash }
}

export function readPendingPublishedOperationIntent(
  storage: Pick<Storage, 'getItem'>,
  identity: string,
): PendingPublishedOperationIntent | null {
  const saved = storage.getItem(storageKey(identity))
  return saved === null ? null : decodePending(saved)
}

export async function acquirePublishedOperationIntent(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  identity: string,
  operationRef: string,
  input: unknown,
  createKey: () => string = () => crypto.randomUUID(),
): Promise<{ intent: PendingPublishedOperationIntent; recovered: boolean }> {
  if (!operationRef.trim()) throw new TypeError('Published operation reference is required')
  const key = storageKey(identity)
  const inputHash = await hashInput(input)
  const savedValue = storage.getItem(key)
  if (savedValue !== null) {
    const saved = decodePending(savedValue)
    if (saved.operationRef !== operationRef || saved.inputHash !== inputHash) {
      throw new Error('Resolve the saved action before starting a different operation or changing its input')
    }
    return { intent: saved, recovered: true }
  }

  const intent = { operationRef, idempotencyKey: createKey(), inputHash }
  if (!intent.idempotencyKey.trim()) throw new TypeError('Idempotency key generator returned an empty key')
  storage.setItem(key, JSON.stringify(intent))
  return { intent, recovered: false }
}

export function clearPublishedOperationIntent(
  storage: Pick<Storage, 'getItem' | 'removeItem'>,
  identity: string,
  idempotencyKey?: string,
): void {
  const key = storageKey(identity)
  const savedValue = storage.getItem(key)
  if (savedValue === null) return
  if (idempotencyKey && decodePending(savedValue).idempotencyKey !== idempotencyKey) return
  storage.removeItem(key)
}
