import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { FormMessage, TextField } from '@/components/fields'
import { PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText } from '@/components/values'
import { findClients } from '@/features/clients/api'
import { outcome, type Outcome } from '@/lib/forms'
import { can, useCan } from '@/session/can'
import { getSession } from '@/session/session'
import { attendees, BOOKING_MESSAGES, bookForClient, cancelForClient, dayLabel, scheduledSession, type Attendee } from './api'

// `/horario/sesiones/:sessionId`: the session and who is coming, cancellations apart (US4-3).
// With `bookings.write` the front desk books a client found by name or document, or gives a place back (US7).

export async function loader({ params, request }: LoaderFunctionArgs) {
  const id = params.sessionId ?? ''
  const text = new URL(request.url).searchParams.get('cliente')?.trim() ?? ''
  const searching = text && can({ all: ['bookings.write', 'clients.read'] }, getSession().claims?.perms ?? [])
  const [session, list, found] = await Promise.all([scheduledSession(id), attendees(id), searching ? findClients({ text, status: 'ACTIVE' }) : null])
  return { session, list, text, found: found?.items ?? null }
}

export async function action({ params, request }: ActionFunctionArgs): Promise<Outcome> {
  const form = await request.formData()
  const bookingId = form.get('bookingId')
  return outcome(() => (bookingId ? cancelForClient(String(bookingId)) : bookForClient(params.sessionId ?? '', String(form.get('clientId')))), BOOKING_MESSAGES)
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
  const { session: s, list, text, found } = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const allowed = useCan()
  const desk = allowed({ all: ['bookings.write'] }) && s.status === 'SCHEDULED'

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
      {result && !('ok' in result) && <FormMessage message={result.form} />}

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
