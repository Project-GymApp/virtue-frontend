import { useState } from 'react'
import { Form, Link, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { ConfirmDialog } from '@/components/Dialog'
import { FormMessage, TextField } from '@/components/fields'
import { PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText } from '@/components/values'
import { findClients } from '@/features/clients/api'
import { outcome, refusedOr, type Outcome } from '@/lib/forms'
import { can, useCan } from '@/session/can'
import { getSession } from '@/session/session'
import { attendees, BOOKING_MESSAGES, bookForClient, cancelForClient, cancelSession, CHANGE_MESSAGES, changeSession, dayLabel, scheduledSession, type Attendee, type Warning } from './api'
import { ChangeFields } from './ChangeFields'
import { changed } from './changed'
import { activeLeaders } from './leaders'
import { Saved } from './Saved'

// `/horario/sesiones/:sessionId`: the session and who is coming, cancellations apart (US4-3).
// With `bookings.write` the front desk books a client found by name or document, or gives a place back (US7).

export async function loader({ params, request }: LoaderFunctionArgs) {
  const id = params.sessionId ?? ''
  const text = new URL(request.url).searchParams.get('cliente')?.trim() ?? ''
  const perms = getSession().claims?.perms ?? []
  const searching = text && can({ all: ['bookings.write', 'clients.read'] }, perms)
  const [{ data: session, etag }, list, found, leaders] = await Promise.all([
    scheduledSession(id),
    attendees(id),
    searching ? findClients({ text, status: 'ACTIVE' }) : null,
    can({ all: ['sessions.write', 'staff.read'] }, perms) ? activeLeaders() : null,
  ])
  return { session, etag: etag ?? '', list, text, found: found?.items ?? null, leaders, started: Date.parse(session.startsAt) <= Date.now() }
}

type Result = Outcome | { saved: Warning[] }

export async function action({ params, request }: ActionFunctionArgs): Promise<Result> {
  const id = params.sessionId ?? ''
  const form = await request.formData()
  const intent = form.get('intent')
  const version = String(form.get('version') ?? '')
  if (intent === 'cancel-session') return outcome(() => cancelSession(id, version), CHANGE_MESSAGES)
  if (intent === 'change') {
    const { data: now } = await scheduledSession(id)
    try {
      const body = changed(form, now, ['localDate', 'startTime', 'endTime', 'leaderStaffId', 'capacity'] as const)
      return { saved: (await changeSession(id, body, version)).warnings }
    } catch (error) {
      return refusedOr(error, CHANGE_MESSAGES)
    }
  }
  const bookingId = form.get('bookingId')
  return outcome(() => (bookingId ? cancelForClient(String(bookingId)) : bookForClient(id, String(form.get('clientId')))), BOOKING_MESSAGES)
}

function Who({ a }: { a: Attendee }) {
  return (
    <>
      <span className="font-medium">{a.clientName ?? 'Cliente'}</span>
      <span className="text-sm text-muted-ink">
        Reservó <DateText value={a.bookedAt} />
        {a.bookedByType === 'STAFF' && ` · por ${a.bookedByStaffName ?? 'el personal'}`}
      </span>
    </>
  )
}

export function Component() {
  const { session: s, etag, list, text, found, leaders, started } = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const [cancelling, setCancelling] = useState(false)
  const allowed = useCan()
  const desk = allowed({ all: ['bookings.write'] }) && s.status === 'SCHEDULED'
  const editable = allowed({ all: ['sessions.write'] }) && s.status === 'SCHEDULED' && !started
  const refusal = result && 'fields' in result ? result : undefined

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/horario">Horario</Link> / {s.activityName}
      </nav>
      <PageHeader
        title={s.activityName}
        description={`${dayLabel(s.localDate)}, ${s.startTime}–${s.endTime} · ${s.branchName ?? 'Sede'} · ${s.leaderName ?? 'Responsable'} · ${s.booked}/${s.capacity} reservas, ${s.free} libres`}
      />
      {s.status === 'CANCELLED' && <StatusBadge tone="neutral">Cancelada</StatusBadge>}
      {result && 'ok' in result && <output className="rounded-xl border border-line bg-surface p-4">Listo.</output>}
      {result && 'saved' in result && <Saved title="Sesión cambiada" week={s.localDate} warnings={result.saved} />}
      {refusal && <FormMessage message={refusal.form} />}
      {s.seriesId && (
        <Link to={`/horario/series/${s.seriesId}`} className="text-sm">
          {s.detached ? 'Cambiada aparte de su serie' : 'Parte de una serie'}: ver la serie
        </Link>
      )}

      <section aria-labelledby="asisten" className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
        <h2 id="asisten" className="text-lg">
          Asisten ({list.active.length})
        </h2>
        {list.active.length === 0 ? (
          <p className="text-muted-ink">Aún nadie ha reservado.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {list.active.map((a) => (
              <li key={a.bookingId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <Who a={a} />
                {desk && (
                  <Form method="post" className="ml-auto">
                    <input type="hidden" name="bookingId" value={a.bookingId} />
                    <Button variant="outline" disabled={busy}>
                      Cancelar cupo
                    </Button>
                  </Form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {list.cancelled.length > 0 && (
        <section aria-labelledby="cancelaron" className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
          <h2 id="cancelaron" className="text-lg">
            Cancelaron ({list.cancelled.length})
          </h2>
          <ul className="flex flex-col divide-y divide-line">
            {list.cancelled.map((a) => (
              <li key={a.bookingId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <Who a={a} />
                <StatusBadge tone="neutral">{a.endedAs === 'GYM' ? 'Cancelada por el gimnasio' : 'Canceló'}</StatusBadge>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editable && (
        <section aria-labelledby="cambiar" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
          <h2 id="cambiar" className="text-lg">
            Cambiar esta sesión
          </h2>
          <p className="text-sm text-muted-ink">Solo esta fecha: los cambios de su serie ya no la tocarán.</p>
          <Form method="post" className="flex flex-col gap-4">
            <input type="hidden" name="intent" value="change" />
            <input type="hidden" name="version" value={etag} />
            <TextField name="localDate" label="Fecha" type="date" required defaultValue={s.localDate} error={refusal?.fields.localDate} />
            <ChangeFields now={s} leaders={leaders} refusal={refusal} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy}>Guardar cambios</Button>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => setCancelling(true)}>
                Cancelar sesión
              </Button>
            </div>
          </Form>
          <ConfirmDialog
            open={cancelling}
            title="¿Cancelar esta sesión?"
            confirmLabel="Cancelar sesión"
            destructive
            busy={busy}
            onCancel={() => setCancelling(false)}
            onConfirm={() => {
              void submit({ intent: 'cancel-session', version: etag }, { method: 'post' })
              setCancelling(false)
            }}
          >
            {list.active.length > 0 ? `Sus ${list.active.length} reservas quedan canceladas y cada cliente recibe un correo.` : 'No tiene reservas.'}
          </ConfirmDialog>
        </section>
      )}

      {desk && allowed({ all: ['clients.read'] }) && (
        <section aria-labelledby="reservar" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
          <h2 id="reservar" className="text-lg">
            Reservar cliente
          </h2>
          <Form className="flex flex-wrap items-end gap-2">
            <TextField name="cliente" label="Nombre o documento" defaultValue={text} />
            <Button variant="outline">Buscar</Button>
          </Form>
          {found && found.length === 0 && <p className="text-muted-ink">Ningún cliente activo coincide.</p>}
          {found && found.length > 0 && (
            <ul className="flex flex-col divide-y divide-line">
              {found.map((c) => (
                <li key={c.clientId} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="font-medium">{c.displayName}</span>
                  <span className="text-sm text-muted-ink">{c.documentNumber}</span>
                  <Form method="post" className="ml-auto">
                    <input type="hidden" name="clientId" value={c.clientId} />
                    <Button disabled={busy || s.free === 0}>Reservar</Button>
                  </Form>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}
