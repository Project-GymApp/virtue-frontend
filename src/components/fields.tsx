import { useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { FieldError } from '@/components/page'
import { cn } from '@/lib/utils'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  name: string
  label: string
  hint?: string
  error?: string
  /** Beside the label, on its right: a link such as "¿La olvidaste?". */
  aside?: ReactNode
}

const control = 'h-control w-full min-w-0 rounded-md border border-line-strong bg-surface px-3 text-ink aria-invalid:border-refusal-ink'

function useIds(name: string, id: string | undefined, hint?: string, error?: string) {
  const fieldId = id ?? `campo-${name}`
  const describedBy = [hint && `${fieldId}-ayuda`, error && `${fieldId}-error`].filter(Boolean).join(' ') || undefined
  return { fieldId, describedBy }
}

function Frame({ fieldId, label, hint, error, aside, children }: { fieldId: string; label: string; hint?: string; error?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={fieldId} className="text-sm font-medium">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {hint && (
        <p id={`${fieldId}-ayuda`} className="text-sm text-muted-ink">
          {hint}
        </p>
      )}
      <FieldError id={`${fieldId}-error`} message={error} />
    </div>
  )
}

/** A labelled input; a refusal naming it shows under it and the input points at it (research R-806). */
export function TextField({ label, hint, error, aside, id, className, ...input }: FieldProps) {
  const { fieldId, describedBy } = useIds(input.name, id, hint, error)
  return (
    <Frame fieldId={fieldId} label={label} hint={hint} error={error} aside={aside}>
      <input id={fieldId} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn(control, className)} {...input} />
    </Frame>
  )
}

/** A password with a "Mostrar" switch, so a long one can be checked before sending. */
export function PasswordField({ label, hint, error, aside, id, className, ...input }: Omit<FieldProps, 'type'>) {
  const { fieldId, describedBy } = useIds(input.name, id, hint, error)
  const [shown, setShown] = useState(false)
  return (
    <Frame fieldId={fieldId} label={label} hint={hint} error={error} aside={aside}>
      <div className={cn(control, 'flex items-center gap-1 pr-1 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pine', className)} aria-invalid={error ? true : undefined}>
        <input
          id={fieldId}
          type={shown ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="h-full min-w-0 flex-1 bg-transparent outline-none"
          {...input}
        />
        <button
          type="button"
          aria-pressed={shown}
          aria-controls={fieldId}
          onClick={() => setShown(!shown)}
          className="h-9 cursor-pointer rounded-sm px-2.5 text-sm text-muted-ink hover:bg-table-head"
        >
          {shown ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
    </Frame>
  )
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  name: string
  label: string
  hint?: string
  error?: string
  /** [value, label] pairs; the first may be an empty value meaning "none". */
  options: readonly (readonly [string, string])[]
}

export function SelectField({ label, hint, error, id, className, options, ...select }: SelectProps) {
  const { fieldId, describedBy } = useIds(select.name, id, hint, error)
  return (
    <Frame fieldId={fieldId} label={label} hint={hint} error={error}>
      <select id={fieldId} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn(control, className)} {...select}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </Frame>
  )
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  name: string
  label: string
  hint?: string
  error?: string
}

export function TextAreaField({ label, hint, error, id, className, ...area }: TextAreaProps) {
  const { fieldId, describedBy } = useIds(area.name, id, hint, error)
  return (
    <Frame fieldId={fieldId} label={label} hint={hint} error={error}>
      <textarea
        id={fieldId}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(control, 'h-auto py-2', className)}
        {...area}
      />
    </Frame>
  )
}

/** A yes/no choice, its label beside the box. */
export function CheckboxField({ label, hint, id, ...input }: Omit<FieldProps, 'type' | 'error' | 'aside'>) {
  const fieldId = id ?? `campo-${input.name}`
  return (
    <div className="flex items-start gap-3">
      <input id={fieldId} type="checkbox" value="si" aria-describedby={hint ? `${fieldId}-ayuda` : undefined} className="mt-1 size-5 accent-pine" {...input} />
      <div className="flex flex-col">
        <label htmlFor={fieldId} className="font-medium">
          {label}
        </label>
        {hint && (
          <p id={`${fieldId}-ayuda`} className="text-sm text-muted-ink">
            {hint}
          </p>
        )}
      </div>
    </div>
  )
}

/** A refusal about the whole form, above its button. */
export function FormMessage({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm text-refusal-ink">
      {message}
    </p>
  )
}
