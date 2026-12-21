import { useState, type FormEvent } from 'react'
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { ConfirmDialog } from '@/components/Dialog'
import { FormMessage, TextAreaField, TextField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import { text, type FormRefusal, type Messages } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { PlanCard, type OfferedPlan } from '@/site/PlanCard'
import { price } from '@/site/price'
import { authorOf } from '../authors'
import { History, type Entry } from '../History'
import { operatorNames } from '../operators/names'
import { refused } from '../refusals'
import { createPlan, editPlan, getPlan, gymsOn, planActions, setOffered, type Plan, type PlanAction, type Terms } from './api'

// `/planes/nuevo` and `/planes/:planId`: a plan's terms beside how gyms see them. Every change carries
// the version it was read at; a newer one is shown beside what was written, never overwritten unseen.

export async function loader({ params }: LoaderFunctionArgs) {
  if (!params.planId) return { plan: undefined, etag: '', actions: null, names: {} }
  const id = params.planId
  const [{ data: plan, etag }, actions, names] = await Promise.all([getPlan(id), planActions(id).catch(() => null), operatorNames()])
  return { plan, etag: etag ?? '', actions, names }
}

const PRICE = 'Escribe solo números, sin puntos de miles: 40000. Cero es gratis.'
const MESSAGES: Messages = {
  rules: { 'plan-name-taken': ['name', 'Ya existe un plan con ese nombre.'] },
  fields: {
    name: 'Escribe un nombre de hasta 80 letras.',
    description: 'Escribe hasta 2.000 letras.',
    monthlyPrice: PRICE,
    yearlyPrice: PRICE,
    currency: 'Escribe las tres letras de la moneda: COP.',
  },
}

const termsOf = (form: FormData): Terms => ({
  description: text(form, 'description'),
  monthlyPrice: text(form, 'monthlyPrice'),
  yearlyPrice: text(form, 'yearlyPrice'),
  currency: text(form, 'currency').toUpperCase(),
})

type Result = { saved: string } | (FormRefusal & { written?: Terms })

export async function action({ request, params }: ActionFunctionArgs): Promise<Result | Response> {
  const form = await request.formData()
  const id = params.planId
  const version = text(form, 'version')
  const terms = termsOf(form)
  const intent = form.get('intent')
  try {
    if (!id) return redirect(`/planes/${(await createPlan({ name: text(form, 'name'), ...terms })).id}`)
    if (intent === 'edit') {
      await editPlan(id, terms, version)
      return { saved: 'Cambios guardados. Ya se ven en el sitio.' }
    }
    await setOffered(id, intent === 'offer', version)
    return { saved: intent === 'offer' ? 'El plan se ofrece otra vez en el sitio y en el registro.' : 'El plan ya no se ofrece.' }
  } catch (error) {
    const refusal = refused(error, MESSAGES)
    if (!(error instanceof Refusal && error.status === 412)) return refusal
    return intent === 'edit' ? { ...refusal, form: undefined, written: terms } : { ...refusal, form: 'Otra persona cambió este plan. Ya ves cómo quedó; si todavía hace falta, repítelo.' }
  }
}

const AMOUNT = /^\d{1,10}(\.\d{1,2})?$/

/** What the preview shows while the terms are being written: a value not yet valid keeps the last one that was. */
function previewOf(form: FormData, last: OfferedPlan): OfferedPlan {
  const terms = termsOf(form)
  const amount = (written: string, before: string) => (AMOUNT.test(written) ? written : before)
  return {
    name: form.has('name') ? text(form, 'name') || 'Nombre del plan' : last.name,
    description: terms.description,
    monthlyPrice: amount(terms.monthlyPrice, last.monthlyPrice),
    yearlyPrice: amount(terms.yearlyPrice, last.yearlyPrice),
    currency: /^[A-Z]{3}$/.test(terms.currency) ? terms.currency : last.currency,
  }
}

const NEW: OfferedPlan = { name: 'Nombre del plan', description: '', monthlyPrice: '0', yearlyPrice: '0', currency: 'COP' }
const LABELS: Record<keyof Terms, string> = { description: 'Descripción', monthlyPrice: 'Precio al mes', yearlyPrice: 'Precio al año', currency: 'Moneda' }
const FIELDS = Object.keys(LABELS) as (keyof Terms)[]

function shown(field: keyof Terms, terms: Partial<Terms>, currency: string) {
  const value = terms[field] ?? ''
  if (field === 'description') return value || 'Sin descripción'
  return field === 'currency' || !AMOUNT.test(value) ? value : price(value, terms.currency ?? currency)
}

const same = (field: keyof Terms, a: string, b: string) => (field === 'monthlyPrice' || field === 'yearlyPrice' ? Number(a) === Number(b) : a === b)

/** Someone saved first: what they left, beside what was being written here. */
function Changed({ plan, written, onDiscard }: { plan: Plan; written: Terms; onDiscard: () => void }) {
  const different = FIELDS.filter((field) => !same(field, plan[field], written[field]))
  return (
    <section role="alert" aria-labelledby="cambio-titulo" className="flex flex-col gap-3 rounded-xl border border-line bg-warning p-5 text-warning-ink">
      <h2 id="cambio-titulo" className="text-lg">
        Otra persona cambió este plan mientras escribías
      </h2>
      <p className="text-sm">No guardamos nada. Compara y decide: si guardas otra vez, queda lo tuyo.</p>
      {different.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th className="py-1 pr-3 font-medium">Dato</th>
              <th className="py-1 pr-3 font-medium">Cómo está ahora</th>
              <th className="py-1 font-medium">Lo que escribiste</th>
            </tr>
          </thead>
          <tbody>
            {different.map((field) => (
              <tr key={field} className="align-top">
                <th scope="row" className="py-1 pr-3 font-medium">
                  {LABELS[field]}
                </th>
                <td className="figures py-1 pr-3 wrap-anywhere">{shown(field, plan, plan.currency)}</td>
                <td className="figures py-1 wrap-anywhere">{shown(field, written, written.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Button type="button" variant="outline" className="self-start" onClick={onDiscard}>
        Descartar lo mío
      </Button>
    </section>
  )
}

function PlanForm({ plan, etag, refusal }: { plan?: Plan; etag: string; refusal?: FormRefusal }) {
  const submit = useSubmit()
  const busy = useNavigation().state !== 'idle'
  const [preview, setPreview] = useState<OfferedPlan>(plan ?? NEW)
  const [asking, setAsking] = useState<HTMLFormElement>()

  const confirmPrice = (event: FormEvent<HTMLFormElement>) => {
    if (!plan || plan.gyms === 0) return
    const terms = termsOf(new FormData(event.currentTarget))
    if (same('monthlyPrice', terms.monthlyPrice, plan.monthlyPrice) && same('yearlyPrice', terms.yearlyPrice, plan.yearlyPrice) && terms.currency === plan.currency) return
    event.preventDefault()
    setAsking(event.currentTarget)
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <Form
        method="post"
        noValidate
        onSubmit={confirmPrice}
        onChange={(event) => {
          const written = new FormData(event.currentTarget)
          setPreview((last) => previewOf(written, last))
        }}
        className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5"
      >
        <input type="hidden" name="intent" value="edit" />
        <input type="hidden" name="version" value={etag} />
        {!plan && <TextField name="name" label="Nombre" required maxLength={80} hint="No se puede cambiar después." error={refusal?.fields.name} />}
        <TextAreaField
          name="description"
          label="Descripción (opcional)"
          maxLength={2000}
          hint="Qué trae el plan, con palabras de quien tiene un gimnasio."
          defaultValue={plan?.description}
          error={refusal?.fields.description}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField name="monthlyPrice" label="Precio al mes" required inputMode="decimal" autoComplete="off" defaultValue={plan?.monthlyPrice} error={refusal?.fields.monthlyPrice} />
          <TextField name="yearlyPrice" label="Precio al año" required inputMode="decimal" autoComplete="off" defaultValue={plan?.yearlyPrice} error={refusal?.fields.yearlyPrice} />
          <TextField name="currency" label="Moneda" required maxLength={3} autoComplete="off" defaultValue={plan?.currency ?? 'COP'} error={refusal?.fields.currency} />
        </div>
        <FormMessage message={refusal?.form} />
        <Button type="submit" className="self-start" disabled={busy}>
          {busy ? <Loader label="Guardando" tone="button" /> : plan ? 'Guardar cambios' : 'Crear y ofrecer'}
        </Button>
      </Form>
      <section aria-label="Así lo ven los gimnasios" className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-ink">Así lo ven los gimnasios</h2>
        <PlanCard plan={preview} />
      </section>
      <ConfirmDialog
        open={asking !== undefined}
        title="Cambiar el precio"
        confirmLabel="Cambiar el precio"
        onCancel={() => setAsking(undefined)}
        onConfirm={() => {
          void submit(asking ?? null)
          setAsking(undefined)
        }}
      >
        {plan?.gyms === 1 ? 'Hay 1 gimnasio en este plan y verá el precio nuevo.' : `Hay ${plan?.gyms} gimnasios en este plan y todos verán el precio nuevo.`}
      </ConfirmDialog>
    </div>
  )
}

const DONE: Record<PlanAction['kind'], string> = { CREATED: 'Se creó', EDITED: 'Se editó', WITHDRAWN: 'Se retiró', OFFERED: 'Se ofreció otra vez' }

function entryOf({ kind, detail, actor, occurredAt }: PlanAction, currency: string, names: Record<string, string>): Entry {
  const { before = {}, after = {} } = detail
  const changes = FIELDS.filter((field) => field in after).map((field) =>
    field === 'description' ? 'Descripción nueva' : `${LABELS[field]}: de ${shown(field, before, currency)} a ${shown(field, after, currency)}`,
  )
  return { key: `${occurredAt} ${kind}`, what: DONE[kind], detail: changes.join('. ') || undefined, who: authorOf(actor, names), when: occurredAt }
}

export function Component() {
  const { plan, etag, actions, names } = useLoaderData<typeof loader>()
  const result = useActionData<Exclude<Result, Response>>()
  const submit = useSubmit()
  const busy = useNavigation().state !== 'idle'
  const [asking, setAsking] = useState(false)
  const [discarded, setDiscarded] = useState<object>()
  const refusal = result && 'fields' in result ? result : undefined
  const written = refusal === discarded ? undefined : refusal?.written

  if (!plan) {
    return (
      <>
        <PageHeader title="Nuevo plan" description="Al crearlo se ofrece en el sitio y en el registro." />
        <PlanForm etag="" refusal={refusal} />
      </>
    )
  }

  const offered = plan.status === 'OFFERED'
  const change = (intent: 'withdraw' | 'offer') => void submit({ intent, version: etag }, { method: 'post' })
  return (
    <>
      <PageHeader
        title={plan.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            {offered ? <StatusBadge tone="positive">Se ofrece</StatusBadge> : <StatusBadge tone="neutral">Retirado</StatusBadge>}
            {plan.gyms === 0 ? 'Ningún gimnasio lo tiene' : <Link to={`/gimnasios?plan=${plan.id}`}>{gymsOn(plan.gyms)}</Link>}
          </span>
        }
        actions={
          offered ? (
            <Button variant="outline" disabled={busy} onClick={() => setAsking(true)}>
              Retirar
            </Button>
          ) : (
            <Button variant="outline" disabled={busy} onClick={() => change('offer')}>
              Ofrecer otra vez
            </Button>
          )
        }
      />
      {result && 'saved' in result && <output className="block rounded-xl bg-tint px-5 py-4 font-medium text-tint-ink">{result.saved}</output>}
      {written && <Changed plan={plan} written={written} onDiscard={() => setDiscarded(refusal)} />}
      <PlanForm key={discarded ? plan.version : 'form'} plan={plan} etag={etag} refusal={refusal === discarded ? undefined : refusal} />
      <section aria-labelledby="historia-titulo" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
        <h2 id="historia-titulo" className="text-lg">
          Historia
        </h2>
        {actions ? <History entries={actions.map((done) => entryOf(done, plan.currency, names))} /> : <Unavailable what="Historia" />}
      </section>
      <ConfirmDialog
        open={asking}
        title={`Retirar ${plan.name}`}
        confirmLabel="Retirar"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false)
          change('withdraw')
        }}
      >
        Deja de aparecer en el sitio y en el registro. {plan.gyms > 0 && `${plan.gyms === 1 ? 'El gimnasio que lo tiene lo conserva' : `Los ${plan.gyms} gimnasios que lo tienen lo conservan`}. `}
        Puedes ofrecerlo otra vez cuando quieras.
      </ConfirmDialog>
    </>
  )
}
