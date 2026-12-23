import type { ReactNode } from 'react'
import { Form, Link, useLoaderData, useSearchParams, useSubmit, type LoaderFunctionArgs } from 'react-router'
import { PageHeader, StatusBadge, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DateText, Money } from '@/components/values'
import { api } from '@/lib/api'
import { addDays, todayIn } from '@/lib/format'
import { Refusal } from '@/lib/problem'
import { awaitingEnrollment } from '@/features/clients/api'
import { dashboard, type Dashboard } from '@/features/reports/api'
import { deskPaymentMethods } from '@/features/sales/api'
import { entryTarget, navigation } from '@/routes'
import { getSession, useSession } from '@/session/session'
import { loadGymContext, useShellData } from '@/shell/gymContext'

const PRESETS = [
  ['hoy', 'Hoy'],
  ['7-dias', '7 días'],
  ['mes', 'Este mes'],
  ['otro', 'Otro'],
] as const

function period(url: URL, timezone: string) {
  const today = todayIn(timezone)
  const preset = url.searchParams.get('periodo') ?? 'mes'
  if (preset === 'hoy') return { from: today, to: today }
  if (preset === '7-dias') return { from: addDays(today, -6), to: today }
  if (preset === 'otro') return { from: url.searchParams.get('desde') || undefined, to: url.searchParams.get('hasta') || undefined }
  return {}
}

const AUTHORS = { STAFF: 'Alguien del personal', CLIENT: 'Un cliente', VIRTUE: 'Virtue', SYSTEM: 'El sistema' }

const SETUP = [
  { needs: 'branches.create', to: '/sedes/nueva', text: 'Crea tu primera sede', missing: () => api<{ items: unknown[] }>('organization', '/branches?status=ACTIVE&limit=1') },
  { needs: 'plans.write', to: '/catalogo/planes/nuevo', text: 'Crea un plan para vender', missing: () => api<{ items: unknown[] }>('catalog', '/plans?limit=1') },
  {
    needs: 'payment_methods.write',
    to: '/ajustes/metodos-de-pago',
    text: 'Activa una forma de pago',
    missing: () => deskPaymentMethods().then((items) => ({ data: { items } })),
  },
]

async function setupSteps(perms: readonly string[]) {
  const steps = await Promise.all(
    SETUP.filter((step) => perms.includes(step.needs)).map((step) =>
      step.missing().then(
        ({ data }) => (data.items.length === 0 ? { to: step.to, text: step.text } : null),
        () => null,
      ),
    ),
  )
  return steps.filter((step) => step !== null)
}

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const { timezone } = await loadGymContext()
  const branchId = url.searchParams.get('sede') || undefined
  const perms = getSession().claims?.perms ?? []
  const [board, steps, awaiting] = await Promise.all([
    dashboard({ ...period(url, timezone), branchId }).catch((error: unknown) => {
      if (!(error instanceof Refusal)) throw error
      return error.status === 403 ? ({ cards: {} } as Pick<Dashboard, 'cards'>) : null
    }),
    setupSteps(perms),
    perms.includes('clients.read')
      ? awaitingEnrollment({ limit: 1 }).then(
          ({ total }) => total,
          () => 0,
        )
      : 0,
  ])
  return { board, steps, awaiting }
}

function Card({ title, card, filtered, children, wide }: { title: string; card: { available: boolean; scope: string } | undefined; filtered: boolean; children: ReactNode; wide?: boolean }) {
  if (!card) return null
  if (!card.available) return <Unavailable what={title} className={wide ? 'md:col-span-2' : undefined} />
  return (
    <section aria-label={title} className={`flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 ${wide ? 'md:col-span-2' : ''}`}>
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {filtered && card.scope === 'gym' && <StatusBadge tone="neutral">Todo el gimnasio</StatusBadge>}
      </header>
      {children}
    </section>
  )
}

function Figure({ children, caption }: { children: ReactNode; caption: string }) {
  return (
    <>
      <p className="figures text-4xl font-semibold">{children}</p>
      <p className="text-sm text-muted-ink">{caption}</p>
    </>
  )
}

