import { useState } from 'react'
import { Form, useActionData, useLoaderData, useNavigation, useSubmit, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { ConfirmDialog } from '@/components/Dialog'
import { SelectField } from '@/components/fields'
import { EmptyState, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Refusal } from '@/lib/problem'
import { book, myTimetable, type ClassSession, type Notice, type Reason } from './api'
import { dayLabel } from '@/lib/format'
import { readOffer } from '@/lib/gymPage'
import { RenewalNotice } from './ClassParts'
import { Offer } from './Offer'

export async function loader({ request }: LoaderFunctionArgs) {
  const branchId = new URL(request.url).searchParams.get('sede') ?? undefined
  const timetable = await myTimetable(branchId)
  return { branchId, timetable, offer: timetable.reason === 'no-active-membership' ? readOffer() : Promise.resolve(null) }
}

const REASONS: Record<Reason, string> = {
  full: 'Sin cupos',
  'activity-not-included': 'Tu plan no incluye esta actividad',
  'already-booked': 'Ya tienes tu cupo',
  'eligibility-unavailable': 'No podemos confirmar tu membresía ahora',
}

const REFUSALS: Record<string, string> = {
  full: 'Se acabaron los cupos de esta clase.',
  'already-booked': 'Ya tienes un cupo en esta clase.',
  'no-active-membership': 'No tienes una membresía vigente.',
  'branch-not-authorized': 'Tu membresía no incluye esta sede.',
  'activity-not-included': 'Tu plan no incluye esta actividad.',
  'client-inactive': 'Tu cuenta no está activa. Pregunta en la recepción.',
  'session-cancelled': 'Esta clase fue cancelada.',
  'session-started': 'Esta clase ya empezó.',
  'outside-horizon': 'Aún no se puede reservar esta clase.',
  'eligibility-unavailable': 'No pudimos confirmar tu membresía. No se reservó nada; intenta en un momento.',
}

type Outcome = { booked: string; notice: Notice | null } | { refused: string }

export async function action({ request }: ActionFunctionArgs): Promise<Outcome> {
  const form = await request.formData()
  try {
    const { notice } = await book(String(form.get('sessionId')))
    return { booked: String(form.get('label')), notice }
  } catch (error) {
    if (!(error instanceof Refusal)) throw error
    return { refused: (error.type && REFUSALS[error.type]) || 'No se pudo reservar. Intenta de nuevo.' }
  }
}

function ClassRow({ s, onBook }: { s: ClassSession; onBook: (s: ClassSession) => void }) {
  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">
          {s.startTime} · {s.activityName}
        </span>
        <span className="text-sm tabular-nums text-muted-ink">{s.free === 1 ? '1 cupo' : `${s.free} cupos`}</span>
      </div>
      <span className="text-sm text-muted-ink">
        {[s.branchName, s.leaderName].filter(Boolean).join(' · ')} · hasta {s.endTime}
      </span>
      {s.canBook ? (
        <Button className="self-start" onClick={() => onBook(s)}>
          Reservar
        </Button>
      ) : (
        <span className="text-sm">{s.reason ? REASONS[s.reason] : ''}</span>
      )}
      {s.canBook && s.notice && <RenewalNotice notice={s.notice} />}
    </li>
  )
}

export function Component() {
  const { branchId, timetable, offer } = useLoaderData<typeof loader>()
  const outcome = useActionData<Outcome>()
  const busy = useNavigation().state !== 'idle'
  const submit = useSubmit()
  const [choosing, setChoosing] = useState<ClassSession>()
  const days = [...new Set(timetable.items.map((s) => s.localDate))]
  const branches = [...new Map(timetable.items.map((s) => [s.branchId, s.branchName ?? 'Sede'])).entries()]
  const label = (s: ClassSession) => `${s.activityName}, ${dayLabel(s.localDate)} a las ${s.startTime}`

  return (
    <>
      <PageHeader title="Clases" description={`Puedes reservar hasta ${timetable.horizonDays} días antes.`} />
      {outcome && 'booked' in outcome && (
        <output className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-4">
          <span className="font-semibold">Reservaste {outcome.booked}.</span>
          {outcome.notice && <RenewalNotice notice={outcome.notice} />}
        </output>
      )}
      {outcome && 'refused' in outcome && (
        <p role="alert" className="rounded-xl bg-refusal p-4 text-refusal-ink">
          {outcome.refused}
        </p>
      )}
      {(branches.length > 1 || branchId) && (
        <Form onChange={(event) => void submit(event.currentTarget, { replace: true })}>
          <SelectField name="sede" label="Sede" defaultValue={branchId ?? ''} options={[['', 'Todas'], ...branches]} />
        </Form>
      )}
      {timetable.reason === 'no-active-membership' ? (
        <>
          <EmptyState title="No tienes una membresía vigente" text="Elige un plan para reservar clases. Mientras tanto, estas son las de la semana." />
          <Offer data={offer} />
        </>
      ) : timetable.items.length === 0 ? (
        <EmptyState title="No hay clases para reservar" text="Vuelve pronto: el gimnasio publica sus clases con anticipación." />
      ) : (
        days.map((day) => (
          <section key={day} aria-labelledby={`dia-${day}`} className="rounded-xl border border-line bg-surface px-4 py-2">
            <h2 id={`dia-${day}`} className="pt-2 text-base capitalize">
              {dayLabel(day)}
            </h2>
            <ul>
              {timetable.items
                .filter((s) => s.localDate === day)
                .map((s) => (
                  <ClassRow key={s.sessionId} s={s} onBook={setChoosing} />
                ))}
            </ul>
          </section>
        ))
      )}
      <ConfirmDialog
        open={choosing !== undefined}
        title="¿Reservar esta clase?"
        confirmLabel="Confirmar"
        busy={busy}
        onCancel={() => setChoosing(undefined)}
        onConfirm={() => {
          if (choosing) void submit({ sessionId: choosing.sessionId, label: label(choosing) }, { method: 'post' })
          setChoosing(undefined)
        }}
      >
        {choosing && label(choosing)}
      </ConfirmDialog>
    </>
  )
}
