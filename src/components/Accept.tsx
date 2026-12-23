import type { ReactNode } from 'react'
import { CheckboxField } from '@/components/fields'
import { FieldError } from '@/components/page'

export function Accept({ name, label, ticked, error, onTick, children }: { name: string; label: string; ticked: boolean; error?: string; onTick: (ticked: boolean) => void; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <CheckboxField
        name={name}
        checked={ticked}
        onChange={(event) => onTick(event.target.checked)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `campo-${name}-error` : undefined}
        label={label}
      />
      {children}
      <FieldError id={`campo-${name}-error`} message={error} />
    </div>
  )
}
