/** Body of open_session. The amount field and the optional inputs follow the published operation schema. */
export function openingBody(options: {
  input: Record<string, unknown>
  amountField: string
  amountType?: string
  total: string
  /** Sent only when the schema takes opening_counts. */
  counts?: { value: string; quantity: number }[]
  /** Sent only when the schema takes opening_note and the cashier wrote one. */
  note?: string
}): Record<string, unknown> {
  const { input, amountField, amountType, total, counts, note } = options
  return {
    ...input,
    [amountField]: amountType === 'string' ? total : Number(total),
    ...(counts?.length ? { opening_counts: counts.map((line) => ({ denomination: Number(line.value), quantity: line.quantity })) } : {}),
    ...(note ? { opening_note: note } : {}),
  }
}
