import { useState } from 'react'
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { Dialog } from '@/components/Dialog'
import { FormMessage, TextAreaField } from '@/components/fields'
import { Loader, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { withClientNames } from '@/features/clients/api'
import { endMembership, membership, setMembershipBranches } from '@/features/sales/api'
import { refusedOr } from '@/lib/forms'
import { useCan } from '@/session/can'
import { useShellData } from '@/shell/gymContext'

// `/membresias/:membershipId` (FR-035): the recorded terms; the branches it lets the client train at,
// and ending it early, both against the version on screen (`If-Match`).

export async function loader({ params }: LoaderFunctionArgs) {
  const { data, etag } = await membership(params.membershipId ?? '')
  const [named] = (await withClientNames({ items: [data], nextCursor: null })).items
  return { membership: named, etag }
}

const REFUSED = {
  'membership-not-active': 'Esta membresía ya no está activa.',
  'branch-not-active': 'Una de las sedes ya no está abierta.',
}

export async function action({ request, params }: ActionFunctionArgs) {
  const form = await request.formData()
  const id = params.membershipId ?? ''
  const etag = String(form.get('etag'))
  try {
    if (form.get('intent') === 'end') {
      await endMembership(id, String(form.get('reason') ?? '').trim() || undefined, etag)
      return { ended: true }
    }
    await setMembershipBranches(id, form.getAll('branchId').map(String), etag)
    return { saved: true }
  } catch (error) {
    return { refused: refusedOr(error, { types: REFUSED }).form }
  }
}

const STATUS = { ACTIVE: ['Activa', 'positive'], EXPIRED: ['Vencida', 'neutral'], ENDED: ['Terminada', 'neutral'] } as const

export function Component() {
  const { membership: m, etag } = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const navigation = useNavigation()
  const { branches } = useShellData()
  const can = useCan()
  const [ending, setEnding] = useState(false)
  const busy = navigation.state === 'submitting'
  const editable = m.status === 'ACTIVE' && can({ all: ['memberships.write'] })
  const closed = m.authorizedBranchIds.filter((id) => !branches.some((b) => b.branchId === id))
  const [label, tone] = STATUS[m.status]

  // The dialog closes once the end is recorded. A refusal redraws the branches from the reloaded
  // membership, so what is shown is what is recorded.
  const [shownResult, setShownResult] = useState(result)
  const [refusals, setRefusals] = useState(0)
  if (result !== shownResult) {
    setShownResult(result)
    if (result && 'ended' in result) setEnding(false)
    if (result && 'refused' in result) setRefusals(refusals + 1)
  }

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/membresias">Membresías</Link> / {m.clientName ?? 'Cliente'}
      </nav>
      <PageHeader
        title={`${m.plan.name} de ${m.clientName ?? 'cliente'}`}
        description={<StatusBadge tone={tone}>{label}</StatusBadge>}
        actions={
          editable && (
            <Action needs={{ all: ['memberships.write'] }} variant="outline" onClick={() => setEnding(true)}>
              Terminar membresía
            </Action>
          )
        }
      />
      <dl className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-4">
        {[
          ['Empieza', <DateText key="s" value={m.startsAt} />],
          ['Vence', <DateText key="e" value={m.endsAt} />],
          ['Valor pagado', <Money key="v" amount={m.finalPrice} currency={m.currency} />],
          ['Cliente', <Link key="c" to={`/clientes/${m.clientId}`}>{m.clientName ?? 'Ver ficha'}</Link>],
        ].map(([term, value]) => (
          <div key={String(term)} className="flex flex-col gap-1">
            <dt className="text-sm text-muted-ink">{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <Form key={`${etag}:${refusals}`} method="post" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <fieldset disabled={!editable || busy} className="flex flex-col gap-2">
          <legend className="mb-1 text-lg font-semibold">Sedes donde puede entrenar</legend>
          {branches.map((b) => (
            <label key={b.branchId} className="flex min-h-control items-center gap-2">
              <input type="checkbox" name="branchId" value={b.branchId} defaultChecked={m.authorizedBranchIds.includes(b.branchId)} />
              {b.name}
            </label>
          ))}
          {closed.length > 0 && <p className="text-sm text-muted-ink">Y {closed.length === 1 ? 'una sede cerrada' : `${closed.length} sedes cerradas`}.</p>}
        </fieldset>
        <input type="hidden" name="etag" value={etag ?? ''} />
        {!ending && <FormMessage message={result && 'refused' in result ? result.refused : undefined} />}
        {result && 'saved' in result && <output className="text-sm">Sedes guardadas.</output>}
        {editable && (
          <Button type="submit" className="self-start" disabled={busy}>
            {busy ? <Loader label="Guardando" tone="button" /> : 'Guardar sedes'}
          </Button>
        )}
      </Form>

      <Dialog open={ending} title="Terminar membresía" onDismiss={busy ? undefined : () => setEnding(false)}>
        <Form method="post" className="flex flex-col gap-4">
          <p>Deja de estar activa hoy; el cliente no podrá entrenar con ella. No se puede deshacer.</p>
          <TextAreaField name="reason" label="Motivo" hint="Opcional." maxLength={500} rows={3} />
          <input type="hidden" name="intent" value="end" />
          <input type="hidden" name="etag" value={etag ?? ''} />
          <FormMessage message={result && 'refused' in result ? result.refused : undefined} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setEnding(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy ? <Loader label="Terminando" tone="button" /> : 'Terminar membresía'}
            </Button>
          </div>
        </Form>
      </Dialog>
    </>
  )
}
