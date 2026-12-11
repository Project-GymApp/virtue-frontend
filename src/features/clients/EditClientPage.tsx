import { useState } from 'react'
import { Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useShellData } from '@/shell/gymContext'
import { getClient, personFields, setActive, setMainBranch, updateClient, type PersonField } from './api'
import { ClientForm } from './ClientForm'
import { CLIENT_FORM, LABELS, changedBody, changedSince, fieldRefusal, flat, formValues, snapshot } from './form'

// `/clientes/:clientId/editar` (US2-5): edit, main branch, deactivate and reactivate. Nothing is
// written over a change someone else saved while this form was open: the values the form was loaded
// with travel with it, and the action compares them with what is stored before it writes. With an
// ETag from People the write also carries `If-Match`.

export async function loader({ params }: LoaderFunctionArgs) {
  const [{ data: client, etag }, fields] = await Promise.all([getClient(params.clientId ?? ''), personFields()])
  return { client, etag, fields }
}

type Result = FormRefusal & { stale?: Record<string, string> }

const SOMEONE_CHANGED = 'Otra persona lo cambió mientras editabas.'

async function staleSince(clientId: string, loaded: Record<string, string>, fields: PersonField[]): Promise<Result> {
  const { data: stored } = await getClient(clientId)
  const stale = changedSince(loaded, flat(snapshot(stored, fields)))
  return { stale, fields: Object.fromEntries(Object.keys(stale).map((name) => [name, SOMEONE_CHANGED])) }
}

export async function action({ request, params }: ActionFunctionArgs): Promise<Result | Response> {
  const clientId = params.clientId ?? ''
  const record = `/clientes/${clientId}`
  const form = await request.formData()
  const [{ data: stored, etag }, fields] = await Promise.all([getClient(clientId), personFields()])
  const ifMatch = etag ?? undefined

  try {
    const intent = form.get('intent')
    if (intent === 'deactivate' || intent === 'activate') {
      await setActive(clientId, intent === 'activate', ifMatch)
      return redirect(record)
    }

    const loaded = JSON.parse(String(form.get('antes') ?? '{}')) as Record<string, string>
    const stale = changedSince(loaded, flat(snapshot(stored, fields)))
    if (Object.keys(stale).length > 0) {
      return { stale, fields: Object.fromEntries(Object.keys(stale).map((name) => [name, SOMEONE_CHANGED])) }
    }
    // ponytail: between that read and these writes another save can still slip in; If-Match closes it once People sends an ETag.

    const values = formValues(form, fields)
    const changes = changedBody(values, stored)
    if (Object.keys(changes).length > 0) await updateClient(clientId, changes, ifMatch)
    if (values.mainBranchId && values.mainBranchId !== (stored.mainBranchId ?? '')) await setMainBranch(clientId, values.mainBranchId)
    return redirect(record)
  } catch (error) {
    if (error instanceof Refusal && error.status === 412) {
      return staleSince(clientId, JSON.parse(String(form.get('antes') ?? '{}')) as Record<string, string>, fields)
    }
    if (error instanceof Refusal && error.type === 'profile-already-exists') {
      return { fields: { documentNumber: 'Ya hay otra persona con este documento o este correo en el gimnasio.' } }
    }
    if (error instanceof Refusal && error.status === 422) {
      return fieldRefusal(error.detail, fields) ?? { fields: {}, form: 'Los campos del gimnasio cambiaron mientras editabas. Revisa el formulario y vuelve a guardar.' }
    }
    return refusedOr(error, { fields: { email: 'Escribe un correo válido.' } })
  }
}

/** "Usar el guardado": the stored value into the form, in place of what was typed. */
function putStored(name: string, value: string) {
  const input = document.forms.namedItem(CLIENT_FORM)?.elements.namedItem(name)
  if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement) {
    input.value = value
    input.focus()
  }
}

export function Component() {
  const { client, fields } = useLoaderData<typeof loader>()
  const result = useActionData<Result>()
  const { branches } = useShellData()
  const submit = useSubmit()
  const busy = useNavigation().state !== 'idle'
  const [confirming, setConfirming] = useState(false)
  const name = `${client.firstName} ${client.lastName}`
  const active = client.status === 'ACTIVE'
  const record = `/clientes/${client.clientId}`

  const labelOf = (input: string) =>
    input === 'mainBranchId'
      ? 'Sede principal'
      : (LABELS[input as keyof typeof LABELS] ?? fields.find((field) => `campo.${field.name}` === input)?.label ?? input)
  const shown = (input: string, value: string) =>
    value === '' ? 'vacío' : input === 'mainBranchId' ? (branches.find((b) => b.branchId === value)?.name ?? value) : value

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to={record}>{name}</Link> / Editar
      </nav>
      <PageHeader title="Editar cliente" />

      {result?.stale && Object.keys(result.stale).length > 0 && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-warning px-5 py-4 text-warning-ink">
          <p className="font-semibold">Otra persona cambió esta ficha mientras la editabas. No guardamos nada todavía.</p>
          <p className="text-sm">Revisa lo marcado y vuelve a guardar.</p>
          <ul className="flex flex-col gap-1 text-sm">
            {Object.entries(result.stale).map(([input, value]) => (
              <li key={input} className="flex flex-wrap items-center gap-2">
                <span>
                  {labelOf(input)}: guardado <strong>{shown(input, value)}</strong>.
                </span>
                <Button variant="link" className="h-auto p-0 text-sm" onClick={() => putStored(input, value)}>
                  Usar el guardado
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ClientForm
        fields={fields}
        client={client}
        refusal={result}
        submitLabel="Guardar cambios"
        cancelTo={record}
        // What the form was loaded with; after a refusal for someone else's change, what is stored now.
        hidden={<input type="hidden" name="antes" value={JSON.stringify(flat(snapshot(client, fields)))} />}
        footer={
          <div className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
            <h2 className="text-lg">{active ? 'Desactivar cliente' : 'Reactivar cliente'}</h2>
            <p className="text-sm text-muted-ink">
              {active
                ? 'No se borra nada: sus datos y su historial se conservan. Mientras esté inactivo no se le puede vender.'
                : 'Vuelve a estar disponible para venderle membresías.'}
            </p>
            <Action type="button" variant={active ? 'destructive' : 'outline'} onClick={() => setConfirming(true)}>
              {active ? 'Desactivar cliente' : 'Reactivar cliente'}
            </Action>
          </div>
        }
      />

      <ConfirmDialog
        open={confirming}
        title={active ? `¿Desactivar a ${name}?` : `¿Reactivar a ${name}?`}
        confirmLabel={active ? 'Desactivar' : 'Reactivar'}
        destructive={active}
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void submit({ intent: active ? 'deactivate' : 'activate' }, { method: 'post' })}
      >
        {active ? 'Sus datos y su historial se conservan. Puedes reactivarlo cuando vuelva.' : 'Podrás venderle de nuevo.'}
      </ConfirmDialog>
    </>
  )
}
