import { useState } from 'react'
import { useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs } from 'react-router'
import { ConfirmDialog } from '@/components/Dialog'
import { PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Refusal } from '@/lib/problem'
import { cancelBooking, myBookings, type MyBooking } from './api'
import { dayLabel } from '@/lib/format'
import { RenewalNotice } from './ClassParts'
import { Part } from './parts'

// `/mi/reservas`: upcoming places, each cancellable until the class starts, and past ones,
// including those the gym cancelled. Nothing is deleted.

export function loader() {
  return { upcoming: myBookings('upcoming'), past: myBookings('past') }
}

export async function action({ request }: ActionFunctionArgs): Promise<{ refused: string } | { cancelled: true }> {
  const form = await request.formData()
  try {
    await cancelBooking(String(form.get('bookingId')))
    return { cancelled: true }
  } catch (error) {
    if (!(error instanceof Refusal)) throw error
    return { refused: error.type === 'session-started' ? 'La clase ya empezó; ya no se puede cancelar.' : 'No se pudo cancelar. Intenta de nuevo.' }
  }
}

const when = (b: MyBooking) => `${dayLabel(b.localDate)}, ${b.startTime}–${b.endTime}`

function Line({ b, children }: { b: MyBooking; children?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <span className="font-semibold">{b.activityName}</span>
      <span className="text-sm text-muted-ink">
        <span className="capitalize">{when(b)}</span>
        {b.branchName && ` · ${b.branchName}`}
        {b.leaderName && ` · ${b.leaderName}`}
      </span>
      {children}
    </li>
  )
}

export function Component() {
  const { upcoming, past } = useLoaderData<typeof loader>()
  const outcome = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const [cancelling, setCancelling] = useState<MyBooking>()

  return (
    <>
      <PageHeader title="Mis reservas" />
      {outcome && 'refused' in outcome && (
        <p role="alert" className="rounded-xl bg-refusal p-4 text-refusal-ink">
          {outcome.refused}
        </p>
      )}
      {outcome && 'cancelled' in outcome && <output className="rounded-xl border border-line bg-surface p-4">Cancelaste tu cupo; quedó libre para otra persona.</output>}
      <Part title="Próximas" what="tus próximas clases" data={upcoming}>
        {(items) =>
          items.length === 0 ? (
            <p className="text-muted-ink">No tienes clases reservadas.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {items.map((b) => (
                <Line key={b.bookingId} b={b}>
                  {b.notice && <RenewalNotice notice={b.notice} />}
                  <Button variant="outline" className="self-start" onClick={() => setCancelling(b)}>
                    Cancelar cupo
                  </Button>
                </Line>
              ))}
            </ul>
          )
        }
      </Part>
      <Part title="Anteriores" what="tus clases anteriores" data={past}>
        {(items) =>
          items.length === 0 ? (
            <p className="text-muted-ink">Aún no hay clases anteriores.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {items.map((b) => (
                <Line key={b.bookingId} b={b}>
                  {b.endedAs === 'GYM' && <StatusBadge tone="warning">Cancelada por el gimnasio</StatusBadge>}
                  {b.endedAs === 'CLIENT' && <StatusBadge tone="neutral">Cancelaste</StatusBadge>}
                </Line>
              ))}
            </ul>
          )
        }
      </Part>
      <ConfirmDialog
        open={cancelling !== undefined}
        title="¿Cancelar tu cupo?"
        confirmLabel="Cancelar cupo"
        destructive
        busy={busy}
        onCancel={() => setCancelling(undefined)}
        onConfirm={() => {
          if (cancelling) void submit({ bookingId: cancelling.bookingId }, { method: 'post' })
          setCancelling(undefined)
        }}
      >
        {cancelling && `${cancelling.activityName}, ${when(cancelling)}. El cupo queda libre para otra persona.`}
      </ConfirmDialog>
    </>
  )
}
