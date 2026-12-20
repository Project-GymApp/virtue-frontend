import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { FormMessage, TextField } from '@/components/fields'
import { PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { refusedOr, type Outcome } from '@/lib/forms'
import { can, useCan } from '@/session/can'
import { getSession } from '@/session/session'
import { loadGymContext } from '@/shell/gymContext'
import { CHANGE_MESSAGES, changeSeries, endSeries, getSeries, todayIn, WEEKDAYS, type Rule, type Warning } from './api'
import { ChangeFields } from './ChangeFields'
import { changed } from './changed'
import { activeLeaders } from './leaders'
import { Saved } from './Saved'

// `/horario/series/:seriesId`: a series, changed "from a date" (it splits, R-1011) or ended.
// ponytail: the repeat rule itself is changed through the API only; add its fields here when asked.

export async function loader({ params }: LoaderFunctionArgs) {
  const allowed = can({ all: ['sessions.write', 'staff.read'] }, getSession().claims?.perms ?? [])
  const [{ data: series, etag }, leaders, gym] = await Promise.all([getSeries(params.seriesId ?? ''), allowed ? activeLeaders() : null, loadGymContext()])
  return { series, etag: etag ?? '', leaders, today: todayIn(gym.timezone) }
}

type Result = Outcome | { saved: Warning[]; from: string; summary: string } | { ended: string }

export async function action({ params, request }: ActionFunctionArgs): Promise<Result> {
  const id = params.seriesId ?? ''
  const form = await request.formData()
  const version = String(form.get('version') ?? '')
  try {
    if (form.get('intent') === 'end') {
      const lastDate = String(form.get('lastDate'))
      await endSeries(id, lastDate, version)
      return { ended: lastDate }
    }
    const { data: now } = await getSeries(id)
    const fromDate = String(form.get('fromDate'))
    const answer = await changeSeries(id, { fromDate, ...changed(form, now, ['startTime', 'endTime', 'leaderStaffId', 'capacity'] as const) }, version)
    return { saved: answer.warnings, from: fromDate, summary: `${answer.updated} cambiadas, ${answer.cancelled} canceladas, ${answer.generated} nuevas.` }
  } catch (error) {
    return refusedOr(error, CHANGE_MESSAGES)
  }
}

const ruleText = (r: Rule) =>
  r.kind === 'WEEKLY'
    ? `${r.interval === 1 ? 'Cada semana' : `Cada ${r.interval} semanas`}: ${r.weekdays.map((d) => WEEKDAYS[d - 1]).join(', ')}`
    : r.kind === 'MONTHLY_DAY'
      ? `El día ${r.monthDay} de cada ${r.interval === 1 ? 'mes' : `${r.interval} meses`}`
      : `Cada ${r.interval === 1 ? 'mes' : `${r.interval} meses`}, ${r.ordinal === -1 ? 'último' : `${r.ordinal}.º`} ${WEEKDAYS[r.weekday - 1]}`

export function Component() {
  const { series: s, etag, leaders, today } = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const allowed = useCan()
  const refusal = result && 'fields' in result ? result : undefined
  const open = s.status === 'ACTIVE' && allowed({ all: ['sessions.write'] })

  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to="/horario">Horario</Link> / Serie
      </nav>
      <PageHeader
        title={`${ruleText(s.rule)}, ${s.startTime}–${s.endTime}`}
        description={`Desde ${s.firstDate}${s.lastDate ? ` hasta ${s.lastDate}` : ', sin fecha final'} · cupo ${s.capacity}`}
      />
      {s.status === 'ENDED' && <StatusBadge tone="neutral">Terminada</StatusBadge>}
      {s.previousSeriesId && (
        <Link to={`/horario/series/${s.previousSeriesId}`} className="text-sm">
          Viene de un cambio a otra serie: ver la anterior
        </Link>
      )}
      {result && 'saved' in result && (
        <>
          <Saved title={`Serie cambiada desde el ${result.from}`} week={result.from} warnings={result.saved} />
          <p className="text-sm text-muted-ink">{result.summary}</p>
        </>
      )}
      {result && 'ended' in result && <output className="rounded-xl border border-line bg-surface p-4">La serie termina el {result.ended}; sus sesiones posteriores quedaron canceladas.</output>}
      {refusal && <FormMessage message={refusal.form} />}

      {open && (
        <>
          <section aria-labelledby="cambiar" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
            <h2 id="cambiar" className="text-lg">
              Cambiar desde una fecha
            </h2>
            <p className="text-sm text-muted-ink">Las fechas anteriores y las sesiones cambiadas una por una no se tocan. Las reservas se conservan.</p>
            <Form method="post" className="flex flex-col gap-4">
              <input type="hidden" name="version" value={etag} />
              <TextField name="fromDate" label="Desde" type="date" required min={today} defaultValue={today} error={refusal?.fields.fromDate} />
              <ChangeFields now={s} leaders={leaders} refusal={refusal} />
              <Button className="self-start" disabled={busy}>
                Cambiar la serie
              </Button>
            </Form>
          </section>
          <section aria-labelledby="terminar" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
            <h2 id="terminar" className="text-lg">
              Terminar la serie
            </h2>
            <Form method="post" className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="intent" value="end" />
              <input type="hidden" name="version" value={etag} />
              <TextField name="lastDate" label="Última fecha" type="date" required min={s.firstDate} defaultValue={today} error={refusal?.fields.lastDate} />
              <Button variant="destructive" disabled={busy}>
                Terminar
              </Button>
            </Form>
          </section>
        </>
      )}
    </>
  )
}
