/**
 * A published operation result is {command, steps, output:{...}}; the command's
 * declared `output:` map lives under `output`. Flat outputs pass through.
 */
export function operationOutput(result: unknown): Record<string, unknown> {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return {}
  const record = result as Record<string, unknown>
  const nested = record.output
  if ('command' in record && nested && typeof nested === 'object' && !Array.isArray(nested)) return nested as Record<string, unknown>
  return record
}

const DECIMAL = /^-?\d+(\.\d+)?$/

/**
 * Computed total named by the line-entry layout's total_output. The Engine reports
 * exact decimals as strings ("745"); they are returned trimmed and unconverted so no
 * precision is lost before display. Numbers pass through when finite.
 */
export function operationTotal(result: unknown, totalOutput: string | undefined): number | string | undefined {
  const value = totalOutput ? operationOutput(result)[totalOutput] : undefined
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string' && DECIMAL.test(value.trim())) return value.trim()
  return undefined
}
