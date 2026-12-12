import { useState, type ReactNode } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { CheckboxField, FormMessage, SelectField, TextAreaField, TextField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge } from '@/components/page'
import { addDays, todayIn, zonedInstant, zonedLocal } from '@/lib/format'
import { optional, refusedOr, text, type FormRefusal } from '@/lib/forms'
import { useCan } from '@/session/can'
import { loadGymContext, useGym } from '@/shell/gymContext'
import { createPromotion, endPromotion, getPromotion, plans, updatePromotion, type Plan, type Promotion, type PromotionFields, type PromotionState } from '../api'

// `/catalogo/promociones/nueva` and `/catalogo/promociones/:promotionId` (FR-043, US6-2, US6-4). A
// promotion can change only until it starts; after that it can only be ended. Times are the gym's.

export async function loader({ params }: LoaderFunctionArgs) {
  const [promotion, offered] = await Promise.all([
    params.promotionId ? getPromotion(params.promotionId) : Promise.resolve(undefined),
    plans({ status: 'ACTIVE', limit: 100 }),
  ])
  return { promotion: promotion?.data, etag: promotion?.etag ?? '', plans: offered.items }
}

const MESSAGES = {
  rules: {
    'code-overlaps': ['code', 'Otra promoción usa este código en parte de esas fechas.'],
    'below-price': ['discountValue', 'Este descuento dejaría alguno de los planes en cero o menos.'],
    'unknown-plan': ['planIds', 'Uno de los planes ya no existe o está archivado.'],
  },
  types: {
    'already-started': 'La promoción ya empezó: ya no se puede cambiar, solo terminar.',
    'already-finished': 'La promoción ya terminó.',
  },
  fields: {
    name: 'Escribe el nombre de la promoción.',
    code: 'Usa de 3 a 30 letras, números o guiones, sin espacios.',
    discountValue: 'Escribe un descuento mayor que cero; un porcentaje no pasa de 100.',
    startsAt: 'Elige cuándo empieza.',
    endsAt: 'Elige cuándo termina, después de que empiece.',
    planIds: 'Elige al menos un plan.',
  },
} as const

async function fieldsOf(form: FormData): Promise<PromotionFields> {
  const { timezone } = await loadGymContext()
  const instant = (name: string) => (text(form, name) ? zonedInstant(text(form, name), timezone) : '')
  return {
    name: text(form, 'name'),
    code: text(form, 'code').toUpperCase(),
    requirement: optional(form, 'requirement'),
    discountType: text(form, 'discountType') as Promotion['discountType'],
    discountValue: Number(text(form, 'discountValue')),
    startsAt: instant('startsAt'),
    endsAt: instant('endsAt'),
    planIds: form.getAll('planIds').map(String),
  }
}

export async function action({ request, params }: ActionFunctionArgs): Promise<FormRefusal | Response> {
  const form = await request.formData()
  const id = params.promotionId ?? ''
  const version = text(form, 'version')
  try {
    switch (form.get('intent')) {
      case 'create':
        return redirect(`/catalogo/promociones/${(await createPromotion(await fieldsOf(form))).promotionId}`)
      case 'update':
        await updatePromotion(id, await fieldsOf(form), version)
        break
      default:
        await endPromotion(id, version)
    }
    return redirect(`/catalogo/promociones/${id}`)
  } catch (error) {
    return refusedOr(error, MESSAGES)
  }
}

const STATE: Record<PromotionState, ReactNode> = {
  scheduled: <StatusBadge tone="warning">Programada</StatusBadge>,
  running: <StatusBadge tone="positive">Vigente</StatusBadge>,
  finished: <StatusBadge tone="neutral">Terminada</StatusBadge>,
}

