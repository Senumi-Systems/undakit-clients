import type { LineEntryLayout, PaymentOperationContract } from '@/generated/engine-v2'
import { UndakitApiError } from '@/lib/api/client'
import { exactDecimalText } from '@/lib/decimal-input'
import { exactCartTotal, saleNumberField, type CheckoutLine } from '@/lib/checkout'

/** One payment line as applied to the total: never the cash handed over. A manually recorded
 * mobile-money line also names the account paid to and the confirmation code the customer gave. */
export interface TenderPayment { method: string; amount: string; account?: string; code?: string; phone?: string; collectionMode?: 'manual' | 'stk' | 'link' }
type Json = Record<string, unknown>

const obj = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {})
const sum = (values: string[]) => exactCartTotal(values.map((rate) => ({ quantity: 1, rate })))
const minus = (left: string, right: string) => exactCartTotal([{ quantity: 1, rate: left }, { quantity: -1, rate: right }])
const sign = (value: string) => (value.startsWith('-') ? -1 : /[1-9]/.test(value) ? 1 : 0)

export function literalList(binding: string | undefined): string[] {
  const text = binding?.startsWith('literal:') ? binding.slice('literal:'.length) : binding ?? ''
  return text.split(',').map((value) => value.trim()).filter(Boolean)
}

/** View methods the operation's payment method enum accepts; the first accepted one when the view names none. */
export function tenderMethods(binding: string | undefined, schema: unknown, payment: PaymentOperationContract): string[] {
  const line = obj(obj(obj(obj(schema).properties)[payment.lines_field]).items)
  const accepted = obj(obj(line.properties).method).enum
  const allowed = Array.isArray(accepted) ? accepted.map(String) : []
  const configured = literalList(binding)
  if (!configured.length) return allowed.slice(0, 1)
  return allowed.length ? configured.filter((method) => allowed.includes(method)) : configured
}

/** The method name the operation's payment enum uses for money received outside the register. */
export const MANUAL_METHOD = 'Mobile Money'

/** Whether the published payment line can say which account was paid and that the payment was recorded by hand. */
export function manualPaymentSupported(schema: unknown, payment: PaymentOperationContract): boolean {
  const line = obj(obj(obj(obj(obj(schema).properties)[payment.lines_field]).items).properties)
  return 'payment_account' in line && 'verification' in line
}

export interface PaymentAccount { name: string; account_name?: string; account_type?: string; number?: string; account_reference?: string | null; enabled?: unknown; register?: string | null }

/** Where the customer pays: "Pay to Till 123456", plus the account reference a paybill needs. */
export function manualPaymentLabel(account: Pick<PaymentAccount, 'account_type' | 'number' | 'account_reference'>): string {
  const reference = account.account_reference ? `, account ${account.account_reference}` : ''
  return `Pay to ${[account.account_type, account.number].filter(Boolean).join(' ')}${reference}`
}

/** Enabled accounts for this register; an account with no register is used on every register. */
export function usableAccounts(rows: PaymentAccount[], register: string): PaymentAccount[] {
  return rows.filter((row) => (row.enabled === true || Number(row.enabled) === 1) && (!row.register || !register || row.register === register))
}

/** Values for `{input: "resource.field"}` taken from the first row of each named resource. */
export function tenderContext(context: Record<string, string> | undefined, resources: Record<string, { data?: unknown } | undefined>): Json {
  const out: Json = {}
  for (const [input, path] of Object.entries(context ?? {})) {
    const [resource, field] = path.split('.')
    const rows = obj(resources[resource]?.data).data
    const value = Array.isArray(rows) ? obj(rows[0])[field] : undefined
    if (value !== undefined && value !== null && value !== '') out[input] = value
  }
  return out
}

/** Round-up amounts of each note above `due`, smallest first. */
export function quickCashAmounts(due: string, notes: string[], limit = 3): string[] {
  const values = [due, ...notes].map(exactDecimalText)
  if (values.some((value) => value === null)) return []
  const scale = Math.max(...values.map((value) => (value as string).split('.')[1]?.length ?? 0))
  const units = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole + fraction.padEnd(scale, '0')) }
  const target = units(values[0] as string)
  const found = new Set<bigint>()
  for (const note of values.slice(1).map((value) => units(value as string))) {
    if (note <= 0n) continue
    const amount = ((target + note - 1n) / note) * note
    if (amount > target) found.add(amount)
  }
  return [...found].sort((a, b) => (a < b ? -1 : 1)).slice(0, limit).map((amount) => {
    const digits = amount.toString().padStart(scale + 1, '0')
    return sum([scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits])
  })
}

/** What the current entry applies to the balance and the change it leaves. */
export function tenderTotals(total: string, payments: TenderPayment[], entry: string | null) {
  const paid = sum(payments.map((line) => line.amount))
  const due = minus(total, paid)
  const tendered = entry && sign(entry) > 0 ? entry : '0'
  const over = minus(tendered, due)
  const applied = sign(over) >= 0 ? due : tendered
  return { paid, due, applied, change: sign(over) > 0 ? over : '0', covered: sign(due) > 0 ? sign(over) >= 0 : sign(due) === 0 && sign(total) > 0 }
}

