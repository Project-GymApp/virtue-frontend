import { SelectField, TextField } from '@/components/fields'
import { FieldError } from '@/components/page'

export type AnswerType = 'TEXT' | 'NUMBER' | 'DATE' | 'BOOLEAN' | 'SINGLE_CHOICE'

interface Props {
  type: AnswerType
  options: string[] | null
  name: string
  label: string
  required?: boolean
  defaultValue?: string
  error?: string
  disabled?: boolean
}

export function AnswerField({ type, options, ...field }: Props) {
  switch (type) {
    case 'SINGLE_CHOICE':
      return <SelectField {...field} options={[['', 'Elige uno'], ...(options ?? []).map((option) => [option, option] as const)]} />
    case 'BOOLEAN':
      return (
        <fieldset className="flex flex-col gap-1.5" disabled={field.disabled} aria-describedby={field.error ? `campo-${field.name}-error` : undefined}>
          <legend className="text-sm font-medium">{field.label}</legend>
          <div className="flex gap-6">
            {[
              ['true', 'Sí'],
              ['false', 'No'],
            ].map(([value, text]) => (
              <label key={value} className="flex h-control items-center gap-2">
                <input type="radio" name={field.name} value={value} required={field.required} defaultChecked={field.defaultValue === value} className="size-5 accent-pine" />
                {text}
              </label>
            ))}
          </div>
          <FieldError id={`campo-${field.name}-error`} message={field.error} />
        </fieldset>
      )
    case 'NUMBER':
      return <TextField {...field} type="number" inputMode="decimal" step="any" />
    case 'DATE':
      return <TextField {...field} type="date" />
    default:
      return <TextField {...field} type="text" />
  }
}
