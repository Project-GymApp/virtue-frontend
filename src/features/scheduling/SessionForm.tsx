import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { Action } from '@/components/Action'
import { FormMessage, SelectField, TextField } from '@/components/fields'
import { Loader, PageHeader } from '@/components/page'
import { refusedOr, text, type FormRefusal } from '@/lib/forms'
import { loadGymContext, useShellData } from '@/shell/gymContext'
import { activities, mondayOf, scheduleSession, todayIn, type Warning } from './api'
import { activeLeaders, leaderName } from './leaders'
import { WRITE_MESSAGES } from './messages'
import { Saved } from './Saved'

// `/horario/sesiones/nueva`: one session outside any series.

export async function loader() {
  const [offered, leaders, gym] = await Promise.all([activities({ status: 'ACTIVE' }), activeLeaders(), loadGymContext()])
  return { offered: offered.items, leaders, today: todayIn(gym.timezone) }
}

type Outcome = FormRefusal | { saved: { localDate: string; warnings: Warning[] } }

export async function action({ request }: ActionFunctionArgs): Promise<Outcome | Response> {
  const form = await request.formData()
  try {
    const saved = await scheduleSession({
      activityId: text(form, 'activityId'),
      branchId: text(form, 'branchId'),
      localDate: text(form, 'localDate'),
      startTime: text(form, 'startTime'),
      endTime: text(form, 'endTime'),
      leaderStaffId: text(form, 'leaderStaffId'),
      capacity: Number(text(form, 'capacity')),
    })
    if (saved.warnings.length === 0) return redirect(`/horario?semana=${saved.localDate}`)
    return { saved: { localDate: saved.localDate, warnings: saved.warnings } }
  } catch (error) {
    return refusedOr(error, WRITE_MESSAGES)
  }
}

export function SessionFields({ refusal, withDate, today }: { refusal?: FormRefusal; withDate: boolean; today: string }) {
  const { offered, leaders } = useLoaderData<typeof loader>()
  const { branches } = useShellData()
  return (
    <>
      <SelectField name="activityId" label="Actividad" required error={refusal?.fields.activityId} options={[['', 'Elige'], ...offered.map((a) => [a.activityId, a.name] as const)]} />
      <SelectField name="branchId" label="Sede" required error={refusal?.fields.branchId} options={[['', 'Elige'], ...branches.map((b) => [b.branchId, b.name] as const)]} />
      {withDate && <TextField name="localDate" label="Fecha" type="date" required min={today} defaultValue={today} error={refusal?.fields.localDate} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="startTime" label="Inicio" type="time" required error={refusal?.fields.startTime} />
        <TextField name="endTime" label="Fin" type="time" required error={refusal?.fields.endTime} />
      </div>
      <SelectField
        name="leaderStaffId"
        label="La dirige"
        required
        error={refusal?.fields.leaderStaffId}
        options={[['', 'Elige'], ...leaders.map((e) => [e.staffId, leaderName(e)] as const)]}
      />
      <TextField name="capacity" label="Cupo" type="number" inputMode="numeric" min={1} max={1000} step={1} required defaultValue={20} error={refusal?.fields.capacity} />
    </>
  )
}

export function Component() {
  const { today } = useLoaderData<typeof loader>()
  const outcome = useActionData<Outcome>()
  const busy = useNavigation().state !== 'idle'
  const refusal = outcome && 'fields' in outcome ? outcome : undefined
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/horario">Horario</Link> / Sesión única
      </nav>
      <PageHeader title="Sesión única" />
      {outcome && 'saved' in outcome ? (
        <Saved title="Sesión programada" week={mondayOf(outcome.saved.localDate)} warnings={outcome.saved.warnings} />
      ) : (
        <Form method="post" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5" noValidate>
          <SessionFields refusal={refusal} withDate today={today} />
          <FormMessage message={refusal?.form} />
          <div>
            <Action type="submit" needs={{ all: ['sessions.write'] }} disabled={busy}>
              {busy ? <Loader label="Guardando" tone="button" /> : 'Programar sesión'}
            </Action>
          </div>
        </Form>
      )}
    </>
  )
}
