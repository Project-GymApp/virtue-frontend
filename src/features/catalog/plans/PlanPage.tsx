import { useState } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { CheckboxField, FormMessage, SelectField, TextAreaField, TextField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge } from '@/components/page'
import { optional, refusedOr, text, type FormRefusal } from '@/lib/forms'
import { activities, type Activity } from '@/features/scheduling/api'
import { can, useCan } from '@/session/can'
import { getSession } from '@/session/session'
import { useShellData } from '@/shell/gymContext'
import { UNITS, createPlan, getPlan, setPlanArchived, updatePlan, type DurationUnit, type Plan, type PlanFields } from '../api'

// `/catalogo/planes/nuevo` and `/catalogo/planes/:planId`: a plan's terms and
// the branches offering it. Archiving takes it off the sale screens and keeps it here; there is no
// delete. Every write carries the version it was read at; a newer one is shown, never overwritten.

export async function loader({ params }: LoaderFunctionArgs) {
  // Scheduling down, or a reader without it, leaves the plan usable: the picker is not shown.
  const offered = can({ all: ['plans.write'] }, getSession().claims?.perms ?? []) ? includable().catch(() => null) : null
  if (!params.planId) return { plan: undefined, etag: undefined, offered: await offered }
  const [{ data: plan, etag }, list] = await Promise.all([getPlan(params.planId), offered])
  return { plan, etag: etag ?? '', offered: list }
}