/** The cash handed over: the amount applied to the total plus the change given back. */
export function cashTendered(applied: string, change: string): string {
  return sum([applied, change])
}

/** What is still owed after the tendered amount: the shortfall shown for cash short of the total. */
export function shortfall(due: string, tendered: string): string {
  return minus(due, tendered)
}

function typed(value: unknown, property: unknown): unknown {
  const type = obj(property).type
  return type === 'number' || type === 'integer' ? Number(value) : type === 'string' ? String(value) : value
}

/** The operation input: cart lines through `line_entry`, applied payment lines, and context values. */
export function tenderInput(args: {
  schema: unknown; lineEntry?: LineEntryLayout; payment: PaymentOperationContract
  items: CheckoutLine[]; payments: TenderPayment[]; context: Json; currency: string
  /** The open sale's reserved number, passed as sale_number when the schema takes it. */
  saleNumber?: string
}): Json {
  const { schema, lineEntry, payment, items, payments, context, currency, saleNumber } = args
  if (!lineEntry) throw new Error('This payment step needs an operation that publishes its line entry.')
  const total = exactCartTotal(items)
  if (minus(total, sum(payments.map((line) => line.amount))) !== '0') throw new Error('Payments must add up to the total.')
  const properties = obj(obj(schema).properties)
  const field = (name: string) => obj(obj(obj(properties[name]).items).properties)
  const lineFields = field(lineEntry.lines_path), paymentFields = field(payment.lines_field)
  const input: Json = {
    [lineEntry.lines_path]: items.map((item) => {
      const row = obj(item.row)
      const line: Json = {}
      for (const [target, source] of Object.entries(lineEntry.item_map)) line[target] = typed(row[source] ?? item[source], lineFields[target])
      line[lineEntry.quantity_field] = typed(item.quantity, lineFields[lineEntry.quantity_field])
      return line
    }),
    [payment.lines_field]: payments.map((line) => ({
      method: line.method,
      [payment.amount_field]: typed(line.amount, paymentFields[payment.amount_field]),
      [payment.currency_field]: currency,
      ...(line.account ? {
        payment_account: line.account,
        verification: line.collectionMode === 'stk' || line.collectionMode === 'link' ? 'provider_confirmed' : 'manually_recorded',
        ...(line.collectionMode === 'stk'
          ? { collection_mode: 'stk', contact: line.phone ?? '' }
          : line.collectionMode === 'link'
            ? { collection_mode: 'link' }
            : { confirmation_code: line.code ?? '' }),
      } : {}),
    })),
  }
  if (payment.currency_field in properties) input[payment.currency_field] = currency
  for (const [name, value] of Object.entries(context)) if (name in properties) input[name] = value
  Object.assign(input, saleNumberField(properties, saleNumber ?? ''))
  return input
}

/** Builds the unpaid Sale input used to obtain a durable Undakit Sale ID before mobile collection. */
export function pendingSaleInput(args: {
  schema: unknown; lineEntry: LineEntryLayout; items: CheckoutLine[]; context: Json; currency: string
}): Json {
  const { schema, lineEntry, items, context, currency } = args
  const properties = obj(obj(schema).properties)
  const itemProperties = obj(obj(obj(properties[lineEntry.lines_path]).items).properties)
  const input: Json = {
    [lineEntry.lines_path]: items.map((item) => {
      const row = obj(item.row)
      const line: Json = {}
      for (const [target, source] of Object.entries(lineEntry.item_map)) line[target] = typed(row[source] ?? item[source], itemProperties[target])
      line[lineEntry.quantity_field] = typed(item.quantity, itemProperties[lineEntry.quantity_field])
      return line
    }),
  }
  if ('currency' in properties) input.currency = currency
  for (const [name, value] of Object.entries(context)) if (name in properties) input[name] = value
  return input
}

/** Ref callback: brings a refusal into view on a small screen, clear of the fixed bottom bar. */
export const reveal = (node: HTMLElement | null) => node?.scrollIntoView?.({ block: 'nearest' })

/** Plain words for an Engine refusal; the cart is always kept. */
export function tenderFailureMessage(error: unknown): string {
  if (error instanceof UndakitApiError) {
    if (error.status === 403) return 'You do not have permission to complete this payment. Ask an administrator for access.'
    if (error.status === 409) return `${(error.message || 'This conflicted with another change').replace(/\.?$/, '.')} The cart is kept; try again.`
    if (error.status === 400 || error.status === 422) return error.message || 'Check the cart and payments, then try again.'
  }
  const detail = error instanceof Error ? error.message : 'The payment could not be completed.'
  return `${detail.replace(/\.$/, '')}. The result is not confirmed; try again, it will not be recorded twice.`
}
