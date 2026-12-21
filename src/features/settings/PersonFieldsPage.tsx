import { useState } from 'react'
import { useLoaderData, type ActionFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { CheckboxField, SelectField, TextAreaField, TextField } from '@/components/fields'
import { FormDialog } from '@/components/FormDialog'
import { RowOperation } from '@/components/RowOperation'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import type { FieldType, PersonField } from '@/features/clients/api'
import { outcome, text } from '@/lib/forms'
import { allPersonFields, createPersonField, setPersonFieldActive, updatePersonField } from './api'

// `/ajustes/campos`: what the gym records about each person beyond the standard data. A
// field's internal name, type and options are fixed once created; a deactivated field keeps the
// answers already recorded.

const WRITE = { all: ['user_fields.write'] }

const TYPES: Record<FieldType, string> = {
  TEXT: 'Texto',
  NUMBER: 'Número',
  DATE: 'Fecha',
  BOOLEAN: 'Sí o no',
  SINGLE_CHOICE: 'Una opción de una lista',
}

const MESSAGES = {
  rules: {
    'field-name-taken': ['name', 'Ya existe un campo con ese nombre interno.'],
  },
  fields: {
    name: 'Empieza con una letra y usa solo letras sin tilde, números o guion bajo.',
    label: 'Escribe cómo se llama el campo en las fichas.',
    options: 'Escribe al menos una opción, una por línea.',
    displayOrder: 'Escribe un número entero.',
  },
} as const

export const loader = () => allPersonFields()

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData()
  const id = text(form, 'id')
  const changes = {
    label: text(form, 'label'),
    required: form.get('required') === 'si',
    visible: form.get('visible') === 'si',
    editable: form.get('editable') === 'si',
    displayOrder: Number(text(form, 'displayOrder') || 0),
  }
  return outcome(() => {
    switch (form.get('intent')) {
      case 'create': {
        const type = text(form, 'type') as FieldType
        const options =
          type === 'SINGLE_CHOICE'
            ? text(form, 'options')
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean)
            : []
        return createPersonField({
          ...changes,
          name: text(form, 'name'),
          type,
          options,
        })
      }
      case 'update':
        return updatePersonField(id, changes)
      default:
        return setPersonFieldActive(id, form.get('intent') === 'activate')
    }
  }, MESSAGES)
}

function FieldDialog({ field, onClose }: { field: PersonField | 'new'; onClose: () => void }) {
  const editing = field === 'new' ? undefined : field
  const [type, setType] = useState<FieldType>(editing?.type ?? 'TEXT')
  return (
    <FormDialog title={editing ? `Editar «${editing.label}»` : 'Nuevo campo'} submitLabel={editing ? 'Guardar' : 'Crear'} onClose={onClose}>
      {(refusal) => (
        <>
          <input type="hidden" name="intent" value={editing ? 'update' : 'create'} />
          {editing && <input type="hidden" name="id" value={editing.fieldId} />}
          <TextField name="label" label="Etiqueta" required maxLength={100} hint="Como aparece en las fichas." defaultValue={editing?.label} error={refusal?.fields.label} />
          {editing ? (
            <p className="text-sm text-muted-ink">
              Nombre interno <code>{editing.name}</code> · {TYPES[editing.type]}
              {editing.options.length > 0 && `: ${editing.options.join(', ')}`}. No cambian una vez creado.
            </p>
          ) : (
            <>
              <TextField
                name="name"
                label="Nombre interno"
                required
                maxLength={60}
                pattern="[a-zA-Z][a-zA-Z0-9_]*"
                hint="Sin espacios ni tildes, por ejemplo tipo_sangre. No cambia una vez creado."
                error={refusal?.fields.name}
              />
              <SelectField name="type" label="Tipo" value={type} onChange={(event) => setType(event.target.value as FieldType)} options={Object.entries(TYPES)} />
              {type === 'SINGLE_CHOICE' && <TextAreaField name="options" label="Opciones" required hint="Una por línea." rows={4} error={refusal?.fields.options} />}
            </>
          )}
          <CheckboxField name="required" label="Obligatorio" hint="No se puede registrar un cliente sin responderlo." defaultChecked={editing?.required ?? false} />
          <CheckboxField name="visible" label="Visible en las fichas" defaultChecked={editing?.visible ?? true} />
          <CheckboxField name="editable" label="Se puede cambiar después" defaultChecked={editing?.editable ?? true} />
          <TextField name="displayOrder" label="Orden" type="number" inputMode="numeric" step={1} defaultValue={editing?.displayOrder ?? 0} error={refusal?.fields.displayOrder} />
        </>
      )}
    </FormDialog>
  )
}

function columnsFor(edit: (row: PersonField) => void): Column<PersonField>[] {
  return [
    {
      header: 'Campo',
      cell: (f) => <span className="font-medium">{f.label}</span>,
    },
    { header: 'Tipo', cell: (f) => TYPES[f.type] },
    {
      header: 'Obligatorio',
      cell: (f) => (f.required ? 'Obligatorio' : 'Opcional'),
    },
    {
      header: 'Estado',
      cell: (f) => (f.status === 'ACTIVE' ? <StatusBadge tone="positive">Activo</StatusBadge> : <StatusBadge tone="neutral">Inactivo</StatusBadge>),
    },
    {
      header: 'Acciones',
      action: true,
      cell: (f) => (
        <span className="flex flex-wrap gap-2">
          <Action variant="outline" needs={WRITE} onClick={() => edit(f)}>
            Editar
          </Action>
          <RowOperation
            needs={WRITE}
            values={{
              intent: f.status === 'ACTIVE' ? 'deactivate' : 'activate',
              id: f.fieldId,
            }}
          >
            {f.status === 'ACTIVE' ? 'Desactivar' : 'Reactivar'}
          </RowOperation>
        </span>
      ),
    },
  ]
}

export function Component() {
  const fields = useLoaderData<typeof loader>()
  const [editing, setEditing] = useState<PersonField | 'new' | null>(null)

  const columns = columnsFor(setEditing)

  return (
    <>
      <PageHeader
        title="Campos de las fichas"
        description="Datos que el gimnasio registra de cada persona además de los básicos. Un campo desactivado conserva las respuestas ya guardadas."
        actions={
          <Action needs={WRITE} onClick={() => setEditing('new')}>
            Nuevo campo
          </Action>
        }
      />
      {fields.length === 0 ? (
        <EmptyState title="Aún no hay campos propios" text="Las fichas muestran solo los datos básicos." />
      ) : (
        <DataList label="Campos de las fichas" rows={fields} columns={columns} rowKey={(f) => f.fieldId} />
      )}
      {editing && <FieldDialog field={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
