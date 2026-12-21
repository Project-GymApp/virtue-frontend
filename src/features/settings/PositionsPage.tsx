import { useState } from 'react'
import { useLoaderData, type ActionFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { TextAreaField, TextField } from '@/components/fields'
import { FormDialog } from '@/components/FormDialog'
import { RowOperation } from '@/components/RowOperation'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { optional, outcome, text } from '@/lib/forms'
import { createPosition, positions, setPositionActive, updatePosition, type Position } from './api'

// `/ajustes/cargos`: the gym's job titles. A deactivated one cannot be given to anyone new;
// those who hold it keep it.

const WRITE = { all: ['positions.write'] }
const MESSAGES = {
  rules: {
    'position-name-taken': ['name', 'Ya existe un cargo con ese nombre.'],
  },
  fields: { name: 'Escribe el nombre.' },
} as const

export const loader = () => positions()

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData()
  const id = text(form, 'id')
  const fields = {
    name: text(form, 'name'),
    description: optional(form, 'description'),
    department: optional(form, 'department'),
  }
  return outcome(() => {
    switch (form.get('intent')) {
      case 'create':
        return createPosition(fields)
      case 'update':
        return updatePosition(id, fields)
      default:
        return setPositionActive(id, form.get('intent') === 'activate')
    }
  }, MESSAGES)
}

function PositionDialog({ position, onClose }: { position: Position | 'new'; onClose: () => void }) {
  const editing = position === 'new' ? undefined : position
  return (
    <FormDialog title={editing ? 'Editar cargo' : 'Nuevo cargo'} submitLabel={editing ? 'Guardar' : 'Crear'} onClose={onClose}>
      {(refusal) => (
        <>
          <input type="hidden" name="intent" value={editing ? 'update' : 'create'} />
          {editing && <input type="hidden" name="id" value={editing.positionId} />}
          <TextField name="name" label="Nombre" required maxLength={100} defaultValue={editing?.name} error={refusal?.fields.name} />
          <TextField name="department" label="Área (opcional)" maxLength={100} defaultValue={editing?.department ?? ''} />
          <TextAreaField name="description" label="Descripción (opcional)" maxLength={500} defaultValue={editing?.description ?? ''} />
        </>
      )}
    </FormDialog>
  )
}

function columnsFor(edit: (row: Position) => void): Column<Position>[] {
  return [
    {
      header: 'Cargo',
      cell: (p) => <span className="font-medium">{p.name}</span>,
    },
    { header: 'Área', cell: (p) => p.department ?? '—' },
    {
      header: 'Estado',
      cell: (p) => (p.status === 'ACTIVE' ? <StatusBadge tone="positive">Activo</StatusBadge> : <StatusBadge tone="neutral">Inactivo</StatusBadge>),
    },
    {
      header: 'Acciones',
      action: true,
      cell: (p) => (
        <span className="flex flex-wrap gap-2">
          <Action variant="outline" needs={WRITE} onClick={() => edit(p)}>
            Editar
          </Action>
          <RowOperation
            needs={WRITE}
            values={{
              intent: p.status === 'ACTIVE' ? 'deactivate' : 'activate',
              id: p.positionId,
            }}
          >
            {p.status === 'ACTIVE' ? 'Desactivar' : 'Reactivar'}
          </RowOperation>
        </span>
      ),
    },
  ]
}

export function Component() {
  const list = useLoaderData<typeof loader>()
  const [editing, setEditing] = useState<Position | 'new' | null>(null)

  const columns = columnsFor(setEditing)

  return (
    <>
      <PageHeader
        title="Cargos"
        description="Un cargo desactivado ya no se puede asignar; quienes lo tienen lo conservan."
        actions={
          <Action needs={WRITE} onClick={() => setEditing('new')}>
            Nuevo cargo
          </Action>
        }
      />
      {list.length === 0 ? (
        <EmptyState title="Aún no hay cargos" text="Cada empleado se registra con un cargo." />
      ) : (
        <DataList label="Cargos" rows={list} columns={columns} rowKey={(p) => p.positionId} />
      )}
      {editing && <PositionDialog position={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
