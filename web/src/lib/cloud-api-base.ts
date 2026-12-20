// A missing Cloud base URL keeps optional Cloud APIs on the UI's same origin,
// where the deployment proxy can route them only when an operator configured
// a Cloud service. Never infer the public Cloud origin from the browser host.
export function resolveCloudApiBase(configured?: string): string {
  return configured?.trim().replace(/\/+$/, '') || ''
}
