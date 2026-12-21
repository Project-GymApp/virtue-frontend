import { useState } from 'react'
import { useLoaderData, type ActionFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { DataList, type Column } from '@/components/DataList'
import { TextAreaField, TextField } from '@/components/fields'
import { FormDialog } from '@/components/FormDialog'
import { RowOperation } from '@/components/RowOperation'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { optional, outcome, text } from '@/lib/forms'
import { allPaymentMethods, createPaymentMethod, setPaymentMethodActive, updatePaymentMethod, type PaymentMethod } from './api'

// `/ajustes/metodos-de-pago`: the ways the gym takes money, in the order the sale screens
// show them. Deactivated ones stay listed; nothing is deleted.

const WRITE = { all: ['payment_methods.write'] }
const MESSAGES = {
  rules: {
    'name-taken': ['name', 'Ya existe una forma de pago con ese nombre.'],
  },
  fields: {
    name: 'Escribe el nombre.',
    displayOrder: 'Escribe un número entero.',
  },
} as const

export const loader = () => allPaymentMethods()

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData()
  const id = text(form, 'id')
  const version = text(form, 'version')
  const fields = {
    name: text(form, 'name'),
    description: optional(form, 'description'),
    displayOrder: Number(text(form, 'displayOrder') || 0),
  }
  return outcome(() => {
    switch (form.get('intent')) {
      case 'create':
        return createPaymentMethod(fields)
      case 'update':
        return updatePaymentMethod(id, fields, version)
      default:
        return setPaymentMethodActive(id, form.get('intent') === 'activate', version)
    }
  }, MESSAGES)
}

function MethodDialog({ method, onClose }: { method: PaymentMethod | 'new'; onClose: () => void }) {
  const editing = method === 'new' ? undefined : method
  return (
    <FormDialog title={editing ? 'Editar forma de pago' : 'Nueva forma de pago'} submitLabel={editing ? 'Guardar' : 'Crear'} onClose={onClose}>
      {(refusal) => (
        <>
          <input type="hidden" name="intent" value={editing ? 'update' : 'create'} />
          {editing && <input type="hidden" name="id" value={editing.paymentMethodId} />}
          {editing && <input type="hidden" name="version" value={editing.version} />}
          <TextField name="name" label="Nombre" required maxLength={100} defaultValue={editing?.name} error={refusal?.fields.name} />
          <TextAreaField name="description" label="Descripción (opcional)" maxLength={500} defaultValue={editing?.description ?? ''} />
          <TextField
            name="displayOrder"
            label="Orden"
            type="number"
            inputMode="numeric"
            step={1}
            hint="Las de menor número aparecen primero al cobrar."
            defaultValue={editing?.displayOrder ?? 0}
            error={refusal?.fields.displayOrder}
          />
        </>
      )}
    </FormDialog>
  )
}

function columnsFor(edit: (id: string) => void): Column<PaymentMethod>[] {
  return [
    {
      header: 'Nombre',
      cell: (m) => <span className="font-medium">{m.name}</span>,
    },
    { header: 'Descripción', cell: (m) => m.description ?? '—' },
    { header: 'Orden', cell: (m) => m.displayOrder, figures: true },
    {
      header: 'Estado',
      cell: (m) => (m.status === 'ACTIVE' ? <StatusBadge tone="positive">Activa</StatusBadge> : <StatusBadge tone="neutral">Inactiva</StatusBadge>),
    },
    {
      header: 'Acciones',
      action: true,
      cell: (m) => (
        <span className="flex flex-wrap gap-2">
          <Action variant="outline" needs={WRITE} onClick={() => edit(m.paymentMethodId)}>
            Editar
          </Action>
          <RowOperation
            needs={WRITE}
            values={{
              intent: m.status === 'ACTIVE' ? 'deactivate' : 'activate',
              id: m.paymentMethodId,
              version: String(m.version),
            }}
          >
            {m.status === 'ACTIVE' ? 'Desactivar' : 'Reactivar'}
          </RowOperation>
        </span>
      ),
    },
  ]
}

export function Component() {
  const methods = useLoaderData<typeof loader>()
  const [editing, setEditing] = useState<string | null>(null)
  // The row as last loaded: after a 412 its new version is the one the next save answers to.
  const method = editing === 'new' ? 'new' : methods.find((m) => m.paymentMethodId === editing)

  const columns = columnsFor(setEditing)

  return (
    <>
      <PageHeader
        title="Formas de pago"
        description="Las formas activas se ofrecen al cobrar. Una desactivada deja de ofrecerse; los pagos ya hechos la conservan."
        actions={
          <Action needs={WRITE} onClick={() => setEditing('new')}>
            Nueva forma de pago
          </Action>
        }
      />
      {methods.length === 0 ? (
        <EmptyState title="Aún no hay formas de pago" text="Sin una forma de pago activa no se puede cobrar." />
      ) : (
        <DataList label="Formas de pago" rows={methods} columns={columns} rowKey={(m) => m.paymentMethodId} />
      )}
      {method && <MethodDialog method={method} onClose={() => setEditing(null)} />}
    </>
  )
}
