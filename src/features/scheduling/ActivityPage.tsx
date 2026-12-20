import { useState } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { FormMessage, SelectField, TextAreaField, TextField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge } from '@/components/page'
import { optional, refusedOr, text, type FormRefusal } from '@/lib/forms'
import { useCan } from '@/session/can'
import { KINDS, createActivity, getActivity, setActivityArchived, updateActivity, type Activity, type ActivityFields, type ActivityKind } from './api'

// `/horario/actividades/nueva` and `/horario/actividades/:activityId`. Archiving ends its series
// today and cancels its future sessions, emailing whoever had booked; there is no delete.

export async function loader({ params }: LoaderFunctionArgs) {
  if (!params.activityId) return { activity: undefined, etag: undefined }
  const { data: activity, etag } = await getActivity(params.activityId)
  return { activity, etag: etag ?? '' }
}

const MESSAGES = {
  rules: { 'name-taken': ['name', 'Ya existe una actividad con ese nombre.'] },
  fields: { name: 'Escribe el nombre de la actividad.', kind: 'Elige el tipo.' },
} as const

const fieldsOf = (form: FormData): ActivityFields => ({ name: text(form, 'name'), description: optional(form, 'description'), kind: text(form, 'kind') as ActivityKind })

export async function action({ request, params }: ActionFunctionArgs): Promise<FormRefusal | Response> {
  const form = await request.formData()
  const id = params.activityId ?? ''
  const version = text(form, 'version')
  try {
    switch (form.get('intent')) {
      case 'create':
        return redirect(`/horario/actividades/${(await createActivity(fieldsOf(form))).activityId}`)
      case 'update':
        await updateActivity(id, fieldsOf(form), version)
        break
      default:
        await setActivityArchived(id, form.get('intent') === 'archive', version)
    }
    return redirect(`/horario/actividades/${id}`)
  } catch (error) {
    return refusedOr(error, MESSAGES)
  }
}

function ActivityForm({ activity, etag, refusal, busy }: { activity?: Activity; etag?: string; refusal?: FormRefusal; busy: boolean }) {
  const editable = useCan()({ all: ['activities.write'] })
  return (
    <Form method="post" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5" noValidate>
      <input type="hidden" name="intent" value={activity ? 'update' : 'create'} />
      {etag !== undefined && <input type="hidden" name="version" value={etag} />}
      <fieldset disabled={!editable} className="flex flex-col gap-4">
        <TextField name="name" label="Nombre" required maxLength={80} defaultValue={activity?.name} error={refusal?.fields.name} />
        <TextAreaField name="description" label="Descripción (opcional)" maxLength={1000} defaultValue={activity?.description ?? ''} />
        <SelectField
          name="kind"
          label="Tipo"
          hint="Incluida: solo la reservan clientes con un plan que la incluya."
          defaultValue={activity?.kind ?? 'FREE'}
          error={refusal?.fields.kind}
          options={Object.entries(KINDS)}
        />
      </fieldset>
      <FormMessage message={refusal?.form} />
      <div className="flex gap-2">
        <Action type="submit" needs={{ all: ['activities.write'] }} disabled={busy}>
          {busy ? <Loader label="Guardando" tone="button" /> : activity ? 'Guardar cambios' : 'Crear actividad'}
        </Action>
      </div>
    </Form>
  )
}

export function Component() {
  const { activity, etag } = useLoaderData<typeof loader>()
  const refusal = useActionData<FormRefusal>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const [confirming, setConfirming] = useState(false)
  const crumbs = (last: string) => (
    <nav aria-label="Ruta" className="text-sm text-muted-ink">
      <Link to="/horario/actividades">Actividades</Link> / {last}
    </nav>
  )

  if (!activity) {
    return (
      <>
        {crumbs('Nueva')}
        <PageHeader title="Nueva actividad" />
        <ActivityForm refusal={refusal} busy={busy} />
      </>
    )
  }

  const active = activity.status === 'ACTIVE'
  return (
    <>
      {crumbs(activity.name)}
      <PageHeader title={activity.name} description={active ? <StatusBadge tone="positive">Activa</StatusBadge> : <StatusBadge tone="neutral">Archivada</StatusBadge>} />
      <ActivityForm key={`${etag}:${refusal?.reloadedAt ?? ''}`} activity={activity} etag={etag} refusal={refusal} busy={busy} />
      <section aria-labelledby="archivar" className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
        <h2 id="archivar" className="text-lg">
          {active ? 'Archivar actividad' : 'Reactivar actividad'}
        </h2>
        <p className="text-sm text-muted-ink">
          {active
            ? 'Sus series terminan hoy y sus sesiones futuras se cancelan; quienes reservaron reciben un correo.'
            : 'Se puede volver a programar. Las sesiones canceladas no vuelven.'}
        </p>
        <Action type="button" variant="outline" needs={{ all: ['activities.write'] }} onClick={() => setConfirming(true)}>
          {active ? 'Archivar actividad' : 'Reactivar actividad'}
        </Action>
      </section>
      <ConfirmDialog
        open={confirming}
        title={active ? `¿Archivar ${activity.name}?` : `¿Reactivar ${activity.name}?`}
        confirmLabel={active ? 'Archivar' : 'Reactivar'}
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          void submit({ intent: active ? 'archive' : 'reactivate', version: etag }, { method: 'post' })
        }}
      >
        {active ? 'Se cancelan todas sus sesiones futuras. No se puede deshacer.' : 'Vuelve a aparecer al programar.'}
      </ConfirmDialog>
    </>
  )
}