function Filters() {
  const [params] = useSearchParams()
  const submit = useSubmit()
  const { branches } = useShellData()
  const preset = params.get('periodo') ?? 'mes'
  const withParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(changes)) if (value === null) next.delete(name)
    else next.set(name, value)
    return `?${next.toString()}`
  }
  const input = 'h-control rounded-md border border-line-strong bg-surface px-3 font-normal'
  return (
    <div className="flex flex-wrap items-end gap-3">
      <nav aria-label="Periodo" className="flex rounded-md border border-line-strong bg-surface p-0.5">
        {PRESETS.map(([value, label]) => (
          <Link
            key={value}
            to={withParams({ periodo: value === 'mes' ? null : value, desde: null, hasta: null })}
            aria-current={preset === value ? 'true' : undefined}
            className="rounded-[5px] px-3 py-2 text-sm font-medium text-ink no-underline aria-[current]:bg-pine aria-[current]:text-white"
            replace
          >
            {label}
          </Link>
        ))}
      </nav>
      <Form
        className="flex flex-wrap items-end gap-3"
        onChange={(event) => {
          const form = new FormData(event.currentTarget)
          for (const [name, value] of [...form]) if (value === '') form.delete(name)
          void submit(form, { replace: true })
        }}
      >
        {preset !== 'mes' && <input type="hidden" name="periodo" value={preset} />}
        {preset === 'otro' && (
          <>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Desde
              <input type="date" name="desde" defaultValue={params.get('desde') ?? ''} className={input} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Hasta
              <input type="date" name="hasta" defaultValue={params.get('hasta') ?? ''} className={input} />
            </label>
          </>
        )}
        {branches.length > 1 && (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Sede
            <select name="sede" defaultValue={params.get('sede') ?? ''} className={input}>
              <option value="">Todas las sedes</option>
              {branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <noscript>
          <Button type="submit">Ver</Button>
        </noscript>
      </Form>
    </div>
  )
}

function Welcome() {
  const perms = useSession().claims?.perms ?? []
  const entries = navigation.flatMap((group) => group.entries).filter((entry) => entry.label !== 'Inicio')
  const open = entries.map((entry) => ({ entry, to: entryTarget(entry, perms) })).filter(({ to }) => to)
  return (
    <section aria-labelledby="bienvenida" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-6">
      <h2 id="bienvenida" className="text-xl">
        Te damos la bienvenida
      </h2>
      {open.length > 0 ? (
        <>
          <p className="text-muted-ink">Desde aquí puedes:</p>
          <ul className="flex flex-wrap gap-2">
            {open.map(({ entry, to }) => (
              <li key={entry.label}>
                <Button asChild variant="outline">
                  <Link to={String(to)}>{entry.label}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted-ink">Tu rol todavía no tiene permisos. Pide a quien administra el gimnasio que te los asigne.</p>
      )}
    </section>
  )
}

export function Component() {
  const { board, steps, awaiting } = useLoaderData<typeof loader>()
  const { branches, gym } = useShellData()
  const [params] = useSearchParams()
  const filtered = !!params.get('sede')
  const cards = board?.cards
  const branchName = branches.find((b) => b.branchId === params.get('sede'))?.name
  const shownPeriod = board && 'period' in board ? board.period : undefined

  return (
    <>
      <PageHeader
        title="Inicio"
        description={
          shownPeriod && (
            <>
              <DateText value={shownPeriod.from} /> a <DateText value={shownPeriod.to} />
              {branchName ? ` · ${branchName}` : ''}
            </>
          )
        }
      />

      {steps.length > 0 && (
        <section aria-labelledby="configura" className="flex flex-col gap-3 rounded-xl border border-line bg-tint p-5 text-tint-ink">
          <h2 id="configura" className="text-lg">
            Para empezar a vender
          </h2>
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            {steps.map((step) => (
              <li key={step.to}>
                <Link to={step.to}>{step.text}</Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {awaiting > 0 && (
        <p className="rounded-xl border border-line bg-tint px-5 py-4 text-tint-ink">
          <Link to="/clientes/en-linea" className="font-semibold">
            {awaiting === 1 ? '1 persona registrada en línea por inscribir' : `${awaiting} personas registradas en línea por inscribir`}
          </Link>
        </p>
      )}

      <Filters />

      {!cards ? (
        <Unavailable what="El resumen" detail="El servicio de reportes no responde. Las demás secciones siguen funcionando." />
      ) : Object.keys(cards).length === 0 ? (
        <Welcome />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Card title="Clientes activos" card={cards.activeClients} filtered={filtered}>
            {cards.activeClients?.available && <Figure caption="Con membresía vigente hoy">{cards.activeClients.value.toLocaleString('es-CO')}</Figure>}
          </Card>
          <Card title="Inscripciones nuevas" card={cards.newEnrollments} filtered={filtered}>
            {cards.newEnrollments?.available && <Figure caption="En el periodo">{cards.newEnrollments.value.toLocaleString('es-CO')}</Figure>}
          </Card>
          <Card title="Ingresos" card={cards.revenue} filtered={filtered}>
            {cards.revenue?.available &&
              (cards.revenue.totals.length > 0 ? (
                cards.revenue.totals.map((t) => (
                  <Figure key={t.currency} caption={`Pagos recibidos en ${t.currency}`}>
                    <Money amount={t.total} currency={t.currency} />
                  </Figure>
                ))
              ) : (
                <Figure caption="Ningún pago en el periodo">
                  <Money amount={0} currency={gym.currency} />
                </Figure>
              ))}
          </Card>
          <Card title="Por vencer" card={cards.endingSoon} filtered={filtered} wide>
            {cards.endingSoon?.available &&
              (cards.endingSoon.items.length === 0 ? (
                <p className="text-muted-ink">Ninguna membresía vence en los próximos 7 días.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line">
                  {cards.endingSoon.items.map((m) => (
                    <li key={m.membershipId} className="flex justify-between gap-3 py-2">
                      <Link to={`/clientes/${m.clientId}`}>{m.clientName ?? 'Cliente'}</Link>
                      <DateText value={m.endsAt} />
                    </li>
                  ))}
                </ul>
              ))}
          </Card>
          <Card title="Actividad reciente" card={cards.recentActivity} filtered={filtered}>
            {cards.recentActivity?.available &&
              (cards.recentActivity.items.length === 0 ? (
                <p className="text-muted-ink">Sin actividad todavía.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line text-sm">
                  {cards.recentActivity.items.slice(0, 8).map((a) => (
                    <li key={`${a.occurredAt}${a.action}`} className="flex flex-col py-2">
                      <span>{a.description}</span>
                      <span className="text-muted-ink">
                        {a.staffName ?? AUTHORS[a.actorType]} · <DateText value={a.occurredAt} withTime />
                      </span>
                    </li>
                  ))}
                </ul>
              ))}
          </Card>
        </div>
      )}
    </>
  )
}
