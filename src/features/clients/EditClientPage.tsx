import { useState } from 'react'
import { Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { refusedOr, type FormRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { useShellData } from '@/shell/gymContext'
import { getClient, personFields, setActive, setMainBranch, updateClient } from './api'
import { ClientForm } from './ClientForm'
import { CLIENT_FORM, LABELS, changedBody, changedSince, fieldRefusal, flat, formValues, snapshot, unflat } from './form'

// `/clientes/:clientId/editar` (US2-5): edit, main branch, deactivate and reactivate. Nothing is
// written over a change someone else saved while this form was open. The form carries the version
// it was loaded with (People's ETag), sent as `If-Match`, and the values it was loaded with: only what
// this person changed against those is sent. On 412, someone else's changes to other fields are kept
// and the save goes through; only a field both changed stops it, marked, for this person to decide.

export async function loader({ params }: LoaderFunctionArgs) {
  const [{ data: client, etag }, fields] = await Promise.all([getClient(params.clientId ?? ''), personFields()])
  return { client, etag, fields }
}

/** `antes`: the values first loaded, kept across a refused save so the next one still diffs against them. */
type Result = FormRefusal & { stale?: Record<string, string>; antes?: string }

const SOMEONE_CHANGED = 'Otra persona lo cambió mientras editabas.'

export async function action({ request, params }: ActionFunctionArgs): Promise<Result | Response> {
  const clientId = params.clientId ?? ''
  const record = `/clientes/${clientId}`
  const form = await request.formData()
  const fields = await personFields()
  const antes = String(form.get('antes') ?? '{}')
  const loaded = JSON.parse(antes) as Record<string, string>
  const version = String(form.get('version') ?? '') || undefined

  const values = formValues(form, fields)
  const changes = changedBody(values, unflat(loaded))
  const branchChanged = values.mainBranchId !== '' && values.mainBranchId !== (loaded.mainBranchId ?? '')
  async function save(ifMatch: string | undefined) {
    if (Object.keys(changes).length > 0) ifMatch = (await updateClient(clientId, changes, ifMatch)).etag ?? ifMatch
    if (branchChanged) await setMainBranch(clientId, values.mainBranchId, ifMatch)
  }

  try {
    const intent = form.get('intent')
    if (intent === 'deactivate' || intent === 'activate') {
      await setActive(clientId, intent === 'activate', version)
      return redirect(record)
    }
    try {
      await save(version)
    } catch (error) {
      if (!(error instanceof Refusal && error.status === 412)) throw error
      const { data: stored, etag } = await getClient(clientId)
      const typed = flat(values)
      const clash = Object.fromEntries(
        Object.entries(changedSince(loaded, flat(snapshot(stored, fields)))).filter(([name]) => name in typed && typed[name] !== loaded[name]),
      )
      if (Object.keys(clash).length > 0) {
        return { stale: clash, antes, fields: Object.fromEntries(Object.keys(clash).map((name) => [name, SOMEONE_CHANGED])) }
      }
      await save(etag ?? undefined)
    }
    return redirect(record)
  } catch (error) {
    if (error instanceof Refusal && error.status === 412) {
      return { fields: {}, form: 'Otra persona cambió esta ficha mientras la editabas. No guardamos nada; vuelve a guardar.' }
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
  const { client, etag, fields } = useLoaderData<typeof loader>()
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
        // What the form was first loaded with, and the version it now answers to.
        hidden={
          <>
            <input type="hidden" name="antes" value={result?.antes ?? JSON.stringify(flat(snapshot(client, fields)))} />
            <input type="hidden" name="version" value={etag ?? ''} />
          </>
        }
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
        onConfirm={() => void submit({ intent: active ? 'deactivate' : 'activate', version: etag ?? '' }, { method: 'post' })}
      >
        {active ? 'Sus datos y su historial se conservan. Puedes reactivarlo cuando vuelva.' : 'Podrás venderle de nuevo.'}
      </ConfirmDialog>
    </>
  )
}
