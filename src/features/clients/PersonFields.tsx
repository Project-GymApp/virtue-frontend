import { AnswerField } from '@/components/AnswerField'
import type { PersonField } from './api'

interface Props {
  fields: PersonField[]
  values?: Record<string, string>
  errors?: Record<string, string>
  editing?: boolean
}

export function PersonFields({ fields, values = {}, errors = {}, editing = false }: Props) {
  return fields.map((field) => {
    const name = `campo.${field.name}`
    return (
      <AnswerField
        key={field.fieldId}
        type={field.type}
        options={field.options}
        name={name}
        label={field.required ? `${field.label} (obligatorio)` : field.label}
        required={field.required}
        defaultValue={values[field.name] ?? ''}
        error={errors[name]}
        disabled={editing && !field.editable}
      />
    )
  })
}
