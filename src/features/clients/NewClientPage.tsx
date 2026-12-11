import { Link, redirect, useActionData, useLoaderData, type ActionFunctionArgs } from 'react-router'
import { PageHeader } from '@/components/page'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useWorkingBranch } from '@/shell/gymContext'
import { findClients, personFields, registerClient, type ClientSummary } from './api'
import { ClientForm } from './ClientForm'
import { fieldRefusal, formValues, newClientBody } from './form'

// `/clientes/nuevo` (US2-2, US2-3).

export const loader = async () => ({ fields: await personFields() })

type Result = FormRefusal & { existing?: Pick<ClientSummary, 'clientId' | 'displayName'> }

/** The client People says is already registered: by the document typed, else by the email. */
async function existingClient(document: string, email: string) {
  for (const text of [document, email].filter(Boolean)) {
    const found = (await findClients({ text }).catch(() => null))?.items[0]
    if (found) return found
  }
  return undefined
}

export async function action({ request }: ActionFunctionArgs): Promise<Result | Response> {
  const fields = await personFields()
  const values = formValues(await request.formData(), fields)
  try {
    const { data } = await registerClient(newClientBody(values) as Parameters<typeof registerClient>[0])
    return redirect(`/clientes/${data.clientId}`)
  } catch (error) {
    if (error instanceof Refusal && error.type === 'profile-already-exists') {
      const existing = await existingClient(values.own.documentNumber, values.own.email)
      return existing
        ? { fields: {}, existing: { clientId: existing.clientId, displayName: existing.displayName } }
        : { fields: { documentNumber: 'Ya hay un cliente con este documento o este correo.' } }
    }
    if (error instanceof Refusal && error.status === 422) {
      // A gym field may have been switched off meanwhile: the list reloads, what was typed stays.
      return fieldRefusal(error.detail, fields) ?? { fields: {}, form: 'Los campos del gimnasio cambiaron mientras registrabas. Revisa el formulario y vuelve a guardar.' }
    }
    return refusedOr(error, { fields: { email: 'Escribe un correo válido.' } })
  }
}

export function Component() {
  const { fields } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const workingBranch = useWorkingBranch()
  const existing = result?.existing

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/clientes">Clientes</Link> / Registrar cliente
      </nav>
      <PageHeader title="Registrar cliente" />
      <ClientForm
        fields={fields}
        defaultBranch={workingBranch}
        refusal={result}
        submitLabel="Registrar cliente"
        cancelTo="/clientes"
        documentNote={
          existing && (
            <p role="alert" className="rounded-md bg-warning px-3 py-2 text-sm text-warning-ink">
              Ya hay un cliente con este documento: <Link to={`/clientes/${existing.clientId}`}>{existing.displayName}</Link>. Abre su ficha en lugar de registrarlo de nuevo.
            </p>
          )
        }
      />
    </>
  )
}