function PromotionForm({ promotion, etag, offered, refusal, busy }: { promotion?: Promotion; etag?: string; offered: Plan[]; refusal?: FormRefusal; busy: boolean }) {
  const { timezone } = useGym()
  const editable = useCan()({ all: ['promotions.write'] }) && (!promotion || promotion.state === 'scheduled')
  const today = todayIn(timezone)
  const local = (iso: string | undefined, fallback: string) => (iso ? zonedLocal(iso, timezone) : fallback)
  // Plans the promotion names that are no longer offered: kept, so a save does not drop them unseen.
  const archived = promotion?.planIds.filter((id) => !offered.some((p) => p.planId === id)) ?? []
  return (
    <Form method="post" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5" noValidate>
      <input type="hidden" name="intent" value={promotion ? 'update' : 'create'} />
      {promotion && <input type="hidden" name="version" value={etag} />}
      <fieldset disabled={!editable} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="name" label="Nombre" required maxLength={100} defaultValue={promotion?.name} error={refusal?.fields.name} />
          <TextField
            name="code"
            label="Código"
            required
            maxLength={30}
            autoCapitalize="characters"
            hint="Lo que el cliente dice al inscribirse, como ENERO10."
            defaultValue={promotion?.code}
            error={refusal?.fields.code}
          />
          <SelectField
            name="discountType"
            label="Tipo de descuento"
            defaultValue={promotion?.discountType ?? 'PERCENTAGE'}
            options={[
              ['PERCENTAGE', 'Porcentaje del precio'],
              ['FIXED', 'Valor fijo'],
            ]}
          />
          <TextField
            name="discountValue"
            label="Descuento"
            type="number"
            inputMode="decimal"
            min={0.01}
            step="0.01"
            required
            defaultValue={promotion?.discountValue}
            error={refusal?.fields.discountValue}
          />
          <TextField
            name="startsAt"
            label="Empieza"
            type="datetime-local"
            required
            hint={`Hora de ${timezone}.`}
            defaultValue={local(promotion?.startsAt, `${today}T00:00`)}
            error={refusal?.fields.startsAt}
          />
          <TextField name="endsAt" label="Termina" type="datetime-local" required defaultValue={local(promotion?.endsAt, `${addDays(today, 30)}T00:00`)} error={refusal?.fields.endsAt} />
        </div>
        <TextAreaField name="requirement" label="Requisito (opcional)" maxLength={500} hint="Por ejemplo: solo para estudiantes con carné." defaultValue={promotion?.requirement ?? ''} />
        <fieldset className="flex flex-col gap-2" aria-describedby={refusal?.fields.planIds ? 'planes-error' : undefined}>
          <legend className="mb-1 text-sm font-medium">Planes con descuento</legend>
          {offered.length === 0 && <p className="text-sm text-muted-ink">No hay planes activos. Crea un plan primero.</p>}
          {offered.map((p) => (
            <CheckboxField key={p.planId} id={`plan-${p.planId}`} name="planIds" value={p.planId} label={p.name} defaultChecked={promotion?.planIds.includes(p.planId)} />
          ))}
          {archived.map((id) => (
            <input key={id} type="hidden" name="planIds" value={id} />
          ))}
          {archived.length > 0 && <p className="text-sm text-muted-ink">También aplica a {archived.length === 1 ? 'un plan archivado' : `${archived.length} planes archivados`}.</p>}
          {refusal?.fields.planIds && (
            <p id="planes-error" className="text-sm text-refusal-ink">
              {refusal.fields.planIds}
            </p>
          )}
        </fieldset>
      </fieldset>
      <FormMessage message={refusal?.form} />
      {editable && (
        <div className="flex gap-2">
          <Action type="submit" needs={{ all: ['promotions.write'] }} disabled={busy}>
            {busy ? <Loader label="Guardando" tone="button" /> : promotion ? 'Guardar cambios' : 'Crear promoción'}
          </Action>
        </div>
      )}
    </Form>
  )
}

export function Component() {
  const { promotion, etag, plans: offered } = useLoaderData<typeof loader>()
  const refusal = useActionData<FormRefusal>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const [ending, setEnding] = useState(false)

  if (!promotion) {
    return (
      <>
        <nav aria-label="Ruta" className="text-sm text-muted-ink">
          <Link to="/catalogo/promociones">Promociones</Link> / Nueva
        </nav>
        <PageHeader title="Nueva promoción" />
        <PromotionForm offered={offered} refusal={refusal} busy={busy} />
      </>
    )
  }

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/catalogo/promociones">Promociones</Link> / {promotion.name}
      </nav>
      <PageHeader title={promotion.name} description={STATE[promotion.state]} />
      {promotion.state === 'running' && (
        <p role="note" className="rounded-xl bg-tint px-5 py-4 text-tint-ink">
          Ya empezó: no se puede cambiar. Si debe dejar de aplicarse, termínala.
        </p>
      )}
      <PromotionForm key={`${etag}:${refusal?.reloadedAt ?? ''}`} promotion={promotion} etag={etag} offered={offered} refusal={refusal} busy={busy} />
      {promotion.state !== 'finished' && (
        <section aria-labelledby="terminar" className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface p-5">
          <h2 id="terminar" className="text-lg">
            Terminar promoción
          </h2>
          <p className="text-sm text-muted-ink">Deja de aplicarse desde ahora. Las ventas ya hechas con ella no cambian.</p>
          <Action type="button" variant="destructive" needs={{ all: ['promotions.write'] }} onClick={() => setEnding(true)}>
            Terminar promoción
          </Action>
        </section>
      )}
      <ConfirmDialog
        open={ending}
        title={`¿Terminar ${promotion.name}?`}
        confirmLabel="Terminar"
        destructive
        busy={busy}
        onCancel={() => setEnding(false)}
        onConfirm={() => {
          setEnding(false)
          void submit({ intent: 'end', version: etag }, { method: 'post' })
        }}
      >
        El código {promotion.code} deja de dar descuento desde ahora. No se puede deshacer.
      </ConfirmDialog>
    </>
  )
}
