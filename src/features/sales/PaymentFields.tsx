import { TextAreaField, TextField } from '@/components/fields'
import type { PaymentMethod } from './api'

/** How it is paid: the gym's active methods, a reference and notes. The amount is never typed. */
export function PaymentFields({ methods, error }: { methods: PaymentMethod[]; error?: string }) {
  return (
    <>
      <fieldset className="flex flex-col gap-2" aria-describedby={error ? 'forma-de-pago-error' : undefined}>
        <legend className="mb-1 text-sm font-medium">Forma de pago</legend>
        <div className="flex flex-wrap gap-2">
          {methods.map((method, index) => (
            <label key={method.paymentMethodId} className="flex min-h-control items-center gap-2 rounded-md border border-line-strong px-3 has-checked:border-pine has-checked:bg-tint">
              <input type="radio" name="paymentMethodId" value={method.paymentMethodId} required defaultChecked={index === 0} />
              {method.name}
            </label>
          ))}
        </div>
        {error && (
          <p id="forma-de-pago-error" className="text-sm text-refusal-ink">
            {error}
          </p>
        )}
      </fieldset>
      <TextField name="reference" label="Referencia" hint="Número del comprobante del datáfono o de la transferencia." maxLength={60} />
      <TextAreaField name="notes" label="Notas" maxLength={2000} rows={2} />
    </>
  )
}

