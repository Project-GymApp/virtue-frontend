import { SelectField, TextField } from '@/components/fields'
import { FieldError } from '@/components/page'
import type { PersonField } from './api'

// The gym's own fields (US2-2): each active, shown field by its kind, in the gym's order, required
// ones marked. Names are `campo.{name}` so they never meet the client's own fields.

const fieldInputName = (field: PersonField) => `campo.${field.name}`

const labelOf = (field: PersonField) => (field.required ? `${field.label} (obligatorio)` : field.label)

interface Props {
  fields: PersonField[]
  values?: Record<string, string>
  errors?: Record<string, string>
  /** Editing an existing client: fields the gym made non-editable are read-only. */
  editing?: boolean
}

export function PersonFields({ fields, values = {}, errors = {}, editing = false }: Props) {
  return fields.map((field) => {
    const name = fieldInputName(field)
    const common = {
      name,
      label: labelOf(field),
      required: field.required,
      defaultValue: values[field.name] ?? '',
      error: errors[name],
      disabled: editing && !field.editable,
    }
    switch (field.type) {
      case 'SINGLE_CHOICE':
        return <SelectField key={field.fieldId} {...common} options={[['', 'Elige uno'], ...field.options.map((option) => [option, option] as const)]} />
      case 'BOOLEAN':
        return (
          <fieldset key={field.fieldId} className="flex flex-col gap-1.5" disabled={common.disabled} aria-describedby={common.error ? `campo-${name}-error` : undefined}>
            <legend className="text-sm font-medium">{common.label}</legend>
            <div className="flex gap-6">
              {[
                ['true', 'Sí'],
                ['false', 'No'],
              ].map(([value, text]) => (
                <label key={value} className="flex h-control items-center gap-2">
                  <input type="radio" name={name} value={value} required={field.required} defaultChecked={common.defaultValue === value} className="size-5 accent-pine" />
                  {text}
                </label>
              ))}
            </div>
            <FieldError id={`campo-${name}-error`} message={common.error} />
          </fieldset>
        )
      case 'NUMBER':
        return <TextField key={field.fieldId} {...common} type="number" inputMode="decimal" step="any" />
      case 'DATE':
        return <TextField key={field.fieldId} {...common} type="date" />
      default:
        return <TextField key={field.fieldId} {...common} type="text" />
    }
  })
}
