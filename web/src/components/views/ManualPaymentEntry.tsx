import { manualPaymentLabel, reveal, type PaymentAccount } from '@/lib/tender'
import { RadioGroup } from '@/components/ui/radio-group'
import { Input } from './StudioPrimitives'

/** Selects the receiving account, then either sends an STK prompt or records a payment already received. */
export default function ManualPaymentEntry({ accounts, account, code, phone, mode, disabled, error, onAccount, onCode, onPhone, onMode }: {
  accounts: PaymentAccount[]; account: string; code: string; phone: string; mode: 'manual' | 'stk' | 'link'; disabled: boolean; error?: string
  onAccount: (name: string) => void; onCode: (code: string) => void; onPhone: (phone: string) => void; onMode: (mode: 'manual' | 'stk' | 'link') => void
}) {
  return (
    <div className="space-y-3 rounded-md border p-3" data-testid="manual-payment">
      <fieldset className="space-y-2" disabled={disabled}>
        <legend className="text-sm font-medium">Mobile money collection</legend>
        <label className="flex min-h-12 items-center gap-2 text-sm">
          <input type="radio" name="mobile-money-collection" value="stk" checked={mode === 'stk'} onChange={() => onMode('stk')} />
          Prompt customer by phone (STK)
        </label>
        <label className="flex min-h-12 items-center gap-2 text-sm">
          <input type="radio" name="mobile-money-collection" value="manual" checked={mode === 'manual'} onChange={() => onMode('manual')} />
          Already paid, enter confirmation code
        </label>
        <label className="flex min-h-12 items-center gap-2 text-sm">
          <input type="radio" name="mobile-money-collection" value="link" checked={mode === 'link'} onChange={() => onMode('link')} />
          Create shareable payment link
        </label>
      </fieldset>
      {accounts.length === 1 ? (
        <p className="text-lg font-semibold">{manualPaymentLabel(accounts[0])}</p>
      ) : (
        <RadioGroup
          legend="Customer pays to"
          name="payment-account"
          value={account}
          onValueChange={onAccount}
          disabled={disabled}
          size="large"
          options={accounts.map((entry) => ({ value: entry.name, label: manualPaymentLabel(entry), hint: entry.account_name || undefined }))}
        />
      )}
      {mode === 'stk' ? (
        <div className="space-y-1">
          <label htmlFor="payment-payer-phone" className="text-sm font-medium">Customer phone number</label>
          <Input
            id="payment-payer-phone" value={phone} disabled={disabled} aria-invalid={Boolean(error) || undefined} aria-describedby="payment-payer-phone-hint"
            inputMode="tel" autoComplete="tel" placeholder="254712345678" enterKeyHint="done"
            className="h-14 text-lg"
            onChange={(event) => onPhone(event.target.value.replace(/[^0-9+]/g, ''))}
          />
          <p id="payment-payer-phone-hint" className="text-sm text-muted-foreground">We’ll send an M-Pesa prompt. The sale waits for payment confirmation.</p>
          {error && <p key={error} ref={reveal} role="alert" className="scroll-mb-28 text-base font-medium text-destructive">{error}</p>}
        </div>
      ) : mode === 'manual' ? (
        <div className="space-y-1">
          <label htmlFor="payment-confirmation-code" className="text-sm font-medium">Confirmation code</label>
          <Input
            id="payment-confirmation-code" value={code} disabled={disabled} aria-invalid={Boolean(error) || undefined} aria-describedby="payment-confirmation-hint"
            inputMode="text" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
            className="h-16 text-center font-mono text-2xl uppercase tracking-widest"
            onChange={(event) => onCode(event.target.value.replace(/\s+/g, '').toUpperCase())}
          />
          <p id="payment-confirmation-hint" className="text-sm text-muted-foreground">{code ? 'Check it matches the customer’s message.' : 'Enter the code from the customer’s payment message.'}</p>
          {error && <p key={error} ref={reveal} role="alert" className="scroll-mb-28 text-base font-medium text-destructive">{error}</p>}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Create a link for this Sale, then check payment status before completing it.</p>
      )}
    </div>
  )
}
