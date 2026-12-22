import { useState } from 'react'
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { TextField } from '@/components/fields'
import { FormDialog } from '@/components/FormDialog'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { text, type Messages, type Outcome } from '@/lib/forms'
import { refused } from '../refusals'
import { Said } from '../Section'
import { When } from '../values'
import { inviteOperator, listOperators, type Operator } from './api'
import { OperatorState } from './OperatorState'

// `/operadores`: who may enter this console. Whoever invites never sees the link nor chooses a password.

export const loader = ({ request }: LoaderFunctionArgs) => listOperators(request.signal)

const MESSAGES: Messages = {
  rules: { 'operator-exists': ['email', 'Ya hay un operador con ese correo. Búscalo en la lista: si está desactivado, ahí puedes volver a invitarlo.'] },
  fields: { name: 'Escribe su nombre, de hasta 120 letras.', email: 'Escribe un correo completo: sofia@ejemplo.com.' },
}

export async function action({ request }: ActionFunctionArgs): Promise<Outcome> {
  const form = await request.formData()
  const person = { name: text(form, 'name'), email: text(form, 'email') }
  try {
    await inviteOperator(person)
    return { ok: true, said: `Le enviamos un enlace a ${person.email}. Sirve una vez, durante 72 horas.` }
  } catch (error) {
    return refused(error, MESSAGES)
  }
}

const columns: Column<Operator>[] = [
  {
    header: 'Operador',
    cell: (operator) => (
      <span className="flex min-w-0 flex-col">
        <span>{operator.name}</span>
        <span className="text-xs font-normal wrap-anywhere text-muted-ink">{operator.email}</span>
      </span>
    ),
  },
  { header: 'Estado', cell: (operator) => <OperatorState state={operator.state} /> },
  { header: 'Última entrada', cell: (operator) => (operator.lastEnteredAt ? <When value={operator.lastEnteredAt} /> : 'Nunca') },
]

export function Component() {
  const operators = useLoaderData<typeof loader>()
  const [inviting, setInviting] = useState(false)
  const [said, setSaid] = useState<string>()
  return (
    <>
      <PageHeader
        title="Operadores"
        description="Las personas de Virtue que pueden entrar a esta consola. Todas pueden hacer lo mismo."
        actions={
          <Button
            onClick={() => {
              setSaid(undefined)
              setInviting(true)
            }}
          >
            Invitar
          </Button>
        }
      />
      <Said>{said}</Said>
      <DataList label="Operadores" rows={operators} columns={columns} rowKey={(operator) => operator.id} rowHref={(operator) => `/operadores/${operator.id}`} />
      {inviting && (
        <FormDialog
          title="Invitar a un operador"
          submitLabel="Enviar invitación"
          onClose={(done) => {
            setInviting(false)
            setSaid(done)
          }}
        >
          {(refusal) => (
            <>
              <p className="text-muted-ink">Le llega un enlace a su correo para crear su contraseña y vincular su teléfono. Después podrá ver y cambiar todo lo que tú puedes en esta consola.</p>
              <TextField name="name" label="Nombre" required maxLength={120} autoComplete="off" error={refusal?.fields.name} />
              <TextField name="email" type="email" label="Correo" required maxLength={254} autoComplete="off" error={refusal?.fields.email} />
            </>
          )}
        </FormDialog>
      )}
    </>
  )
}