/** Every active activity a plan may include; a FREE one needs no plan. */
async function includable(): Promise<Activity[]> {
  const found: Activity[] = []
  let cursor: string | undefined
  do {
    const page = await activities({ status: 'ACTIVE', kind: 'INCLUDED', cursor })
    found.push(...page.items)
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  return found
}

const MESSAGES = {
  rules: {
    'name-taken': ['name', 'Ya existe un plan con ese nombre.'],
    'below-promotion': ['basePrice', 'Una promoción vigente o programada dejaría este precio en cero o menos. Termínala o cambia su descuento primero.'],
    'branch-not-active': ['branchIds', 'Una de las sedes elegidas está cerrada.'],
    'activity-not-active': ['includedActivityIds', 'Una de las actividades elegidas está archivada. Vuelve a cargar la página y elige de nuevo.'],
  },
  fields: {
    name: 'Escribe el nombre del plan.',
    durationValue: 'Escribe una duración entre 1 y 1000.',
    durationUnit: 'Elige la unidad.',
    basePrice: 'Escribe un precio de cero o más, con hasta dos decimales.',
    branchIds: 'Revisa las sedes elegidas.',
    includedActivityIds: 'Revisa las actividades elegidas.',
  },
} as const

function fieldsOf(form: FormData): PlanFields {
  return {
    name: text(form, 'name'),
    description: optional(form, 'description'),
    durationValue: Number(text(form, 'durationValue')),
    durationUnit: text(form, 'durationUnit') as DurationUnit,
    basePrice: Number(text(form, 'basePrice')),
    branchIds: form.getAll('branchIds').map(String),
    ...(form.has('activitiesShown') ? { includedActivityIds: form.getAll('includedActivityIds').map(String) } : {}),
  }
}

export async function action({ request, params }: ActionFunctionArgs): Promise<FormRefusal | Response> {
  const form = await request.formData()
  const id = params.planId ?? ''
  const version = text(form, 'version')
  try {
    switch (form.get('intent')) {
      case 'create':
        return redirect(`/catalogo/planes/${(await createPlan(fieldsOf(form))).planId}`)
      case 'update':
        await updatePlan(id, fieldsOf(form), version)
        break
      default:
        await setPlanArchived(id, form.get('intent') === 'archive', version)
    }
    return redirect(`/catalogo/planes/${id}`)
  } catch (error) {
    return refusedOr(error, MESSAGES)
  }
}

function PlanForm({ plan, etag, offered, refusal, busy }: { plan?: Plan; etag?: string; offered: Activity[] | null; refusal?: FormRefusal; busy: boolean }) {
  const { branches } = useShellData()
  const editable = useCan()({ all: ['plans.write'] })
  // Branches the plan names that are not open: kept, so a save does not drop them unseen.
  const closed = plan?.branchIds.filter((id) => !branches.some((b) => b.branchId === id)) ?? []
  return (
    <Form method="post" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5" noValidate>
      <input type="hidden" name="intent" value={plan ? 'update' : 'create'} />
      {etag !== undefined && <input type="hidden" name="version" value={etag} />}
      <fieldset disabled={!editable} className="flex flex-col gap-4">
        <TextField name="name" label="Nombre" required maxLength={100} defaultValue={plan?.name} error={refusal?.fields.name} />
        <TextAreaField name="description" label="Descripción (opcional)" maxLength={2000} defaultValue={plan?.description ?? ''} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            name="durationValue"
            label="Duración"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            step={1}
            required
            defaultValue={plan?.durationValue ?? 1}
            error={refusal?.fields.durationValue}
          />
          <SelectField
            name="durationUnit"
            label="Unidad"
            defaultValue={plan?.durationUnit ?? 'MONTH'}
            error={refusal?.fields.durationUnit}
            options={Object.entries(UNITS).map(([unit, [, plural]]) => [unit, plural] as const)}
          />
          <TextField
            name="basePrice"
            label="Precio"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            required
            defaultValue={plan?.basePrice}
            error={refusal?.fields.basePrice}
          />
        </div>
        <fieldset className="flex flex-col gap-2" aria-describedby={refusal?.fields.branchIds ? 'sedes-error' : undefined}>
          <legend className="mb-1 text-sm font-medium">Sedes donde se vende</legend>
          {branches.length === 0 && <p className="text-sm text-muted-ink">No hay sedes abiertas. Puedes crear el plan y elegirlas después.</p>}
          {branches.map((b) => (
            <CheckboxField key={b.branchId} id={`sede-${b.branchId}`} name="branchIds" value={b.branchId} label={b.name} defaultChecked={plan?.branchIds.includes(b.branchId)} />
          ))}
          {closed.map((id) => (
            <input key={id} type="hidden" name="branchIds" value={id} />
          ))}
          {closed.length > 0 && <p className="text-sm text-muted-ink">También figura en {closed.length === 1 ? 'una sede cerrada' : `${closed.length} sedes cerradas`}.</p>}
          {refusal?.fields.branchIds && (
            <p id="sedes-error" className="text-sm text-refusal-ink">
              {refusal.fields.branchIds}
            </p>
          )}
        </fieldset>
        <IncludedActivities plan={plan} offered={offered} error={refusal?.fields.includedActivityIds} />
      </fieldset>
      <FormMessage message={refusal?.form} />
      <div className="flex gap-2">
        <Action type="submit" needs={{ all: ['plans.write'] }} disabled={busy}>
          {busy ? <Loader label="Guardando" tone="button" /> : plan ? 'Guardar cambios' : 'Crear plan'}
        </Action>
      </div>
    </Form>
  )
}

/** Which `INCLUDED` activities the plan gives the right to book. A sold membership keeps its own. */
function IncludedActivities({ plan, offered, error }: { plan?: Plan; offered: Activity[] | null; error?: string }) {
  const chosen = plan?.includedActivityIds ?? []
  if (!offered) return chosen.length > 0 ? <p className="text-sm text-muted-ink">Incluye {chosen.length === 1 ? 'una actividad' : `${chosen.length} actividades`}.</p> : null
  // Archived since: kept, so a save does not drop them unseen.
  const archived = chosen.filter((id) => !offered.some((a) => a.activityId === id))
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? 'actividades-error' : 'actividades-ayuda'}>
      <legend className="mb-1 text-sm font-medium">Actividades incluidas</legend>
      <input type="hidden" name="activitiesShown" value="1" />
      <p id="actividades-ayuda" className="text-sm text-muted-ink">
        {offered.length === 0 ? 'No hay actividades de tipo «Incluida en planes».' : 'Un cambio vale para las próximas ventas; las membresías ya vendidas conservan las suyas.'}
      </p>
      {offered.map((a) => (
        <CheckboxField key={a.activityId} id={`actividad-${a.activityId}`} name="includedActivityIds" value={a.activityId} label={a.name} defaultChecked={chosen.includes(a.activityId)} />
      ))}
      {archived.map((id) => (
        <input key={id} type="hidden" name="includedActivityIds" value={id} />
      ))}
      {archived.length > 0 && <p className="text-sm text-muted-ink">También incluye {archived.length === 1 ? 'una actividad archivada' : `${archived.length} actividades archivadas`}.</p>}
      {error && (
        <p id="actividades-error" className="text-sm text-refusal-ink">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export function Component() {
  const { plan, etag, offered } = useLoaderData<typeof loader>()
  const refusal = useActionData<FormRefusal>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const [confirming, setConfirming] = useState(false)

  if (!plan) {
    return (
      <>
        <nav aria-label="Ruta" className="text-sm text-muted-ink">
          <Link to="/catalogo/planes">Planes</Link> / Nuevo
        </nav>
        <PageHeader title="Nuevo plan" />
        <PlanForm offered={offered} refusal={refusal} busy={busy} />
      </>
    )
  }

  const active = plan.status === 'ACTIVE'
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/catalogo/planes">Planes</Link> / {plan.name}
      </nav>
      <PageHeader title={plan.name} description={active ? <StatusBadge tone="positive">Activo</StatusBadge> : <StatusBadge tone="neutral">Archivado</StatusBadge>} />
      {/* A newer version, or a 412, starts the form over from what is stored. */}
      <PlanForm key={`${etag}:${refusal?.reloadedAt ?? ''}`} plan={plan} etag={etag} offered={offered} refusal={refusal} busy={busy} />
      <section aria-labelledby="archivar" className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
        <h2 id="archivar" className="text-lg">
          {active ? 'Archivar plan' : 'Reactivar plan'}
        </h2>
        <p className="text-sm text-muted-ink">
          {active ? 'Deja de ofrecerse para vender. Las membresías ya vendidas no cambian y el plan sigue aquí, archivado.' : 'Vuelve a ofrecerse en sus sedes.'}
        </p>
        <Action type="button" variant="outline" needs={{ all: ['plans.write'] }} onClick={() => setConfirming(true)}>
          {active ? 'Archivar plan' : 'Reactivar plan'}
        </Action>
      </section>
      <ConfirmDialog
        open={confirming}
        title={active ? `¿Archivar ${plan.name}?` : `¿Reactivar ${plan.name}?`}
        confirmLabel={active ? 'Archivar' : 'Reactivar'}
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          void submit({ intent: active ? 'archive' : 'reactivate', version: etag }, { method: 'post' })
        }}
      >
        {active ? 'Deja de aparecer al vender. Puedes reactivarlo cuando quieras.' : 'Vuelve a aparecer al vender en sus sedes.'}
      </ConfirmDialog>
    </>
  )
}
