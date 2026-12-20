// The highest config version seen in a reply. A higher one means the config changed, so the
// listeners (the schema cache) are told once. The first version seen is only the baseline.
let lastConfigVersion = 0
const configVersionListeners = new Set<() => void>()

export function onConfigVersionRaised(listener: () => void): () => void {
  configVersionListeners.add(listener)
  return () => configVersionListeners.delete(listener)
}

export function noteConfigVersion(json: unknown): void {
  const version = (json as { meta?: { config_version?: unknown } } | null)?.meta?.config_version
  if (typeof version !== 'number' || version <= lastConfigVersion) return
  const raised = lastConfigVersion > 0
  lastConfigVersion = version
  if (!raised) return
  for (const listener of configVersionListeners) listener()
}
