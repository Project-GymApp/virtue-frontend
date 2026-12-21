import { TextField } from '@/components/fields'

/** The six digits the phone shows. */
export function CodeField({ error, hint }: { error?: string; hint?: string }) {
  return (
    <TextField
      name="code"
      label="Código de tu teléfono"
      required
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      className="figures tracking-[0.2em]"
      hint={hint}
      error={error}
    />
  )
}
